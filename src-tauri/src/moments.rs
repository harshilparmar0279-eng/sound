use serde::Serialize;
use std::sync::atomic::{AtomicI32, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use windows::core::{implement, Result};
use windows::Win32::Devices::Display::{
    DestroyPhysicalMonitors, GetMonitorBrightness, GetNumberOfPhysicalMonitorsFromHMONITOR,
    GetPhysicalMonitorsFromHMONITOR, PHYSICAL_MONITOR,
};
use windows::Win32::Foundation::{BOOL, POINT};
use windows::Win32::Graphics::Gdi::{MonitorFromPoint, MONITOR_DEFAULTTOPRIMARY};
use windows::Win32::Media::Audio::Endpoints::{
    IAudioEndpointVolume, IAudioEndpointVolumeCallback, IAudioEndpointVolumeCallback_Impl,
};
use windows::Win32::Media::Audio::{
    eMultimedia, eRender, IMMDeviceEnumerator, MMDeviceEnumerator, AUDIO_VOLUME_NOTIFICATION_DATA,
};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, CLSCTX_INPROC_SERVER,
    COINIT_MULTITHREADED,
};
use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};

trait WinCallResult {
    fn succeeded(self) -> bool;
}
impl WinCallResult for i32 {
    fn succeeded(self) -> bool {
        self != 0
    }
}
impl WinCallResult for BOOL {
    fn succeeded(self) -> bool {
        self.as_bool()
    }
}
impl WinCallResult for windows::core::Result<()> {
    fn succeeded(self) -> bool {
        self.is_ok()
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct MomentPayload {
    pub kind: String, // "volume" | "brightness" | "charging"
    pub label: String,
    pub level: u8,
    pub muted: bool,
    pub charging: bool,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
struct MomentFlags {
    island_enabled: bool,
    volume_brightness: bool,
    charging: bool,
}

pub struct MomentsController {
    state: Arc<(Mutex<MomentFlags>, Condvar)>,
}

impl MomentsController {
    pub fn update_flags(&self, island_enabled: bool, volume_brightness: bool, charging: bool) {
        let (lock, cvar) = &*self.state;
        if let Ok(mut guard) = lock.lock() {
            let next = MomentFlags {
                island_enabled,
                volume_brightness,
                charging,
            };
            if *guard != next {
                *guard = next;
                cvar.notify_all();
            }
        }
    }
}

#[implement(IAudioEndpointVolumeCallback)]
struct VolumeCallback {
    app: AppHandle,
    flags: Arc<(Mutex<MomentFlags>, Condvar)>,
    last_packed: AtomicI32,
}

impl IAudioEndpointVolumeCallback_Impl for VolumeCallback_Impl {
    #[allow(clippy::not_unsafe_ptr_arg_deref)]
    fn OnNotify(&self, pnotify: *mut AUDIO_VOLUME_NOTIFICATION_DATA) -> Result<()> {
        if pnotify.is_null() {
            return Ok(());
        }

        let (level, muted) = unsafe {
            let data = *pnotify;
            let pct = (data.fMasterVolume * 100.0).round().clamp(0.0, 100.0) as u8;
            (pct, data.bMuted.as_bool())
        };

        let packed = ((level as i32) << 1) | if muted { 1 } else { 0 };
        let prev = self.last_packed.swap(packed, Ordering::Relaxed);
        if prev == packed {
            return Ok(());
        }

        let enabled = self
            .flags
            .0
            .lock()
            .map(|f| f.island_enabled && f.volume_brightness)
            .unwrap_or(false);

        if enabled {
            let payload = MomentPayload {
                kind: "volume".to_string(),
                label: if muted { "Muted" } else { "Volume" }.to_string(),
                level,
                muted,
                charging: false,
            };
            let _ = self.app.emit("moment-triggered", &payload);
        }

        Ok(())
    }
}

pub fn start_moments_listener(
    app: AppHandle,
    island_enabled: bool,
    volume_brightness: bool,
    charging: bool,
) -> MomentsController {
    let state = Arc::new((
        Mutex::new(MomentFlags {
            island_enabled,
            volume_brightness,
            charging,
        }),
        Condvar::new(),
    ));

    let audio_app = app.clone();
    let audio_flags = Arc::clone(&state);
    thread::Builder::new()
        .name("audio-moments".to_string())
        .spawn(move || run_audio_listener(audio_app, audio_flags))
        .expect("Failed to spawn audio moments thread");

    let poll_app = app;
    let poll_flags = Arc::clone(&state);
    thread::Builder::new()
        .name("power-brightness-moments".to_string())
        .spawn(move || run_power_brightness_watcher(poll_app, poll_flags))
        .expect("Failed to spawn power/brightness moments thread");

    MomentsController { state }
}

fn setup_audio_endpoint(
    app: AppHandle,
    flags: Arc<(Mutex<MomentFlags>, Condvar)>,
) -> Result<(IAudioEndpointVolume, IAudioEndpointVolumeCallback)> {
    unsafe {
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_INPROC_SERVER)?;
        let device = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia)?;
        let endpoint: IAudioEndpointVolume = device.Activate(CLSCTX_ALL, None)?;

        let init_vol = endpoint
            .GetMasterVolumeLevelScalar()
            .map(|v| (v * 100.0).round().clamp(0.0, 100.0) as i32)
            .unwrap_or(-1);
        let init_mute = endpoint.GetMute().map(|m| m.as_bool()).unwrap_or(false);
        let init_packed = if init_vol >= 0 {
            (init_vol << 1) | if init_mute { 1 } else { 0 }
        } else {
            -1
        };

        let cb: IAudioEndpointVolumeCallback = VolumeCallback {
            app,
            flags,
            last_packed: AtomicI32::new(init_packed),
        }
        .into();

        endpoint.RegisterControlChangeNotify(&cb)?;
        Ok((endpoint, cb))
    }
}

fn run_audio_listener(app: AppHandle, flags: Arc<(Mutex<MomentFlags>, Condvar)>) {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    }

