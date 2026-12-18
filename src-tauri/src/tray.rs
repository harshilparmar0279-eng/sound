use crate::audio_mixer::AudioMixerController;
use crate::config::AppConfig;
use serde::Serialize;
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::Duration;
use tauri::image::Image;
use tauri::tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize};
use windows::Win32::Foundation::{HWND, RECT};
use windows::Win32::UI::WindowsAndMessaging::{
    GetClassNameW, GetForegroundWindow, GetSystemMetrics, GetWindowLongPtrW, GetWindowRect,
    IsIconic, IsWindowVisible, SetWindowLongPtrW, SetWindowPos, GWL_EXSTYLE, HWND_BOTTOM,
    HWND_TOPMOST, SM_CXSCREEN, SM_CYSCREEN, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
    SWP_SHOWWINDOW, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
};

#[derive(Debug, Clone, Serialize)]
pub struct SoundWidgetModePayload {
    pub move_mode: bool,
    pub covered: bool,
}

#[derive(Debug, Clone)]
struct WidgetState {
    enabled: bool,
    move_mode: bool,
    covered: bool,
    x_pct: f64,
    y_pct: f64,
    size_pct: u16,
    max_apps: u8,
}

pub struct TrayAndWidgetController {
    app: AppHandle,
    tray: Mutex<Option<TrayIcon>>,
    widget: Arc<(Mutex<WidgetState>, Condvar)>,
}

impl TrayAndWidgetController {
    pub fn sync_from_config(&self, cfg: &AppConfig) {
        if let Ok(guard) = self.tray.lock() {
            if let Some(tray) = guard.as_ref() {
                let _ = tray.set_visible(cfg.sound_tray_icon);
            }
        }
        if !cfg.sound_tray_icon {
            hide_tray_mixer_window(&self.app);
        }

        let (lock, cvar) = &*self.widget;
        let was_enabled_or_changed = {
            let Ok(mut st) = lock.lock() else {
                return;
            };
            let changed = st.enabled != cfg.sound_desktop_show
                || (st.x_pct - cfg.sound_desktop_x).abs() > 0.01
                || (st.y_pct - cfg.sound_desktop_y).abs() > 0.01
                || st.size_pct != cfg.sound_desktop_size
                || st.max_apps != cfg.sound_desktop_max_apps;
            st.enabled = cfg.sound_desktop_show;
            st.x_pct = cfg.sound_desktop_x;
            st.y_pct = cfg.sound_desktop_y;
            st.size_pct = cfg.sound_desktop_size;
            st.max_apps = cfg.sound_desktop_max_apps;
            if !st.enabled {
                st.move_mode = false;
                st.covered = false;
            }
            cvar.notify_all();
            changed
        };

        if was_enabled_or_changed || !cfg.sound_desktop_show {
            self.apply_widget_window_state();
        }
    }

    pub fn set_widget_move_mode(&self, active: bool) {
        let (lock, cvar) = &*self.widget;
        if let Ok(mut st) = lock.lock() {
            st.move_mode = active;
            if active {
                st.covered = false;
            }
            cvar.notify_all();
        }
        self.apply_widget_window_state();
    }

