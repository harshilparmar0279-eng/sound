use crate::windows_customization::taskbar_transparency::{
    set_window_composition_attribute, AccentPolicy, WindowCompositionAttribData,
};
use serde_json::Value;
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::Duration;
use windows::core::w;
use windows::Win32::Foundation::{BOOL, HWND, RECT};
use windows::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWINDOWATTRIBUTE};
use windows::Win32::Graphics::Gdi::{CreateRoundRectRgn, SetWindowRgn, HRGN};
use windows::Win32::System::Registry::{
    RegCloseKey, RegOpenKeyExW, RegQueryValueExW, RegSetValueExW, HKEY, HKEY_CURRENT_USER,
    KEY_READ, KEY_WRITE, REG_DWORD,
};
use windows::Win32::UI::Accessibility::{SetWinEventHook, UnhookWinEvent, HWINEVENTHOOK};
use windows::Win32::UI::WindowsAndMessaging::{
    DispatchMessageW, GetClassNameW, GetForegroundWindow, GetWindowRect, GetWindowTextW,
    IsWindowVisible, PeekMessageW, TranslateMessage, EVENT_OBJECT_SHOW, EVENT_SYSTEM_FOREGROUND,
    MSG, PM_REMOVE, WINEVENT_OUTOFCONTEXT, WINEVENT_SKIPOWNPROCESS,
};

const WCA_ACCENT_POLICY: u32 = 19;
const ACCENT_DISABLED: u32 = 0;
const ACCENT_ENABLE_TRANSPARENTGRADIENT: u32 = 2;
const ACCENT_ENABLE_ACRYLICBLURBEHIND: u32 = 4;

#[derive(Debug, Clone)]
pub struct StartMenuSettings {
    pub enabled: bool,
    pub background: String, // "windows" | "acrylic" | "clear"
    pub transparency: u8,
    pub wallpaper_color: bool,
    pub corners: i32,
    pub hide_recommended: bool,
    pub hide_search: bool,
    pub hide_account: bool,
    pub hide_power: bool,
}

impl Default for StartMenuSettings {
    fn default() -> Self {
        Self {
            enabled: false,
            background: "acrylic".to_string(),
            transparency: 60,
            wallpaper_color: false,
            corners: 12,
            hide_recommended: false,
            hide_search: false,
            hide_account: false,
            hide_power: false,
        }
    }
}

pub fn parse_start_menu_settings(wc: &Value) -> StartMenuSettings {
    let mut s = StartMenuSettings::default();
    let Some(sm) = wc.get("start_menu").and_then(|v| v.as_object()) else {
        return s;
    };
    s.enabled = sm.get("enabled").and_then(|b| b.as_bool()).unwrap_or(false);
    s.background = sm.get("background").and_then(|v| v.as_str()).unwrap_or("acrylic").to_string();
    s.transparency = sm.get("transparency").and_then(|n| n.as_u64()).unwrap_or(60).min(100) as u8;
    s.wallpaper_color = sm.get("wallpaper_color").and_then(|b| b.as_bool()).unwrap_or(false);
    s.corners = sm.get("corners").and_then(|n| n.as_i64()).unwrap_or(12).clamp(0, 32) as i32;
    s.hide_recommended = sm.get("hide_recommended").and_then(|b| b.as_bool()).unwrap_or(false);
    s.hide_search = sm.get("hide_search").and_then(|b| b.as_bool()).unwrap_or(false);
    s.hide_account = sm.get("hide_account").and_then(|b| b.as_bool()).unwrap_or(false);
    s.hide_power = sm.get("hide_power").and_then(|b| b.as_bool()).unwrap_or(false);
    s
}

#[derive(Default)]
struct SavedStartReg {
    orig_track_docs: Option<u32>,
}

fn read_dword(subkey: windows::core::PCWSTR, val: windows::core::PCWSTR) -> Option<u32> {
    unsafe {
        let mut hk = HKEY::default();
        if RegOpenKeyExW(HKEY_CURRENT_USER, subkey, 0, KEY_READ, &mut hk).is_err() {
            return None;
        }
        let mut d = 0u32;
        let mut sz = 4u32;
        let ok = RegQueryValueExW(hk, val, None, None, Some(&mut d as *mut u32 as *mut u8), Some(&mut sz)).is_ok();
        let _ = RegCloseKey(hk);
        if ok { Some(d) } else { None }
    }
}

fn write_dword(subkey: windows::core::PCWSTR, val: windows::core::PCWSTR, d: u32) {
    unsafe {
        let mut hk = HKEY::default();
        if RegOpenKeyExW(HKEY_CURRENT_USER, subkey, 0, KEY_WRITE, &mut hk).is_ok() {
            let bytes = d.to_le_bytes();
            let _ = RegSetValueExW(hk, val, 0, REG_DWORD, Some(&bytes));
            let _ = RegCloseKey(hk);
        }
    }
}

fn find_start_menu_hwnd() -> Option<HWND> {
    unsafe {
        let fg = GetForegroundWindow();
        if !fg.0.is_null() && IsWindowVisible(fg).as_bool() {
            let mut cls = [0u16; 96];
            let len = GetClassNameW(fg, &mut cls);
            let cls_s = String::from_utf16_lossy(&cls[..len as usize]);
            if cls_s == "Windows.UI.Core.CoreWindow" {
                let mut ttl = [0u16; 64];
                let tlen = GetWindowTextW(fg, &mut ttl);
                let ttl_s = String::from_utf16_lossy(&ttl[..tlen as usize]).to_lowercase();
                if ttl_s.contains("start") {
                    return Some(fg);
                }
            }
        }
    }
    None
}

