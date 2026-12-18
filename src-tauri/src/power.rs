use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use windows::Win32::System::Power::{
    SetThreadExecutionState, ES_CONTINUOUS, ES_DISPLAY_REQUIRED, ES_SYSTEM_REQUIRED,
};

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
struct PowerFlags {
    keep_screen_on: bool,
    is_playing: bool,
}

pub struct PowerController {
    shared: Arc<(Mutex<PowerFlags>, Condvar)>,
}

impl PowerController {
    pub fn set_keep_screen_on(&self, enabled: bool) {
        let (lock, cvar) = &*self.shared;
        if let Ok(mut guard) = lock.lock() {
            if guard.keep_screen_on != enabled {
                guard.keep_screen_on = enabled;
                cvar.notify_all();
            }
        }
    }

    pub fn set_is_playing(&self, playing: bool) {
        let (lock, cvar) = &*self.shared;
        if let Ok(mut guard) = lock.lock() {
            if guard.is_playing != playing {
                guard.is_playing = playing;
                cvar.notify_all();
            }
        }
    }

    pub fn cleanup_on_exit(&self) {
        let (lock, cvar) = &*self.shared;
        if let Ok(mut guard) = lock.lock() {
            guard.keep_screen_on = false;
            guard.is_playing = false;
            cvar.notify_all();
        }
    }
}

pub fn start_power_worker(initial_keep_screen_on: bool) -> PowerController {
    let shared = Arc::new((
        Mutex::new(PowerFlags {
            keep_screen_on: initial_keep_screen_on,
            is_playing: false,
        }),
        Condvar::new(),
    ));

    let worker_shared = Arc::clone(&shared);
    thread::Builder::new()
        .name("power-keepalive".to_string())
        .spawn(move || run_power_worker(worker_shared))
        .expect("Failed to spawn power keepalive thread");

    PowerController { shared }
}

fn run_power_worker(shared: Arc<(Mutex<PowerFlags>, Condvar)>) {
    let (lock, cvar) = &*shared;
    let mut active = false;

    loop {
        let want_active = {
            let mut guard = match lock.lock() {
                Ok(g) => g,
                Err(_) => break,
            };
            while (guard.keep_screen_on && guard.is_playing) == active {
                guard = match cvar.wait(guard) {
                    Ok(g) => g,
                    Err(_) => {
                        unsafe {
                            let _ = SetThreadExecutionState(ES_CONTINUOUS);
                        }
                        return;
                    }
                };
            }
            guard.keep_screen_on && guard.is_playing
        };

        active = want_active;
        unsafe {
            if active {
                let _ = SetThreadExecutionState(
                    ES_CONTINUOUS | ES_DISPLAY_REQUIRED | ES_SYSTEM_REQUIRED,
                );
            } else {
                let _ = SetThreadExecutionState(ES_CONTINUOUS);
            }
        }
    }

    unsafe {
        let _ = SetThreadExecutionState(ES_CONTINUOUS);
    }
}
