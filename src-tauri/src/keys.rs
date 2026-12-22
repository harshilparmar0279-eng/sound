use crate::config::{save_config, AppConfig};
use crate::display;
use rodio::buffer::SamplesBuffer;
use rodio::{Decoder, OutputStream, OutputStreamHandle, Source};
use serde::Serialize;
use std::collections::{HashMap, VecDeque};
use std::fs::File;
use std::io::BufReader;
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::mpsc::{self, SyncSender};
use std::sync::{Arc, Mutex, OnceLock};
use std::thread;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, WebviewWindow};
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, DispatchMessageW, GetMessageW, GetSystemMetrics, GetWindowLongPtrW,
    PostThreadMessageW, SetWindowLongPtrW, SetWindowPos, SetWindowsHookExW, TranslateMessage,
    UnhookWindowsHookEx, GWL_EXSTYLE, HC_ACTION, HWND_TOPMOST, KBDLLHOOKSTRUCT, MSG, SM_CXSCREEN,
    SM_CYSCREEN, SWP_NOACTIVATE, SWP_NOSIZE, SWP_SHOWWINDOW, WH_KEYBOARD_LL, WM_KEYDOWN,
    WM_KEYUP, WM_QUIT, WM_SYSKEYDOWN, WM_SYSKEYUP, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
    WS_EX_TOPMOST,
};

const SAMPLE_RATE: u32 = 44_100;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
enum KeyCategory {
    Normal,
    Space,
    Enter,
    Backspace,
}

#[derive(Debug, Clone, Copy)]
struct RawKeyEvent {
    is_down: bool,
    cat: KeyCategory,
}

#[derive(Debug, Clone, Serialize)]
pub struct KeyActivityPayload {
    pub kind: String, // "down" | "up" | "tick"
    pub wpm: u16,
    pub best_wpm: u16,
    pub is_record: bool,
}

#[derive(Debug, Clone)]
struct KeysRuntimeConfig {
    sound_enabled: bool,
    profile: String,
    volume: u16,
    sound_on_release: bool,
    pet_enabled: bool,
    best_wpm: u16,
}

// Privacy-first lock-free hook state: never stores typed text or key strings
static KEY_DOWN_MASK: [AtomicBool; 256] = [const { AtomicBool::new(false) }; 256];
static HOOK_THREAD_ID: AtomicU32 = AtomicU32::new(0);
static KEY_TX: OnceLock<SyncSender<RawKeyEvent>> = OnceLock::new();

pub struct KeysController {
    app: AppHandle,
    runtime: Arc<Mutex<KeysRuntimeConfig>>,
    hook_running: Mutex<bool>,
    audio_handle: Arc<Mutex<Option<OutputStreamHandle>>>,
    sound_banks: Arc<SoundBank>,
}

impl KeysController {
    pub fn sync_from_config(&self, cfg: &AppConfig) {
        let should_hook = cfg.keys_sound_enabled || cfg.keys || cfg.pet_enabled;
        if let Ok(mut rt) = self.runtime.lock() {
            rt.sound_enabled = cfg.keys_sound_enabled || cfg.keys;
            rt.profile = cfg.keys_profile.clone();
            rt.volume = cfg.keys_volume;
            rt.sound_on_release = cfg.keys_sound_on_release;
            rt.pet_enabled = cfg.pet_enabled;
            rt.best_wpm = rt.best_wpm.max(cfg.pet_best_wpm);
        }

        if let Ok(mut running) = self.hook_running.lock() {
            if should_hook && !*running {
                spawn_ll_keyboard_hook_thread();
                *running = true;
            } else if !should_hook && *running {
                stop_ll_keyboard_hook_thread();
                *running = false;
            }
        }

        sync_pet_window(&self.app, cfg);
    }

    pub fn reassert_pet_topmost(&self) {
        if let Ok(rt) = self.runtime.lock() {
            if !rt.pet_enabled {
                return;
            }
        }
        if let Some(win) = self.app.get_webview_window("keycap_pet") {
            apply_pet_ex_style(&win);
            if let Ok(raw_hwnd) = win.hwnd() {
                unsafe {
                    let _ = SetWindowPos(
                        HWND(raw_hwnd.0),
                        HWND_TOPMOST,
                        0,
                        0,
                        0,
                        0,
                        SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW | windows::Win32::UI::WindowsAndMessaging::SWP_NOMOVE,
                    );
                }
            }
        }
    }

