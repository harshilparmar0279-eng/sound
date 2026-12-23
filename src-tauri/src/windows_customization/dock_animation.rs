use crate::windows_customization::taskbar_transparency::collect_taskbar_hwnds;
use serde::Serialize;
use serde_json::Value;
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use windows::Win32::Foundation::{BOOL, POINT, RECT};
use windows::Win32::UI::WindowsAndMessaging::{
    GetCursorPos, GetWindowRect, SystemParametersInfoW, SPI_GETCLIENTAREAANIMATION,
    SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS,
};

#[derive(Debug, Clone)]
pub struct DockAnimationSettings {
    pub enabled: bool,
    pub size_pct: u16,
    pub spread: u8,
}

impl Default for DockAnimationSettings {
    fn default() -> Self {
        Self {
            enabled: false,
            size_pct: 140,
            spread: 2,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct DockHoverPayload {
    pub hovering: bool,
    pub norm_x: f64,
    pub scale_peak: f64,
    pub spread: u8,
}

pub fn parse_dock_settings(wc: &Value) -> DockAnimationSettings {
    let mut s = DockAnimationSettings::default();
    let Some(da) = wc.get("dock_animation").and_then(|v| v.as_object()) else {
        return s;
    };
    s.enabled = da.get("enabled").and_then(|b| b.as_bool()).unwrap_or(false);
    s.size_pct = da
        .get("size")
        .and_then(|n| n.as_u64())
        .map(|n| n.clamp(110, 200) as u16)
        .unwrap_or(140);
    s.spread = da
        .get("spread")
        .and_then(|n| n.as_u64())
        .map(|n| n.clamp(1, 5) as u8)
        .unwrap_or(2);
    s
}

pub fn check_windows_animations_enabled() -> bool {
    let mut enabled = BOOL(1);
    unsafe {
        let _ = SystemParametersInfoW(
            SPI_GETCLIENTAREAANIMATION,
            0,
            Some(&mut enabled as *mut BOOL as *mut core::ffi::c_void),
            SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0),
        );
    }
    enabled.as_bool()
}

pub struct DockAnimationController {
    shared: Arc<(Mutex<DockAnimationSettings>, Condvar)>,
}

impl DockAnimationController {
    pub fn start(app: AppHandle) -> Self {
        let shared = Arc::new((Mutex::new(DockAnimationSettings::default()), Condvar::new()));
        let worker_shared = Arc::clone(&shared);

        thread::Builder::new()
            .name("wc-dock-animation".to_string())
            .spawn(move || run_dock_worker(app, worker_shared))
            .ok();

        Self { shared }
    }

    pub fn update(&self, settings: DockAnimationSettings) {
        let (lock, cvar) = &*self.shared;
        if let Ok(mut guard) = lock.lock() {
            *guard = settings;
            cvar.notify_all();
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

fn run_dock_worker(app: AppHandle, shared: Arc<(Mutex<DockAnimationSettings>, Condvar)>) {
    let (lock, cvar) = &*shared;
    let mut was_hovering = false;
    let mut current_scale = 1.0_f64;

    loop {
        let st = {
            let mut guard = match lock.lock() {
                Ok(g) => g,
                Err(_) => break,
            };
            while !guard.enabled {
                if was_hovering {
                    was_hovering = false;
                    current_scale = 1.0;
                    let _ = app.emit(
                        "wc-dock-hover",
                        DockHoverPayload {
                            hovering: false,
                            norm_x: 0.5,
                            scale_peak: 1.0,
                            spread: guard.spread,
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

        if !check_windows_animations_enabled() {
            thread::sleep(Duration::from_millis(500));
            continue;
        }

        let mut pt = POINT::default();
        let got_cursor = unsafe { GetCursorPos(&mut pt).is_ok() };
        let mut inside_norm_x: Option<f64> = None;

        if got_cursor {
            for hwnd in collect_taskbar_hwnds() {
                let mut rc = RECT::default();
                if unsafe { GetWindowRect(hwnd, &mut rc).is_ok() } {
                    if pt.x >= rc.left && pt.x <= rc.right && pt.y >= rc.top && pt.y <= rc.bottom {
                        let w = (rc.right - rc.left).max(1) as f64;
                        inside_norm_x = Some(((pt.x - rc.left) as f64 / w).clamp(0.0, 1.0));
                        break;
                    }
                }
            }
        }

        if let Some(nx) = inside_norm_x {
            was_hovering = true;
            let target_scale = st.size_pct as f64 / 100.0;
            current_scale += (target_scale - current_scale) * 0.28;
            let _ = app.emit(
                "wc-dock-hover",
                DockHoverPayload {
                    hovering: true,
                    norm_x: nx,
                    scale_peak: current_scale,
                    spread: st.spread,
                },
            );
            thread::sleep(Duration::from_millis(16));
        } else if was_hovering {
            current_scale += (1.0 - current_scale) * 0.25;
            let done = (current_scale - 1.0).abs() < 0.01;
            if done {
                was_hovering = false;
                current_scale = 1.0;
            }
            let _ = app.emit(
                "wc-dock-hover",
                DockHoverPayload {
                    hovering: !done,
                    norm_x: 0.5,
                    scale_peak: current_scale,
                    spread: st.spread,
                },
            );
            thread::sleep(Duration::from_millis(16));
        } else {
            // 0% active work when pointer is outside taskbar
            thread::sleep(Duration::from_millis(160));
        }
    }
}
