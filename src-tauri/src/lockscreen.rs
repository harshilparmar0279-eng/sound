use crate::config::AppConfig;
use base64::Engine;
use serde::Serialize;
use std::fs;
use std::path::Path;
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};
use windows::Win32::System::SystemInformation::GetTickCount;
use windows::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
use windows::Win32::UI::WindowsAndMessaging::{SystemParametersInfoW, SPI_GETDESKWALLPAPER, SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS};

const MAX_WALLPAPER_BYTES: u64 = 16 * 1024 * 1024;

#[derive(Debug, Clone, Serialize)]
pub struct PickedPicture {
    pub path: String,
    pub name: String,
    pub is_video: bool,
    pub data_url: Option<String>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
struct IdleFlags {
    enabled: bool,
    idle_minutes: u16,
}

pub struct LockScreenController {
    app: AppHandle,
    idle_flags: Arc<(Mutex<IdleFlags>, Condvar)>,
    registered_shortcut: Mutex<Option<Shortcut>>,
}

impl LockScreenController {
    pub fn sync_from_config(&self, cfg: &AppConfig) {
        self.update_shortcut(cfg.lock_screen, &cfg.ls_shortcut);

        let (lock, cvar) = &*self.idle_flags;
        if let Ok(mut guard) = lock.lock() {
            let next = IdleFlags {
                enabled: cfg.lock_screen,
                idle_minutes: cfg.ls_idle_minutes,
            };
            if *guard != next {
                *guard = next;
                cvar.notify_all();
            }
        }
    }

    fn update_shortcut(&self, enabled: bool, shortcut_str: &str) {
        let Ok(mut reg_guard) = self.registered_shortcut.lock() else {
            return;
        };

        if let Some(prev) = reg_guard.take() {
            let _ = self.app.global_shortcut().unregister(prev);
        }

        if !enabled {
            return;
        }

        if let Ok(parsed) = shortcut_str.parse::<Shortcut>() {
            let app_clone = self.app.clone();
            let reg_res = self.app.global_shortcut().on_shortcut(parsed, move |_app, _sc, event| {
                if event.state == ShortcutState::Pressed {
                    toggle_lockscreen_window(&app_clone, "normal");
                }
            });
            if reg_res.is_ok() {
                *reg_guard = Some(parsed);
            }
        }
    }
}

pub fn start_lockscreen_controller(app: AppHandle, cfg: &AppConfig) -> LockScreenController {
    let idle_flags = Arc::new((
        Mutex::new(IdleFlags {
            enabled: cfg.lock_screen,
            idle_minutes: cfg.ls_idle_minutes,
        }),
        Condvar::new(),
    ));

    let worker_app = app.clone();
    let worker_flags = Arc::clone(&idle_flags);
    thread::Builder::new()
        .name("lockscreen-idle".to_string())
        .spawn(move || run_idle_watcher(worker_app, worker_flags))
        .expect("Failed to spawn lockscreen idle watcher");

    let ctrl = LockScreenController {
        app,
        idle_flags,
        registered_shortcut: Mutex::new(None),
    };
    ctrl.sync_from_config(cfg);
    ctrl
}

fn run_idle_watcher(app: AppHandle, idle_flags: Arc<(Mutex<IdleFlags>, Condvar)>) {
    let (lock, cvar) = &*idle_flags;
    let mut triggered_this_idle = false;

    loop {
        let flags = {
            let mut guard = match lock.lock() {
                Ok(g) => g,
                Err(_) => return,
            };
            while !guard.enabled || guard.idle_minutes == 0 {
                triggered_this_idle = false;
                guard = match cvar.wait(guard) {
                    Ok(g) => g,
                    Err(_) => return,
                };
            }
            *guard
        };

        let idle_ms = get_user_idle_ms();
        let threshold_ms = (flags.idle_minutes as u64) * 60_000;

        if idle_ms < 5_000 {
            triggered_this_idle = false;
        } else if idle_ms >= threshold_ms && !triggered_this_idle {
            triggered_this_idle = true;
            let already_visible = app
                .get_webview_window("lockscreen")
                .and_then(|w| w.is_visible().ok())
                .unwrap_or(false);
            if !already_visible {
                let _ = open_lockscreen_window(&app, "normal");
            }
        }

        let guard = match lock.lock() {
            Ok(g) => g,
            Err(_) => return,
        };
        if guard.enabled && guard.idle_minutes > 0 {
            let _ = cvar.wait_timeout(guard, Duration::from_secs(5));
        }
    }
}

fn get_user_idle_ms() -> u64 {
    let tick = unsafe { GetTickCount() };
    let mut info = LASTINPUTINFO {
        cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32,
        dwTime: 0,
    };
    let ok = unsafe { GetLastInputInfo(&mut info).as_bool() };
    if ok {
        tick.wrapping_sub(info.dwTime) as u64
    } else {
        0
    }
}

pub fn toggle_lockscreen_window(app: &AppHandle, mode: &str) {
    let visible = app
        .get_webview_window("lockscreen")
        .and_then(|w| w.is_visible().ok())
        .unwrap_or(false);
    if visible {
        let _ = close_lockscreen_window(app);
    } else {
        let _ = open_lockscreen_window(app, mode);
    }
}

pub fn open_lockscreen_window(app: &AppHandle, mode: &str) -> Result<(), String> {
    let Some(win) = app.get_webview_window("lockscreen") else {
        return Err("Lock Screen window not found".to_string());
    };

    let _ = app.emit("lockscreen-mode", serde_json::json!({ "mode": mode }));
    let _ = win.set_fullscreen(true);
    win.show()
        .map_err(|e| format!("Failed to show lockscreen window: {e}"))?;
    let _ = win.set_focus();
    if let Some(bg) = app.try_state::<crate::beat_glow::BeatGlowController>() {
        bg.set_lockscreen_visible(true);
    }
    if let Some(keys_ctrl) = app.try_state::<crate::keys::KeysController>() {
        keys_ctrl.reassert_pet_topmost();
    }
    Ok(())
}

pub fn close_lockscreen_window(app: &AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("lockscreen") {
        win.hide()
            .map_err(|e| format!("Failed to hide lockscreen window: {e}"))?;
    }
    if let Some(bg) = app.try_state::<crate::beat_glow::BeatGlowController>() {
        bg.set_lockscreen_visible(false);
    }
    if let Some(ss) = app.try_state::<crate::screensaver::ScreenSaverController>() {
        ss.on_lockscreen_dismissed();
    }
    Ok(())
}

pub fn read_desktop_wallpaper_data_url() -> Option<String> {
    let mut buf = [0u16; 520];
    let ok = unsafe {
        SystemParametersInfoW(
            SPI_GETDESKWALLPAPER,
            buf.len() as u32,
            Some(buf.as_mut_ptr() as *mut _),
            SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0),
        )
        .is_ok()
    };
    if !ok {
        return None;
    }

