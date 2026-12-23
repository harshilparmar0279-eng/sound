use crate::windows_customization::taskbar_transparency::collect_taskbar_hwnds;
use serde_json::Value;
use std::sync::Mutex;
use windows::core::w;
use windows::Win32::Foundation::{HWND, LPARAM, RECT, WPARAM};
use windows::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWINDOWATTRIBUTE};
use windows::Win32::Graphics::Gdi::{CreateRoundRectRgn, SetWindowRgn, HRGN};
use windows::Win32::System::Registry::{
    RegCloseKey, RegOpenKeyExW, RegQueryValueExW, RegSetValueExW, HKEY, HKEY_CURRENT_USER,
    KEY_READ, KEY_WRITE, REG_DWORD,
};
use windows::Win32::UI::WindowsAndMessaging::{
    GetWindowRect, SendMessageTimeoutW, HWND_BROADCAST, SMTO_ABORTIFHUNG, WM_SETTINGCHANGE,
};

#[derive(Debug, Clone)]
pub struct StylerSettings {
    pub enabled: bool,
    pub corner_radius: i32,
    pub side_margin: i32,
    pub tb_margin: i32,
    pub outline: bool,
    pub hide_separator: bool,
    pub hide_search: bool,
    pub hide_task_view: bool,
}

impl Default for StylerSettings {
    fn default() -> Self {
        Self {
            enabled: false,
            corner_radius: 10,
            side_margin: 8,
            tb_margin: 4,
            outline: true,
            hide_separator: true,
            hide_search: false,
            hide_task_view: false,
        }
    }
}

pub fn parse_styler_settings(wc: &Value) -> StylerSettings {
    let mut s = StylerSettings::default();
    let Some(st) = wc.get("taskbar_styler").and_then(|v| v.as_object()) else {
        return s;
    };
    s.enabled = st.get("enabled").and_then(|b| b.as_bool()).unwrap_or(false);
    s.corner_radius = st.get("corner_radius").and_then(|n| n.as_i64()).unwrap_or(10).clamp(0, 24) as i32;
    s.side_margin = st.get("side_margin").and_then(|n| n.as_i64()).unwrap_or(8).clamp(0, 48) as i32;
    s.tb_margin = st.get("tb_margin").and_then(|n| n.as_i64()).unwrap_or(4).clamp(0, 16) as i32;
    s.outline = st.get("outline").and_then(|b| b.as_bool()).unwrap_or(true);
    s.hide_separator = st.get("hide_separator").and_then(|b| b.as_bool()).unwrap_or(true);
    s.hide_search = st.get("hide_search").and_then(|b| b.as_bool()).unwrap_or(false);
    s.hide_task_view = st.get("hide_task_view").and_then(|b| b.as_bool()).unwrap_or(false);
    s
}

#[derive(Default)]
struct SavedRegButtons {
    orig_search_mode: Option<u32>,
    orig_task_view: Option<u32>,
}

fn read_hkcu_dword(subkey: windows::core::PCWSTR, value_name: windows::core::PCWSTR) -> Option<u32> {
    unsafe {
        let mut hkey = HKEY::default();
        if RegOpenKeyExW(HKEY_CURRENT_USER, subkey, 0, KEY_READ, &mut hkey).is_err() {
            return None;
        }
        let mut data: u32 = 0;
        let mut size = std::mem::size_of::<u32>() as u32;
        let res = RegQueryValueExW(
            hkey,
            value_name,
            None,
            None,
            Some(&mut data as *mut u32 as *mut u8),
            Some(&mut size),
        );
        let _ = RegCloseKey(hkey);
        if res.is_ok() {
            Some(data)
        } else {
            None
        }
    }
}

fn write_hkcu_dword(subkey: windows::core::PCWSTR, value_name: windows::core::PCWSTR, val: u32) {
    unsafe {
        let mut hkey = HKEY::default();
        if RegOpenKeyExW(HKEY_CURRENT_USER, subkey, 0, KEY_WRITE, &mut hkey).is_ok() {
            let bytes = val.to_le_bytes();
            let _ = RegSetValueExW(hkey, value_name, 0, REG_DWORD, Some(&bytes));
            let _ = RegCloseKey(hkey);
        }
    }
}

fn broadcast_tray_settings() {
    unsafe {
        let mut res: usize = 0;
        let _ = SendMessageTimeoutW(
            HWND_BROADCAST,
            WM_SETTINGCHANGE,
            WPARAM(0),
            LPARAM(w!("TraySettings").as_ptr() as isize),
            SMTO_ABORTIFHUNG,
            120,
            Some(&mut res),
        );
    }
}

pub struct TaskbarStylerController {
    saved_reg: Mutex<SavedRegButtons>,
}

impl TaskbarStylerController {
    pub fn new() -> Self {
        Self {
            saved_reg: Mutex::new(SavedRegButtons::default()),
        }
    }

