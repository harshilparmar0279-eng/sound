use crate::config::AppConfig;
use crate::lockscreen;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Manager};
use windows::Win32::System::Shutdown::LockWorkStation;
use windows::Win32::System::SystemInformation::GetTickCount;
use windows::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
struct ScreenSaverFlags {
    enabled: bool,
    minutes: u16,
    ask_password: bool,
}

pub struct ScreenSaverController {
    shared: Arc<(Mutex<ScreenSaverFlags>, Condvar)>,
    active_by_saver: AtomicBool,
}

impl ScreenSaverController {
    pub fn sync_from_config(&self, cfg: &AppConfig) {
        let (lock, cvar) = &*self.shared;
        if let Ok(mut guard) = lock.lock() {
            let next = ScreenSaverFlags {
                enabled: cfg.screen_saver_enabled,
                minutes: cfg.screen_saver_minutes,
                ask_password: cfg.screen_saver_ask_password,
            };
            if *guard != next {
                *guard = next;
                cvar.notify_all();
            }
        }
    }

    pub fn mark_triggered(&self) {
        self.active_by_saver.store(true, Ordering::SeqCst);
    }

    pub fn on_lockscreen_dismissed(&self) {
        if !self.active_by_saver.swap(false, Ordering::SeqCst) {
            return;
        }
        let ask_pw = {
            let (lock, _) = &*self.shared;
            lock.lock().map(|g| g.enabled && g.ask_password).unwrap_or(false)
        };
        if ask_pw {
            unsafe {
                let _ = LockWorkStation();
            }
        }
    }
}

pub fn start_screensaver_worker(app: AppHandle, cfg: &AppConfig) -> ScreenSaverController {
    let shared = Arc::new((
        Mutex::new(ScreenSaverFlags {
            enabled: cfg.screen_saver_enabled,
            minutes: cfg.screen_saver_minutes,
            ask_password: cfg.screen_saver_ask_password,
        }),
        Condvar::new(),
    ));

    let worker_app = app;
    let worker_shared = Arc::clone(&shared);
    thread::Builder::new()
        .name("screensaver-idle".to_string())
        .spawn(move || run_screensaver_watcher(worker_app, worker_shared))
        .expect("Failed to spawn screensaver watcher thread");

    ScreenSaverController {
        shared,
        active_by_saver: AtomicBool::new(false),
    }
}

fn run_screensaver_watcher(app: AppHandle, shared: Arc<(Mutex<ScreenSaverFlags>, Condvar)>) {
    let (lock, cvar) = &*shared;
    let mut triggered_this_idle = false;

    loop {
        let flags = {
            let mut guard = match lock.lock() {
                Ok(g) => g,
                Err(_) => return,
            };
            while !guard.enabled || guard.minutes == 0 {
                triggered_this_idle = false;
                guard = match cvar.wait(guard) {
                    Ok(g) => g,
                    Err(_) => return,
                };
            }
            *guard
        };

        let idle_ms = read_idle_ms();
        let threshold_ms = (flags.minutes as u64) * 60_000;

        if idle_ms < 5_000 {
            triggered_this_idle = false;
        } else if idle_ms >= threshold_ms && !triggered_this_idle {
            triggered_this_idle = true;
            let already_open = app
                .get_webview_window("lockscreen")
                .and_then(|w| w.is_visible().ok())
                .unwrap_or(false);
            if !already_open {
                if let Some(ctrl) = app.try_state::<ScreenSaverController>() {
                    ctrl.mark_triggered();
                }
                let _ = lockscreen::open_lockscreen_window(&app, "normal");
            }
        }

        let guard = match lock.lock() {
            Ok(g) => g,
            Err(_) => return,
        };
        if guard.enabled && guard.minutes > 0 {
            let _ = cvar.wait_timeout(guard, Duration::from_secs(5));
        }
    }
}

fn read_idle_ms() -> u64 {
    let tick = unsafe { GetTickCount() };
    let mut info = LASTINPUTINFO {
        cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32,
        dwTime: 0,
    };
    let ok = unsafe { GetLastInputInfo(&mut info).as_bool() };
    if ok {
        tick.wrapping_sub(info.dwTime) as u64
    } else {
        0
    }
}