    let len = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
    let path_str = String::from_utf16_lossy(&buf[..len]);
    if path_str.is_empty() {
        return None;
    }
    read_file_as_data_url(Path::new(&path_str))
}

pub fn pick_picture_dialog() -> Option<PickedPicture> {
    let path = rfd::FileDialog::new()
        .add_filter(
            "Wallpapers & Video",
            &["jpg", "jpeg", "png", "webp", "mp4", "webm"],
        )
        .pick_file()?;

    let name = path
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "Selected file".to_string());
    let ext = path
        .extension()
        .map(|s| s.to_string_lossy().to_ascii_lowercase())
        .unwrap_or_default();
    let is_video = matches!(ext.as_str(), "mp4" | "webm");
    let data_url = read_file_as_data_url(&path);

    Some(PickedPicture {
        path: path.to_string_lossy().to_string(),
        name,
        is_video,
        data_url,
    })
}

pub fn read_file_as_data_url(path: &Path) -> Option<String> {
    let meta = fs::metadata(path).ok()?;
    if meta.len() == 0 || meta.len() > MAX_WALLPAPER_BYTES {
        return None;
    }
    let bytes = fs::read(path).ok()?;
    let ext = path
        .extension()
        .map(|s| s.to_string_lossy().to_ascii_lowercase())
        .unwrap_or_default();
    let mime = match ext.as_str() {
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "mp4" => "video/mp4",
        "webm" => "video/webm",
        _ => "image/png",
    };
    let encoded = base64::engine::general_purpose::STANDARD.encode(&bytes);
    Some(format!("data:{mime};base64,{encoded}"))
}

pub fn sync_windows_lock_cover(app: &AppHandle, thumbnail_data_url: Option<&str>) {
    let Some(data_url) = thumbnail_data_url else {
        return;
    };
    let Some((_, b64)) = data_url.split_once(";base64,") else {
        return;
    };
    let Ok(bytes) = base64::engine::general_purpose::STANDARD.decode(b64) else {
        return;
    };
    if let Ok(dir) = app.path().app_config_dir() {
        let _ = fs::create_dir_all(&dir);
        let _ = fs::write(dir.join("windows_lock_cover.png"), bytes);
    }
}
