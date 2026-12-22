use crate::browser_video;
use base64::Engine;
use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, RecvTimeoutError, Sender};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};
use windows::core::Interface;
use windows::Foundation::{EventRegistrationToken, TypedEventHandler};
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession, GlobalSystemMediaTransportControlsSessionManager,
    GlobalSystemMediaTransportControlsSessionPlaybackStatus,
};
use windows::Storage::Streams::{DataReader, IInputStream, IRandomAccessStreamReference};
use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_MULTITHREADED};

const MAX_THUMBNAIL_BYTES: usize = 5 * 1024 * 1024;
const WINDOWS_TO_UNIX_EPOCH_TICKS: i64 = 116_444_736_000_000_000;

#[derive(Debug, Clone, Serialize, PartialEq, Eq, Default)]
pub struct MediaState {
    pub is_active: bool,
    pub is_playing: bool,
    pub title: String,
    pub artist: String,
    pub thumbnail_base64: Option<String>,
    pub position_ms: u64,
    pub duration_ms: u64,
    pub is_browser_video: bool,
    pub browser_name: Option<String>,
    pub site_name: Option<String>,
    pub source_app_id: String,
}

#[derive(Debug, Clone, Copy)]
enum WorkerMsg {
    Refresh,
    PlayPause,
    Next,
    Prev,
    SeekRelative(i64),
    SeekTo(u64),
}

pub struct MediaController {
    tx: Sender<WorkerMsg>,
    latest_state: Arc<Mutex<MediaState>>,
    videos_in_browser: Arc<AtomicBool>,
}

impl MediaController {
    pub fn get_state(&self) -> MediaState {
        self.latest_state
            .lock()
            .map(|s| s.clone())
            .unwrap_or_default()
    }

    pub fn set_videos_in_browser(&self, enabled: bool) {
        self.videos_in_browser.store(enabled, Ordering::Relaxed);
        let _ = self.tx.send(WorkerMsg::Refresh);
    }

    pub fn play_pause(&self) {
        let _ = self.tx.send(WorkerMsg::PlayPause);
    }

    pub fn next(&self) {
        let _ = self.tx.send(WorkerMsg::Next);
    }

    pub fn prev(&self) {
        let _ = self.tx.send(WorkerMsg::Prev);
    }

    pub fn seek_relative(&self, delta_ms: i64) {
        let _ = self.tx.send(WorkerMsg::SeekRelative(delta_ms));
    }

    pub fn seek_to(&self, position_ms: u64) {
        let _ = self.tx.send(WorkerMsg::SeekTo(position_ms));
    }
}

struct SessionHook {
    session: GlobalSystemMediaTransportControlsSession,
    media_token: EventRegistrationToken,
    playback_token: EventRegistrationToken,
    timeline_token: EventRegistrationToken,
}

impl SessionHook {
    fn unhook(self) {
        let _ = self.session.RemoveMediaPropertiesChanged(self.media_token);
        let _ = self.session.RemovePlaybackInfoChanged(self.playback_token);
        let _ = self.session.RemoveTimelinePropertiesChanged(self.timeline_token);
    }
}

pub fn start_media_listener(app: AppHandle, initial_videos_in_browser: bool) -> MediaController {
    let (tx, rx) = mpsc::channel::<WorkerMsg>();
    let latest_state = Arc::new(Mutex::new(MediaState::default()));
    let videos_in_browser = Arc::new(AtomicBool::new(initial_videos_in_browser));

    let thread_tx = tx.clone();
    let thread_state = Arc::clone(&latest_state);
    let thread_browser_flag = Arc::clone(&videos_in_browser);

    thread::Builder::new()
        .name("gsmtc-listener".to_string())
        .spawn(move || {
            run_worker(app, thread_tx, rx, thread_state, thread_browser_flag);
        })
        .expect("Failed to spawn media listener thread");

    MediaController {
        tx,
        latest_state,
        videos_in_browser,
    }
}

