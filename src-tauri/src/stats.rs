use crate::media::MediaState;
use chrono::{Duration as ChronoDuration, Local};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, State};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct RecordEntry {
    pub title: String,
    pub artist: String,
    pub thumbnail_base64: Option<String>,
    #[serde(default)]
    pub cover_file: Option<String>,
    pub played_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct StatsStore {
    pub daily_seconds: HashMap<String, u64>,
    pub daily_plays: HashMap<String, u64>,
    pub artist_seconds: HashMap<String, u64>,
    #[serde(default)]
    pub artist_plays: HashMap<String, u64>,
    pub song_seconds: HashMap<String, u64>,
    #[serde(default)]
    pub song_plays: HashMap<String, u64>,
    pub recent_records: Vec<RecordEntry>,
}

#[derive(Debug, Clone, Serialize)]
pub struct DayBar {
    pub label: String,
    pub seconds: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct ListeningStatsView {
    pub total_seconds: u64,
    pub total_plays: u64,
    pub daily_bars: Vec<DayBar>,
    pub top_artist: String,
    pub top_artist_plays: u64,
    pub top_song: String,
    pub top_song_plays: u64,
    pub recent_records: Vec<RecordEntry>,
}

struct ActiveTrackSession {
    key: String,
    title: String,
    artist: String,
    thumbnail_base64: Option<String>,
    accum_secs: u64,
    counted_play: bool,
    last_tick_epoch: u64,
}

pub struct ListeningStatsController {
    app: AppHandle,
    store: Mutex<StatsStore>,
    session: Mutex<Option<ActiveTrackSession>>,
}

fn stats_path(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_config_dir()
        .ok()
        .map(|d| d.join("listening_stats.json"))
}

fn record_cache_dir(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("record_cache"))
}

fn now_epoch() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn simple_hash(s: &str) -> u64 {
    let mut h: u64 = 5381;
    for b in s.bytes() {
        h = h.wrapping_mul(33).wrapping_add(b as u64);
    }
    h
}

fn cache_cover_file(app: &AppHandle, key: &str, data_opt: &Option<String>) -> Option<String> {
    let data = data_opt.as_ref()?;
    let dir = record_cache_dir(app)?;
    let _ = fs::create_dir_all(&dir);
    let b64_part = data.split(',').nth(1).unwrap_or(data.as_str());
    use base64::Engine as _;
    let bytes = base64::engine::general_purpose::STANDARD.decode(b64_part.trim()).ok()?;
    let file_name = format!("{:x}.png", simple_hash(key));
    let full = dir.join(&file_name);
    let _ = fs::write(&full, bytes);
    Some(file_name)
}

fn prune_record_cache(app: &AppHandle, keep: &[RecordEntry]) {
    let Some(dir) = record_cache_dir(app) else {
        return;
    };
    let Ok(entries) = fs::read_dir(&dir) else {
        return;
    };
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if !keep.iter().any(|r| r.cover_file.as_deref() == Some(name.as_str())) {
            let _ = fs::remove_file(entry.path());
        }
    }
}

fn load_store(app: &AppHandle) -> StatsStore {
    let Some(path) = stats_path(app) else {
        return StatsStore::default();
    };
    fs::read_to_string(path)
        .ok()
        .and_then(|s| serde_json::from_str::<StatsStore>(&s).ok())
        .unwrap_or_default()
}

fn persist_store(app: &AppHandle, store: &StatsStore) {
    let Some(path) = stats_path(app) else {
        return;
    };
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(json) = serde_json::to_string(store) {
        let _ = fs::write(path, json);
    }
}

impl ListeningStatsController {
    pub fn new(app: AppHandle) -> Self {
        let store = load_store(&app);
        Self {
            app,
            store: Mutex::new(store),
            session: Mutex::new(None),
        }
    }

