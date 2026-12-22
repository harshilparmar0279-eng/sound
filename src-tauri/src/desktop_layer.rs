use crate::config::AppConfig;
use serde::Serialize;
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use windows::core::w;
use windows::Win32::Foundation::{BOOL, HWND, LPARAM, POINT, RECT, WPARAM};
use windows::Win32::Graphics::Gdi::{
    InvalidateRect, MonitorFromPoint, MonitorFromWindow, GetMonitorInfoW, HMONITOR, MONITORINFO,
    MONITOR_DEFAULTTONEAREST, MONITOR_DEFAULTTOPRIMARY,
};
use windows::Win32::UI::Shell::{
    SHQueryUserNotificationState, QUNS_PRESENTATION_MODE, QUNS_RUNNING_D3D_FULL_SCREEN,
};
use windows::Win32::UI::WindowsAndMessaging::{
    EnumWindows, FindWindowExW, FindWindowW, GetDesktopWindow, GetForegroundWindow,
    GetShellWindow, GetSystemMetrics, GetWindowLongPtrW, GetWindowRect,
    GetWindowThreadProcessId, SendMessageTimeoutW, SetParent, SetWindowLongPtrW, SetWindowPos,
    GWL_EXSTYLE, SMTO_NORMAL, SM_CXSCREEN, SM_CYSCREEN, SM_XVIRTUALSCREEN, SM_YVIRTUALSCREEN,
    SWP_NOACTIVATE, SWP_NOZORDER, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT,
};

#[derive(Debug, Clone, Serialize)]
struct DesktopPausePayload {
    paused: bool,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct DesktopWatchState {
    enabled: bool,
    style: String,
    mirror_all_displays: bool,
    is_attached: bool,
    is_paused: bool,
}

pub struct DesktopLayerController {
    app: AppHandle,
    shared: Arc<(Mutex<DesktopWatchState>, Condvar)>,
}

impl DesktopLayerController {
    pub fn sync_from_config(&self, cfg: &AppConfig) {
        let enabled = cfg.desktop || cfg.desktop_enabled;
        let mirror_all = cfg.mirror_all_displays;
        let (lock, cvar) = &*self.shared;
        let should_attach;
        {
            let Ok(mut guard) = lock.lock() else {
                return;
            };
            let mirror_changed = guard.mirror_all_displays != mirror_all;
            guard.enabled = enabled;
            guard.style = cfg.desktop_style.clone();
            guard.mirror_all_displays = mirror_all;
            should_attach = enabled && (!guard.is_attached || mirror_changed);
            if enabled {
                guard.is_attached = true;
            } else {
                guard.is_attached = false;
                guard.is_paused = false;
            }
            cvar.notify_all();
        }

        if enabled {
            if should_attach {
                attach_to_workerw(&self.app, mirror_all);
            }
            if let Some(win) = self.app.get_webview_window("desktop_layer") {
                let _ = win.show();
            }
        } else {
            detach_from_workerw(&self.app);
        }
    }

