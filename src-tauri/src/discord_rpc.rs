use crate::media::MediaState;
use std::fs::{File, OpenOptions};
use std::io::{Read, Write};
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const DISCORD_CLIENT_ID: &str = "1318234567890123456";

#[derive(Debug, Clone, PartialEq, Eq)]
struct RpcSnapshot {
    enabled: bool,
    is_active: bool,
    is_playing: bool,
    title: String,
    artist: String,
    position_ms: u64,
}

impl Default for RpcSnapshot {
    fn default() -> Self {
        Self {
            enabled: false,
            is_active: false,
            is_playing: false,
            title: String::new(),
            artist: String::new(),
            position_ms: 0,
        }
    }
}

pub struct DiscordRpcController {
    shared: Arc<(Mutex<RpcSnapshot>, Condvar)>,
}

impl DiscordRpcController {
    pub fn set_enabled(&self, enabled: bool) {
        let (lock, cvar) = &*self.shared;
        if let Ok(mut guard) = lock.lock() {
            if guard.enabled != enabled {
                guard.enabled = enabled;
                cvar.notify_all();
            }
        }
    }

    pub fn update_media(&self, state: &MediaState) {
        let (lock, cvar) = &*self.shared;
        if let Ok(mut guard) = lock.lock() {
            let next_active = state.is_active;
            let next_playing = state.is_playing;
            if guard.is_active != next_active
                || guard.is_playing != next_playing
                || guard.title != state.title
                || guard.artist != state.artist
            {
                guard.is_active = next_active;
                guard.is_playing = next_playing;
                guard.title = state.title.clone();
                guard.artist = state.artist.clone();
                guard.position_ms = state.position_ms;
                cvar.notify_all();
            } else {
                guard.position_ms = state.position_ms;
            }
        }
    }

    pub fn clear_on_exit(&self) {
        let (lock, cvar) = &*self.shared;
        if let Ok(mut guard) = lock.lock() {
            guard.enabled = false;
            guard.is_playing = false;
            cvar.notify_all();
        }
    }
}

pub fn start_discord_rpc_worker(initial_enabled: bool, initial_media: &MediaState) -> DiscordRpcController {
    let shared = Arc::new((
        Mutex::new(RpcSnapshot {
            enabled: initial_enabled,
            is_active: initial_media.is_active,
            is_playing: initial_media.is_playing,
            title: initial_media.title.clone(),
            artist: initial_media.artist.clone(),
            position_ms: initial_media.position_ms,
        }),
        Condvar::new(),
    ));

    let worker_shared = Arc::clone(&shared);
    thread::Builder::new()
        .name("discord-rpc".to_string())
        .spawn(move || run_discord_rpc_worker(worker_shared))
        .expect("Failed to spawn Discord RPC thread");

    DiscordRpcController { shared }
}

fn run_discord_rpc_worker(shared: Arc<(Mutex<RpcSnapshot>, Condvar)>) {
    let (lock, cvar) = &*shared;
    let mut pipe: Option<File> = None;
    let mut last_sent_key: Option<(bool, String, String)> = None;
    let mut nonce: u64 = 1;

    loop {
        let snap = {
            let mut guard = match lock.lock() {
                Ok(g) => g,
                Err(_) => return,
            };
            while !guard.enabled {
                if let Some(mut f) = pipe.take() {
                    let _ = send_clear_activity(&mut f, &mut nonce);
                }
                last_sent_key = None;
                guard = match cvar.wait(guard) {
                    Ok(g) => g,
                    Err(_) => return,
                };
            }
            guard.clone()
        };

        if pipe.is_none() {
            pipe = try_connect_discord_ipc();
            last_sent_key = None;
            if pipe.is_none() {
                let guard = match lock.lock() {
                    Ok(g) => g,
                    Err(_) => return,
                };
                if guard.enabled {
                    let _ = cvar.wait_timeout(guard, Duration::from_secs(10));
                }
                continue;
            }
        }

        let desired_key = if snap.is_active && snap.is_playing && !snap.title.trim().is_empty() {
            (true, snap.title.clone(), snap.artist.clone())
        } else {
            (false, String::new(), String::new())
        };

        if last_sent_key.as_ref() != Some(&desired_key) {
            if let Some(f) = pipe.as_mut() {
                let res = if desired_key.0 {
                    send_set_activity(
                        f,
                        &mut nonce,
                        &snap.title,
                        &snap.artist,
                        snap.position_ms,
                    )
                } else {
                    send_clear_activity(f, &mut nonce)
                };

                if res.is_ok() {
                    last_sent_key = Some(desired_key);
                } else {
                    pipe = None;
                    last_sent_key = None;
                }
            }
        }

        let guard = match lock.lock() {
            Ok(g) => g,
            Err(_) => return,
        };
        if guard.enabled {
            drop(cvar.wait(guard));
        }
    }
}

