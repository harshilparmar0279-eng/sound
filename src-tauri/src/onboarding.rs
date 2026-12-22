use crate::config::{save_config, AppConfig};
use serde::Serialize;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, LogicalSize, Manager, PhysicalPosition, State};

#[derive(Debug, Clone, Serialize)]
pub struct InstalledPlayers {
    pub spotify: bool,
    pub apple_music: bool,
    pub youtube_music: bool,
}

fn has_windows_app_prefix(prefix: &str) -> bool {
    let Ok(local_app) = std::env::var("LOCALAPPDATA") else {
        return false;
    };
    let pkgs = PathBuf::from(local_app).join("Packages");
    let Ok(entries) = std::fs::read_dir(pkgs) else {
        return false;
    };
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_lowercase();
        if name.starts_with(prefix) {
            return true;
        }
    }
    false
}

#[tauri::command]
pub fn detect_installed_players() -> InstalledPlayers {
    let appdata = std::env::var("APPDATA").unwrap_or_default();
    let local_app = std::env::var("LOCALAPPDATA").unwrap_or_default();

    let spotify = PathBuf::from(&appdata).join("Spotify").join("Spotify.exe").exists()
        || PathBuf::from(&local_app)
            .join("Microsoft")
            .join("WindowsApps")
            .join("Spotify.exe")
            .exists()
        || has_windows_app_prefix("spotifyab.spotifymusic");

    let apple_music = has_windows_app_prefix("appleinc.applemusicwin")
        || has_windows_app_prefix("appleinc.itunes")
        || PathBuf::from("C:\\Program Files\\iTunes\\iTunes.exe").exists();

    let youtube_music = PathBuf::from(&local_app)
        .join("Programs")
        .join("youtube-music")
        .join("YouTube Music.exe")
        .exists()
        || PathBuf::from(&local_app)
            .join("Programs")
            .join("YouTube Music")
            .join("YouTube Music.exe")
            .exists()
        || PathBuf::from(&appdata)
            .join("Microsoft")
            .join("Windows")
            .join("Start Menu")
            .join("Programs")
            .join("Chrome Apps")
            .join("YouTube Music.lnk")
            .exists();

    InstalledPlayers {
        spotify,
        apple_music,
        youtube_music,
    }
}

pub fn position_onboarding_top_center(
    app: &AppHandle,
    width: f64,
    height: f64,
) -> Result<(), String> {
    let Some(win) = app.get_webview_window("onboarding") else {
        return Err("Onboarding window not found".to_string());
    };

    win.set_size(LogicalSize::new(width, height))
        .map_err(|e| format!("Failed to resize onboarding window: {e}"))?;

    if let Ok(Some(mon)) = win.primary_monitor() {
        let mon_pos = mon.position();
        let mon_size = mon.size();
        let scale = mon.scale_factor();
        let phys_w = (width * scale).round() as i32;
        let x = mon_pos.x + ((mon_size.width as i32 - phys_w) / 2);
        let y = mon_pos.y;
        let _ = win.set_position(PhysicalPosition::new(x, y));
    }

    Ok(())
}

pub fn show_onboarding_window(app: &AppHandle) {
    let _ = position_onboarding_top_center(app, 390.0, 236.0);
    if let Some(win) = app.get_webview_window("onboarding") {
        let _ = win.show();
        let _ = win.set_focus();
    }
}

#[tauri::command]
pub fn resize_onboarding(app: AppHandle, width: f64, height: f64) -> Result<(), String> {
    position_onboarding_top_center(&app, width.clamp(340.0, 560.0), height.clamp(190.0, 520.0))
}

#[tauri::command]
pub fn open_onboarding(app: AppHandle) -> Result<(), String> {
    let _ = app.emit_to("onboarding", "onboarding-reset", ());
    show_onboarding_window(&app);
    Ok(())
}

#[tauri::command]
pub fn finish_onboarding(
    app: AppHandle,
    open_settings: bool,
    cfg: State<'_, Mutex<AppConfig>>,
) -> Result<AppConfig, String> {
    let updated = {
        let mut guard = cfg
            .lock()
            .map_err(|e| format!("Failed to lock config state: {e}"))?;
        guard.onboarding_completed = true;
        save_config(&app, &guard)?;
        guard.clone()
    };

    let _ = app.emit("config-updated", &updated);

    if let Some(onb) = app.get_webview_window("onboarding") {
        let _ = onb.hide();
    }

    if open_settings {
        if let Some(main_win) = app.get_webview_window("main") {
            let _ = main_win.unminimize();
            let _ = main_win.show();
            let _ = main_win.set_focus();
        }
    }

    Ok(updated)
}