fn run_worker(
    app: AppHandle,
    tx: Sender<WorkerMsg>,
    rx: mpsc::Receiver<WorkerMsg>,
    latest_state: Arc<Mutex<MediaState>>,
    videos_in_browser: Arc<AtomicBool>,
) {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    }

    let manager = match GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
        .and_then(|op| op.get())
    {
        Ok(m) => m,
        Err(err) => {
            eprintln!("GSMTC RequestAsync failed: {err}");
            unsafe { CoUninitialize() };
            return;
        }
    };

    let tx_cur = tx.clone();
    let _current_token = manager.CurrentSessionChanged(&TypedEventHandler::new(move |_, _| {
        let _ = tx_cur.send(WorkerMsg::Refresh);
        Ok(())
    }));

    let tx_sess = tx.clone();
    let _sessions_token = manager.SessionsChanged(&TypedEventHandler::new(move |_, _| {
        let _ = tx_sess.send(WorkerMsg::Refresh);
        Ok(())
    }));

    let mut active_hook: Option<SessionHook> = None;
    let mut cached_track_key: Option<(String, String, String)> = None;
    let mut cached_thumbnail: Option<String> = None;

    sync_and_emit(
        &app,
        &manager,
        &tx,
        &mut active_hook,
        &mut cached_track_key,
        &mut cached_thumbnail,
        &latest_state,
        &videos_in_browser,
    );

    loop {
        let mut needs_refresh = false;
        let mut pending_cmds = Vec::new();

        match rx.recv_timeout(Duration::from_secs(3)) {
            Ok(WorkerMsg::Refresh) => needs_refresh = true,
            Ok(cmd) => pending_cmds.push(cmd),
            Err(RecvTimeoutError::Timeout) => needs_refresh = true,
            Err(RecvTimeoutError::Disconnected) => break,
        }

        if needs_refresh {
            loop {
                match rx.recv_timeout(Duration::from_millis(35)) {
                    Ok(WorkerMsg::Refresh) => {}
                    Ok(cmd) => pending_cmds.push(cmd),
                    Err(RecvTimeoutError::Timeout) => break,
                    Err(RecvTimeoutError::Disconnected) => {
                        if let Some(hook) = active_hook.take() {
                            hook.unhook();
                        }
                        unsafe { CoUninitialize() };
                        return;
                    }
                }
            }
        }

        let allow_browser = videos_in_browser.load(Ordering::Relaxed);
        for cmd in pending_cmds {
            execute_media_command(&manager, cmd, allow_browser);
            needs_refresh = true;
        }

        if needs_refresh {
            sync_and_emit(
                &app,
                &manager,
                &tx,
                &mut active_hook,
                &mut cached_track_key,
                &mut cached_thumbnail,
                &latest_state,
                &videos_in_browser,
            );
        }
    }

    if let Some(hook) = active_hook.take() {
        hook.unhook();
    }
    unsafe { CoUninitialize() };
}

fn select_session(
    manager: &GlobalSystemMediaTransportControlsSessionManager,
    allow_browser: bool,
) -> Option<GlobalSystemMediaTransportControlsSession> {
    if let Ok(current) = manager.GetCurrentSession() {
        let app_id = current
            .SourceAppUserModelId()
            .map(|s| s.to_string_lossy())
            .unwrap_or_default();
        if allow_browser || browser_video::detect_browser(&app_id).is_none() {
            return Some(current);
        }
    }

    // If current session was a disabled browser session, fall back to a non-browser session if one exists.
    if !allow_browser {
        if let Ok(sessions) = manager.GetSessions() {
            let count = sessions.Size().unwrap_or(0);
            for idx in 0..count {
                if let Ok(sess) = sessions.GetAt(idx) {
                    let app_id = sess
                        .SourceAppUserModelId()
                        .map(|s| s.to_string_lossy())
                        .unwrap_or_default();
                    if browser_video::detect_browser(&app_id).is_none() {
                        return Some(sess);
                    }
                }
            }
        }
    }

    None
}

fn execute_media_command(
    manager: &GlobalSystemMediaTransportControlsSessionManager,
    cmd: WorkerMsg,
    allow_browser: bool,
) {
    let Some(session) = select_session(manager, allow_browser) else {
        return;
    };

    match cmd {
        WorkerMsg::PlayPause => {
            if let Ok(op) = session.TryTogglePlayPauseAsync() {
                let _ = op.get();
            }
        }
        WorkerMsg::Next => {
            if let Ok(op) = session.TrySkipNextAsync() {
                let _ = op.get();
            }
        }
        WorkerMsg::Prev => {
            if let Ok(op) = session.TrySkipPreviousAsync() {
                let _ = op.get();
            }
        }
        WorkerMsg::SeekRelative(delta_ms) => {
            browser_video::seek_relative_ms(&session, delta_ms);
        }
        WorkerMsg::SeekTo(position_ms) => {
            browser_video::seek_to_ms(&session, position_ms);
        }
        WorkerMsg::Refresh => {}
    }
}

