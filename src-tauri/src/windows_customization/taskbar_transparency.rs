use serde_json::Value;
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::Duration;
use windows::core::{s, w};
use windows::Win32::Foundation::{BOOL, HWND, LPARAM, RECT};
use windows::Win32::System::LibraryLoader::{GetModuleHandleW, GetProcAddress};
use windows::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWINDOWATTRIBUTE};
use windows::Win32::Graphics::Gdi::{
    GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST,
};
use windows::Win32::UI::Accessibility::{SetWinEventHook, UnhookWinEvent, HWINEVENTHOOK};
use windows::Win32::UI::WindowsAndMessaging::{
    DispatchMessageW, EnumWindows, FindWindowW, GetClassNameW, GetForegroundWindow,
    GetWindowRect, GetWindowTextW, IsWindowVisible, IsZoomed, PeekMessageW, ShowWindow,
    TranslateMessage, EVENT_OBJECT_HIDE, EVENT_OBJECT_SHOW, EVENT_SYSTEM_FOREGROUND,
    EVENT_SYSTEM_MOVESIZEEND, MSG, PM_REMOVE, SW_HIDE, SW_SHOW, WINEVENT_OUTOFCONTEXT,
    WINEVENT_SKIPOWNPROCESS,
};

const WCA_ACCENT_POLICY: u32 = 19;
const ACCENT_DISABLED: u32 = 0;
const ACCENT_ENABLE_GRADIENT: u32 = 1;
const ACCENT_ENABLE_TRANSPARENTGRADIENT: u32 = 2;
const ACCENT_ENABLE_BLURBEHIND: u32 = 3;
const ACCENT_ENABLE_ACRYLICBLURBEHIND: u32 = 4;

#[repr(C)]
pub struct AccentPolicy {
    pub accent_state: u32,
    pub accent_flags: u32,
    pub gradient_color: u32,
    pub animation_id: u32,
}

#[repr(C)]
pub struct WindowCompositionAttribData {
    pub attrib: u32,
    pub pv_data: *mut core::ffi::c_void,
    pub cb_data: usize,
}

pub unsafe fn set_window_composition_attribute(
    hwnd: HWND,
    data: *mut WindowCompositionAttribData,
) -> BOOL {
    type FnSetWca = unsafe extern "system" fn(HWND, *mut WindowCompositionAttribData) -> BOOL;
    if let Ok(hmod) = GetModuleHandleW(w!("user32.dll")) {
        if let Some(proc) = GetProcAddress(hmod, s!("SetWindowCompositionAttribute")) {
            let func: FnSetWca = std::mem::transmute(proc);
            return func(hwnd, data);
        }
    }
    BOOL(0)
}

#[derive(Debug, Clone, PartialEq)]
pub struct RuleLook {
    pub enabled: bool,
    pub look: String,
    pub color: String,
    pub opacity: u8,
}

