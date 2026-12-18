use serde::Serialize;
use std::collections::HashSet;
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use windows::core::HSTRING;
use windows::Foundation::TypedEventHandler;
use windows::UI::Notifications::Management::{
    UserNotificationListener, UserNotificationListenerAccessStatus,
};
use windows::UI::Notifications::{KnownNotificationBindings, NotificationKinds};
use windows::Win32::Foundation::HWND;
use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_MULTITHREADED};
use windows::Win32::UI::Shell::ShellExecuteW;
use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

#[derive(Debug, Clone, Serialize)]
pub struct NotificationMoment {
    pub id: u32,
    pub app_name: String,
    pub app_id: String,
    pub title: String,
    pub body: String,
}

pub struct NotificationsController {
    enabled: Arc<(Mutex<bool>, Condvar)>,
}

impl NotificationsController {
    pub fn set_enabled(&self, on: bool) {
        let (lock, cvar) = &*self.enabled;
        if let Ok(mut guard) = lock.lock() {
            if *guard != on {
                *guard = on;
                cvar.notify_all();
            }
        }
    }
}

pub fn start_notifications_listener(app: AppHandle, initial_enabled: bool) -> NotificationsController {
    let enabled = Arc::new((Mutex::new(initial_enabled), Condvar::new()));
    let worker_flag = Arc::clone(&enabled);

    thread::Builder::new()
        .name("win-notifications".to_string())
        .spawn(move || run_notifications_worker(app, worker_flag))
        .expect("Failed to spawn notifications listener thread");

    NotificationsController { enabled }
}

fn run_notifications_worker(app: AppHandle, enabled: Arc<(Mutex<bool>, Condvar)>) {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    }

    let (lock, cvar) = &*enabled;
    let mut hooked = false;
    let seen_ids = Arc::new(Mutex::new(HashSet::<u32>::new()));

    loop {
        {
            let mut guard = match lock.lock() {
                Ok(g) => g,
                Err(_) => break,
            };
            while !*guard {
                guard = match cvar.wait(guard) {
                    Ok(g) => g,
                    Err(_) => {
                        unsafe { CoUninitialize() };
                        return;
                    }
                };
            }
        }

        if !hooked {
            hooked = try_attach_listener(&app, &enabled, &seen_ids);
            if !hooked {
                // Gracefully back off when UserNotificationListener permission is unavailable
                let guard = match lock.lock() {
                    Ok(g) => g,
                    Err(_) => break,
                };
                if *guard {
                    let _ = cvar.wait_timeout(guard, Duration::from_secs(10));
                }
                continue;
            }
        }

        // Sleep until toggled off/changed
        let guard = match lock.lock() {
            Ok(g) => g,
            Err(_) => break,
        };
        if *guard {
            drop(cvar.wait(guard));
        }
    }

    unsafe { CoUninitialize() };
}

fn try_attach_listener(
    app: &AppHandle,
    enabled: &Arc<(Mutex<bool>, Condvar)>,
    seen_ids: &Arc<Mutex<HashSet<u32>>>,
) -> bool {
    let Ok(listener) = UserNotificationListener::Current() else {
        return false;
    };

    let status = match listener.RequestAccessAsync().and_then(|op| op.get()) {
        Ok(s) => s,
        Err(_) => return false,
    };

    if status != UserNotificationListenerAccessStatus::Allowed {
        return false;
    }

    // Seed already-present notifications so they don't replay on startup
    if let Ok(op) = listener.GetNotificationsAsync(NotificationKinds::Toast) {
        if let Ok(list) = op.get() {
            if let Ok(mut seen) = seen_ids.lock() {
                let count = list.Size().unwrap_or(0);
                for idx in 0..count {
                    if let Ok(item) = list.GetAt(idx) {
                        if let Ok(id) = item.Id() {
                            seen.insert(id);
                        }
                    }
                }
            }
        }
    }

    let app_cb = app.clone();
    let enabled_cb = Arc::clone(enabled);
    let seen_cb = Arc::clone(seen_ids);
    let listener_cb = listener.clone();

    listener
        .NotificationChanged(&TypedEventHandler::new(move |_, _| {
            let is_on = enabled_cb.0.lock().map(|g| *g).unwrap_or(false);
            if !is_on {
                return Ok(());
            }

            if let Ok(op) = listener_cb.GetNotificationsAsync(NotificationKinds::Toast) {
                if let Ok(list) = op.get() {
                    let count = list.Size().unwrap_or(0);
                    for idx in 0..count {
                        let Ok(item) = list.GetAt(idx) else {
                            continue;
                        };
                        let Ok(id) = item.Id() else {
                            continue;
                        };

                        let is_new = seen_cb
                            .lock()
                            .map(|mut s| s.insert(id))
                            .unwrap_or(false);
                        if !is_new {
                            continue;
                        }

                        let (app_name, app_id) = match item.AppInfo() {
                            Ok(info) => {
                                let name = info
                                    .DisplayInfo()
                                    .and_then(|d| d.DisplayName())
                                    .map(|s| s.to_string_lossy())
                                    .unwrap_or_else(|_| "Notification".to_string());
                                let aumid = info
                                    .AppUserModelId()
                                    .map(|s| s.to_string_lossy())
                                    .unwrap_or_default();
                                (name, aumid)
                            }
                            Err(_) => ("Notification".to_string(), String::new()),
                        };

                        let mut lines: Vec<String> = Vec::new();
                        if let Ok(notif) = item.Notification() {
                            if let Ok(visual) = notif.Visual() {
                                if let Ok(binding_name) = KnownNotificationBindings::ToastGeneric() {
                                    if let Ok(binding) = visual.GetBinding(&binding_name) {
                                        if let Ok(elements) = binding.GetTextElements() {
                                            let el_count = elements.Size().unwrap_or(0);
                                            for e_idx in 0..el_count {
                                                if let Ok(el) = elements.GetAt(e_idx) {
                                                    if let Ok(txt) = el.Text() {
                                                        let s = txt.to_string_lossy();
                                                        if !s.is_empty() {
                                                            lines.push(s);
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        let title = lines.first().cloned().unwrap_or_else(|| app_name.clone());
                        let body = if lines.len() > 1 {
                            lines[1..].join(" ")
                        } else {
                            String::new()
                        };

                        let payload = NotificationMoment {
                            id,
                            app_name,
                            app_id,
                            title,
                            body,
                        };
                        let _ = app_cb.emit("notification-moment", &payload);
                    }
                }
            }

            Ok(())
        }))
        .is_ok()
}

pub fn open_app_or_notifications(app_id: &str) {
    let target = if app_id.is_empty() {
        "ms-actioncenter:".to_string()
    } else {
        format!("shell:AppsFolder\\{app_id}")
    };

    let verb = HSTRING::from("open");
    let file = HSTRING::from(target);
    unsafe {
        ShellExecuteW(HWND::default(), &verb, &file, None, None, SW_SHOWNORMAL);
    }
}

pub fn open_windows_calendar() {
    let verb = HSTRING::from("open");
    let file = HSTRING::from("outlookcal:");
    unsafe {
        ShellExecuteW(HWND::default(), &verb, &file, None, None, SW_SHOWNORMAL);
    }
}