    pub fn play_preview(&self, profile: &str, volume_override: Option<u16>) {
        let (vol, prof) = {
            let Ok(rt) = self.runtime.lock() else {
                return;
            };
            (
                volume_override.unwrap_or(rt.volume),
                if profile.is_empty() {
                    rt.profile.clone()
                } else {
                    profile.to_string()
                },
            )
        };
        let played_ok = {
            let handle_guard = self.audio_handle.lock().ok();
            if let Some(Some(handle)) = handle_guard.as_deref() {
                play_sample(handle, &self.sound_banks, &prof, true, KeyCategory::Normal, vol, 1.0)
            } else {
                false
            }
        };
        if !played_ok {
            let banks = Arc::clone(&self.sound_banks);
            let slot = Arc::clone(&self.audio_handle);
            std::thread::spawn(move || {
                if let Ok((stream, fresh_handle)) = OutputStream::try_default() {
                    if play_sample(&fresh_handle, &banks, &prof, true, KeyCategory::Normal, vol, 1.0) {
                        if let Ok(mut guard) = slot.lock() {
                            *guard = Some(fresh_handle);
                        }
                        std::thread::sleep(Duration::from_millis(220));
                    }
                    drop(stream);
                }
            });
        }
    }

    pub fn cleanup_on_exit(&self) {
        if let Ok(mut running) = self.hook_running.lock() {
            if *running {
                stop_ll_keyboard_hook_thread();
                *running = false;
            }
        }
        if let Some(win) = self.app.get_webview_window("keycap_pet") {
            let _ = win.hide();
        }
    }
}

pub fn start_keys_worker(app: AppHandle, cfg: &AppConfig) -> KeysController {
    let (tx, rx) = mpsc::sync_channel::<RawKeyEvent>(128);
    let _ = KEY_TX.set(tx);

    let runtime = Arc::new(Mutex::new(KeysRuntimeConfig {
        sound_enabled: cfg.keys_sound_enabled || cfg.keys,
        profile: cfg.keys_profile.clone(),
        volume: cfg.keys_volume,
        sound_on_release: cfg.keys_sound_on_release,
        pet_enabled: cfg.pet_enabled,
        best_wpm: cfg.pet_best_wpm,
    }));

    let sound_banks = Arc::new(SoundBank::load_or_synthesize());
    let audio_handle = Arc::new(Mutex::new(None::<OutputStreamHandle>));

    let worker_app = app.clone();
    let worker_rt = Arc::clone(&runtime);
    let worker_banks = Arc::clone(&sound_banks);
    let worker_audio = Arc::clone(&audio_handle);

    thread::Builder::new()
        .name("keys-audio-wpm".to_string())
        .spawn(move || run_audio_wpm_worker(worker_app, worker_rt, worker_banks, worker_audio, rx))
        .expect("Failed to spawn keys audio worker thread");

    let ctrl = KeysController {
        app,
        runtime,
        hook_running: Mutex::new(false),
        audio_handle,
        sound_banks,
    };
    ctrl.sync_from_config(cfg);
    ctrl
}

fn spawn_ll_keyboard_hook_thread() {
    for flag in &KEY_DOWN_MASK {
        flag.store(false, Ordering::Relaxed);
    }
    thread::Builder::new()
        .name("ll-keyboard-hook".to_string())
        .spawn(|| unsafe {
            let tid = windows::Win32::System::Threading::GetCurrentThreadId();
            HOOK_THREAD_ID.store(tid, Ordering::SeqCst);

            let Ok(hook) = SetWindowsHookExW(WH_KEYBOARD_LL, Some(ll_keyboard_proc), None, 0)
            else {
                HOOK_THREAD_ID.store(0, Ordering::SeqCst);
                return;
            };

            let mut msg = MSG::default();
            while GetMessageW(&mut msg, HWND::default(), 0, 0).as_bool() {
                let _ = TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }

            let _ = UnhookWindowsHookEx(hook);
            HOOK_THREAD_ID.store(0, Ordering::SeqCst);
        })
        .ok();
}

fn stop_ll_keyboard_hook_thread() {
    let tid = HOOK_THREAD_ID.load(Ordering::SeqCst);
    if tid != 0 {
        unsafe {
            let _ = PostThreadMessageW(tid, WM_QUIT, WPARAM(0), LPARAM(0));
        }
    }
}