fn attach_session_hooks(
    session: &GlobalSystemMediaTransportControlsSession,
    tx: &Sender<WorkerMsg>,
) -> Option<SessionHook> {
    let tx_media = tx.clone();
    let media_token = session
        .MediaPropertiesChanged(&TypedEventHandler::new(move |_, _| {
            let _ = tx_media.send(WorkerMsg::Refresh);
            Ok(())
        }))
        .ok()?;

    let tx_playback = tx.clone();
    let playback_token = session
        .PlaybackInfoChanged(&TypedEventHandler::new(move |_, _| {
            let _ = tx_playback.send(WorkerMsg::Refresh);
            Ok(())
        }))
        .ok()?;

    let tx_timeline = tx.clone();
    let timeline_token = session
        .TimelinePropertiesChanged(&TypedEventHandler::new(move |_, _| {
            let _ = tx_timeline.send(WorkerMsg::Refresh);
            Ok(())
        }))
        .ok()?;

    Some(SessionHook {
        session: session.clone(),
        media_token,
        playback_token,
        timeline_token,
    })
}

#[allow(clippy::too_many_arguments)]
fn sync_and_emit(
    app: &AppHandle,
    manager: &GlobalSystemMediaTransportControlsSessionManager,
    tx: &Sender<WorkerMsg>,
    active_hook: &mut Option<SessionHook>,
    cached_track_key: &mut Option<(String, String, String)>,
    cached_thumbnail: &mut Option<String>,
    latest_state: &Arc<Mutex<MediaState>>,
    videos_in_browser: &Arc<AtomicBool>,
) {
    let allow_browser = videos_in_browser.load(Ordering::Relaxed);
    let current_session = select_session(manager, allow_browser);

    let session_changed = match (&active_hook, &current_session) {
        (None, None) => false,
        (Some(hook), Some(cur)) => {
            let old_id = hook.session.SourceAppUserModelId().unwrap_or_default();
            let new_id = cur.SourceAppUserModelId().unwrap_or_default();
            old_id != new_id
        }
        _ => true,
    };

    if session_changed {
        if let Some(old) = active_hook.take() {
            old.unhook();
        }
        if let Some(ref cur) = current_session {
            *active_hook = attach_session_hooks(cur, tx);
        }
        *cached_track_key = None;
        *cached_thumbnail = None;
    }

    let next_state = match current_session {
        Some(session) => read_session_state(&session, cached_track_key, cached_thumbnail),
        None => {
            *cached_track_key = None;
            *cached_thumbnail = None;
            MediaState::default()
        }
    };

    let changed = if let Ok(mut guard) = latest_state.lock() {
        if *guard != next_state {
            *guard = next_state.clone();
            true
        } else {
            false
        }
    } else {
        true
    };

    if changed {
        let playing = next_state.is_active && next_state.is_playing;
        if let Some(power) = app.try_state::<crate::power::PowerController>() {
            power.set_is_playing(playing);
        }
        if let Some(beat_glow) = app.try_state::<crate::beat_glow::BeatGlowController>() {
            beat_glow.set_playback_active(playing);
        }
        if let Some(discord) = app.try_state::<crate::discord_rpc::DiscordRpcController>() {
            discord.update_media(&next_state);
        }
        let _ = app.emit("media-state-changed", &next_state);
    }
}

