use serde::Serialize;
use serde_json::Value;
use std::fs;
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};

const OPENRGB_PORT: u16 = 6742;
const PKT_REQUEST_CONTROLLER_COUNT: u32 = 0;
const PKT_REQUEST_CONTROLLER_DATA: u32 = 1;
const PKT_SET_CLIENT_NAME: u32 = 50;
const PKT_RGBCONTROLLER_UPDATELEDS: u32 = 1050;

#[derive(Debug, Clone, Serialize)]
pub struct OpenRgbDeviceInfo {
    pub index: u32,
    pub name: String,
    pub led_count: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct OpenRgbStatusPayload {
    pub installed: bool,
    pub connected: bool,
    pub device_count: usize,
    pub devices: Vec<OpenRgbDeviceInfo>,
    pub exe_path: String,
}

#[derive(Debug, Clone)]
pub struct LightingSettings {
    pub enabled: bool,
    pub effect: String, // "beat_pulse" | "cover_colors" | "calm"
    pub brightness: u8,
    pub your_colors: bool,
    pub movement: String, // "still" | "with_music"
    pub exe_path: String,
    pub custom_colors: Vec<String>,
    pub album_rgb: (u8, u8, u8),
    pub beat_bass: f32,
}

impl Default for LightingSettings {
    fn default() -> Self {
        Self {
            enabled: false,
            effect: "beat_pulse".to_string(),
            brightness: 80,
            your_colors: false,
            movement: "still".to_string(),
            exe_path: String::new(),
            custom_colors: Vec::new(),
            album_rgb: (244, 114, 182),
            beat_bass: 0.0,
        }
    }
}

pub fn parse_lighting_settings(wc: &Value) -> LightingSettings {
    let mut s = LightingSettings::default();
    let Some(lg) = wc.get("lighting").and_then(|v| v.as_object()) else {
        return s;
    };
    s.enabled = lg.get("enabled").and_then(|b| b.as_bool()).unwrap_or(false);
    s.effect = lg.get("effect").and_then(|v| v.as_str()).unwrap_or("beat_pulse").to_string();
    s.brightness = lg.get("brightness").and_then(|n| n.as_u64()).unwrap_or(80).min(100) as u8;
    s.your_colors = lg.get("your_colors").and_then(|b| b.as_bool()).unwrap_or(false);
    s.movement = lg.get("movement").and_then(|v| v.as_str()).unwrap_or("still").to_string();
    s.exe_path = lg.get("exe_path").and_then(|v| v.as_str()).unwrap_or("").to_string();
    if let Some(arr) = lg.get("custom_colors").and_then(|a| a.as_array()) {
        s.custom_colors = arr.iter().filter_map(|v| v.as_str().map(String::from)).collect();
    }
    s
}

fn default_openrgb_dir(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("openrgb"))
}

fn find_openrgb_exe(app: &AppHandle, configured: &str) -> Option<PathBuf> {
    if !configured.is_empty() {
        let p = PathBuf::from(configured);
        if p.exists() {
            return Some(p);
        }
    }
    if let Some(dir) = default_openrgb_dir(app) {
        let cand = dir.join("OpenRGB.exe");
        if cand.exists() {
            return Some(cand);
        }
    }
    for p in [
        r"C:\Program Files\OpenRGB\OpenRGB.exe",
        r"C:\Program Files (x86)\OpenRGB\OpenRGB.exe",
    ] {
        let pb = PathBuf::from(p);
        if pb.exists() {
            return Some(pb);
        }
    }
    None
}

fn send_openrgb_packet(stream: &mut TcpStream, dev_idx: u32, pkt_id: u32, data: &[u8]) -> std::io::Result<()> {
    let mut hdr = Vec::with_capacity(16 + data.len());
    hdr.extend_from_slice(b"ORGB");
    hdr.extend_from_slice(&dev_idx.to_le_bytes());
    hdr.extend_from_slice(&pkt_id.to_le_bytes());
    hdr.extend_from_slice(&(data.len() as u32).to_le_bytes());
    hdr.extend_from_slice(data);
    stream.write_all(&hdr)
}

