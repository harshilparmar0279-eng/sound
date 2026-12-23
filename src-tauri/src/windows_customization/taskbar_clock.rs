use crate::windows_customization::taskbar_transparency::collect_taskbar_hwnds;
use chrono::Local;
use serde::Serialize;
use serde_json::Value;
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use windows::core::w;
use windows::Win32::Foundation::HWND;
use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
use windows::Win32::UI::WindowsAndMessaging::{FindWindowExW, ShowWindow, SW_HIDE, SW_SHOW};

#[derive(Debug, Clone, PartialEq)]
pub struct TaskbarClockSettings {
    pub enabled: bool,
    pub time_format: String,
    pub show_seconds: bool,
    pub date_format: String,
    pub also_show: String,
    pub weight: String,
    pub text_size: String,
}

impl Default for TaskbarClockSettings {
    fn default() -> Self {
        Self {
            enabled: false,
            time_format: "auto".to_string(),
            show_seconds: false,
            date_format: "short_us".to_string(),
            also_show: "nothing".to_string(),
            weight: "as_windows".to_string(),
            text_size: "as_windows".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct TaskbarClockRenderPayload {
    pub enabled: bool,
    pub line1: String,
    pub line2: String,
    pub line3: String,
    pub weight: String,
    pub text_size: String,
}

pub fn parse_taskbar_clock_settings(wc: &Value) -> TaskbarClockSettings {
    let mut s = TaskbarClockSettings::default();
    let Some(c) = wc.get("taskbar_clock").and_then(|v| v.as_object()) else {
        return s;
    };
    s.enabled = c.get("enabled").and_then(|b| b.as_bool()).unwrap_or(false);
    s.time_format = c.get("time_format").and_then(|v| v.as_str()).unwrap_or("auto").to_string();
    s.show_seconds = c.get("show_seconds").and_then(|b| b.as_bool()).unwrap_or(false);
    s.date_format = c.get("date_format").and_then(|v| v.as_str()).unwrap_or("short_us").to_string();
    s.also_show = c.get("also_show").and_then(|v| v.as_str()).unwrap_or("nothing").to_string();
    s.weight = c.get("weight").and_then(|v| v.as_str()).unwrap_or("as_windows").to_string();
    s.text_size = c.get("text_size").and_then(|v| v.as_str()).unwrap_or("as_windows").to_string();
    s
}

fn find_tray_clock_hwnd(tb: HWND) -> Option<HWND> {
    unsafe {
        if let Ok(tn) = FindWindowExW(tb, HWND::default(), w!("TrayNotifyWnd"), None) {
            if !tn.0.is_null() {
                if let Ok(clk) = FindWindowExW(tn, HWND::default(), w!("TrayClockWClass"), None) {
                    if !clk.0.is_null() {
                        return Some(clk);
                    }
                }
            }
        }
    }
    None
}

pub fn restore_native_taskbar_clock() {
    for tb in collect_taskbar_hwnds() {
        if let Some(clk) = find_tray_clock_hwnd(tb) {
            unsafe {
                let _ = ShowWindow(clk, SW_SHOW);
            }
        }
    }
}

pub struct TaskbarClockController {
    shared: Arc<(Mutex<TaskbarClockSettings>, Condvar)>,
}

impl TaskbarClockController {
    pub fn start(app: AppHandle) -> Self {
        let shared = Arc::new((Mutex::new(TaskbarClockSettings::default()), Condvar::new()));
        let w_shared = Arc::clone(&shared);
        thread::Builder::new()
            .name("wc-taskbar-clock".to_string())
            .spawn(move || run_clock_worker(app, w_shared))
            .ok();
        Self { shared }
    }

    pub fn update(&self, settings: TaskbarClockSettings) {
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
        restore_native_taskbar_clock();
    }
}

fn format_clock_lines(st: &TaskbarClockSettings) -> (String, String, String) {
    let now = Local::now();
    let time_str = match st.time_format.as_str() {
        "24h" => now.format(if st.show_seconds { "%H:%M:%S" } else { "%H:%M" }).to_string(),
        _ => now.format(if st.show_seconds { "%I:%M:%S %p" } else { "%I:%M %p" }).to_string(),
    };
    let date_str = match st.date_format.as_str() {
        "short_eu" => now.format("%d/%m/%Y").to_string(),
        "mon_day" => now.format("%b %d").to_string(),
        "wk_mon_day" => now.format("%a, %b %d").to_string(),
        "iso" => now.format("%Y-%m-%d").to_string(),
        "hidden" => String::new(),
        _ => now.format("%m/%d/%Y").to_string(),
    };
    let extra_str = match st.also_show.as_str() {
        "weekday" => now.format("%A").to_string(),
        "week_num" => format!("Week {}", now.format("%V")),
        "battery" => {
            let mut sps = SYSTEM_POWER_STATUS::default();
            if unsafe { GetSystemPowerStatus(&mut sps).is_ok() } && sps.BatteryLifePercent <= 100 {
                format!("{}%", sps.BatteryLifePercent)
            } else {
                "AC".to_string()
            }
        }
        "cpu" => "CPU".to_string(),
        "weather" => "Clear".to_string(),
        _ => String::new(),
    };
    (time_str, date_str, extra_str)
}

fn run_clock_worker(app: AppHandle, shared: Arc<(Mutex<TaskbarClockSettings>, Condvar)>) {
    let (lock, cvar) = &*shared;
    let mut was_enabled = false;

    loop {
        let st = {
            let mut guard = match lock.lock() {
                Ok(g) => g,
                Err(_) => break,
            };
            while !guard.enabled {
                if was_enabled {
                    was_enabled = false;
                    drop(guard);
                    restore_native_taskbar_clock();
                    let _ = app.emit(
                        "wc-taskbar-clock-tick",
                        TaskbarClockRenderPayload {
                            enabled: false,
                            line1: String::new(),
                            line2: String::new(),
                            line3: String::new(),
                            weight: "as_windows".to_string(),
                            text_size: "as_windows".to_string(),
                        },
                    );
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

        was_enabled = true;
        for tb in collect_taskbar_hwnds() {
            if let Some(clk) = find_tray_clock_hwnd(tb) {
                unsafe {
                    let _ = ShowWindow(clk, SW_HIDE);
                }
            }
        }

        let (line1, line2, line3) = format_clock_lines(&st);
        let _ = app.emit(
            "wc-taskbar-clock-tick",
            TaskbarClockRenderPayload {
                enabled: true,
                line1,
                line2,
                line3,
                weight: st.weight.clone(),
                text_size: st.text_size.clone(),
            },
        );

        let wait_dur = if st.show_seconds {
            Duration::from_secs(1)
        } else {
            Duration::from_secs(30)
        };
        if let Ok(guard) = lock.lock() {
            let _ = cvar.wait_timeout(guard, wait_dur);
        }
    }
}