impl Default for RuleLook {
    fn default() -> Self {
        Self {
            enabled: false,
            look: "acrylic".to_string(),
            color: "#000000".to_string(),
            opacity: 80,
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct TransparencySettings {
    pub enabled: bool,
    pub look: String,
    pub color: String,
    pub opacity: u8,
    pub hide_line: bool,
    pub hide_taskbar: bool,
    pub rule_window_open: RuleLook,
    pub rule_maximized: RuleLook,
    pub rule_start_open: RuleLook,
    pub rule_search_open: RuleLook,
    pub rule_task_view_open: RuleLook,
    pub album_hex: String,
    pub beat_bass: f32,
}

impl Default for TransparencySettings {
    fn default() -> Self {
        Self {
            enabled: false,
            look: "clear".to_string(),
            color: "#000000".to_string(),
            opacity: 0,
            hide_line: false,
            hide_taskbar: false,
            rule_window_open: RuleLook {
                enabled: false,
                look: "blur".to_string(),
                color: "#000000".to_string(),
                opacity: 60,
            },
            rule_maximized: RuleLook {
                enabled: true,
                look: "acrylic".to_string(),
                color: "#000000".to_string(),
                opacity: 80,
            },
            rule_start_open: RuleLook {
                enabled: false,
                look: "acrylic".to_string(),
                color: "#000000".to_string(),
                opacity: 85,
            },
            rule_search_open: RuleLook {
                enabled: false,
                look: "acrylic".to_string(),
                color: "#000000".to_string(),
                opacity: 85,
            },
            rule_task_view_open: RuleLook {
                enabled: false,
                look: "blur".to_string(),
                color: "#000000".to_string(),
                opacity: 70,
            },
            album_hex: "#1f2937".to_string(),
            beat_bass: 0.0,
        }
    }
}

fn parse_rule(v: Option<&Value>, def: RuleLook) -> RuleLook {
    let Some(obj) = v.and_then(|x| x.as_object()) else {
        return def;
    };
    RuleLook {
        enabled: obj.get("enabled").and_then(|b| b.as_bool()).unwrap_or(def.enabled),
        look: obj
            .get("look")
            .and_then(|s| s.as_str())
            .unwrap_or(&def.look)
            .to_string(),
        color: obj
            .get("color")
            .and_then(|s| s.as_str())
            .unwrap_or(&def.color)
            .to_string(),
        opacity: obj
            .get("opacity")
            .and_then(|n| n.as_u64())
            .map(|n| n.min(100) as u8)
            .unwrap_or(def.opacity),
    }
}

pub fn parse_transparency_settings(wc: &Value, album_hex: String) -> TransparencySettings {
    let mut s = TransparencySettings::default();
    s.album_hex = album_hex;
    let Some(tt) = wc.get("transparent_taskbar").and_then(|v| v.as_object()) else {
        return s;
    };
    s.enabled = tt.get("enabled").and_then(|b| b.as_bool()).unwrap_or(false);
    s.look = tt
        .get("look")
        .and_then(|v| v.as_str())
        .unwrap_or("clear")
        .to_string();
    s.color = tt
        .get("color")
        .and_then(|v| v.as_str())
        .unwrap_or("#000000")
        .to_string();
    s.opacity = tt
        .get("opacity")
        .and_then(|n| n.as_u64())
        .map(|n| n.min(100) as u8)
        .unwrap_or(0);
    s.hide_line = tt.get("hide_line").and_then(|b| b.as_bool()).unwrap_or(false);
    s.hide_taskbar = tt.get("hide_taskbar").and_then(|b| b.as_bool()).unwrap_or(false);
    s.rule_window_open = parse_rule(tt.get("rule_window_open"), s.rule_window_open);
    s.rule_maximized = parse_rule(tt.get("rule_maximized"), s.rule_maximized);
    s.rule_start_open = parse_rule(tt.get("rule_start_open"), s.rule_start_open);
    s.rule_search_open = parse_rule(tt.get("rule_search_open"), s.rule_search_open);
    s.rule_task_view_open = parse_rule(tt.get("rule_task_view_open"), s.rule_task_view_open);
    s
}

pub fn collect_taskbar_hwnds() -> Vec<HWND> {
    let mut list = Vec::new();
    unsafe {
        if let Ok(primary) = FindWindowW(w!("Shell_TrayWnd"), None) {
            if !primary.0.is_null() {
                list.push(primary);
            }
        }
        unsafe extern "system" fn enum_sec(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let mut buf = [0u16; 64];
            let len = GetClassNameW(hwnd, &mut buf);
            if len > 0 {
                let cls = String::from_utf16_lossy(&buf[..len as usize]);
                if cls == "Shell_SecondaryTrayWnd" {
                    let vec_ptr = lparam.0 as *mut Vec<HWND>;
                    (*vec_ptr).push(hwnd);
                }
            }
            BOOL(1)
        }
        let _ = EnumWindows(Some(enum_sec), LPARAM(&mut list as *mut Vec<HWND> as isize));
    }
    list
}

fn hex_to_rgb(hex: &str) -> (u8, u8, u8) {
    let clean = hex.trim().trim_start_matches('#');
    if clean.len() == 6 {
        let r = u8::from_str_radix(&clean[0..2], 16).unwrap_or(0);
        let g = u8::from_str_radix(&clean[2..4], 16).unwrap_or(0);
        let b = u8::from_str_radix(&clean[4..6], 16).unwrap_or(0);
        return (r, g, b);
    }
    (0, 0, 0)
}

fn abgr_color(rgb: (u8, u8, u8), opacity_pct: u8) -> u32 {
    let alpha = ((opacity_pct.min(100) as u32) * 255 / 100).max(1);
    (alpha << 24) | ((rgb.2 as u32) << 16) | ((rgb.1 as u32) << 8) | (rgb.0 as u32)
}

fn apply_accent_to_hwnd(hwnd: HWND, look: &str, color_hex: &str, opacity: u8, hide_line: bool, album_hex: &str, beat_bass: f32) {
    let (state, rgb, eff_opacity) = match look {
        "normal" => (ACCENT_DISABLED, (0, 0, 0), 0),
        "opaque" => (ACCENT_ENABLE_GRADIENT, hex_to_rgb(color_hex), opacity.max(92)),
        "clear" => (
            ACCENT_ENABLE_TRANSPARENTGRADIENT,
            hex_to_rgb(color_hex),
            if opacity == 0 { 1 } else { opacity },
        ),
        "blur" => (ACCENT_ENABLE_BLURBEHIND, hex_to_rgb(color_hex), opacity.max(12)),
        "acrylic" => (ACCENT_ENABLE_ACRYLICBLURBEHIND, hex_to_rgb(color_hex), opacity.max(18)),
        "album" => (ACCENT_ENABLE_ACRYLICBLURBEHIND, hex_to_rgb(album_hex), opacity.max(42)),
        "beat" => {
            let base = hex_to_rgb(album_hex);
            let boost = (beat_bass.clamp(0.0, 1.0) * 55.0) as u8;
            let pulsed = (
                base.0.saturating_add(boost),
                base.1.saturating_add(boost / 2),
                base.2.saturating_add(boost),
            );
            let op = (opacity.max(25) as f32 + beat_bass.clamp(0.0, 1.0) * 35.0).min(95.0) as u8;
            (ACCENT_ENABLE_ACRYLICBLURBEHIND, pulsed, op)
        }
        _ => (ACCENT_ENABLE_TRANSPARENTGRADIENT, hex_to_rgb(color_hex), 1),
    };

    let flags = if hide_line { 0 } else { 2 };
    let mut policy = AccentPolicy {
        accent_state: state,
        accent_flags: if state == ACCENT_DISABLED { 0 } else { flags },
        gradient_color: if state == ACCENT_DISABLED {
            0
        } else {
            abgr_color(rgb, eff_opacity)
        },
        animation_id: 0,
    };

    let mut data = WindowCompositionAttribData {
        attrib: WCA_ACCENT_POLICY,
        pv_data: &mut policy as *mut AccentPolicy as *mut core::ffi::c_void,
        cb_data: std::mem::size_of::<AccentPolicy>(),
    };

    unsafe {
        let _ = set_window_composition_attribute(hwnd, &mut data);
        if hide_line {
            let border_none: u32 = 0xFFFFFFFE; // DWMWA_COLOR_NONE
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWINDOWATTRIBUTE(34), // DWMWA_BORDER_COLOR
                &border_none as *const u32 as *const core::ffi::c_void,
                std::mem::size_of::<u32>() as u32,
            );
        }
    }
}

#[derive(Default)]
struct ContextFlags {
    window_open: bool,
    maximized: bool,
    start_open: bool,
    search_open: bool,
    task_view_open: bool,
}

fn detect_context_flags() -> ContextFlags {
    let mut flags = ContextFlags::default();
    unsafe {
        let fg = GetForegroundWindow();
        if !fg.0.is_null() && IsWindowVisible(fg).as_bool() {
            let mut cls_buf = [0u16; 128];
            let len = GetClassNameW(fg, &mut cls_buf);
            let cls = String::from_utf16_lossy(&cls_buf[..len as usize]);

            let mut title_buf = [0u16; 128];
            let tlen = GetWindowTextW(fg, &mut title_buf);
            let title = String::from_utf16_lossy(&title_buf[..tlen as usize]).to_lowercase();

            if cls == "Windows.UI.Core.CoreWindow" {
                if title.contains("start") {
                    flags.start_open = true;
                } else if title.contains("search") {
                    flags.search_open = true;
                }
            } else if cls == "XamlExplorerHostIslandWindow" || cls == "MultitaskingViewFrame" {
                flags.task_view_open = true;
            } else if cls != "Progman" && cls != "WorkerW" && cls != "Shell_TrayWnd" && cls != "Shell_SecondaryTrayWnd" {
                flags.window_open = true;
                if IsZoomed(fg).as_bool() {
                    flags.maximized = true;
                } else {
                    let mut rc = RECT::default();
                    if GetWindowRect(fg, &mut rc).is_ok() {
                        let mon = MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST);
                        let mut mi = MONITORINFO {
                            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                            ..Default::default()
                        };
                        if GetMonitorInfoW(mon, &mut mi).as_bool() {
                            let mr = mi.rcMonitor;
                            if rc.left <= mr.left && rc.top <= mr.top && rc.right >= mr.right && rc.bottom >= mr.bottom {
                                flags.maximized = true;
                            }
                        }
                    }
                }
            }
        }
    }
    flags
}

pub fn restore_taskbar_defaults() {
    for hwnd in collect_taskbar_hwnds() {
        unsafe {
            let _ = ShowWindow(hwnd, SW_SHOW);
        }
        apply_accent_to_hwnd(hwnd, "normal", "#000000", 0, false, "#000000", 0.0);
    }
}

pub struct TaskbarTransparencyController {
    shared: Arc<(Mutex<TransparencySettings>, Condvar)>,
}

impl TaskbarTransparencyController {
    pub fn start() -> Self {
        let shared = Arc::new((Mutex::new(TransparencySettings::default()), Condvar::new()));
        let worker_shared = Arc::clone(&shared);

        thread::Builder::new()
            .name("wc-taskbar-transparency".to_string())
            .spawn(move || run_transparency_worker(worker_shared))
            .ok();

        Self { shared }
    }