    pub fn cleanup_on_exit(&self) {
        detach_from_workerw(&self.app);
    }
}

pub fn start_desktop_layer_worker(app: AppHandle, cfg: &AppConfig) -> DesktopLayerController {
    let enabled = cfg.desktop || cfg.desktop_enabled;
    let shared = Arc::new((
        Mutex::new(DesktopWatchState {
            enabled,
            style: cfg.desktop_style.clone(),
            mirror_all_displays: cfg.mirror_all_displays,
            is_attached: false,
            is_paused: false,
        }),
        Condvar::new(),
    ));

    let ctrl = DesktopLayerController {
        app: app.clone(),
        shared: Arc::clone(&shared),
    };

    if enabled {
        ctrl.sync_from_config(cfg);
    }

    thread::Builder::new()
        .name("desktop-layer-watcher".to_string())
        .spawn(move || run_desktop_watcher(app, shared))
        .expect("Failed to spawn desktop layer watcher");

    ctrl
}

fn run_desktop_watcher(app: AppHandle, shared: Arc<(Mutex<DesktopWatchState>, Condvar)>) {
    let (lock, cvar) = &*shared;

    loop {
        let state = {
            let mut guard = match lock.lock() {
                Ok(g) => g,
                Err(_) => return,
            };
            while !guard.enabled {
                guard = match cvar.wait(guard) {
                    Ok(g) => g,
                    Err(_) => return,
                };
            }
            guard.clone()
        };

        let paused_now = is_desktop_obscured_or_locked();
        if paused_now != state.is_paused {
            if let Ok(mut guard) = lock.lock() {
                guard.is_paused = paused_now;
            }
            let _ = app.emit("desktop-render-paused", DesktopPausePayload { paused: paused_now });
        }

        let guard = match lock.lock() {
            Ok(g) => g,
            Err(_) => return,
        };
        if guard.enabled {
            let _ = cvar.wait_timeout(guard, Duration::from_millis(500));
        }
    }
}

unsafe extern "system" fn enum_workerw_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
    let shell_view = FindWindowExW(hwnd, HWND::default(), w!("SHELLDLL_DefView"), None);
    if let Ok(sv) = shell_view {
        if !sv.0.is_null() {
            if let Ok(workerw) = FindWindowExW(HWND::default(), hwnd, w!("WorkerW"), None) {
                if !workerw.0.is_null() {
                    let target_ptr = lparam.0 as *mut HWND;
                    *target_ptr = workerw;
                    return BOOL(0);
                }
            }
        }
    }
    BOOL(1)
}

fn find_workerw() -> Option<HWND> {
    unsafe {
        let progman = FindWindowW(w!("Progman"), None).ok()?;
        if progman.0.is_null() {
            return None;
        }

        let mut res: usize = 0;
        let _ = SendMessageTimeoutW(
            progman,
            0x052C,
            WPARAM(0x000D),
            LPARAM(0x0001),
            SMTO_NORMAL,
            1000,
            Some(&mut res),
        );

        let mut workerw = HWND::default();
        let _ = EnumWindows(Some(enum_workerw_proc), LPARAM(&mut workerw as *mut HWND as isize));
        if !workerw.0.is_null() {
            return Some(workerw);
        }

        // Windows 11 24H2 fallback: WorkerW can reside inside Progman
        if let Ok(child_worker) = FindWindowExW(progman, HWND::default(), w!("WorkerW"), None) {
            if !child_worker.0.is_null() {
                return Some(child_worker);
            }
        }

        Some(progman)
    }
}

fn get_hwnd(win: &WebviewWindow) -> Option<HWND> {
    let raw = win.hwnd().ok()?;
    Some(HWND(raw.0 as *mut core::ffi::c_void))
}

fn attach_window_to_workerw_rect(
    win: &WebviewWindow,
    workerw: Option<HWND>,
    vx: i32,
    vy: i32,
    mx: i32,
    my: i32,
    mw: i32,
    mh: i32,
) {
    let Some(tauri_hwnd) = get_hwnd(win) else {
        return;
    };

    unsafe {
        let ex_style = GetWindowLongPtrW(tauri_hwnd, GWL_EXSTYLE);
        let desired_ex =
            ex_style | (WS_EX_NOACTIVATE.0 as isize) | (WS_EX_TOOLWINDOW.0 as isize) | (WS_EX_TRANSPARENT.0 as isize);
        SetWindowLongPtrW(tauri_hwnd, GWL_EXSTYLE, desired_ex);

        if let Some(w_hwnd) = workerw {
            let _ = SetParent(tauri_hwnd, w_hwnd);
        }

        let _ = SetWindowPos(
            tauri_hwnd,
            HWND::default(),
            mx - vx,
            my - vy,
            mw.max(320),
            mh.max(240),
            SWP_NOZORDER | SWP_NOACTIVATE,
        );
    }

    let _ = win.show();
}