unsafe extern "system" fn ll_keyboard_proc(
    code: i32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    if code == HC_ACTION as i32 && lparam.0 != 0 {
        let kb = &*(lparam.0 as *const KBDLLHOOKSTRUCT);
        let vk = kb.vkCode as usize;
        if vk < 256 {
            let msg = wparam.0 as u32;
            let cat = match vk {
                0x20 => KeyCategory::Space,
                0x0D => KeyCategory::Enter,
                0x08 => KeyCategory::Backspace,
                _ => KeyCategory::Normal,
            };

            if msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN {
                if !KEY_DOWN_MASK[vk].swap(true, Ordering::Relaxed) {
                    if let Some(tx) = KEY_TX.get() {
                        let _ = tx.try_send(RawKeyEvent { is_down: true, cat });
                    }
                }
            } else if msg == WM_KEYUP || msg == WM_SYSKEYUP {
                KEY_DOWN_MASK[vk].store(false, Ordering::Relaxed);
                if let Some(tx) = KEY_TX.get() {
                    let _ = tx.try_send(RawKeyEvent { is_down: false, cat });
                }
            }
        }
    }
    CallNextHookEx(None, code, wparam, lparam)
}

fn run_audio_wpm_worker(
    app: AppHandle,
    runtime: Arc<Mutex<KeysRuntimeConfig>>,
    banks: Arc<SoundBank>,
    audio_handle_slot: Arc<Mutex<Option<OutputStreamHandle>>>,
    rx: mpsc::Receiver<RawKeyEvent>,
) {
    // Keep OutputStream alive; automatically recover when default audio output device changes or unplugs
    let mut stream_pair = OutputStream::try_default().ok();
    if let Some((_, ref handle)) = stream_pair {
        if let Ok(mut guard) = audio_handle_slot.lock() {
            *guard = Some(handle.clone());
        }
    }

    let mut timestamps: VecDeque<Instant> = VecDeque::with_capacity(128);
    let mut rng_state: u32 = 0x9E37_79B9;
    let mut last_fs_check = Instant::now() - Duration::from_secs(2);
    let mut last_stream_retry = Instant::now();
    let mut cached_fullscreen = false;
    let mut last_wpm_tick = Instant::now();
    let mut last_emitted_wpm: u16 = 0;

    let reopen_stream = |pair: &mut Option<(OutputStream, OutputStreamHandle)>| {
        *pair = None;
        *pair = OutputStream::try_default().ok();
        if let Ok(mut guard) = audio_handle_slot.lock() {
            *guard = pair.as_ref().map(|(_, h)| h.clone());
        }
    };

    loop {
        match rx.recv_timeout(Duration::from_millis(650)) {
            Ok(ev) => {
                let now = Instant::now();
                let cfg = match runtime.lock() {
                    Ok(g) => g.clone(),
                    Err(_) => break,
                };

                // Audio synthesis / playback
                let should_play = cfg.sound_enabled
                    && cfg.volume > 0
                    && (ev.is_down || cfg.sound_on_release);

                if should_play {
                    if last_fs_check.elapsed() >= Duration::from_millis(450) {
                        cached_fullscreen = display::is_foreground_fullscreen();
                        last_fs_check = now;
                    }
                    if !cached_fullscreen {
                        rng_state ^= rng_state << 13;
                        rng_state ^= rng_state >> 17;
                        rng_state ^= rng_state << 5;
                        let jitter = 0.96 + ((rng_state % 800) as f32 / 10_000.0);

                        if stream_pair.is_none() && last_stream_retry.elapsed() >= Duration::from_millis(800) {
                            last_stream_retry = now;
                            reopen_stream(&mut stream_pair);
                        }

                        let ok = if let Some((_, ref handle)) = stream_pair {
                            play_sample(handle, &banks, &cfg.profile, ev.is_down, ev.cat, cfg.volume, jitter)
                        } else {
                            false
                        };
                        if !ok && last_stream_retry.elapsed() >= Duration::from_millis(300) {
                            last_stream_retry = now;
                            reopen_stream(&mut stream_pair);
                            if let Some((_, ref handle)) = stream_pair {
                                let _ = play_sample(handle, &banks, &cfg.profile, ev.is_down, ev.cat, cfg.volume, jitter);
                            }
                        }
                    }
                }

                // Rolling 10-second WPM + pet event
                if ev.is_down {
                    timestamps.push_back(now);
                }
                while let Some(&front) = timestamps.front() {
                    if now.duration_since(front) > Duration::from_secs(10) {
                        timestamps.pop_front();
                    } else {
                        break;
                    }
                }

                let wpm = compute_rolling_wpm(&timestamps, now);
                last_emitted_wpm = wpm;
                last_wpm_tick = now;

                let mut best_wpm = cfg.best_wpm;
                let mut is_record = false;
                if wpm > best_wpm && timestamps.len() >= 10 {
                    best_wpm = wpm;
                    is_record = true;
                    if let Ok(mut g) = runtime.lock() {
                        g.best_wpm = best_wpm;
                    }
                    persist_best_wpm(&app, best_wpm);
                }

                if cfg.pet_enabled {
                    let _ = app.emit(
                        "key-activity",
                        &KeyActivityPayload {
                            kind: if ev.is_down {
                                "down".to_string()
                            } else {
                                "up".to_string()
                            },
                            wpm,
                            best_wpm,
                            is_record,
                        },
                    );
                }
            }
            Err(mpsc::RecvTimeoutError::Timeout) => {
                // Decay WPM to 0 when user stops typing for a moment
                let now = Instant::now();
                while let Some(&front) = timestamps.front() {
                    if now.duration_since(front) > Duration::from_secs(10) {
                        timestamps.pop_front();
                    } else {
                        break;
                    }
                }
                let wpm = compute_rolling_wpm(&timestamps, now);
                if wpm != last_emitted_wpm && last_wpm_tick.elapsed() >= Duration::from_millis(600) {
                    last_emitted_wpm = wpm;
                    last_wpm_tick = now;
                    let Ok(cfg) = runtime.lock().map(|g| g.clone()) else {
                        continue;
                    };
                    if cfg.pet_enabled {
                        let _ = app.emit(
                            "key-activity",
                            &KeyActivityPayload {
                                kind: "tick".to_string(),
                                wpm,
                                best_wpm: cfg.best_wpm,
                                is_record: false,
                            },
                        );
                    }
                }
            }
            Err(mpsc::RecvTimeoutError::Disconnected) => break,
        }
    }
}

