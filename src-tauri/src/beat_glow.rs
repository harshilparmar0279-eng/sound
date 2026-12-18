use crate::audio_fft::AudioFftController;
use crate::config::AppConfig;
use serde::Serialize;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};
use windows::Win32::Foundation::HWND;
use windows::Win32::UI::WindowsAndMessaging::{
    GetSystemMetrics, GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos, GWL_EXSTYLE,
    HWND_TOPMOST, SM_CXSCREEN, SM_CYSCREEN, SWP_NOACTIVATE, SWP_SHOWWINDOW, WS_EX_LAYERED,
    WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_EX_TRANSPARENT,
};

#[derive(Debug, Clone, Serialize)]
pub struct BeatGlowRuntimePayload {
    pub active: bool,
    pub flashing: bool,
}

#[derive(Debug, Clone)]
struct BeatGlowState {
    enabled: bool,
    on_lockscreen: bool,
    motion: String,
    is_playing: bool,
    lockscreen_visible: bool,
    flash_until: Option<Instant>,
    currently_visible: bool,
}

pub struct BeatGlowController {
    app: AppHandle,
    inner: Arc<Mutex<BeatGlowState>>,
}

impl BeatGlowController {
    pub fn sync_from_config(&self, cfg: &AppConfig) {
        if let Ok(mut st) = self.inner.lock() {
            st.enabled = cfg.beat_glow;
            st.on_lockscreen = cfg.beat_glow_on_lockscreen;
            st.motion = cfg.beat_glow_motion.clone();
        }
        self.reconcile();
    }

    pub fn set_playback_active(&self, is_playing: bool) {
        if let Ok(mut st) = self.inner.lock() {
            if st.is_playing == is_playing {
                return;
            }
            st.is_playing = is_playing;
        }
        self.reconcile();
    }

    pub fn set_lockscreen_visible(&self, visible: bool) {
        if let Ok(mut st) = self.inner.lock() {
            if st.lockscreen_visible == visible {
                return;
            }
            st.lockscreen_visible = visible;
        }
        self.reconcile();
    }

    pub fn trigger_flash(&self) {
        if let Ok(mut st) = self.inner.lock() {
            st.flash_until = Some(Instant::now() + Duration::from_millis(1100));
        }
        self.reconcile();

        let app = self.app.clone();
        thread::spawn(move || {
            thread::sleep(Duration::from_millis(1150));
            if let Some(ctrl) = app.try_state::<BeatGlowController>() {
                ctrl.reconcile();
            }
        });
    }

    pub fn reconcile(&self) {
        let (should_show, is_flashing, need_fft, changed) = {
            let Ok(mut st) = self.inner.lock() else {
                return;
            };
            let flashing = st.flash_until.map(|t| Instant::now() < t).unwrap_or(false);
            if !flashing {
                st.flash_until = None;
            }
            let active_normally =
                st.enabled && st.is_playing && (!st.lockscreen_visible || st.on_lockscreen);
            let show = flashing || active_normally;
            let fft = show && (st.motion == "to_the_beat" || flashing);
            let changed = st.currently_visible != show;
            st.currently_visible = show;
            (show, flashing, fft, changed)
        };

        if let Some(fft_ctrl) = self.app.try_state::<AudioFftController>() {
            fft_ctrl.set_demand("beat_glow", need_fft);
        }

        let Some(win) = self.app.get_webview_window("beat_glow") else {
            return;
        };

        if should_show {
            apply_click_through_window(&win);
            let _ = self.app.emit(
                "beat-glow-runtime",
                &BeatGlowRuntimePayload {
                    active: true,
                    flashing: is_flashing,
                },
            );
            let _ = win.show();
            position_topmost_fullscreen(&win);
        } else {
            if changed {
                let _ = self.app.emit(
                    "beat-glow-runtime",
                    &BeatGlowRuntimePayload {
                        active: false,
                        flashing: false,
                    },
                );
            }
            let _ = win.hide();
        }
    }
}

pub fn start_beat_glow_controller(app: AppHandle, cfg: &AppConfig) -> BeatGlowController {
    let ctrl = BeatGlowController {
        app,
        inner: Arc::new(Mutex::new(BeatGlowState {
            enabled: cfg.beat_glow,
            on_lockscreen: cfg.beat_glow_on_lockscreen,
            motion: cfg.beat_glow_motion.clone(),
            is_playing: false,
            lockscreen_visible: false,
            flash_until: None,
            currently_visible: false,
        })),
    };
    if let Some(win) = ctrl.app.get_webview_window("beat_glow") {
        apply_click_through_window(&win);
        let _ = win.hide();
    }
    ctrl
}

fn apply_click_through_window(win: &WebviewWindow) {
    let _ = win.set_ignore_cursor_events(true);
    let Ok(raw_hwnd) = win.hwnd() else {
        return;
    };
    let hwnd = HWND(raw_hwnd.0);
    unsafe {
        let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        let target = ex_style
            | (WS_EX_TRANSPARENT.0 as isize)
            | (WS_EX_LAYERED.0 as isize)
            | (WS_EX_TOPMOST.0 as isize)
            | (WS_EX_TOOLWINDOW.0 as isize)
            | (WS_EX_NOACTIVATE.0 as isize);
        if target != ex_style {
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, target);
        }
    }
}

fn position_topmost_fullscreen(win: &WebviewWindow) {
    let Ok(raw_hwnd) = win.hwnd() else {
        return;
    };
    let hwnd = HWND(raw_hwnd.0);
    unsafe {
        let w = GetSystemMetrics(SM_CXSCREEN).max(800);
        let h = GetSystemMetrics(SM_CYSCREEN).max(600);
        let _ = SetWindowPos(
            hwnd,
            HWND_TOPMOST,
            0,
            0,
            w,
            h,
            SWP_NOACTIVATE | SWP_SHOWWINDOW,
        );
    }
}

#[tauri::command]
pub fn flash_beat_glow(controller: tauri::State<'_, BeatGlowController>) {
    controller.trigger_flash();
}
