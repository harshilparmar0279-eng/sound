use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Mutex;
use std::time::Instant;
use tauri::{AppHandle, Manager};
use windows::core::PCWSTR;
use windows::Win32::System::Registry::{
    RegCloseKey, RegOpenKeyExW, RegQueryValueExW, RegSetValueExW, HKEY, HKEY_CURRENT_USER,
    KEY_READ, KEY_WRITE, REG_EXPAND_SZ,
};
use windows::Win32::UI::WindowsAndMessaging::{
    SystemParametersInfoW, SPIF_SENDCHANGE, SPI_SETCURSORS,
};

const CURSOR_REG_NAMES: &[&str] = &[
    "Arrow",
    "Help",
    "AppStarting",
    "Wait",
    "Crosshair",
    "IBeam",
    "NWPen",
    "No",
    "SizeNS",
    "SizeWE",
    "SizeNWSE",
    "SizeNESW",
    "SizeAll",
    "UpArrow",
    "Hand",
    "Pin",
    "Person",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportedCursorPack {
    pub id: String,
    pub name: String,
    pub files: HashMap<String, String>,
}

#[derive(Debug, Clone)]
pub struct CursorsSettings {
    pub style: String, // "default" | "vinyl" | "soft" | "classic" | "fluent" | "neon" | "accent" | pack_id
    pub color: String, // "light" | "dark"
    pub packs: Vec<ImportedCursorPack>,
}

impl Default for CursorsSettings {
    fn default() -> Self {
        Self {
            style: "default".to_string(),
            color: "dark".to_string(),
            packs: Vec::new(),
        }
    }
}

pub fn parse_cursors_settings(wc: &Value) -> CursorsSettings {
    let mut s = CursorsSettings::default();
    let Some(c) = wc.get("cursors").and_then(|v| v.as_object()) else {
        return s;
    };
    s.style = c.get("style").and_then(|v| v.as_str()).unwrap_or("default").to_string();
    s.color = c.get("color").and_then(|v| v.as_str()).unwrap_or("dark").to_string();
    if let Some(arr) = c.get("packs").and_then(|p| p.as_array()) {
        for item in arr {
            if let Ok(pack) = serde_json::from_value::<ImportedCursorPack>(item.clone()) {
                s.packs.push(pack);
            }
        }
    }
    s
}

fn backup_path(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("cursor_backup.json"))
}

fn cache_dir(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("cursor_cache"))
}