fn style_start_hwnd(hwnd: HWND, st: &StartMenuSettings) {
    let alpha = (((100 - st.transparency.min(100)) as u32) * 255 / 100).max(2);
    let tint_bgr: u32 = if st.wallpaper_color { 0x002A1E18 } else { 0x00141210 };
    let abgr = (alpha << 24) | tint_bgr;

    let accent_state = match st.background.as_str() {
        "windows" => ACCENT_DISABLED,
        "clear" => ACCENT_ENABLE_TRANSPARENTGRADIENT,
        _ => ACCENT_ENABLE_ACRYLICBLURBEHIND,
    };

    let mut policy = AccentPolicy {
        accent_state,
        accent_flags: if accent_state == ACCENT_DISABLED { 0 } else { 2 },
        gradient_color: if accent_state == ACCENT_DISABLED { 0 } else { abgr },
        animation_id: 0,
    };
    let mut data = WindowCompositionAttribData {
        attrib: WCA_ACCENT_POLICY,
        pv_data: &mut policy as *mut AccentPolicy as *mut core::ffi::c_void,
        cb_data: std::mem::size_of::<AccentPolicy>(),
    };

    unsafe {
        let _ = set_window_composition_attribute(hwnd, &mut data);
        let mut rc = RECT::default();
        if GetWindowRect(hwnd, &mut rc).is_ok() && st.corners > 0 {
            let w = (rc.right - rc.left).max(1);
            let h = (rc.bottom - rc.top).max(1);
            let r = st.corners * 2;
            let rgn = CreateRoundRectRgn(0, 0, w, h, r, r);
            if !rgn.is_invalid() {
                let _ = SetWindowRgn(hwnd, rgn, true);
            }
        }
        let pref: u32 = if st.corners > 0 { 2 } else { 0 };
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWINDOWATTRIBUTE(33),
            &pref as *const u32 as *const core::ffi::c_void,
            4,
        );
    }
}

pub struct StartMenuStylerController {
    shared: Arc<(Mutex<StartMenuSettings>, Condvar)>,
    saved_reg: Arc<Mutex<SavedStartReg>>,
}

impl StartMenuStylerController {
    pub fn start() -> Self {
        let shared = Arc::new((Mutex::new(StartMenuSettings::default()), Condvar::new()));
        let saved_reg = Arc::new(Mutex::new(SavedStartReg::default()));
        let w_shared = Arc::clone(&shared);
        thread::Builder::new()
            .name("wc-start-menu-styler".to_string())
            .spawn(move || run_start_menu_worker(w_shared))
            .ok();
        Self { shared, saved_reg }
    }

    pub fn update(&self, settings: StartMenuSettings) {
        let adv = w!(r"Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced");
        if let Ok(mut reg) = self.saved_reg.lock() {
            if settings.enabled && settings.hide_recommended {
                if reg.orig_track_docs.is_none() {
                    reg.orig_track_docs = read_dword(adv, w!("Start_TrackDocs"));
                }
                write_dword(adv, w!("Start_TrackDocs"), 0);
            } else if let Some(orig) = reg.orig_track_docs.take() {
                write_dword(adv, w!("Start_TrackDocs"), orig);
            }
        }

        let (lock, cvar) = &*self.shared;
        if let Ok(mut guard) = lock.lock() {
            *guard = settings;
            cvar.notify_all();
        }
    }

    pub fn cleanup(&self) {
        let adv = w!(r"Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced");
        if let Ok(mut reg) = self.saved_reg.lock() {
            if let Some(orig) = reg.orig_track_docs.take() {
                write_dword(adv, w!("Start_TrackDocs"), orig);
            }
        }
        let (lock, cvar) = &*self.shared;
        if let Ok(mut guard) = lock.lock() {
            guard.enabled = false;
            cvar.notify_all();
        }
        if let Some(hwnd) = find_start_menu_hwnd() {
            unsafe {
                let _ = SetWindowRgn(hwnd, HRGN::default(), true);
            }
        }
    }
}

unsafe extern "system" fn sm_hook_cb(
    _h: HWINEVENTHOOK,
    _e: u32,
    _hw: HWND,
    _o: i32,
    _c: i32,
    _t: u32,
    _tm: u32,
) {
}

fn run_start_menu_worker(shared: Arc<(Mutex<StartMenuSettings>, Condvar)>) {
    let hook = unsafe {
        SetWinEventHook(
            EVENT_SYSTEM_FOREGROUND,
            EVENT_OBJECT_SHOW,
            None,
            Some(sm_hook_cb),
            0,
            0,
            WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS,
        )
    };
    let (lock, cvar) = &*shared;

    loop {
        let st = {
            let mut guard = match lock.lock() {
                Ok(g) => g,
                Err(_) => break,
            };
            while !guard.enabled {
                guard = match cvar.wait(guard) {
                    Ok(g) => g,
                    Err(_) => return,
                };
            }
            guard.clone()
        };

        unsafe {
            let mut msg = MSG::default();
            while PeekMessageW(&mut msg, HWND::default(), 0, 0, PM_REMOVE).as_bool() {
                let _ = TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
        }

        if let Some(hwnd) = find_start_menu_hwnd() {
            style_start_hwnd(hwnd, &st);
        }

        thread::sleep(Duration::from_millis(110));
    }

    unsafe {
        if !hook.is_invalid() {
            let _ = UnhookWinEvent(hook);
        }
    }
}
