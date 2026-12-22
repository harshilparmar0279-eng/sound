use crate::config::AppConfig;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::process::Command;
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};
use windows::Win32::Foundation::{HWND, POINT, RECT};
use windows::Win32::Graphics::Gdi::{MonitorFromWindow, GetMonitorInfoW, MONITORINFO, MONITOR_DEFAULTTOPRIMARY};
use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
use windows::Win32::UI::WindowsAndMessaging::{
    GetCursorPos, GetSystemMetrics, GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos,
    GWL_EXSTYLE, HWND_BOTTOM, SM_CXSCREEN, SM_CYSCREEN, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
    WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct WidgetNotesData {
    pub text: String,
    pub checklist: Vec<ChecklistNoteItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChecklistNoteItem {
    pub id: String,
    pub text: String,
    pub done: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct WirelessDeviceBattery {
    pub name: String,
    pub percent: u8,
    pub kind: String,
    pub connected: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct WirelessBatteryPayload {
    pub has_pc_battery: bool,
    pub pc_percent: u8,
    pub pc_charging: bool,
    pub devices: Vec<WirelessDeviceBattery>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ParallaxPayload {
    pub x: f64,
    pub y: f64,
}

fn notes_path(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("notes.json"))
}

#[tauri::command]
pub fn load_widget_notes(app: AppHandle) -> WidgetNotesData {
    let Some(path) = notes_path(&app) else {
        return WidgetNotesData::default();
    };
    fs::read_to_string(path)
        .ok()
        .and_then(|s| serde_json::from_str::<WidgetNotesData>(&s).ok())
        .unwrap_or_default()
}

#[tauri::command]
pub fn save_widget_notes(app: AppHandle, data: WidgetNotesData) -> Result<(), String> {
    let Some(path) = notes_path(&app) else {
        return Err("Unable to resolve notes path".to_string());
    };
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let json = serde_json::to_string_pretty(&data).map_err(|e| e.to_string())?;
    fs::write(path, json).map_err(|e| e.to_string())?;
    let _ = app.emit("widget-notes-updated", &data);
    Ok(())
}

#[tauri::command]
pub async fn get_wireless_batteries(only_connected: Option<bool>) -> WirelessBatteryPayload {
    tauri::async_runtime::spawn_blocking(move || get_wireless_batteries_sync(only_connected))
        .await
        .unwrap_or(WirelessBatteryPayload {
            has_pc_battery: false,
            pc_percent: 100,
            pc_charging: false,
            devices: Vec::new(),
        })
}

fn get_wireless_batteries_sync(only_connected: Option<bool>) -> WirelessBatteryPayload {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x08000000;

    let filter_connected = only_connected.unwrap_or(true);
    let mut sps = SYSTEM_POWER_STATUS::default();
    let power_ok = unsafe { GetSystemPowerStatus(&mut sps).is_ok() };
    let (has_pc_battery, pc_percent, pc_charging) = if power_ok {
        let no_bat = sps.BatteryFlag == 128 || sps.BatteryLifePercent == 255;
        let pct = if no_bat { 100 } else { sps.BatteryLifePercent.min(100) };
        (!no_bat, pct, sps.ACLineStatus == 1)
    } else {
        (false, 100, false)
    };

    // Query Bluetooth / HID battery levels & connection state via Win32 PnP properties
    let mut devices = Vec::new();
    let ps_cmd = r#"Get-PnpDevice -Class Bluetooth,HIDClass -ErrorAction SilentlyContinue | ForEach-Object { $b = Get-PnpDeviceProperty -InstanceId $_.InstanceId -KeyName '{104EA319-6EE2-4701-BD47-8DDBF425BBE5} 2' -ErrorAction SilentlyContinue; if ($b -and $b.Data -ne $null) { $c = Get-PnpDeviceProperty -InstanceId $_.InstanceId -KeyName '{83DA6326-97A6-4088-9453-A1923F573B29} 15' -ErrorAction SilentlyContinue; $conn = if ($c -and $c.Data -eq $true) { 1 } else { 0 }; "$($_.FriendlyName)|$($b.Data)|$conn" } }"#;
    if let Ok(output) = Command::new("powershell")
        .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", ps_cmd])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
    {
        if output.status.success() {
            let text = String::from_utf8_lossy(&output.stdout);
            for line in text.lines() {
                let parts: Vec<&str> = line.trim().split('|').collect();
                if parts.len() >= 2 {
                    if let Ok(pct) = parts[1].trim().parse::<u8>() {
                        let connected = parts.get(2).map(|v| v.trim() == "1").unwrap_or(true);
                        if filter_connected && !connected {
                            continue;
                        }
                        let name = parts[0].trim().to_string();
                        let lower = name.to_lowercase();
                        let kind = if lower.contains("mouse") {
                            "mouse"
                        } else if lower.contains("keyboard") {
                            "keyboard"
                        } else if lower.contains("controller") || lower.contains("xbox") {
                            "gamepad"
                        } else {
                            "headphones"
                        };
                        if !devices.iter().any(|d: &WirelessDeviceBattery| d.name == name) {
                            devices.push(WirelessDeviceBattery {
                                name,
                                percent: pct.min(100),
                                kind: kind.to_string(),
                                connected,
                            });
                        }
                    }
                }
            }
        }
    }

    WirelessBatteryPayload {
        has_pc_battery,
        pc_percent,
        pc_charging,
        devices,
    }
}

#[tauri::command]
pub fn pick_app_executable() -> Option<String> {
    rfd::FileDialog::new()
        .add_filter("Applications", &["exe", "lnk"])
        .pick_file()
        .map(|p| p.to_string_lossy().to_string())
}

#[tauri::command]
pub fn launch_desktop_app(path: String) -> Result<(), String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("Empty path".to_string());
    }
    Command::new("cmd")
        .args(["/C", "start", "", trimmed])
        .spawn()
        .map_err(|e| format!("Failed to launch app: {e}"))?;
    Ok(())
}

#[derive(Debug, Clone, PartialEq)]
struct WidgetsOverlayState {
    any_enabled: bool,
    parallax_enabled: bool,
    moving_widget: Option<String>,
}

pub struct WidgetsOverlayController {
    app: AppHandle,
    shared: Arc<(Mutex<WidgetsOverlayState>, Condvar)>,
}

fn any_widget_enabled(cfg: &AppConfig) -> bool {
    let Some(obj) = cfg.widgets.as_object() else {
        return cfg.desktop_clock_enabled || cfg.desktop_player_enabled;
    };
    obj.values()
        .any(|v| v.get("enabled").and_then(|b| b.as_bool()).unwrap_or(false))
        || cfg.desktop_clock_enabled
        || cfg.desktop_player_enabled
}

fn is_parallax_enabled(cfg: &AppConfig) -> bool {
    cfg.widgets
        .get("parallax")
        .and_then(|p| p.get("enabled"))
        .and_then(|b| b.as_bool())
        .unwrap_or(cfg.desktop_mouse_parallax)
}

fn configure_overlay_window(win: &WebviewWindow) {
    if let Ok(raw) = win.hwnd() {
        let hwnd = HWND(raw.0 as _);
        unsafe {
            let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            let next = ex | (WS_EX_TOOLWINDOW.0 as isize) | (WS_EX_NOACTIVATE.0 as isize);
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, next);

            let mon = MonitorFromWindow(hwnd, MONITOR_DEFAULTTOPRIMARY);
            let mut mi = MONITORINFO {
                cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                ..Default::default()
            };
            let (x, y, w, h) = if GetMonitorInfoW(mon, &mut mi).as_bool() {
                let r: RECT = mi.rcWork;
                (r.left, r.top, r.right - r.left, r.bottom - r.top)
            } else {
                (0, 0, GetSystemMetrics(SM_CXSCREEN), GetSystemMetrics(SM_CYSCREEN))
            };
            let _ = SetWindowPos(hwnd, HWND_BOTTOM, x, y, w, h, SWP_NOACTIVATE);
        }
    }
}

impl WidgetsOverlayController {
    pub fn sync_from_config(&self, cfg: &AppConfig) {
        let enabled = any_widget_enabled(cfg);
        let parallax = is_parallax_enabled(cfg);
        let (lock, cvar) = &*self.shared;
        if let Ok(mut guard) = lock.lock() {
            guard.any_enabled = enabled;
            guard.parallax_enabled = parallax;
            cvar.notify_all();
        }
        if let Some(win) = self.app.get_webview_window("widgets_overlay") {
            if enabled {
                configure_overlay_window(&win);
                let _ = win.show();
            } else {
                let _ = win.hide();
            }
        }
    }

    pub fn set_move_mode(&self, widget_id: Option<String>) {
        let (lock, cvar) = &*self.shared;
        if let Ok(mut guard) = lock.lock() {
            guard.moving_widget = widget_id.clone();
            cvar.notify_all();
        }
        if let Some(win) = self.app.get_webview_window("widgets_overlay") {
            if widget_id.is_some() {
                configure_overlay_window(&win);
                let _ = win.show();
            }
        }
        let _ = self.app.emit("widgets-move-mode", widget_id);
    }
}

pub fn start_widgets_overlay_worker(
    app: AppHandle,
    cfg: &AppConfig,
) -> WidgetsOverlayController {
    let shared = Arc::new((
        Mutex::new(WidgetsOverlayState {
            any_enabled: any_widget_enabled(cfg),
            parallax_enabled: is_parallax_enabled(cfg),
            moving_widget: None,
        }),
        Condvar::new(),
    ));
    let ctrl = WidgetsOverlayController {
        app: app.clone(),
        shared: Arc::clone(&shared),
    };
    ctrl.sync_from_config(cfg);

    let worker_shared = Arc::clone(&shared);
    thread::Builder::new()
        .name("widgets-overlay-worker".to_string())
        .spawn(move || {
            let (lock, cvar) = &*worker_shared;
            loop {
                let st = {
                    let mut guard = match lock.lock() {
                        Ok(g) => g,
                        Err(_) => return,
                    };
                    while !guard.any_enabled && guard.moving_widget.is_none() {
                        guard = match cvar.wait(guard) {
                            Ok(g) => g,
                            Err(_) => return,
                        };
                    }
                    guard.clone()
                };

                if let Some(win) = app.get_webview_window("widgets_overlay") {
                    if let Ok(raw) = win.hwnd() {
                        let hwnd = HWND(raw.0 as _);
                        unsafe {
                            let _ = SetWindowPos(
                                hwnd,
                                HWND_BOTTOM,
                                0,
                                0,
                                0,
                                0,
                                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
                            );
                        }
                    }
                }

                if st.parallax_enabled {
                    let mut pt = POINT::default();
                    let ok = unsafe { GetCursorPos(&mut pt).is_ok() };
                    if ok {
                        let sw = unsafe { GetSystemMetrics(SM_CXSCREEN).max(1) } as f64;
                        let sh = unsafe { GetSystemMetrics(SM_CYSCREEN).max(1) } as f64;
                        let nx = (pt.x as f64 / sw) - 0.5;
                        let ny = (pt.y as f64 / sh) - 0.5;
                        let _ = app.emit("desktop-parallax", ParallaxPayload { x: nx, y: ny });
                    }
                    thread::sleep(Duration::from_millis(33));
                } else {
                    thread::sleep(Duration::from_millis(450));
                }
            }
        })
        .expect("Failed to spawn widgets overlay worker");

    ctrl
}

#[tauri::command]
pub fn start_widget_move_mode(
    widget_id: String,
    ctrl: State<'_, WidgetsOverlayController>,
) {
    ctrl.set_move_mode(Some(widget_id));
}

#[tauri::command]
pub fn stop_widget_move_mode(ctrl: State<'_, WidgetsOverlayController>) {
    ctrl.set_move_mode(None);
}