    pub fn apply_widget_window_state(&self) {
        let snapshot = {
            let (lock, _) = &*self.widget;
            let Ok(st) = lock.lock() else {
                return;
            };
            st.clone()
        };

        let Some(win) = self.app.get_webview_window("sound_widget") else {
            return;
        };

        let should_show = snapshot.move_mode || (snapshot.enabled && !snapshot.covered);
        let need_mixer_demand = snapshot.move_mode || (snapshot.enabled && !snapshot.covered);
        if let Some(mixer) = self.app.try_state::<AudioMixerController>() {
            mixer.set_demand("sound_widget", need_mixer_demand);
        }

        let _ = self.app.emit(
            "sound-widget-mode",
            &SoundWidgetModePayload {
                move_mode: snapshot.move_mode,
                covered: snapshot.covered,
            },
        );

        if !should_show {
            let _ = win.hide();
            return;
        }

        let scale = (snapshot.size_pct as f64 / 100.0).clamp(0.7, 1.4);
        let extra_done_bar = if snapshot.move_mode { 56.0 } else { 0.0 };
        let app_rows = (snapshot.max_apps as f64).min(8.0);
        let base_w = 318.0 * scale;
        let base_h = (112.0 + app_rows * 44.0) * scale + extra_done_bar;
        let w = base_w.round().clamp(240.0, 540.0) as i32;
        let h = base_h.round().clamp(200.0, 680.0) as i32;

        let (scr_w, scr_h) = unsafe {
            (
                GetSystemMetrics(SM_CXSCREEN).max(800),
                GetSystemMetrics(SM_CYSCREEN).max(600),
            )
        };
        let x = ((scr_w as f64) * (snapshot.x_pct / 100.0))
            .round()
            .clamp(12.0, (scr_w - w - 12).max(12) as f64) as i32;
        let y = ((scr_h as f64) * (snapshot.y_pct / 100.0))
            .round()
            .clamp(12.0, (scr_h - h - 56).max(12) as f64) as i32;

        let _ = win.set_size(PhysicalSize::new(w as u32, h as u32));
        let _ = win.set_position(PhysicalPosition::new(x, y));

        if let Ok(raw_hwnd) = win.hwnd() {
            let hwnd = HWND(raw_hwnd.0);
            unsafe {
                let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
                let target = if snapshot.move_mode {
                    (ex | (WS_EX_TOOLWINDOW.0 as isize)) & !(WS_EX_NOACTIVATE.0 as isize)
                } else {
                    ex | (WS_EX_TOOLWINDOW.0 as isize) | (WS_EX_NOACTIVATE.0 as isize)
                };
                if target != ex {
                    SetWindowLongPtrW(hwnd, GWL_EXSTYLE, target);
                }
            }
        }

        let _ = win.show();
        if let Ok(raw_hwnd) = win.hwnd() {
            let hwnd = HWND(raw_hwnd.0);
            unsafe {
                let z = if snapshot.move_mode {
                    HWND_TOPMOST
                } else {
                    HWND_BOTTOM
                };
                let flags = if snapshot.move_mode {
                    SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW
                } else {
                    SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW
                };
                let _ = SetWindowPos(hwnd, z, 0, 0, 0, 0, flags);
            }
        }
        if snapshot.move_mode {
            let _ = win.set_focus();
        }
    }
}

pub fn start_tray_and_widget(app: AppHandle, cfg: &AppConfig) -> TrayAndWidgetController {
    let icon = build_music_note_tray_icon();
    let app_for_click = app.clone();

    let tray_res = TrayIconBuilder::with_id("sound-mixer-tray")
        .icon(icon)
        .tooltip("Sound Mixer")
        .on_tray_icon_event(move |_tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                position,
                rect,
                ..
            } = event
            {
                toggle_tray_mixer_window(&app_for_click, position.x, position.y, rect.position, rect.size);
            }
        })
        .build(&app);

    let tray = match tray_res {
        Ok(t) => {
            let _ = t.set_visible(cfg.sound_tray_icon);
            Some(t)
        }
        Err(_) => None,
    };

    let widget = Arc::new((
        Mutex::new(WidgetState {
            enabled: cfg.sound_desktop_show,
            move_mode: false,
            covered: false,
            x_pct: cfg.sound_desktop_x,
            y_pct: cfg.sound_desktop_y,
            size_pct: cfg.sound_desktop_size,
            max_apps: cfg.sound_desktop_max_apps,
        }),
        Condvar::new(),
    ));

    let watcher_app = app.clone();
    let watcher_widget = Arc::clone(&widget);
    thread::Builder::new()
        .name("sound-widget-visibility".to_string())
        .spawn(move || run_widget_desktop_visibility_watcher(watcher_app, watcher_widget))
        .expect("Failed to spawn sound widget visibility thread");

    let ctrl = TrayAndWidgetController {
        app,
        tray: Mutex::new(tray),
        widget,
    };
    ctrl.apply_widget_window_state();
    ctrl
}