    pub fn apply(&self, s: &StylerSettings) {
        let hwnds = collect_taskbar_hwnds();
        if s.enabled {
            for hwnd in hwnds {
                unsafe {
                    let mut rc = RECT::default();
                    if GetWindowRect(hwnd, &mut rc).is_ok() {
                        let w = (rc.right - rc.left).max(1);
                        let h = (rc.bottom - rc.top).max(1);
                        if s.side_margin > 0 || s.tb_margin > 0 || s.corner_radius > 0 {
                            let left = s.side_margin.min(w / 4);
                            let top = s.tb_margin.min(h / 3);
                            let right = (w - s.side_margin).max(left + 20);
                            let bottom = (h - s.tb_margin).max(top + 12);
                            let r = (s.corner_radius * 2).max(0);
                            let rgn = CreateRoundRectRgn(left, top, right, bottom, r, r);
                            if !rgn.is_invalid() {
                                let _ = SetWindowRgn(hwnd, rgn, true);
                            }
                        } else {
                            let _ = SetWindowRgn(hwnd, HRGN::default(), true);
                        }
                    }

                    let corner_pref: u32 = if s.corner_radius > 0 { 2 } else { 0 };
                    let _ = DwmSetWindowAttribute(
                        hwnd,
                        DWMWINDOWATTRIBUTE(33), // DWMWA_WINDOW_CORNER_PREFERENCE
                        &corner_pref as *const u32 as *const core::ffi::c_void,
                        std::mem::size_of::<u32>() as u32,
                    );

                    if s.outline {
                        let border_col: u32 = 0x0048484E; // subtle hairline gray
                        let _ = DwmSetWindowAttribute(
                            hwnd,
                            DWMWINDOWATTRIBUTE(34),
                            &border_col as *const u32 as *const core::ffi::c_void,
                            std::mem::size_of::<u32>() as u32,
                        );
                    }
                }
            }

            // Handle Hide Buttons (Search / Task View)
            let search_key = w!(r"Software\Microsoft\Windows\CurrentVersion\Search");
            let adv_key = w!(r"Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced");
            let mut changed_reg = false;

            if let Ok(mut saved) = self.saved_reg.lock() {
                if s.hide_search {
                    if saved.orig_search_mode.is_none() {
                        saved.orig_search_mode = read_hkcu_dword(search_key, w!("SearchboxTaskbarMode"));
                    }
                    if read_hkcu_dword(search_key, w!("SearchboxTaskbarMode")) != Some(0) {
                        write_hkcu_dword(search_key, w!("SearchboxTaskbarMode"), 0);
                        changed_reg = true;
                    }
                } else if let Some(orig) = saved.orig_search_mode.take() {
                    write_hkcu_dword(search_key, w!("SearchboxTaskbarMode"), orig);
                    changed_reg = true;
                }

                if s.hide_task_view {
                    if saved.orig_task_view.is_none() {
                        saved.orig_task_view = read_hkcu_dword(adv_key, w!("ShowTaskViewButton"));
                    }
                    if read_hkcu_dword(adv_key, w!("ShowTaskViewButton")) != Some(0) {
                        write_hkcu_dword(adv_key, w!("ShowTaskViewButton"), 0);
                        changed_reg = true;
                    }
                } else if let Some(orig) = saved.orig_task_view.take() {
                    write_hkcu_dword(adv_key, w!("ShowTaskViewButton"), orig);
                    changed_reg = true;
                }
            }

            if changed_reg {
                broadcast_tray_settings();
            }
        } else {
            self.restore();
        }
    }

    pub fn restore(&self) {
        for hwnd in collect_taskbar_hwnds() {
            unsafe {
                let _ = SetWindowRgn(hwnd, HRGN::default(), true);
                let corner_pref: u32 = 0; // Default
                let _ = DwmSetWindowAttribute(
                    hwnd,
                    DWMWINDOWATTRIBUTE(33),
                    &corner_pref as *const u32 as *const core::ffi::c_void,
                    std::mem::size_of::<u32>() as u32,
                );
                let border_default: u32 = 0xFFFFFFFF; // DWMWA_COLOR_DEFAULT
                let _ = DwmSetWindowAttribute(
                    hwnd,
                    DWMWINDOWATTRIBUTE(34),
                    &border_default as *const u32 as *const core::ffi::c_void,
                    std::mem::size_of::<u32>() as u32,
                );
            }
        }

        let search_key = w!(r"Software\Microsoft\Windows\CurrentVersion\Search");
        let adv_key = w!(r"Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced");
        let mut changed_reg = false;
        if let Ok(mut saved) = self.saved_reg.lock() {
            if let Some(orig) = saved.orig_search_mode.take() {
                write_hkcu_dword(search_key, w!("SearchboxTaskbarMode"), orig);
                changed_reg = true;
            }
            if let Some(orig) = saved.orig_task_view.take() {
                write_hkcu_dword(adv_key, w!("ShowTaskViewButton"), orig);
                changed_reg = true;
            }
        }
        if changed_reg {
            broadcast_tray_settings();
        }
    }
}
