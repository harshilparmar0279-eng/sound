use crate::audio_fft::AudioFftController;
use crate::config::AppConfig;
use serde::Serialize;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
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
    mirror_all_displays: bool,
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
            st.mirror_all_displays = cfg.mirror_all_displays;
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
        let (should_show, is_flashing, need_fft, changed, mirror_all) = {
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
            (show, flashing, fft, changed, st.mirror_all_displays)
        };

        if let Some(fft_ctrl) = self.app.try_state::<AudioFftController>() {
            fft_ctrl.set_demand("beat_glow", need_fft);
        }

        let Some(win) = self.app.get_webview_window("beat_glow") else {
            return;
        };

        if should_show {
            let monitors = win.available_monitors().unwrap_or_default();
            let primary = win.primary_monitor().ok().flatten();
            let primary_pos = primary.as_ref().map(|m| (m.position().x, m.position().y));
            let mut ordered = Vec::with_capacity(monitors.len());
            for m in &monitors {
                let pos = (m.position().x, m.position().y);
                if Some(pos) == primary_pos && ordered.is_empty() {
                    ordered.insert(0, m.clone());
                } else {
                    ordered.push(m.clone());
                }
            }

            apply_click_through_window(&win);
            let _ = self.app.emit(
                "beat-glow-runtime",
                &BeatGlowRuntimePayload {
                    active: true,
                    flashing: is_flashing,
                },
            );
            let _ = win.show();
            if let Some(m0) = ordered.first() {
                let p = m0.position();
                let s = m0.size();
                position_topmost_rect(&win, p.x, p.y, s.width as i32, s.height as i32);
            } else {
                position_topmost_fullscreen(&win);
            }

            let extra_count = if mirror_all { ordered.len().saturating_sub(1) } else { 0 };
            for (idx, mon) in ordered.iter().skip(1).enumerate() {
                let label = format!("beat_glow_{}", idx + 1);
                if mirror_all {
                    let sub_win = if let Some(existing) = self.app.get_webview_window(&label) {
                        Some(existing)
                    } else {
                        WebviewWindowBuilder::new(
                            &self.app,
                            &label,
                            WebviewUrl::App("beat_glow.html".into()),
                        )
                        .title("Beat Glow")
                        .decorations(false)
                        .transparent(true)
                        .always_on_top(true)
                        .skip_taskbar(true)
                        .resizable(false)
                        .shadow(false)
                        .focused(false)
                        .visible(false)
                        .build()
                        .ok()
                    };
                    if let Some(sw) = sub_win {
                        apply_click_through_window(&sw);
                        let _ = sw.show();
                        let p = mon.position();
                        let s = mon.size();
                        position_topmost_rect(&sw, p.x, p.y, s.width as i32, s.height as i32);
                        let _ = self.app.emit_to(
                            &label,
                            "beat-glow-runtime",
                            &BeatGlowRuntimePayload {
                                active: true,
                                flashing: is_flashing,
                            },
                        );
                    }
                }
            }
            for i in (extra_count + 1)..8 {
                let label = format!("beat_glow_{i}");
                if let Some(sw) = self.app.get_webview_window(&label) {
                    let _ = sw.hide();
                }
            }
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
            for i in 1..8 {
                let label = format!("beat_glow_{i}");
                if let Some(sw) = self.app.get_webview_window(&label) {
                    let _ = sw.hide();
                }
            }
        }
    }
}

pub fn start_beat_glow_controller(app: AppHandle, cfg: &AppConfig) -> BeatGlowController {
    let ctrl = BeatGlowController {
        app,
        inner: Arc::new(Mutex::new(BeatGlowState {
            enabled: cfg.beat_glow,
            on_lockscreen: cfg.beat_glow_on_lockscreen,
            mirror_all_displays: cfg.mirror_all_displays,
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

fn position_topmost_rect(win: &WebviewWindow, x: i32, y: i32, w: i32, h: i32) {
    let Ok(raw_hwnd) = win.hwnd() else {
        return;
    };
    let hwnd = HWND(raw_hwnd.0);
    unsafe {
        let _ = SetWindowPos(
            hwnd,
            HWND_TOPMOST,
            x,
            y,
            w.max(800),
            h.max(600),
            SWP_NOACTIVATE | SWP_SHOWWINDOW,
        );
    }
}

fn position_topmost_fullscreen(win: &WebviewWindow) {
    unsafe {
        let w = GetSystemMetrics(SM_CXSCREEN).max(800);
        let h = GetSystemMetrics(SM_CYSCREEN).max(600);
        position_topmost_rect(win, 0, 0, w, h);
    }
}

#[tauri::command]
pub fn flash_beat_glow(controller: tauri::State<'_, BeatGlowController>) {
    controller.trigger_flash();
}
