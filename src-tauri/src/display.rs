use crate::config::AppConfig;
use crate::island;
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Manager};
use windows::Win32::Foundation::{POINT, RECT};
use windows::Win32::Graphics::Gdi::{
    GetMonitorInfoW, MonitorFromPoint, MonitorFromWindow, HMONITOR, MONITORINFO,
    MONITOR_DEFAULTTONEAREST, MONITOR_DEFAULTTOPRIMARY,
};
use windows::Win32::UI::Shell::{
    SHQueryUserNotificationState, QUNS_BUSY, QUNS_PRESENTATION_MODE,
    QUNS_RUNNING_D3D_FULL_SCREEN,
};
use windows::Win32::UI::WindowsAndMessaging::{
    GetCursorPos, GetDesktopWindow, GetForegroundWindow, GetShellWindow, GetWindowRect,
    GetWindowThreadProcessId,
};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DisplayState {
    pub island_enabled: bool,
    pub screen_mode: String, // "main" | "mouse"
    pub away_in_fullscreen: bool,
    pub shape: String,       // "classic" | "floating"
    pub size_mode: String,   // "compact" | "big"
    pub scale_pct: u16,
    pub expanded: bool,
    pub moment_active: bool,
}

impl DisplayState {
    pub fn from_config(cfg: &AppConfig) -> Self {
        Self {
            island_enabled: cfg.island,
            screen_mode: cfg.island_screen_mode.clone(),
            away_in_fullscreen: cfg.away_in_fullscreen,
            shape: cfg.island_shape.clone(),
            size_mode: cfg.island_size.clone(),
            scale_pct: cfg.island_scale,
            expanded: false,
            moment_active: false,
        }
    }
}

pub struct DisplayController {
    shared: Arc<(Mutex<DisplayState>, Condvar)>,
    app: AppHandle,
}

impl DisplayController {
    pub fn sync_from_config(&self, cfg: &AppConfig) {
        let (lock, cvar) = &*self.shared;
        let snapshot = {
            let Ok(mut guard) = lock.lock() else {
                return;
            };
            guard.island_enabled = cfg.island;
            guard.screen_mode = cfg.island_screen_mode.clone();
            guard.away_in_fullscreen = cfg.away_in_fullscreen;
            guard.shape = cfg.island_shape.clone();
            guard.size_mode = cfg.island_size.clone();
            guard.scale_pct = cfg.island_scale;
            if !cfg.island {
                guard.expanded = false;
                guard.moment_active = false;
            }
            cvar.notify_all();
            guard.clone()
        };
        apply_display_state(&self.app, &snapshot);
    }

    pub fn set_expanded(&self, expanded: bool) {
        let (lock, cvar) = &*self.shared;
        let snapshot = {
            let Ok(mut guard) = lock.lock() else {
                return;
            };
            guard.expanded = expanded;
            cvar.notify_all();
            guard.clone()
        };
        apply_display_state(&self.app, &snapshot);
    }

    pub fn set_moment_active(&self, moment_active: bool) {
        let (lock, cvar) = &*self.shared;
        let snapshot = {
            let Ok(mut guard) = lock.lock() else {
                return;
            };
            guard.moment_active = moment_active;
            cvar.notify_all();
            guard.clone()
        };
        apply_display_state(&self.app, &snapshot);
    }
}

pub fn start_display_watcher(app: AppHandle, initial_cfg: &AppConfig) -> DisplayController {
    let initial = DisplayState::from_config(initial_cfg);
    let shared = Arc::new((Mutex::new(initial.clone()), Condvar::new()));

    apply_display_state(&app, &initial);

    let worker_app = app.clone();
    let worker_shared = Arc::clone(&shared);
    thread::Builder::new()
        .name("display-watcher".to_string())
        .spawn(move || run_display_watcher(worker_app, worker_shared))
        .expect("Failed to spawn display watcher thread");

    DisplayController { shared, app }
}