fn try_connect_discord_ipc() -> Option<File> {
    for idx in 0..10 {
        let pipe_path = format!(r"\\.\pipe\discord-ipc-{}", idx);
        let Ok(mut file) = OpenOptions::new().read(true).write(true).open(&pipe_path) else {
            continue;
        };

        let handshake = serde_json::json!({
            "v": 1,
            "client_id": DISCORD_CLIENT_ID
        });
        if write_ipc_frame(&mut file, 0, &handshake.to_string()).is_ok()
            && read_ipc_frame_nonblocking_ish(&mut file).is_ok()
        {
            return Some(file);
        }
    }
    None
}

fn send_set_activity(
    file: &mut File,
    nonce: &mut u64,
    title: &str,
    artist: &str,
    position_ms: u64,
) -> std::io::Result<()> {
    *nonce += 1;
    let now_secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let start_ts = now_secs.saturating_sub(position_ms / 1000);
    let state_line = if artist.trim().is_empty() {
        "Listening to music"
    } else {
        artist.trim()
    };

    let payload = serde_json::json!({
        "cmd": "SET_ACTIVITY",
        "args": {
            "pid": std::process::id(),
            "activity": {
                "type": 2,
                "details": truncate_discord(title.trim(), 120),
                "state": truncate_discord(state_line, 120),
                "timestamps": {
                    "start": start_ts
                }
            }
        },
        "nonce": nonce.to_string()
    });
    write_ipc_frame(file, 1, &payload.to_string())
}

fn send_clear_activity(file: &mut File, nonce: &mut u64) -> std::io::Result<()> {
    *nonce += 1;
    let payload = serde_json::json!({
        "cmd": "SET_ACTIVITY",
        "args": {
            "pid": std::process::id(),
            "activity": null
        },
        "nonce": nonce.to_string()
    });
    write_ipc_frame(file, 1, &payload.to_string())
}

fn write_ipc_frame(file: &mut File, opcode: u32, json: &str) -> std::io::Result<()> {
    let body = json.as_bytes();
    let mut frame = Vec::with_capacity(8 + body.len());
    frame.extend_from_slice(&opcode.to_le_bytes());
    frame.extend_from_slice(&(body.len() as u32).to_le_bytes());
    frame.extend_from_slice(body);
    file.write_all(&frame)?;
    file.flush()
}

fn read_ipc_frame_nonblocking_ish(file: &mut File) -> std::io::Result<()> {
    let mut hdr = [0u8; 8];
    file.read_exact(&mut hdr)?;
    let len = u32::from_le_bytes([hdr[4], hdr[5], hdr[6], hdr[7]]) as usize;
    if len > 0 && len <= 65536 {
        let mut buf = vec![0u8; len];
        file.read_exact(&mut buf)?;
    }
    Ok(())
}

fn truncate_discord(s: &str, max_chars: usize) -> String {
    if s.chars().count() <= max_chars {
        s.to_string()
    } else {
        let prefix: String = s.chars().take(max_chars.saturating_sub(1)).collect();
        format!("{prefix}…")
    }
}