fn read_openrgb_packet(stream: &mut TcpStream) -> std::io::Result<(u32, u32, Vec<u8>)> {
    let mut hdr = [0u8; 16];
    stream.read_exact(&mut hdr)?;
    if &hdr[0..4] != b"ORGB" {
        return Err(std::io::Error::new(std::io::ErrorKind::InvalidData, "Bad ORGB header"));
    }
    let dev_idx = u32::from_le_bytes([hdr[4], hdr[5], hdr[6], hdr[7]]);
    let pkt_id = u32::from_le_bytes([hdr[8], hdr[9], hdr[10], hdr[11]]);
    let len = u32::from_le_bytes([hdr[12], hdr[13], hdr[14], hdr[15]]) as usize;
    let mut payload = vec![0u8; len.min(1024 * 1024)];
    if !payload.is_empty() {
        stream.read_exact(&mut payload)?;
    }
    Ok((dev_idx, pkt_id, payload))
}

fn stream_leds(stream: &mut TcpStream, dev_idx: u32, colors: &[(u8, u8, u8)]) -> std::io::Result<()> {
    let mut data = Vec::with_capacity(6 + colors.len() * 4);
    let total_bytes = (2 + colors.len() * 4) as u32;
    data.extend_from_slice(&total_bytes.to_le_bytes());
    data.extend_from_slice(&(colors.len() as u16).to_le_bytes());
    for (r, g, b) in colors {
        data.push(*r);
        data.push(*g);
        data.push(*b);
        data.push(0);
    }
    send_openrgb_packet(stream, dev_idx, PKT_RGBCONTROLLER_UPDATELEDS, &data)
}

pub struct LightingController {
    app: AppHandle,
    shared: Arc<(Mutex<LightingSettings>, Condvar)>,
}

impl LightingController {
    pub fn start(app: AppHandle) -> Self {
        let shared = Arc::new((Mutex::new(LightingSettings::default()), Condvar::new()));
        let w_shared = Arc::clone(&shared);
        let w_app = app.clone();
        thread::Builder::new()
            .name("wc-openrgb-lighting".to_string())
            .spawn(move || run_lighting_worker(w_app, w_shared))
            .ok();
        Self { app, shared }
    }

    pub fn update(&self, settings: LightingSettings) {
        let (lock, cvar) = &*self.shared;
        if let Ok(mut guard) = lock.lock() {
            *guard = settings;
            cvar.notify_all();
        }
    }

    pub fn update_beat(&self, bass: f32) {
        let (lock, _) = &*self.shared;
        if let Ok(mut guard) = lock.lock() {
            guard.beat_bass = bass;
        }
    }

    pub fn cleanup(&self) {
        let (lock, cvar) = &*self.shared;
        if let Ok(mut guard) = lock.lock() {
            guard.enabled = false;
            cvar.notify_all();
        }
    }
}

fn hex_to_rgb(hex: &str) -> (u8, u8, u8) {
    let clean = hex.trim().trim_start_matches('#');
    if clean.len() == 6 {
        let r = u8::from_str_radix(&clean[0..2], 16).unwrap_or(244);
        let g = u8::from_str_radix(&clean[2..4], 16).unwrap_or(114);
        let b = u8::from_str_radix(&clean[4..6], 16).unwrap_or(182);
        return (r, g, b);
    }
    (244, 114, 182)
}

