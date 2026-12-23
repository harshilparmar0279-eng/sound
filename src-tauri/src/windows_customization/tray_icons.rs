use crate::windows_customization::taskbar_transparency::collect_taskbar_hwnds;
use serde_json::Value;
use windows::core::w;
use windows::Win32::Foundation::{BOOL, HWND, LPARAM};
use windows::Win32::UI::WindowsAndMessaging::{
    EnumChildWindows, FindWindowExW, GetClassNameW, ShowWindow, SW_HIDE, SW_SHOW,
};

#[derive(Debug, Clone)]
pub struct TrayIconsSettings {
    pub enabled: bool,
    pub hide_app_icons: bool,
    pub hide_quick_settings: bool,
    pub hide_input_lang: bool,
}

impl Default for TrayIconsSettings {
    fn default() -> Self {
        Self {
            enabled: false,
            hide_app_icons: true,
            hide_quick_settings: false,
            hide_input_lang: false,
        }
    }
}

pub fn parse_tray_icons_settings(wc: &Value) -> TrayIconsSettings {
    let mut s = TrayIconsSettings::default();
    let Some(ti) = wc.get("tray_icons").and_then(|v| v.as_object()) else {
        return s;
    };
    s.enabled = ti.get("enabled").and_then(|b| b.as_bool()).unwrap_or(false);
    s.hide_app_icons = ti.get("hide_app_icons").and_then(|b| b.as_bool()).unwrap_or(true);
    s.hide_quick_settings = ti.get("hide_quick_settings").and_then(|b| b.as_bool()).unwrap_or(false);
    s.hide_input_lang = ti.get("hide_input_lang").and_then(|b| b.as_bool()).unwrap_or(false);
    s
}

struct TrayEnumCtx {
    show_app_icons: bool,
    show_quick_settings: bool,
    show_input_lang: bool,
}

unsafe extern "system" fn enum_tray_child(hwnd: HWND, lparam: LPARAM) -> BOOL {
    let ctx = &*(lparam.0 as *const TrayEnumCtx);
    let mut buf = [0u16; 96];
    let len = GetClassNameW(hwnd, &mut buf);
    if len <= 0 {
        return BOOL(1);
    }
    let cls = String::from_utf16_lossy(&buf[..len as usize]);

    // Strictly preserve the clock at all times
    if cls == "TrayClockWClass" || cls == "ClockButton" {
        let _ = ShowWindow(hwnd, SW_SHOW);
        return BOOL(1);
    }

    if cls == "Button" || cls == "SysPager" || cls == "ToolbarWindow32" {
        let _ = ShowWindow(hwnd, if ctx.show_app_icons { SW_SHOW } else { SW_HIDE });
    } else if cls == "TrayInputSwitchWClass" || cls == "InputIndicator" {
        let _ = ShowWindow(hwnd, if ctx.show_input_lang { SW_SHOW } else { SW_HIDE });
    } else if cls == "ControlCenter" || cls == "TrayShowDesktopButtonWClass" {
        let _ = ShowWindow(hwnd, if ctx.show_quick_settings { SW_SHOW } else { SW_HIDE });
    }

    BOOL(1)
}

pub fn apply_tray_icons(s: &TrayIconsSettings) {
    let ctx = TrayEnumCtx {
        show_app_icons: !(s.enabled && s.hide_app_icons),
        show_quick_settings: !(s.enabled && s.hide_quick_settings),
        show_input_lang: !(s.enabled && s.hide_input_lang),
    };

    for tb_hwnd in collect_taskbar_hwnds() {
        unsafe {
            if let Ok(tray_notify) = FindWindowExW(tb_hwnd, HWND::default(), w!("TrayNotifyWnd"), None) {
                if !tray_notify.0.is_null() {
                    let _ = EnumChildWindows(
                        tray_notify,
                        Some(enum_tray_child),
                        LPARAM(&ctx as *const TrayEnumCtx as isize),
                    );
                }
            }
        }
    }
}

pub fn restore_tray_icons() {
    apply_tray_icons(&TrayIconsSettings {
        enabled: false,
        hide_app_icons: false,
        hide_quick_settings: false,
        hide_input_lang: false,
    });
}