fn to_wide_null(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

fn read_cursor_reg_map() -> HashMap<String, String> {
    let mut out = HashMap::new();
    let key_w = to_wide_null(r"Control Panel\Cursors");
    unsafe {
        let mut hk = HKEY::default();
        if RegOpenKeyExW(HKEY_CURRENT_USER, PCWSTR(key_w.as_ptr()), 0, KEY_READ, &mut hk).is_err() {
            return out;
        }
        for name in CURSOR_REG_NAMES {
            let nw = to_wide_null(name);
            let mut buf = [0u16; 520];
            let mut sz = (buf.len() * 2) as u32;
            if RegQueryValueExW(
                hk,
                PCWSTR(nw.as_ptr()),
                None,
                None,
                Some(buf.as_mut_ptr() as *mut u8),
                Some(&mut sz),
            )
            .is_ok()
            {
                let u16_len = (sz as usize / 2).saturating_sub(1);
                let val = String::from_utf16_lossy(&buf[..u16_len]);
                out.insert((*name).to_string(), val);
            }
        }
        let _ = RegCloseKey(hk);
    }
    out
}

fn write_cursor_reg_map(map: &HashMap<String, String>) -> bool {
    let key_w = to_wide_null(r"Control Panel\Cursors");
    unsafe {
        let mut hk = HKEY::default();
        if RegOpenKeyExW(HKEY_CURRENT_USER, PCWSTR(key_w.as_ptr()), 0, KEY_WRITE, &mut hk).is_err() {
            return false;
        }
        for (name, val) in map {
            let nw = to_wide_null(name);
            let vw = to_wide_null(val);
            let bytes: &[u8] = std::slice::from_raw_parts(vw.as_ptr() as *const u8, vw.len() * 2);
            let _ = RegSetValueExW(hk, PCWSTR(nw.as_ptr()), 0, REG_EXPAND_SZ, Some(bytes));
        }
        let _ = RegCloseKey(hk);
        SystemParametersInfoW(SPI_SETCURSORS, 0, None, SPIF_SENDCHANGE).is_ok()
    }
}

/// Generate a crisp 32x32 32-bit RGBA `.cur` file on-device
fn build_procedural_cur(style: &str, color_mode: &str, role: &str) -> Vec<u8> {
    let w = 32usize;
    let h = 32usize;
    let (fill_rgba, stroke_rgba) = match (style, color_mode) {
        ("neon", _) => ([34u8, 211, 238, 255], [255, 255, 255, 255]),
        ("accent", _) => ([10u8, 132, 255, 255], [255, 255, 255, 255]),
        ("vinyl", "light") => ([245u8, 245, 247, 255], [17, 17, 20, 255]),
        ("vinyl", _) => ([24u8, 24, 28, 255], [244, 244, 245, 255]),
        (_, "light") => ([250u8, 250, 252, 255], [24, 24, 28, 255]),
        _ => ([24u8, 24, 28, 255], [250, 250, 252, 255]),
    };

    let mut pixels = vec![0u8; w * h * 4]; // BGRA bottom-up for DIB
    let is_spinner = role == "Wait" || role == "AppStarting";
    for y in 0..h {
        for x in 0..w {
            let mut px = [0u8; 4];
            if is_spinner && role == "Wait" {
                let dx = x as f32 - 15.5;
                let dy = y as f32 - 15.5;
                let r = (dx * dx + dy * dy).sqrt();
                if r >= 9.0 && r <= 13.0 {
                    px = [fill_rgba[2], fill_rgba[1], fill_rgba[0], 255];
                } else if style == "vinyl" && r >= 2.5 && r < 9.0 {
                    px = [24, 24, 28, 240];
                }
            } else {
                // Crisp angled pointer triangle
                let fx = x as f32;
                let fy = y as f32;
                if fy >= 1.0 && fy <= 22.0 && fx >= 1.0 && fx <= fy * 0.72 + 1.5 && (fy - fx * 1.1) <= 10.5 {
                    let on_edge = fx <= 2.3 || (fy - fx * 1.38).abs() < 1.3 || fy >= 20.8;
                    let c = if on_edge { stroke_rgba } else { fill_rgba };
                    px = [c[2], c[1], c[0], c[3]];
                }
            }
            // DIB is bottom-up
            let dst_y = h - 1 - y;
            let idx = (dst_y * w + x) * 4;
            pixels[idx..idx + 4].copy_from_slice(&px);
        }
    }

    let and_mask_len = (w / 8) * h; // 4 * 32 = 128 bytes
    let dib_header_size = 40u32;
    let image_size = dib_header_size as usize + pixels.len() + and_mask_len;

    let mut out = Vec::with_capacity(6 + 16 + image_size);
    // ICONDIR
    out.extend_from_slice(&0u16.to_le_bytes()); // reserved
    out.extend_from_slice(&2u16.to_le_bytes()); // type = 2 (.cur)
    out.extend_from_slice(&1u16.to_le_bytes()); // count = 1
    // ICONDIRENTRY
    out.push(w as u8);
    out.push(h as u8);
    out.push(0); // color count
    out.push(0); // reserved
    out.extend_from_slice(&(if is_spinner { 15u16 } else { 1u16 }).to_le_bytes()); // hotspot x
    out.extend_from_slice(&(if is_spinner { 15u16 } else { 1u16 }).to_le_bytes()); // hotspot y
    out.extend_from_slice(&(image_size as u32).to_le_bytes());
    out.extend_from_slice(&22u32.to_le_bytes()); // offset
    // BITMAPINFOHEADER
    out.extend_from_slice(&40u32.to_le_bytes());
    out.extend_from_slice(&(w as i32).to_le_bytes());
    out.extend_from_slice(&((h * 2) as i32).to_le_bytes()); // XOR + AND
    out.extend_from_slice(&1u16.to_le_bytes()); // planes
    out.extend_from_slice(&32u16.to_le_bytes()); // bpp
    out.extend_from_slice(&0u32.to_le_bytes()); // BI_RGB
    out.extend_from_slice(&((pixels.len() + and_mask_len) as u32).to_le_bytes());
    out.extend_from_slice(&[0u8; 16]);
    out.extend_from_slice(&pixels);
    out.resize(out.len() + and_mask_len, 0);
    out
}

pub struct CursorsController {
    app: AppHandle,
    fail_times: Mutex<Vec<Instant>>,
    fuse_tripped: Mutex<bool>,
}

impl CursorsController {
    pub fn start(app: AppHandle) -> Self {
        Self {
            app,
            fail_times: Mutex::new(Vec::new()),
            fuse_tripped: Mutex::new(false),
        }
    }

    pub fn apply(&self, s: &CursorsSettings) {
        if s.style == "default" {
            self.restore();
            return;
        }
        if self.fuse_tripped.lock().map(|f| *f).unwrap_or(false) {
            return;
        }

        // Snapshot original cursors before first modification
        if let Some(bp) = backup_path(&self.app) {
            if !bp.exists() {
                let snap = read_cursor_reg_map();
                if let Some(parent) = bp.parent() {
                    let _ = fs::create_dir_all(parent);
                }
                if let Ok(json) = serde_json::to_string_pretty(&snap) {
                    let _ = fs::write(bp, json);
                }
            }
        }

        let mut target_map = HashMap::new();
        if let Some(pack) = s.packs.iter().find(|p| p.id == s.style) {
            target_map = pack.files.clone();
        } else if let Some(cdir) = cache_dir(&self.app) {
            let set_dir = cdir.join(format!("{}_{}", s.style, s.color));
            let _ = fs::create_dir_all(&set_dir);
            for role in CURSOR_REG_NAMES {
                let cur_path = set_dir.join(format!("{role}.cur"));
                if !cur_path.exists() {
                    let bytes = build_procedural_cur(&s.style, &s.color, role);
                    let _ = fs::write(&cur_path, bytes);
                }
                target_map.insert((*role).to_string(), cur_path.to_string_lossy().to_string());
            }
        }

        if !write_cursor_reg_map(&target_map) {
            if let Ok(mut times) = self.fail_times.lock() {
                let now = Instant::now();
                times.retain(|t| now.duration_since(*t).as_secs() < 600);
                times.push(now);
                if times.len() >= 3 {
                    if let Ok(mut f) = self.fuse_tripped.lock() {
                        *f = true;
                    }
                    self.restore();
                }
            }
        }
    }

    pub fn restore(&self) {
        let Some(bp) = backup_path(&self.app) else {
            return;
        };
        if let Ok(raw) = fs::read_to_string(&bp) {
            if let Ok(snap) = serde_json::from_str::<HashMap<String, String>>(&raw) {
                write_cursor_reg_map(&snap);
            }
            let _ = fs::remove_file(bp);
        }
    }
}

#[tauri::command]
pub fn open_mouse_pointer_settings() {
    let _ = Command::new("cmd")
        .args(["/C", "start", "ms-settings:easeofaccess-mousepointer"])
        .spawn();
}

#[tauri::command]
pub async fn import_cursor_pack(app: AppHandle) -> Result<Option<ImportedCursorPack>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let picked = rfd::FileDialog::new()
            .add_filter("Cursor Packs", &["inf", "zip", "cur", "ani"])
            .pick_file();
        let Some(src_path) = picked else {
            return Ok(None);
        };
        let pack_name = src_path
            .file_stem()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "Custom Pack".to_string());
        let id = format!("pack_{}", chrono::Utc::now().timestamp_millis());
        let Some(cdir) = cache_dir(&app) else {
            return Err("Unable to resolve cursor cache dir".to_string());
        };
        let dest_dir = cdir.join(&id);
        fs::create_dir_all(&dest_dir).map_err(|e| e.to_string())?;

        let ext = src_path
            .extension()
            .map(|e| e.to_string_lossy().to_lowercase())
            .unwrap_or_default();

        let mut files = HashMap::new();
        if ext == "zip" {
            let file = fs::File::open(&src_path).map_err(|e| e.to_string())?;
            let mut archive = zip::ZipArchive::new(file).map_err(|e| e.to_string())?;
            for i in 0..archive.len() {
                let mut entry = archive.by_index(i).map_err(|e| e.to_string())?;
                if entry.is_dir() {
                    continue;
                }
                let Some(fname) = Path::new(entry.name()).file_name().map(|n| n.to_string_lossy().to_string()) else {
                    continue;
                };
                let lower = fname.to_lowercase();
                if lower.ends_with(".cur") || lower.ends_with(".ani") {
                    let out_p = dest_dir.join(&fname);
                    let mut buf = Vec::new();
                    if entry.read_to_end(&mut buf).is_ok() {
                        let _ = fs::write(&out_p, buf);
                        if lower.contains("normal") || lower.contains("arrow") {
                            files.insert("Arrow".to_string(), out_p.to_string_lossy().to_string());
                        } else if lower.contains("busy") || lower.contains("wait") {
                            files.insert("Wait".to_string(), out_p.to_string_lossy().to_string());
                        } else if lower.contains("link") || lower.contains("hand") {
                            files.insert("Hand".to_string(), out_p.to_string_lossy().to_string());
                        }
                    }
                }
            }
        } else if ext == "cur" || ext == "ani" {
            let fname = src_path.file_name().unwrap().to_string_lossy().to_string();
            let out_p = dest_dir.join(&fname);
            fs::copy(&src_path, &out_p).map_err(|e| e.to_string())?;
            files.insert("Arrow".to_string(), out_p.to_string_lossy().to_string());
        } else if ext == "inf" {
            // Safe read-only parse: copy sibling .cur/.ani files without executing .inf
            if let Some(parent) = src_path.parent() {
                if let Ok(rd) = fs::read_dir(parent) {
                    for ent in rd.flatten() {
                        let p = ent.path();
                        let e_low = p.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
                        if e_low == "cur" || e_low == "ani" {
                            let fname = p.file_name().unwrap().to_string_lossy().to_string();
                            let out_p = dest_dir.join(&fname);
                            let _ = fs::copy(&p, &out_p);
                            let low = fname.to_lowercase();
                            if low.contains("normal") || low.contains("arrow") {
                                files.insert("Arrow".to_string(), out_p.to_string_lossy().to_string());
                            } else if low.contains("busy") || low.contains("wait") {
                                files.insert("Wait".to_string(), out_p.to_string_lossy().to_string());
                            } else if low.contains("link") || low.contains("hand") {
                                files.insert("Hand".to_string(), out_p.to_string_lossy().to_string());
                            }
                        }
                    }
                }
            }
        }

        Ok(Some(ImportedCursorPack {
            id,
            name: pack_name,
            files,
        }))
    })
    .await
    .map_err(|e| e.to_string())?
}