fn attach_to_workerw(app: &AppHandle, mirror_all: bool) {
    let Some(win) = app.get_webview_window("desktop_layer") else {
        return;
    };

    let workerw = find_workerw();
    let (vx, vy, pw, ph) = unsafe {
        (
            GetSystemMetrics(SM_XVIRTUALSCREEN),
            GetSystemMetrics(SM_YVIRTUALSCREEN),
            GetSystemMetrics(SM_CXSCREEN).max(1280),
            GetSystemMetrics(SM_CYSCREEN).max(720),
        )
    };

    let monitors = win.available_monitors().unwrap_or_default();
    if monitors.is_empty() {
        attach_window_to_workerw_rect(&win, workerw, vx, vy, 0, 0, pw, ph);
        return;
    }

    let primary = win.primary_monitor().ok().flatten();
    let primary_pos = primary.as_ref().map(|m| (m.position().x, m.position().y));

    // Order so primary monitor is index 0
    let mut ordered = Vec::with_capacity(monitors.len());
    for m in &monitors {
        let pos = (m.position().x, m.position().y);
        if Some(pos) == primary_pos && ordered.is_empty() {
            ordered.insert(0, m.clone());
        } else {
            ordered.push(m.clone());
        }
    }

    if let Some(m0) = ordered.first() {
        let p = m0.position();
        let s = m0.size();
        attach_window_to_workerw_rect(&win, workerw, vx, vy, p.x, p.y, s.width as i32, s.height as i32);
    }

    let extra_count = if mirror_all { ordered.len().saturating_sub(1) } else { 0 };
    for (idx, mon) in ordered.iter().skip(1).enumerate() {
        let label = format!("desktop_layer_{}", idx + 1);
        if mirror_all {
            let sub_win = if let Some(existing) = app.get_webview_window(&label) {
                Some(existing)
            } else {
                WebviewWindowBuilder::new(
                    app,
                    &label,
                    WebviewUrl::App("desktop_layer.html".into()),
                )
                .title("Desktop Layer")
                .decorations(false)
                .transparent(true)
                .always_on_top(false)
                .skip_taskbar(true)
                .resizable(false)
                .shadow(false)
                .focused(false)
                .visible(false)
                .build()
                .ok()
            };
            if let Some(sw) = sub_win {
                let p = mon.position();
                let s = mon.size();
                attach_window_to_workerw_rect(&sw, workerw, vx, vy, p.x, p.y, s.width as i32, s.height as i32);
            }
        }
    }

    // Hide any stale secondary windows beyond active count
    for i in (extra_count + 1)..8 {
        let label = format!("desktop_layer_{i}");
        if let Some(sw) = app.get_webview_window(&label) {
            let _ = sw.hide();
        }
    }
}

fn detach_from_workerw(app: &AppHandle) {
    for idx in 0..8 {
        let label = if idx == 0 {
            "desktop_layer".to_string()
        } else {
            format!("desktop_layer_{idx}")
        };
        if let Some(win) = app.get_webview_window(&label) {
            let _ = win.hide();
            if let Some(tauri_hwnd) = get_hwnd(&win) {
                unsafe {
                    let _ = SetParent(tauri_hwnd, HWND::default());
                    let _ = InvalidateRect(HWND::default(), None, true);
                }
            }
        }
    }
}

fn is_desktop_obscured_or_locked() -> bool {
    unsafe {
        if let Ok(quns) = SHQueryUserNotificationState() {
            // Only hide for fullscreen D3D / presentation / locked/screen-off; allow QUIET_TIME (Focus Assist)
            if quns == QUNS_RUNNING_D3D_FULL_SCREEN
                || quns == QUNS_PRESENTATION_MODE
                || quns.0 == 1
            {
                return true;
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

        let primary_mon: HMONITOR =
            MonitorFromPoint(POINT { x: 0, y: 0 }, MONITOR_DEFAULTTOPRIMARY);
        let fg_mon = MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST);
        if fg_mon != primary_mon {
            return false;
        }

        let mut info = MONITORINFO {
            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        if !GetMonitorInfoW(primary_mon, &mut info).as_bool() {
            return false;
        }
        let mon_rect = info.rcMonitor;

        let mut win_rect = RECT::default();
        if GetWindowRect(fg, &mut win_rect).is_err() {
            return false;
        }

        win_rect.left <= mon_rect.left + 2
            && win_rect.top <= mon_rect.top + 2
            && win_rect.right >= mon_rect.right - 2
            && win_rect.bottom >= mon_rect.bottom - 2
    }
}