fn run_display_watcher(app: AppHandle, shared: Arc<(Mutex<DisplayState>, Condvar)>) {
    let (lock, cvar) = &*shared;
    let mut last_rect: Option<(i32, i32, i32, i32)> = None;
    let mut last_hidden_fs = false;

    loop {
        let state = {
            let mut guard = match lock.lock() {
                Ok(g) => g,
                Err(_) => return,
            };
            while !guard.island_enabled {
                last_rect = None;
                last_hidden_fs = false;
                guard = match cvar.wait(guard) {
                    Ok(g) => g,
                    Err(_) => return,
                };
            }
            guard.clone()
        };

        let target_mon = resolve_target_monitor(&state.screen_mode);
        let target_rect = get_monitor_rect(target_mon);
        let cur_rect_tuple = (
            target_rect.left,
            target_rect.top,
            target_rect.right,
            target_rect.bottom,
        );

        let is_fs = if state.away_in_fullscreen {
            is_fullscreen_active(target_mon, target_rect)
        } else {
            false
        };

        if is_fs != last_hidden_fs || last_rect != Some(cur_rect_tuple) {
            last_hidden_fs = is_fs;
            last_rect = Some(cur_rect_tuple);
            if is_fs {
                let _ = island::hide_island_only(&app);
            } else {
                apply_display_state(&app, &state);
            }
        }

        let guard = match lock.lock() {
            Ok(g) => g,
            Err(_) => return,
        };
        if guard.island_enabled {
            let _ = cvar.wait_timeout(guard, Duration::from_millis(450));
        }
    }
}

pub fn apply_display_state(app: &AppHandle, state: &DisplayState) {
    if !state.island_enabled {
        let _ = island::hide_island_only(app);
        return;
    }

    let target_mon = resolve_target_monitor(&state.screen_mode);
    let mon_rect = get_monitor_rect(target_mon);

    if state.away_in_fullscreen && is_fullscreen_active(target_mon, mon_rect) {
        let _ = island::hide_island_only(app);
        return;
    }

    let scale_factor = resolve_scale_factor(app, mon_rect);
    let _ = island::position_and_show_island(app, mon_rect, scale_factor, state);
}

fn resolve_target_monitor(screen_mode: &str) -> HMONITOR {
    unsafe {
        if screen_mode == "mouse" {
            let mut pt = POINT::default();
            if GetCursorPos(&mut pt).is_ok() {
                return MonitorFromPoint(pt, MONITOR_DEFAULTTONEAREST);
            }
        }
        MonitorFromPoint(POINT { x: 0, y: 0 }, MONITOR_DEFAULTTOPRIMARY)
    }
}

fn get_monitor_rect(hmon: HMONITOR) -> RECT {
    let mut info = MONITORINFO {
        cbSize: std::mem::size_of::<MONITORINFO>() as u32,
        ..Default::default()
    };
    unsafe {
        if GetMonitorInfoW(hmon, &mut info).as_bool() {
            return info.rcMonitor;
        }
    }
    RECT {
        left: 0,
        top: 0,
        right: 1920,
        bottom: 1080,
    }
}

fn resolve_scale_factor(app: &AppHandle, mon_rect: RECT) -> f64 {
    if let Some(win) = app.get_webview_window("island") {
        if let Ok(monitors) = win.available_monitors() {
            for mon in monitors {
                let pos = mon.position();
                if pos.x == mon_rect.left && pos.y == mon_rect.top {
                    return mon.scale_factor();
                }
            }
        }
        if let Ok(Some(primary)) = win.primary_monitor() {
            return primary.scale_factor();
        }
    }
    1.0
}

fn is_fullscreen_active(target_mon: HMONITOR, mon_rect: RECT) -> bool {
    unsafe {
        if let Ok(quns) = SHQueryUserNotificationState() {
            if quns == QUNS_RUNNING_D3D_FULL_SCREEN || quns == QUNS_PRESENTATION_MODE {
                return true;
            }
            if quns == QUNS_BUSY {
                // QUNS_BUSY can trigger on normal fullscreen windows/games; verify foreground rect as well
            }
        }

        let fg = GetForegroundWindow();
        if fg.0.is_null() {
            return false;
        }
        if fg == GetDesktopWindow() || fg == GetShellWindow() {
            return false;
        }

        let mut fg_pid: u32 = 0;
        let _ = GetWindowThreadProcessId(fg, Some(&mut fg_pid));
        if fg_pid == std::process::id() {
            return false;
        }

        let fg_mon = MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST);
        if fg_mon != target_mon {
            return false;
        }

        let mut win_rect = RECT::default();
        if GetWindowRect(fg, &mut win_rect).is_err() {
            return false;
        }

        // Tolerance of 2px for borderless fullscreen windows
        win_rect.left <= mon_rect.left + 2
            && win_rect.top <= mon_rect.top + 2
            && win_rect.right >= mon_rect.right - 2
            && win_rect.bottom >= mon_rect.bottom - 2
    }
}

pub fn is_foreground_fullscreen() -> bool {
    let hmon = unsafe {
        let fg = GetForegroundWindow();
        if fg.0.is_null() {
            return false;
        }
        MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST)
    };
    let rect = get_monitor_rect(hmon);
    is_fullscreen_active(hmon, rect)
}