fn compute_rolling_wpm(timestamps: &VecDeque<Instant>, now: Instant) -> u16 {
    let count = timestamps.len();
    if count < 3 {
        return 0;
    }
    if let Some(&last) = timestamps.back() {
        if now.duration_since(last) > Duration::from_millis(4500) {
            return 0;
        }
    }
    let oldest = timestamps.front().copied().unwrap_or(now);
    let span_secs = now.duration_since(oldest).as_secs_f64().clamp(2.5, 10.0);
    let raw = ((count as f64) / 5.0) * (60.0 / span_secs);
    (raw.round() as u16).min(260)
}

fn persist_best_wpm(app: &AppHandle, best_wpm: u16) {
    let app_clone = app.clone();
    thread::spawn(move || {
        let updated = {
            let state = app_clone.state::<Mutex<AppConfig>>();
            let Ok(mut guard) = state.lock() else {
                return;
            };
            if best_wpm <= guard.pet_best_wpm {
                return;
            }
            guard.pet_best_wpm = best_wpm;
            guard.clone()
        };
        if save_config(&app_clone, &updated).is_ok() {
            let _ = app_clone.emit("config-changed", &updated);
        }
    });
}

fn sync_pet_window(app: &AppHandle, cfg: &AppConfig) {
    let Some(win) = app.get_webview_window("keycap_pet") else {
        return;
    };
    if !cfg.pet_enabled {
        let _ = win.hide();
        return;
    }

    apply_pet_ex_style(&win);

    let (scr_w, scr_h) = unsafe {
        (
            GetSystemMetrics(SM_CXSCREEN).max(800),
            GetSystemMetrics(SM_CYSCREEN).max(600),
        )
    };
    let w = 96.0;
    let h = 112.0;
    let x = ((scr_w as f64) * (cfg.pet_x / 100.0))
        .round()
        .clamp(8.0, (scr_w as f64 - w - 8.0).max(8.0)) as i32;
    let y = ((scr_h as f64) * (cfg.pet_y / 100.0))
        .round()
        .clamp(8.0, (scr_h as f64 - h - 8.0).max(8.0)) as i32;

    let _ = win.set_position(PhysicalPosition::new(x, y));
    let _ = win.show();

    if let Ok(raw_hwnd) = win.hwnd() {
        unsafe {
            let _ = SetWindowPos(
                HWND(raw_hwnd.0),
                HWND_TOPMOST,
                x,
                y,
                0,
                0,
                SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW,
            );
        }
    }
}