fn run_widget_desktop_visibility_watcher(app: AppHandle, widget: Arc<(Mutex<WidgetState>, Condvar)>) {
    let (lock, cvar) = &*widget;
    loop {
        let state_copy = {
            let mut guard = match lock.lock() {
                Ok(g) => g,
                Err(_) => return,
            };
            while !guard.enabled || guard.move_mode {
                guard = match cvar.wait(guard) {
                    Ok(g) => g,
                    Err(_) => return,
                };
            }
            guard.clone()
        };

        let is_covered = check_widget_covered_by_window(&app);
        let changed = {
            let Ok(mut guard) = lock.lock() else {
                return;
            };
            if guard.enabled && !guard.move_mode && guard.covered != is_covered {
                guard.covered = is_covered;
                true
            } else {
                false
            }
        };

        if changed {
            if let Some(ctrl) = app.try_state::<TrayAndWidgetController>() {
                ctrl.apply_widget_window_state();
            }
        } else if state_copy.enabled && !state_copy.covered && !state_copy.move_mode {
            // Keep widget gently pinned at HWND_BOTTOM (above desktop icons, behind normal windows)
            if let Some(win) = app.get_webview_window("sound_widget") {
                if let Ok(raw_hwnd) = win.hwnd() {
                    unsafe {
                        let _ = SetWindowPos(
                            HWND(raw_hwnd.0),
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
        }

        let guard = match lock.lock() {
            Ok(g) => g,
            Err(_) => return,
        };
        if guard.enabled && !guard.move_mode {
            let _ = cvar.wait_timeout(guard, Duration::from_millis(550));
        }
    }
}

fn check_widget_covered_by_window(app: &AppHandle) -> bool {
    let Some(win) = app.get_webview_window("sound_widget") else {
        return false;
    };
    let Ok(raw_self) = win.hwnd() else {
        return false;
    };
    let self_hwnd = HWND(raw_self.0);

    unsafe {
        let mut self_rect = RECT::default();
        if GetWindowRect(self_hwnd, &mut self_rect).is_err() {
            return false;
        }
        let fg = GetForegroundWindow();
        if fg.0.is_null() || fg == self_hwnd || !IsWindowVisible(fg).as_bool() || IsIconic(fg).as_bool() {
            return false;
        }

        let mut cls_buf = [0u16; 128];
        let len = GetClassNameW(fg, &mut cls_buf) as usize;
        let cls = String::from_utf16_lossy(&cls_buf[..len]);
        if matches!(
            cls.as_str(),
            "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd" | "NotifyIconOverflowWindow"
        ) {
            return false;
        }

        let mut fg_rect = RECT::default();
        if GetWindowRect(fg, &mut fg_rect).is_err() {
            return false;
        }

        // Check overlap between foreground window and desktop sound card
        let overlap_w = (self_rect.right.min(fg_rect.right) - self_rect.left.max(fg_rect.left)).max(0);
        let overlap_h = (self_rect.bottom.min(fg_rect.bottom) - self_rect.top.max(fg_rect.top)).max(0);
        let self_area = ((self_rect.right - self_rect.left).max(1) * (self_rect.bottom - self_rect.top).max(1)) as i64;
        let overlap_area = (overlap_w as i64) * (overlap_h as i64);
        overlap_area * 10 > self_area * 3
    }
}

fn toggle_tray_mixer_window(
    app: &AppHandle,
    click_x: f64,
    click_y: f64,
    tray_pos: tauri::Position,
    tray_size: tauri::Size,
) {
    let Some(win) = app.get_webview_window("tray_mixer") else {
        return;
    };
    let visible = win.is_visible().unwrap_or(false);
    if visible {
        hide_tray_mixer_window(app);
        return;
    }

    let (scr_w, scr_h) = unsafe {
        (
            GetSystemMetrics(SM_CXSCREEN).max(800),
            GetSystemMetrics(SM_CYSCREEN).max(600),
        )
    };
    let popup_w = 340i32;
    let popup_h = 420i32;

    let icon_phys_pos = tray_pos.to_physical::<f64>(1.0);
    let icon_phys_size = tray_size.to_physical::<f64>(1.0);
    let anchor_x = if icon_phys_pos.x > 0.0 {
        icon_phys_pos.x + icon_phys_size.width * 0.5
    } else {
        click_x
    };
    let anchor_y = if icon_phys_pos.y > 0.0 {
        icon_phys_pos.y
    } else {
        click_y
    };

    let x = (anchor_x - popup_w as f64 * 0.5)
        .round()
        .clamp(12.0, (scr_w - popup_w - 12).max(12) as f64) as i32;
    let y = if anchor_y > scr_h as f64 * 0.5 {
        (anchor_y - popup_h as f64 - 10.0)
            .round()
            .clamp(12.0, (scr_h - popup_h - 12).max(12) as f64) as i32
    } else {
        (anchor_y + 38.0)
            .round()
            .clamp(12.0, (scr_h - popup_h - 12).max(12) as f64) as i32
    };

    let _ = win.set_position(PhysicalPosition::new(x, y));
    if let Some(mixer) = app.try_state::<AudioMixerController>() {
        mixer.set_demand("tray_mixer", true);
    }
    let _ = win.show();
    let _ = win.set_focus();
    let _ = app.emit("tray-mixer-opened", true);
}

pub fn toggle_tray_mixer_near_corner(app: &AppHandle) {
    let Some(win) = app.get_webview_window("tray_mixer") else {
        return;
    };
    let visible = win.is_visible().unwrap_or(false);
    if visible {
        hide_tray_mixer_window(app);
        return;
    }

    let (scr_w, scr_h) = unsafe {
        (
            GetSystemMetrics(SM_CXSCREEN).max(800),
            GetSystemMetrics(SM_CYSCREEN).max(600),
        )
    };
    let popup_w = 340i32;
    let popup_h = 420i32;
    let x = (scr_w - popup_w - 28).max(12);
    let y = (scr_h - popup_h - 60).max(12);

    let _ = win.set_position(PhysicalPosition::new(x, y));
    if let Some(mixer) = app.try_state::<AudioMixerController>() {
        mixer.set_demand("tray_mixer", true);
    }
    let _ = win.show();
    let _ = win.set_focus();
    let _ = app.emit("tray-mixer-opened", true);
}

pub fn hide_tray_mixer_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("tray_mixer") {
        let _ = win.hide();
    }
    if let Some(mixer) = app.try_state::<AudioMixerController>() {
        mixer.set_demand("tray_mixer", false);
    }
}

#[tauri::command]
pub fn close_tray_mixer(app: AppHandle) {
    hide_tray_mixer_window(&app);
}

#[tauri::command]
pub fn open_sound_widget_move(controller: tauri::State<'_, TrayAndWidgetController>) {
    controller.set_widget_move_mode(true);
}

#[tauri::command]
pub fn close_sound_widget_move(controller: tauri::State<'_, TrayAndWidgetController>) {
    controller.set_widget_move_mode(false);
}

#[tauri::command]
pub fn update_sound_widget_position(app: AppHandle, x_pct: f64, y_pct: f64) -> Result<(), String> {
    let updated = {
        let state = app.state::<Mutex<AppConfig>>();
        let mut guard = state.lock().map_err(|_| "Lock error".to_string())?;
        guard.sound_desktop_x = x_pct.clamp(0.0, 96.0);
        guard.sound_desktop_y = y_pct.clamp(0.0, 92.0);
        guard.clone()
    };
    crate::config::save_config(&app, &updated)?;
    let _ = app.emit("config-changed", &updated);
    if let Some(ctrl) = app.try_state::<TrayAndWidgetController>() {
        ctrl.sync_from_config(&updated);
    }
    Ok(())
}

/// Generates a crisp white beamed eighth-note icon (32x32 RGBA) for the Windows system tray.
fn build_music_note_tray_icon() -> Image<'static> {
    let w = 32usize;
    let h = 32usize;
    let mut rgba = vec![0u8; w * h * 4];

    let mut set_px = |x: i32, y: i32, alpha: f32| {
        if x < 0 || y < 0 || x >= w as i32 || y >= h as i32 {
            return;
        }
        let idx = (y as usize * w + x as usize) * 4;
        let a = (alpha.clamp(0.0, 1.0) * 255.0).round() as u8;
        if a > rgba[idx + 3] {
            rgba[idx] = 248;
            rgba[idx + 1] = 248;
            rgba[idx + 2] = 250;
            rgba[idx + 3] = a;
        }
    };

    let draw_circle = |cx: f32, cy: f32, r: f32, set: &mut dyn FnMut(i32, i32, f32)| {
        for y in 0..h as i32 {
            for x in 0..w as i32 {
                let dx = x as f32 + 0.5 - cx;
                let dy = y as f32 + 0.5 - cy;
                let d = (dx * dx + dy * dy).sqrt();
                let a = (r + 0.7 - d).clamp(0.0, 1.0);
                if a > 0.0 {
                    set(x, y, a);
                }
            }
        }
    };

    let draw_rect = |x0: f32, y0: f32, x1: f32, y1: f32, set: &mut dyn FnMut(i32, i32, f32)| {
        for y in 0..h as i32 {
            for x in 0..w as i32 {
                let px = x as f32 + 0.5;
                let py = y as f32 + 0.5;
                if px >= x0 && px <= x1 && py >= y0 && py <= y1 {
                    set(x, y, 1.0);
                }
            }
        }
    };

    // Two beamed eighth notes
    draw_circle(9.0, 23.0, 3.8, &mut set_px);
    draw_circle(22.0, 21.0, 3.8, &mut set_px);
    draw_rect(10.8, 7.5, 13.0, 23.0, &mut set_px);
    draw_rect(23.8, 5.5, 26.0, 21.0, &mut set_px);
    // Angled top beam
    for x in 11..=26 {
        let t = (x as f32 - 11.0) / 15.0;
        let top_y = 7.5 - t * 2.0;
        for y in (top_y.floor() as i32)..=((top_y + 3.6).ceil() as i32) {
            let py = y as f32 + 0.5;
            if py >= top_y && py <= top_y + 3.2 {
                set_px(x, y, 1.0);
            }
        }
    }

    Image::new_owned(rgba, w as u32, h as u32)
}