    pub fn update(&self, settings: TransparencySettings) {
        let (lock, cvar) = &*self.shared;
        if let Ok(mut guard) = lock.lock() {
            *guard = settings;
            cvar.notify_all();
        }
    }

    pub fn update_beat(&self, bass: f32) {
        let (lock, cvar) = &*self.shared;
        if let Ok(mut guard) = lock.lock() {
            if guard.enabled && guard.look == "beat" {
                guard.beat_bass = bass;
                cvar.notify_all();
            }
        }
    }

    pub fn cleanup(&self) {
        let (lock, cvar) = &*self.shared;
        if let Ok(mut guard) = lock.lock() {
            guard.enabled = false;
            guard.hide_taskbar = false;
            cvar.notify_all();
        }
        restore_taskbar_defaults();
    }
}

unsafe extern "system" fn win_event_cb(
    _hook: HWINEVENTHOOK,
    _event: u32,
    _hwnd: HWND,
    _id_object: i32,
    _id_child: i32,
    _id_event_thread: u32,
    _dwms_event_time: u32,
) {
    // Message wake triggers re-evaluation on the worker loop
}

fn run_transparency_worker(shared: Arc<(Mutex<TransparencySettings>, Condvar)>) {
    let hook = unsafe {
        SetWinEventHook(
            EVENT_SYSTEM_FOREGROUND,
            EVENT_OBJECT_HIDE,
            None,
            Some(win_event_cb),
            0,
            0,
            WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS,
        )
    };
    let hook2 = unsafe {
        SetWinEventHook(
            EVENT_SYSTEM_MOVESIZEEND,
            EVENT_SYSTEM_MOVESIZEEND,
            None,
            Some(win_event_cb),
            0,
            0,
            WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS,
        )
    };
    let _ = (EVENT_OBJECT_SHOW, hook2);

    let (lock, cvar) = &*shared;
    let mut was_active = false;
    let mut was_hidden = false;

    loop {
        let st = {
            let mut guard = match lock.lock() {
                Ok(g) => g,
                Err(_) => break,
            };
            while !guard.enabled && !guard.hide_taskbar {
                if was_active || was_hidden {
                    was_active = false;
                    was_hidden = false;
                    drop(guard);
                    restore_taskbar_defaults();
                    guard = match lock.lock() {
                        Ok(g) => g,
                        Err(_) => return,
                    };
                    continue;
                }
                guard = match cvar.wait(guard) {
                    Ok(g) => g,
                    Err(_) => return,
                };
            }
            guard.clone()
        };

        // Pump any pending WinEvent messages
        unsafe {
            let mut msg = MSG::default();
            while PeekMessageW(&mut msg, HWND::default(), 0, 0, PM_REMOVE).as_bool() {
                let _ = TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
        }

        let hwnds = collect_taskbar_hwnds();
        if st.hide_taskbar {
            was_hidden = true;
            for hwnd in &hwnds {
                unsafe {
                    let _ = ShowWindow(*hwnd, SW_HIDE);
                }
            }
        } else if was_hidden {
            was_hidden = false;
            for hwnd in &hwnds {
                unsafe {
                    let _ = ShowWindow(*hwnd, SW_SHOW);
                }
            }
        }

        if st.enabled && !st.hide_taskbar {
            was_active = true;
            let ctx = detect_context_flags();
            // Lowest in the list wins: Task View > Search > Start > Maximized > Window Open > Desktop
            let (look, color, opacity) = if st.rule_task_view_open.enabled && ctx.task_view_open {
                (
                    st.rule_task_view_open.look.as_str(),
                    st.rule_task_view_open.color.as_str(),
                    st.rule_task_view_open.opacity,
                )
            } else if st.rule_search_open.enabled && ctx.search_open {
                (
                    st.rule_search_open.look.as_str(),
                    st.rule_search_open.color.as_str(),
                    st.rule_search_open.opacity,
                )
            } else if st.rule_start_open.enabled && ctx.start_open {
                (
                    st.rule_start_open.look.as_str(),
                    st.rule_start_open.color.as_str(),
                    st.rule_start_open.opacity,
                )
            } else if st.rule_maximized.enabled && ctx.maximized {
                (
                    st.rule_maximized.look.as_str(),
                    st.rule_maximized.color.as_str(),
                    st.rule_maximized.opacity,
                )
            } else if st.rule_window_open.enabled && ctx.window_open {
                (
                    st.rule_window_open.look.as_str(),
                    st.rule_window_open.color.as_str(),
                    st.rule_window_open.opacity,
                )
            } else {
                (st.look.as_str(), st.color.as_str(), st.opacity)
            };

            for hwnd in &hwnds {
                apply_accent_to_hwnd(
                    *hwnd,
                    look,
                    color,
                    opacity,
                    st.hide_line,
                    &st.album_hex,
                    st.beat_bass,
                );
            }
        } else if was_active && !st.enabled {
            was_active = false;
            for hwnd in &hwnds {
                apply_accent_to_hwnd(*hwnd, "normal", "#000000", 0, false, "#000000", 0.0);
            }
        }

        let sleep_ms = if st.enabled && st.look == "beat" { 35 } else { 140 };
        thread::sleep(Duration::from_millis(sleep_ms));
    }

    unsafe {
        if !hook.is_invalid() {
            let _ = UnhookWinEvent(hook);
        }
        if !hook2.is_invalid() {
            let _ = UnhookWinEvent(hook2);
        }
    }
}