    pub fn tick_media(&self, media: &MediaState) {
        if !media.is_active || !media.is_playing || media.title.trim().is_empty() {
            if let Ok(mut s) = self.session.lock() {
                if let Some(ref mut active) = *s {
                    active.last_tick_epoch = 0;
                }
            }
            return;
        }

        let now = now_epoch();
        let key = format!("{}||{}", media.title.trim(), media.artist.trim());
        let mut should_commit_play = false;
        let mut add_secs = 0u64;
        let mut record_to_push: Option<RecordEntry> = None;

        if let Ok(mut s) = self.session.lock() {
            let same = s.as_ref().map(|a| a.key == key).unwrap_or(false);
            if !same {
                *s = Some(ActiveTrackSession {
                    key: key.clone(),
                    title: media.title.trim().to_string(),
                    artist: media.artist.trim().to_string(),
                    thumbnail_base64: media.thumbnail_base64.clone(),
                    accum_secs: 0,
                    counted_play: false,
                    last_tick_epoch: now,
                });
                return;
            }
            if let Some(ref mut active) = *s {
                if active.last_tick_epoch > 0 && now > active.last_tick_epoch {
                    let delta = (now - active.last_tick_epoch).min(10);
                    active.accum_secs += delta;
                    add_secs = delta;
                }
                active.last_tick_epoch = now;
                if active.thumbnail_base64.is_none() && media.thumbnail_base64.is_some() {
                    active.thumbnail_base64 = media.thumbnail_base64.clone();
                }
                if !active.counted_play && active.accum_secs >= 30 {
                    active.counted_play = true;
                    should_commit_play = true;
                    let cover_file = cache_cover_file(&self.app, &key, &active.thumbnail_base64);
                    record_to_push = Some(RecordEntry {
                        title: active.title.clone(),
                        artist: active.artist.clone(),
                        thumbnail_base64: active.thumbnail_base64.clone(),
                        cover_file,
                        played_at: now,
                    });
                }
            }
        }

        if add_secs > 0 || should_commit_play {
            let today = Local::now().format("%Y-%m-%d").to_string();
            let artist_name = if media.artist.trim().is_empty() {
                "Unknown Artist".to_string()
            } else {
                media.artist.trim().to_string()
            };
            let song_name = media.title.trim().to_string();

            if let Ok(mut st) = self.store.lock() {
                if add_secs > 0 {
                    *st.daily_seconds.entry(today.clone()).or_insert(0) += add_secs;
                    *st.artist_seconds.entry(artist_name.clone()).or_insert(0) += add_secs;
                    *st.song_seconds.entry(song_name.clone()).or_insert(0) += add_secs;
                }
                if should_commit_play {
                    *st.daily_plays.entry(today).or_insert(0) += 1;
                    *st.artist_plays.entry(artist_name).or_insert(0) += 1;
                    *st.song_plays.entry(song_name).or_insert(0) += 1;
                    if let Some(rec) = record_to_push {
                        st.recent_records
                            .retain(|r| !(r.title == rec.title && r.artist == rec.artist));
                        st.recent_records.insert(0, rec);
                        st.recent_records.truncate(12);
                        prune_record_cache(&self.app, &st.recent_records);
                    }
                    persist_store(&self.app, &st);
                }
            }

            if should_commit_play {
                let _ = self.app.emit("listening-stats-updated", ());
            }
        }
    }

    pub fn query(&self, period: &str) -> ListeningStatsView {
        let days = if period == "month" { 30 } else { 7 };
        let Ok(st) = self.store.lock() else {
            return ListeningStatsView {
                total_seconds: 0,
                total_plays: 0,
                daily_bars: Vec::new(),
                top_artist: "—".to_string(),
                top_artist_plays: 0,
                top_song: "—".to_string(),
                top_song_plays: 0,
                recent_records: Vec::new(),
            };
        };

        let today = Local::now().date_naive();
        let mut total_seconds = 0u64;
        let mut total_plays = 0u64;
        let mut daily_bars = Vec::new();

        for offset in (0..days).rev() {
            let d = today - ChronoDuration::days(offset);
            let key = d.format("%Y-%m-%d").to_string();
            let secs = *st.daily_seconds.get(&key).unwrap_or(&0);
            let plays = *st.daily_plays.get(&key).unwrap_or(&0);
            total_seconds += secs;
            total_plays += plays;
            if days == 7 {
                let lbl = d.format("%a").to_string().chars().next().unwrap_or('D').to_string();
                daily_bars.push(DayBar { label: lbl, seconds: secs });
            }
        }

        if days == 30 {
            for chunk_idx in 0..7 {
                let start = chunk_idx * 4;
                let end = if chunk_idx == 6 { 30 } else { start + 4 };
                let mut sum = 0u64;
                for offset in (30 - end)..(30 - start) {
                    let d = today - ChronoDuration::days(offset as i64);
                    let key = d.format("%Y-%m-%d").to_string();
                    sum += *st.daily_seconds.get(&key).unwrap_or(&0);
                }
                daily_bars.push(DayBar {
                    label: format!("W{}", chunk_idx + 1),
                    seconds: sum,
                });
            }
        }

        let top_artist = st
            .artist_seconds
            .iter()
            .max_by_key(|(_, s)| *s)
            .map(|(k, _)| k.clone())
            .unwrap_or_else(|| "—".to_string());
        let top_artist_plays = *st.artist_plays.get(&top_artist).unwrap_or(&0);

        let top_song = st
            .song_seconds
            .iter()
            .max_by_key(|(_, s)| *s)
            .map(|(k, _)| k.clone())
            .unwrap_or_else(|| "—".to_string());
        let top_song_plays = *st.song_plays.get(&top_song).unwrap_or(&0);

        ListeningStatsView {
            total_seconds,
            total_plays,
            daily_bars,
            top_artist,
            top_artist_plays,
            top_song,
            top_song_plays,
            recent_records: st.recent_records.clone(),
        }
    }
}

#[tauri::command]
pub fn get_listening_stats(
    period: Option<String>,
    stats: State<'_, ListeningStatsController>,
) -> ListeningStatsView {
    stats.query(period.as_deref().unwrap_or("week"))
}