    let endpoint_result = setup_audio_endpoint(app, flags);

    let Ok((_endpoint, _cb)) = endpoint_result else {
        unsafe { CoUninitialize() };
        return;
    };

    // Keep COM endpoint & callback alive until process exit
    loop {
        thread::sleep(Duration::from_secs(3600));
    }

    #[allow(unreachable_code)]
    unsafe {
        let _ = _endpoint.UnregisterControlChangeNotify(&_cb);
        CoUninitialize();
    }
}

fn run_power_brightness_watcher(app: AppHandle, flags: Arc<(Mutex<MomentFlags>, Condvar)>) {
    let (lock, cvar) = &*flags;
    let mut last_ac_line: Option<u8> = read_ac_line();
    let mut last_brightness: Option<u8> = read_primary_brightness();

    loop {
        let cur_flags = {
            let mut guard = match lock.lock() {
                Ok(g) => g,
                Err(_) => return,
            };
            while !guard.island_enabled || (!guard.volume_brightness && !guard.charging) {
                guard = match cvar.wait(guard) {
                    Ok(g) => g,
                    Err(_) => return,
                };
                // Resync baselines when waking up so old transitions don't fire stale moments
                last_ac_line = read_ac_line();
                last_brightness = read_primary_brightness();
            }
            *guard
        };

        if cur_flags.charging {
            if let Some((ac, bat_pct)) = read_power_details() {
                if let Some(prev_ac) = last_ac_line {
                    if prev_ac != ac && ac == 1 {
                        let payload = MomentPayload {
                            kind: "charging".to_string(),
                            label: "Charging".to_string(),
                            level: bat_pct,
                            muted: false,
                            charging: true,
                        };
                        let _ = app.emit("moment-triggered", &payload);
                    }
                }
                last_ac_line = Some(ac);
            }
        }

        if cur_flags.volume_brightness {
            if let Some(b) = read_primary_brightness() {
                if let Some(prev_b) = last_brightness {
                    if prev_b != b {
                        let payload = MomentPayload {
                            kind: "brightness".to_string(),
                            label: "Brightness".to_string(),
                            level: b,
                            muted: false,
                            charging: false,
                        };
                        let _ = app.emit("moment-triggered", &payload);
                    }
                }
                last_brightness = Some(b);
            }
        }

        let guard = match lock.lock() {
            Ok(g) => g,
            Err(_) => return,
        };
        if guard.island_enabled && (guard.volume_brightness || guard.charging) {
            let _ = cvar.wait_timeout(guard, Duration::from_millis(850));
        }
    }
}

fn read_ac_line() -> Option<u8> {
    read_power_details().map(|(ac, _)| ac)
}

fn read_power_details() -> Option<(u8, u8)> {
    let mut sps = SYSTEM_POWER_STATUS::default();
    if unsafe { GetSystemPowerStatus(&mut sps).is_ok() } {
        let pct = if sps.BatteryLifePercent <= 100 {
            sps.BatteryLifePercent
        } else {
            100
        };
        Some((sps.ACLineStatus, pct))
    } else {
        None
    }
}

fn read_primary_brightness() -> Option<u8> {
    unsafe {
        let hmon = MonitorFromPoint(POINT { x: 0, y: 0 }, MONITOR_DEFAULTTOPRIMARY);
        let mut count: u32 = 0;
        if !GetNumberOfPhysicalMonitorsFromHMONITOR(hmon, &mut count).succeeded() || count == 0 {
            return None;
        }

        let mut monitors = vec![PHYSICAL_MONITOR::default(); count as usize];
        if !GetPhysicalMonitorsFromHMONITOR(hmon, &mut monitors).succeeded() {
            return None;
        }

        let mut min_b = 0u32;
        let mut cur_b = 0u32;
        let mut max_b = 0u32;
        let ok = GetMonitorBrightness(
            monitors[0].hPhysicalMonitor,
            &mut min_b,
            &mut cur_b,
            &mut max_b,
        )
        .succeeded();

        let _ = DestroyPhysicalMonitors(&monitors);

        if ok && max_b > min_b {
            let pct = (((cur_b - min_b) as f64 / (max_b - min_b) as f64) * 100.0)
                .round()
                .clamp(0.0, 100.0) as u8;
            Some(pct)
        } else if ok {
            Some(cur_b.min(100) as u8)
        } else {
            None
        }
    }
}