fn apply_pet_ex_style(win: &WebviewWindow) {
    let Ok(raw_hwnd) = win.hwnd() else {
        return;
    };
    let hwnd = HWND(raw_hwnd.0);
    unsafe {
        let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        let target = ex
            | (WS_EX_TOPMOST.0 as isize)
            | (WS_EX_TOOLWINDOW.0 as isize)
            | (WS_EX_NOACTIVATE.0 as isize);
        if target != ex {
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, target);
        }
    }
}

#[tauri::command]
pub fn preview_key_sound(
    profile: String,
    volume: Option<u16>,
    keys_ctrl: tauri::State<'_, KeysController>,
) {
    keys_ctrl.play_preview(&profile, volume);
}

#[tauri::command]
pub fn update_keycap_pet_position(app: AppHandle, x_pct: f64, y_pct: f64) -> Result<(), String> {
    let updated = {
        let state = app.state::<Mutex<AppConfig>>();
        let mut guard = state.lock().map_err(|_| "Config lock error".to_string())?;
        guard.pet_x = x_pct.clamp(0.0, 96.0);
        guard.pet_y = y_pct.clamp(0.0, 94.0);
        guard.clone()
    };
    save_config(&app, &updated)?;
    let _ = app.emit("config-changed", &updated);
    Ok(())
}

// =====================================================================
// ZERO-LATENCY PCM KEY SOUND SYNTHESIZER & OPTIONAL `sound/` LOADER
// =====================================================================
struct SoundBank {
    down: HashMap<String, Vec<f32>>,
    up: HashMap<String, Vec<f32>>,
}

impl SoundBank {
    fn load_or_synthesize() -> Self {
        let mut down = HashMap::new();
        let mut up = HashMap::new();

        for prof in ["office", "retro", "thocky", "clicky"] {
            let down_wav = load_custom_wav(&format!("sound/{prof}.wav"))
                .unwrap_or_else(|| synthesize_key_pcm(prof, true));
            let up_wav = load_custom_wav(&format!("sound/{prof}_up.wav"))
                .unwrap_or_else(|| synthesize_key_pcm(prof, false));
            down.insert(prof.to_string(), down_wav);
            up.insert(prof.to_string(), up_wav);
        }

        Self { down, up }
    }
}

fn load_custom_wav(rel_path: &str) -> Option<Vec<f32>> {
    let path = Path::new(rel_path);
    if !path.exists() {
        return None;
    }
    let file = File::open(path).ok()?;
    let decoder = Decoder::new(BufReader::new(file)).ok()?;
    let channels = decoder.channels().max(1) as usize;
    let samples: Vec<f32> = decoder.convert_samples::<f32>().collect();
    if samples.is_empty() {
        return None;
    }
    if channels == 1 {
        return Some(samples);
    }
    let mono: Vec<f32> = samples
        .chunks_exact(channels)
        .map(|ch| ch.iter().sum::<f32>() / channels as f32)
        .collect();
    Some(mono)
}

fn play_sample(
    handle: &OutputStreamHandle,
    banks: &SoundBank,
    profile: &str,
    is_down: bool,
    cat: KeyCategory,
    volume_pct: u16,
    jitter: f32,
) -> bool {
    let table = if is_down { &banks.down } else { &banks.up };
    let Some(pcm) = table.get(profile).or_else(|| table.get("retro")) else {
        return true;
    };

    let cat_pitch = match cat {
        KeyCategory::Space => 0.84,
        KeyCategory::Enter => 0.89,
        KeyCategory::Backspace => 0.94,
        KeyCategory::Normal => 1.0,
    };
    let cat_gain = match cat {
        KeyCategory::Space => 1.15,
        KeyCategory::Enter => 1.08,
        KeyCategory::Backspace => 1.02,
        KeyCategory::Normal => 1.0,
    };

    let vol = (volume_pct.min(100) as f32 / 100.0).powf(1.35) * cat_gain;
    let src = SamplesBuffer::new(1, SAMPLE_RATE, pcm.clone())
        .speed(cat_pitch * jitter)
        .amplify(vol * 0.85);
    handle.play_raw(src.convert_samples()).is_ok()
}