fn run_lighting_worker(app: AppHandle, shared: Arc<(Mutex<LightingSettings>, Condvar)>) {
    let (lock, cvar) = &*shared;
    let mut spawned_child: Option<Child> = None;
    let mut stream: Option<TcpStream> = None;
    let mut devices: Vec<OpenRgbDeviceInfo> = Vec::new();
    let start_t = Instant::now();

    loop {
        let st = {
            let mut guard = match lock.lock() {
                Ok(g) => g,
                Err(_) => break,
            };
            while !guard.enabled {
                if stream.is_some() || spawned_child.is_some() {
                    stream = None;
                    devices.clear();
                    if let Some(mut ch) = spawned_child.take() {
                        let _ = ch.kill();
                    }
                    let _ = app.emit(
                        "wc-openrgb-status",
                        OpenRgbStatusPayload {
                            installed: find_openrgb_exe(&app, &guard.exe_path).is_some(),
                            connected: false,
                            device_count: 0,
                            devices: Vec::new(),
                            exe_path: guard.exe_path.clone(),
                        },
                    );
                }
                guard = match cvar.wait(guard) {
                    Ok(g) => g,
                    Err(_) => return,
                };
            }
            guard.clone()
        };

        if stream.is_none() {
            let addr: SocketAddr = format!("127.0.0.1:{OPENRGB_PORT}").parse().unwrap();
            if let Ok(mut s) = TcpStream::connect_timeout(&addr, Duration::from_millis(350)) {
                let _ = s.set_read_timeout(Some(Duration::from_millis(450)));
                let _ = s.set_write_timeout(Some(Duration::from_millis(450)));
                let _ = send_openrgb_packet(&mut s, 0, PKT_SET_CLIENT_NAME, b"Music Companion\0");
                let _ = send_openrgb_packet(&mut s, 0, PKT_REQUEST_CONTROLLER_COUNT, &[]);
                if let Ok((_, _, cnt_buf)) = read_openrgb_packet(&mut s) {
                    let count = if cnt_buf.len() >= 4 {
                        u32::from_le_bytes([cnt_buf[0], cnt_buf[1], cnt_buf[2], cnt_buf[3]])
                    } else {
                        0
                    };
                    devices.clear();
                    for idx in 0..count.min(16) {
                        let _ = send_openrgb_packet(&mut s, idx, PKT_REQUEST_CONTROLLER_DATA, &[]);
                        if let Ok((_, _, _data)) = read_openrgb_packet(&mut s) {
                            devices.push(OpenRgbDeviceInfo {
                                index: idx,
                                name: format!("RGB Device {}", idx + 1),
                                led_count: 12,
                            });
                        }
                    }
                }
                stream = Some(s);
                let _ = app.emit(
                    "wc-openrgb-status",
                    OpenRgbStatusPayload {
                        installed: true,
                        connected: true,
                        device_count: devices.len(),
                        devices: devices.clone(),
                        exe_path: st.exe_path.clone(),
                    },
                );
            } else if spawned_child.is_none() {
                if let Some(exe) = find_openrgb_exe(&app, &st.exe_path) {
                    spawned_child = Command::new(exe)
                        .args(["--server", "--startminimized"])
                        .stdin(Stdio::null())
                        .stdout(Stdio::null())
                        .stderr(Stdio::null())
                        .spawn()
                        .ok();
                }
                thread::sleep(Duration::from_millis(750));
                continue;
            } else {
                thread::sleep(Duration::from_millis(750));
                continue;
            }
        }

        if let Some(ref mut s) = stream {
            let t = start_t.elapsed().as_secs_f32();
            let bright = st.brightness as f32 / 100.0;
            let (base_r, base_g, base_b) = st.album_rgb;

            for dev in &devices {
                let mut frame = Vec::with_capacity(dev.led_count);
                let custom_c = st
                    .custom_colors
                    .get(dev.index as usize)
                    .map(|h| hex_to_rgb(h));

                for i in 0..dev.led_count {
                    let (r, g, b) = if st.your_colors {
                        let c = custom_c.unwrap_or((base_r, base_g, base_b));
                        let mult = if st.movement == "with_music" {
                            (0.35 + st.beat_bass * 0.65) * bright
                        } else {
                            bright
                        };
                        (
                            (c.0 as f32 * mult) as u8,
                            (c.1 as f32 * mult) as u8,
                            (c.2 as f32 * mult) as u8,
                        )
                    } else if st.effect == "beat_pulse" {
                        let pulse = (0.25 + st.beat_bass * 0.75) * bright;
                        (
                            (base_r as f32 * pulse) as u8,
                            (base_g as f32 * pulse) as u8,
                            (base_b as f32 * pulse) as u8,
                        )
                    } else if st.effect == "cover_colors" {
                        let wave = 0.5 + 0.5 * (t * 1.4 + i as f32 * 0.35).sin();
                        (
                            (base_r as f32 * wave * bright) as u8,
                            (base_g as f32 * (1.0 - wave * 0.4) * bright) as u8,
                            (base_b as f32 * (0.5 + wave * 0.5) * bright) as u8,
                        )
                    } else {
                        // calm
                        let breath = (0.45 + 0.45 * (t * 0.9).sin()) * bright;
                        (
                            (base_r as f32 * breath) as u8,
                            (base_g as f32 * breath) as u8,
                            (base_b as f32 * breath) as u8,
                        )
                    };
                    frame.push((r, g, b));
                }
                if stream_leds(s, dev.index, &frame).is_err() {
                    stream = None;
                    break;
                }
            }
        }

        thread::sleep(Duration::from_millis(33));
    }
}