fn read_session_state(
    session: &GlobalSystemMediaTransportControlsSession,
    cached_track_key: &mut Option<(String, String, String)>,
    cached_thumbnail: &mut Option<String>,
) -> MediaState {
    let playback_info = session.GetPlaybackInfo().ok();
    let status = playback_info
        .as_ref()
        .and_then(|p| p.PlaybackStatus().ok())
        .unwrap_or(GlobalSystemMediaTransportControlsSessionPlaybackStatus::Closed);

    if status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Closed {
        *cached_track_key = None;
        *cached_thumbnail = None;
        return MediaState::default();
    }

    let is_playing = status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing;
    let source_app_id = session
        .SourceAppUserModelId()
        .map(|s| s.to_string_lossy())
        .unwrap_or_default();

    let props = session
        .TryGetMediaPropertiesAsync()
        .ok()
        .and_then(|op| op.get().ok());

    let (title, artist, album_title, thumb_ref) = match props {
        Some(p) => {
            let t = p.Title().map(|s| s.to_string_lossy()).unwrap_or_default();
            let a = p.Artist().map(|s| s.to_string_lossy()).unwrap_or_default();
            let alb = p
                .AlbumTitle()
                .map(|s| s.to_string_lossy())
                .unwrap_or_default();
            let r = p.Thumbnail().ok();
            (t, a, alb, r)
        }
        None => (String::new(), String::new(), String::new(), None),
    };

    if title.is_empty() && artist.is_empty() && !is_playing {
        *cached_track_key = None;
        *cached_thumbnail = None;
        return MediaState::default();
    }

    let track_key = (title.clone(), artist.clone(), source_app_id.clone());
    if cached_track_key.as_ref() != Some(&track_key) {
        *cached_thumbnail = thumb_ref.as_ref().and_then(read_thumbnail_base64);
        *cached_track_key = Some(track_key);
    }

    let (position_ms, duration_ms) = read_timeline(session, is_playing);
    let browser_match = browser_video::detect_browser(&source_app_id);
    let is_browser_video = browser_match.is_some();
    let browser_name = browser_match.map(|s| s.to_string());
    let site_name = browser_match
        .map(|b| browser_video::infer_site_label(b, &artist, &album_title, &title));

    MediaState {
        is_active: true,
        is_playing,
        title,
        artist,
        thumbnail_base64: cached_thumbnail.clone(),
        position_ms,
        duration_ms,
        is_browser_video,
        browser_name,
        site_name,
        source_app_id,
    }
}

fn read_timeline(
    session: &GlobalSystemMediaTransportControlsSession,
    is_playing: bool,
) -> (u64, u64) {
    let Ok(tl) = session.GetTimelineProperties() else {
        return (0, 0);
    };

    let start_ticks = tl.StartTime().map(|t| t.Duration).unwrap_or(0);
    let end_ticks = tl.EndTime().map(|t| t.Duration).unwrap_or(0);
    let pos_ticks = tl.Position().map(|t| t.Duration).unwrap_or(0);
    let last_updated_ticks = tl.LastUpdatedTime().map(|d| d.UniversalTime).unwrap_or(0);

    let duration_ticks = (end_ticks - start_ticks).max(0);
    let mut current_ticks = (pos_ticks - start_ticks).max(0);

    if is_playing && last_updated_ticks > 0 {
        if let Ok(now_unix) = SystemTime::now().duration_since(UNIX_EPOCH) {
            let now_filetime = (now_unix.as_nanos() / 100) as i64 + WINDOWS_TO_UNIX_EPOCH_TICKS;
            if now_filetime > last_updated_ticks {
                current_ticks += now_filetime - last_updated_ticks;
            }
        }
    }

    if duration_ticks > 0 {
        current_ticks = current_ticks.min(duration_ticks);
    }

    let position_ms = (current_ticks / 10_000).max(0) as u64;
    let duration_ms = (duration_ticks / 10_000).max(0) as u64;
    (position_ms, duration_ms)
}

fn read_thumbnail_base64(thumb_ref: &IRandomAccessStreamReference) -> Option<String> {
    let stream = thumb_ref.OpenReadAsync().ok()?.get().ok()?;
    let size = stream.Size().ok()? as usize;
    if size == 0 || size > MAX_THUMBNAIL_BYTES {
        return None;
    }

    let content_type = stream
        .ContentType()
        .map(|s| s.to_string_lossy())
        .unwrap_or_else(|_| "image/png".to_string());
    let mime = if content_type.is_empty() {
        "image/png".to_string()
    } else {
        content_type
    };

    let input_stream: IInputStream = stream.cast().ok()?;
    let reader = DataReader::CreateDataReader(&input_stream).ok()?;
    let loaded = reader.LoadAsync(size as u32).ok()?.get().ok()? as usize;
    if loaded == 0 {
        return None;
    }

    let mut bytes = vec![0u8; loaded];
    reader.ReadBytes(&mut bytes).ok()?;
    let _ = reader.Close();

    let encoded = base64::engine::general_purpose::STANDARD.encode(&bytes);
    Some(format!("data:{mime};base64,{encoded}"))
}