/// Generates crisp, realistic key-down and key-up acoustic transients directly in memory.
fn synthesize_key_pcm(profile: &str, is_down: bool) -> Vec<f32> {
    let duration_ms: f32 = match (profile, is_down) {
        ("office", true) => 24.0,
        ("office", false) => 16.0,
        ("retro", true) => 38.0,
        ("retro", false) => 24.0,
        ("thocky", true) => 44.0,
        ("thocky", false) => 28.0,
        ("clicky", true) => 36.0,
        ("clicky", false) => 22.0,
        _ => 30.0,
    };
    let len = ((SAMPLE_RATE as f32) * (duration_ms / 1000.0)) as usize;
    let mut out = Vec::with_capacity(len);
    let mut seed: u32 = match (profile, is_down) {
        ("office", true) => 1117,
        ("office", false) => 1217,
        ("retro", true) => 2237,
        ("retro", false) => 2337,
        ("thocky", true) => 3347,
        ("thocky", false) => 3447,
        ("clicky", true) => 4457,
        _ => 4557,
    };
    let mut lp = 0.0f32;

    for i in 0..len {
        let t = i as f32 / SAMPLE_RATE as f32;
        seed ^= seed << 13;
        seed ^= seed >> 17;
        seed ^= seed << 5;
        let noise = ((seed & 0xFFFF) as f32 / 32768.0) - 1.0;

        let sample = match (profile, is_down) {
            ("office", true) => {
                // Soft damped scissor-switch tap
                let body = (2.0 * std::f32::consts::PI * (240.0 * (-t * 45.0).exp()) * t).sin()
                    * (-t * 140.0).exp();
                lp += (noise - lp) * 0.22;
                let tap = lp * (-t * 280.0).exp();
                body * 0.52 + tap * 0.28
            }
            ("office", false) => {
                lp += (noise - lp) * 0.18;
                lp * (-t * 320.0).exp() * 0.22
            }
            ("retro", true) => {
                // Vintage crisp typewriter / Model-M spring clack
                let body = (2.0 * std::f32::consts::PI * (340.0 + 180.0 * (-t * 90.0).exp()) * t).sin()
                    * (-t * 110.0).exp();
                let ring = (2.0 * std::f32::consts::PI * 1450.0 * t).sin() * (-t * 190.0).exp();
                let click = noise * (-t * 420.0).exp();
                body * 0.52 + ring * 0.28 + click * 0.34
            }
            ("retro", false) => {
                let ring = (2.0 * std::f32::consts::PI * 1220.0 * t).sin() * (-t * 240.0).exp();
                let rel = noise * (-t * 380.0).exp();
                ring * 0.18 + rel * 0.24
            }
            ("thocky", true) => {
                // Deep creamy lubed mechanical switch thock
                let sub = (2.0 * std::f32::consts::PI * (165.0 - 55.0 * (t * 28.0).min(1.0)) * t).sin()
                    * (-t * 82.0).exp();
                let punch = (2.0 * std::f32::consts::PI * 410.0 * t).sin() * (-t * 210.0).exp();
                lp += (noise - lp) * 0.12;
                sub * 0.72 + punch * 0.24 + lp * (-t * 240.0).exp() * 0.18
            }
            ("thocky", false) => {
                let sub = (2.0 * std::f32::consts::PI * 210.0 * t).sin() * (-t * 140.0).exp();
                lp += (noise - lp) * 0.14;
                sub * 0.34 + lp * (-t * 260.0).exp() * 0.14
            }
            ("clicky", true) => {
                // Bright sharp blue-switch click jacket + tactile snap
                let snap = (2.0 * std::f32::consts::PI * 3400.0 * t).sin() * (-t * 420.0).exp();
                let second_t = (t - 0.005).max(0.0);
                let second = if t > 0.005 {
                    (2.0 * std::f32::consts::PI * 2600.0 * second_t).sin()
                        * (-second_t * 380.0).exp()
                } else {
                    0.0
                };
                let body = (2.0 * std::f32::consts::PI * 310.0 * t).sin() * (-t * 150.0).exp();
                let transient = noise * (-t * 500.0).exp();
                snap * 0.48 + second * 0.32 + body * 0.32 + transient * 0.28
            }
            ("clicky", false) => {
                let rel_click = (2.0 * std::f32::consts::PI * 2900.0 * t).sin() * (-t * 360.0).exp();
                let body = (2.0 * std::f32::consts::PI * 460.0 * t).sin() * (-t * 240.0).exp();
                rel_click * 0.26 + body * 0.18
            }
            _ => 0.0,
        };

        out.push(sample.clamp(-0.98, 0.98));
    }
    out
}
