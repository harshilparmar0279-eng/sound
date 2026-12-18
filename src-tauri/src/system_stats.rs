use serde::Serialize;
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::Duration;
use sysinfo::System;
use tauri::{AppHandle, Emitter};
use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};

#[derive(Debug, Clone, Serialize, Default)]
pub struct SystemStats {
    pub cpu_percent: u8,
    pub ram_percent: u8,
    pub battery_percent: u8,
    pub has_battery: bool,
    pub is_charging: bool,
}

pub struct SystemStatsController {
    active: Arc<(Mutex<bool>, Condvar)>,
}

impl SystemStatsController {
    pub fn set_active(&self, enabled: bool) {
        let (lock, cvar) = &*self.active;
        if let Ok(mut guard) = lock.lock() {
            if *guard != enabled {
                *guard = enabled;
                cvar.notify_all();
            }
        }
    }
}

pub fn read_current_stats(sys: &mut System) -> SystemStats {
    sys.refresh_cpu_usage();
    sys.refresh_memory();

    let cpu_percent = sys.global_cpu_usage().round().clamp(0.0, 100.0) as u8;
    let total_mem = sys.total_memory();
    let used_mem = sys.used_memory();
    let ram_percent = if total_mem > 0 {
        ((used_mem as f64 / total_mem as f64) * 100.0)
            .round()
            .clamp(0.0, 100.0) as u8
    } else {
        0
    };

    let mut sps = SYSTEM_POWER_STATUS::default();
    let power_ok = unsafe { GetSystemPowerStatus(&mut sps).is_ok() };
    let (has_battery, battery_percent, is_charging) = if power_ok {
        let no_bat = sps.BatteryFlag == 128 || sps.BatteryLifePercent == 255;
        let pct = if no_bat {
            100
        } else {
            sps.BatteryLifePercent.min(100)
        };
        (!no_bat, pct, sps.ACLineStatus == 1)
    } else {
        (false, 100, false)
    };

    SystemStats {
        cpu_percent,
        ram_percent,
        battery_percent,
        has_battery,
        is_charging,
    }
}

pub fn start_system_stats_worker(app: AppHandle) -> SystemStatsController {
    let active = Arc::new((Mutex::new(false), Condvar::new()));
    let worker_active = Arc::clone(&active);

    thread::Builder::new()
        .name("sysinfo-stats".to_string())
        .spawn(move || {
            let mut sys = System::new();
            // Prime first CPU baseline
            sys.refresh_cpu_usage();

            let (lock, cvar) = &*worker_active;
            loop {
                {
                    let mut guard = match lock.lock() {
                        Ok(g) => g,
                        Err(_) => return,
                    };
                    while !*guard {
                        guard = match cvar.wait(guard) {
                            Ok(g) => g,
                            Err(_) => return,
                        };
                    }
                }

                let stats = read_current_stats(&mut sys);
                let _ = app.emit("system-stats-updated", &stats);

                let guard = match lock.lock() {
                    Ok(g) => g,
                    Err(_) => return,
                };
                if *guard {
                    let _ = cvar.wait_timeout(guard, Duration::from_millis(1500));
                }
            }
        })
        .expect("Failed to spawn system stats thread");

    SystemStatsController { active }
}