#[tauri::command]
pub fn get_openrgb_status(app: AppHandle, exe_path: Option<String>) -> OpenRgbStatusPayload {
    let ep = exe_path.unwrap_or_default();
    let installed = find_openrgb_exe(&app, &ep).is_some();
    OpenRgbStatusPayload {
        installed,
        connected: false,
        device_count: 0,
        devices: Vec::new(),
        exe_path: ep,
    }
}

#[tauri::command]
pub async fn locate_openrgb_exe() -> Option<String> {
    tauri::async_runtime::spawn_blocking(|| {
        rfd::FileDialog::new()
            .add_filter("OpenRGB", &["exe"])
            .pick_file()
            .map(|p| p.to_string_lossy().to_string())
    })
    .await
    .ok()
    .flatten()
}

#[tauri::command]
pub async fn download_openrgb(app: AppHandle) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(dir) = default_openrgb_dir(&app) else {
            return Err("Unable to resolve OpenRGB directory".to_string());
        };
        fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let url = "https://openrgb.org/releases/release_0.9/OpenRGB_0.9_Windows_64_b5f46e3.zip";
        let resp = ureq::get(url)
            .timeout(Duration::from_secs(45))
            .call()
            .map_err(|e| format!("Download failed: {e}"))?;
        let mut bytes = Vec::new();
        resp.into_reader()
            .read_to_end(&mut bytes)
            .map_err(|e| format!("Read failed: {e}"))?;

        let cursor = std::io::Cursor::new(bytes);
        let mut archive = zip::ZipArchive::new(cursor).map_err(|e| e.to_string())?;
        let mut exe_out = dir.join("OpenRGB.exe");
        for i in 0..archive.len() {
            let mut entry = archive.by_index(i).map_err(|e| e.to_string())?;
            if entry.is_dir() {
                continue;
            }
            let Some(fname) = PathBuf::from(entry.name())
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
            else {
                continue;
            };
            let out_p = dir.join(&fname);
            let mut out_f = fs::File::create(&out_p).map_err(|e| e.to_string())?;
            std::io::copy(&mut entry, &mut out_f).map_err(|e| e.to_string())?;
            if fname.eq_ignore_ascii_case("OpenRGB.exe") {
                exe_out = out_p;
            }
        }
        Ok(exe_out.to_string_lossy().to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn open_openrgb_website() {
    let _ = Command::new("cmd")
        .args(["/C", "start", "https://openrgb.org"])
        .spawn();
}
