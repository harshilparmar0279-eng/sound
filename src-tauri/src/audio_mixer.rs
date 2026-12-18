use serde::Serialize;
use std::collections::HashMap;
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};
use windows::core::{implement, interface, GUID, HRESULT, PCWSTR};
use windows::Win32::Devices::FunctionDiscovery::PKEY_Device_FriendlyName;
use windows::Win32::Foundation::{CloseHandle, S_OK};
use windows::Win32::Media::Audio::Endpoints::{IAudioEndpointVolume, IAudioMeterInformation};
use windows::Win32::Media::Audio::{
    eCommunications, eConsole, eMultimedia, eRender, AudioSessionStateActive,
    AudioSessionStateExpired, EDataFlow, ERole, IAudioSessionControl,
    IAudioSessionControl2, IAudioSessionManager2, IMMDevice, IMMDeviceEnumerator,
    IMMNotificationClient, IMMNotificationClient_Impl, ISimpleAudioVolume, MMDeviceEnumerator,
    DEVICE_STATE, DEVICE_STATE_ACTIVE,
};
use windows::Win32::System::Com::StructuredStorage::PropVariantClear;
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoTaskMemFree, CLSCTX_ALL, CLSCTX_INPROC_SERVER,
    COINIT_MULTITHREADED, STGM_READ,
};
use windows::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
    PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows::Win32::UI::Shell::PropertiesSystem::IPropertyStore;

// Undocumented but stable since Windows 7/10/11 (used by EarTrumpet, SoundSwitch, NirCmd)
#[allow(non_upper_case_globals)]
const CLSID_PolicyConfigClient: GUID = GUID::from_u128(0x870af99c_171d_4f9e_af0d_e63df40c2bc9);

#[interface("f8679f50-850a-41cf-9c72-430f290290c8")]
unsafe trait IPolicyConfig: windows::core::IUnknown {
    unsafe fn get_mix_format(&self, device_name: PCWSTR, format: *mut *mut std::ffi::c_void) -> HRESULT;
    unsafe fn get_device_format(&self, device_name: PCWSTR, default: i32, format: *mut *mut std::ffi::c_void) -> HRESULT;
    unsafe fn reset_device_format(&self, device_name: PCWSTR) -> HRESULT;
    unsafe fn set_device_format(&self, device_name: PCWSTR, endpoint_format: *const std::ffi::c_void, mix_format: *const std::ffi::c_void) -> HRESULT;
    unsafe fn get_processing_period(&self, device_name: PCWSTR, default: i32, default_period: *mut i64, min_period: *mut i64) -> HRESULT;
    unsafe fn set_processing_period(&self, device_name: PCWSTR, period: *const i64) -> HRESULT;
    unsafe fn get_share_mode(&self, device_name: PCWSTR, mode: *mut std::ffi::c_void) -> HRESULT;
    unsafe fn set_share_mode(&self, device_name: PCWSTR, mode: *const std::ffi::c_void) -> HRESULT;
    unsafe fn get_property_value(&self, device_name: PCWSTR, fx_store: i32, key: *const std::ffi::c_void, pv: *mut std::ffi::c_void) -> HRESULT;
    unsafe fn set_property_value(&self, device_name: PCWSTR, fx_store: i32, key: *const std::ffi::c_void, pv: *const std::ffi::c_void) -> HRESULT;
    unsafe fn set_default_endpoint(&self, device_name: PCWSTR, role: ERole) -> HRESULT;
    unsafe fn set_endpoint_visibility(&self, device_name: PCWSTR, visible: i32) -> HRESULT;
}

#[derive(Debug, Clone, Serialize)]
pub struct AudioDeviceInfo {
    pub id: String,
    pub name: String,
    pub is_default: bool,
    pub kind: String, // "speaker" | "bluetooth" | "headphones"
}

#[derive(Debug, Clone, Serialize)]
pub struct AudioAppSession {
    pub id: String, // normalized group key: "system_sounds" or lowercase exe name
    pub name: String,
    pub exe_name: String,
    pub is_system: bool,
    pub volume: u8,
    pub muted: bool,
    pub peak: f32,
    pub is_active: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct AudioMixerSnapshot {
    pub devices: Vec<AudioDeviceInfo>,
    pub master_volume: u8,
    pub master_muted: bool,
    pub sessions: Vec<AudioAppSession>,
}

#[derive(Debug, Clone, Serialize)]
pub struct AudioPeaksPayload {
    pub peaks: HashMap<String, f32>,
}

#[derive(Default)]
struct MixerDemand {
    main_sound: bool,
    tray_mixer: bool,
    sound_widget: bool,
}

impl MixerDemand {
    fn any(&self) -> bool {
        self.main_sound || self.tray_mixer || self.sound_widget
    }
}

pub struct AudioMixerController {
    demand: Arc<(Mutex<MixerDemand>, Condvar)>,
}

impl AudioMixerController {
    pub fn set_demand(&self, source: &str, active: bool) {
        let (lock, cvar) = &*self.demand;
        if let Ok(mut guard) = lock.lock() {
            match source {
                "main_sound" => guard.main_sound = active,
                "tray_mixer" => guard.tray_mixer = active,
                "sound_widget" => guard.sound_widget = active,
                _ => {}
            }
            cvar.notify_all();
        }
    }
}

#[implement(IMMNotificationClient)]
struct DeviceNotificationClient {
    app: AppHandle,
    demand: Arc<(Mutex<MixerDemand>, Condvar)>,
}

impl IMMNotificationClient_Impl for DeviceNotificationClient_Impl {
    fn OnDeviceStateChanged(&self, _pwstrdeviceid: &PCWSTR, _dwnewstate: DEVICE_STATE) -> windows::core::Result<()> {
        self.emit_snapshot();
        Ok(())
    }

    fn OnDeviceAdded(&self, _pwstrdeviceid: &PCWSTR) -> windows::core::Result<()> {
        self.emit_snapshot();
        Ok(())
    }

    fn OnDeviceRemoved(&self, _pwstrdeviceid: &PCWSTR) -> windows::core::Result<()> {
        self.emit_snapshot();
        Ok(())
    }

    fn OnDefaultDeviceChanged(
        &self,
        flow: EDataFlow,
        role: ERole,
        _pwstrdefaultdeviceid: &PCWSTR,
    ) -> windows::core::Result<()> {
        if flow == eRender && (role == eMultimedia || role == eConsole) {
            self.emit_snapshot();
        }
        Ok(())
    }

    fn OnPropertyValueChanged(
        &self,
        _pwstrdeviceid: &PCWSTR,
        _key: &windows::Win32::UI::Shell::PropertiesSystem::PROPERTYKEY,
    ) -> windows::core::Result<()> {
        Ok(())
    }
}

impl DeviceNotificationClient_Impl {
    fn emit_snapshot(&self) {
        let (_, cvar) = &*self.demand;
        cvar.notify_all();
        let snap = collect_audio_snapshot();
        let _ = self.app.emit("audio-state-changed", &snap);
    }
}

pub fn start_audio_mixer_worker(app: AppHandle) -> AudioMixerController {
    let demand = Arc::new((Mutex::new(MixerDemand::default()), Condvar::new()));

    let watcher_app = app.clone();
    let watcher_demand = Arc::clone(&demand);
    thread::Builder::new()
        .name("audio-device-notify".to_string())
        .spawn(move || run_device_notification_thread(watcher_app, watcher_demand))
        .expect("Failed to spawn audio device watcher thread");

    let peak_app = app;
    let peak_demand = Arc::clone(&demand);
    thread::Builder::new()
        .name("audio-peaks-worker".to_string())
        .spawn(move || run_peaks_worker(peak_app, peak_demand))
        .expect("Failed to spawn audio peaks worker");

    AudioMixerController { demand }
}

fn run_device_notification_thread(app: AppHandle, demand: Arc<(Mutex<MixerDemand>, Condvar)>) {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let Ok(enumerator): windows::core::Result<IMMDeviceEnumerator> =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_INPROC_SERVER)
        else {
            return;
        };

        let client: IMMNotificationClient = DeviceNotificationClient { app, demand }.into();
        if enumerator.RegisterEndpointNotificationCallback(&client).is_ok() {
            loop {
                thread::sleep(Duration::from_secs(3600));
            }
        }
    }
}

fn run_peaks_worker(app: AppHandle, demand: Arc<(Mutex<MixerDemand>, Condvar)>) {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    }

    let (lock, cvar) = &*demand;
    let mut last_snapshot_at = Instant::now() - Duration::from_secs(5);
    let mut last_signature = String::new();

    loop {
        {
            let mut guard = match lock.lock() {
                Ok(g) => g,
                Err(_) => return,
            };
            while !guard.any() {
                guard = match cvar.wait(guard) {
                    Ok(g) => g,
                    Err(_) => return,
                };
                last_snapshot_at = Instant::now() - Duration::from_secs(5);
            }
        }

        // Periodic full session/volume sync (~1.2s) + fast peak metering (~60ms)
        if last_snapshot_at.elapsed() >= Duration::from_millis(1200) {
            let snap = collect_audio_snapshot();
            let sig = snapshot_signature(&snap);
            if sig != last_signature {
                last_signature = sig;
                let _ = app.emit("audio-state-changed", &snap);
            }
            last_snapshot_at = Instant::now();
        }

        let peaks = collect_session_peaks();
        let _ = app.emit("audio-peaks", &AudioPeaksPayload { peaks });

        let guard = match lock.lock() {
            Ok(g) => g,
            Err(_) => return,
        };
        if guard.any() {
            let _ = cvar.wait_timeout(guard, Duration::from_millis(65));
        }
    }
}

fn snapshot_signature(snap: &AudioMixerSnapshot) -> String {
    let devs: Vec<String> = snap
        .devices
        .iter()
        .map(|d| format!("{}:{}:{}", d.id, d.name, d.is_default))
        .collect();
    let sess: Vec<String> = snap
        .sessions
        .iter()
        .map(|s| format!("{}:{}:{}:{}", s.id, s.volume, s.muted, s.is_active))
        .collect();
    format!(
        "{}:{}|{}|{}",
        snap.master_volume,
        snap.master_muted,
        devs.join(","),
        sess.join(",")
    )
}

#[tauri::command]
pub fn get_audio_mixer_state() -> AudioMixerSnapshot {
    collect_audio_snapshot()
}

#[tauri::command]
pub fn set_audio_mixer_demand(
    controller: tauri::State<'_, AudioMixerController>,
    source: String,
    active: bool,
) {
    controller.set_demand(&source, active);
}

#[tauri::command]
pub fn set_master_volume(volume: u8) -> Result<u8, String> {
    let clamped = volume.min(100);
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_INPROC_SERVER)
                .map_err(|e| e.to_string())?;
        let device = enumerator
            .GetDefaultAudioEndpoint(eRender, eMultimedia)
            .map_err(|e| e.to_string())?;
        let endpoint: IAudioEndpointVolume =
            device.Activate(CLSCTX_ALL, None).map_err(|e| e.to_string())?;
        endpoint
            .SetMasterVolumeLevelScalar(clamped as f32 / 100.0, std::ptr::null())
            .map_err(|e| e.to_string())?;
        if clamped > 0 {
            let _ = endpoint.SetMute(false, std::ptr::null());
        }
    }
    Ok(clamped)
}

#[tauri::command]
pub fn set_default_audio_device(app: AppHandle, device_id: String) -> Result<(), String> {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let policy_config: IPolicyConfig =
            CoCreateInstance(&CLSID_PolicyConfigClient, None, CLSCTX_ALL)
                .map_err(|e| e.to_string())?;
        let wide: Vec<u16> = device_id.encode_utf16().chain(std::iter::once(0)).collect();
        let pcwstr = PCWSTR(wide.as_ptr());

        let hr1 = policy_config.set_default_endpoint(pcwstr, eConsole);
        let hr2 = policy_config.set_default_endpoint(pcwstr, eMultimedia);
        let hr3 = policy_config.set_default_endpoint(pcwstr, eCommunications);
        if hr1.is_err() && hr2.is_err() && hr3.is_err() {
            return Err(format!("Failed to switch output device ({:?})", hr1));
        }
    }
    let snap = collect_audio_snapshot();
    let _ = app.emit("audio-state-changed", &snap);
    Ok(())
}

#[tauri::command]
pub fn set_app_session_volume(app_id: String, volume: u8) -> Result<(), String> {
    let scalar = (volume.min(100) as f32) / 100.0;
    modify_matching_sessions(&app_id, |vol_iface| unsafe {
        let _ = vol_iface.SetMasterVolume(scalar, std::ptr::null());
        if volume > 0 {
            let _ = vol_iface.SetMute(false, std::ptr::null());
        }
    });
    Ok(())
}

#[tauri::command]
pub fn set_app_session_mute(app_id: String, muted: bool) -> Result<(), String> {
    modify_matching_sessions(&app_id, |vol_iface| unsafe {
        let _ = vol_iface.SetMute(muted, std::ptr::null());
    });
    Ok(())
}

pub fn collect_audio_snapshot() -> AudioMixerSnapshot {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let Ok(enumerator): windows::core::Result<IMMDeviceEnumerator> =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_INPROC_SERVER)
        else {
            return AudioMixerSnapshot {
                devices: Vec::new(),
                master_volume: 50,
                master_muted: false,
                sessions: Vec::new(),
            };
        };

        let default_dev = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia).ok();
        let default_id = default_dev
            .as_ref()
            .and_then(|d| read_device_id(d))
            .unwrap_or_default();

        let devices = enumerate_render_devices(&enumerator, &default_id);
        let (master_volume, master_muted) = default_dev
            .as_ref()
            .and_then(|d| read_endpoint_volume(d))
            .unwrap_or((50, false));
        let sessions = default_dev
            .as_ref()
            .map(|d| enumerate_app_sessions(d))
            .unwrap_or_default();

        AudioMixerSnapshot {
            devices,
            master_volume,
            master_muted,
            sessions,
        }
    }
}

unsafe fn read_device_id(device: &IMMDevice) -> Option<String> {
    let pwstr = device.GetId().ok()?;
    let s = pwstr.to_string().ok();
    CoTaskMemFree(Some(pwstr.0 as *const _));
    s
}

unsafe fn read_device_friendly_name(device: &IMMDevice) -> String {
    let Ok(store): windows::core::Result<IPropertyStore> = device.OpenPropertyStore(STGM_READ)
    else {
        return "Audio Output".to_string();
    };
    let Ok(mut prop) = store.GetValue(&PKEY_Device_FriendlyName) else {
        return "Audio Output".to_string();
    };
    let name = prop.to_string();
    let _ = PropVariantClear(&mut prop);
    if name.trim().is_empty() {
        "Audio Output".to_string()
    } else {
        name
    }
}

fn classify_device_kind(name: &str) -> String {
    let lower = name.to_lowercase();
    if lower.contains("bluetooth")
        || lower.contains("airpods")
        || lower.contains("buds")
        || lower.contains("hands-free")
        || lower.contains("wh-")
        || lower.contains("wf-")
        || lower.contains("sony")
        || lower.contains("bose")
        || lower.contains("jbl")
        || lower.contains("beats")
        || lower.contains("earbud")
    {
        return "bluetooth".to_string();
    }
    if lower.contains("headphone") || lower.contains("headset") || lower.contains("earphone") {
        return "headphones".to_string();
    }
    "speaker".to_string()
}

unsafe fn enumerate_render_devices(
    enumerator: &IMMDeviceEnumerator,
    default_id: &str,
) -> Vec<AudioDeviceInfo> {
    let mut out = Vec::new();
    let Ok(collection) = enumerator.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE) else {
        return out;
    };
    let Ok(count) = collection.GetCount() else {
        return out;
    };

    for i in 0..count {
        let Ok(dev) = collection.Item(i) else {
            continue;
        };
        let Some(id) = read_device_id(&dev) else {
            continue;
        };
        let name = read_device_friendly_name(&dev);
        let kind = classify_device_kind(&name);
        out.push(AudioDeviceInfo {
            is_default: id == default_id,
            id,
            name,
            kind,
        });
    }

    // Put active default device first, then keep stable order
    out.sort_by_key(|d| !d.is_default);
    out
}

unsafe fn read_endpoint_volume(device: &IMMDevice) -> Option<(u8, bool)> {
    let endpoint: IAudioEndpointVolume = device.Activate(CLSCTX_ALL, None).ok()?;
    let scalar = endpoint.GetMasterVolumeLevelScalar().ok()?;
    let muted = endpoint.GetMute().map(|b| b.as_bool()).unwrap_or(false);
    let pct = (scalar * 100.0).round().clamp(0.0, 100.0) as u8;
    Some((pct, muted))
}

unsafe fn enumerate_app_sessions(device: &IMMDevice) -> Vec<AudioAppSession> {
    let Ok(mgr): windows::core::Result<IAudioSessionManager2> = device.Activate(CLSCTX_ALL, None)
    else {
        return Vec::new();
    };
    let Ok(enum_sess) = mgr.GetSessionEnumerator() else {
        return Vec::new();
    };
    let Ok(count) = enum_sess.GetCount() else {
        return Vec::new();
    };

    let mut grouped: HashMap<String, AudioAppSession> = HashMap::new();
    let mut order: Vec<String> = Vec::new();

    for i in 0..count {
        let Ok(ctrl): windows::core::Result<IAudioSessionControl> = enum_sess.GetSession(i)
        else {
            continue;
        };
        let Ok(state) = ctrl.GetState() else {
            continue;
        };
        if state == AudioSessionStateExpired {
            continue;
        }
        let Ok(ctrl2): windows::core::Result<IAudioSessionControl2> =
            windows::core::Interface::cast(&ctrl)
        else {
            continue;
        };

        let is_system = ctrl2.IsSystemSoundsSession() == S_OK;
        let pid = ctrl2.GetProcessId().unwrap_or(0);

        let (key, display_name, exe_name) = if is_system {
            (
                "system_sounds".to_string(),
                "System Sounds".to_string(),
                "system".to_string(),
            )
        } else {
            let exe = process_exe_name(pid).unwrap_or_default();
            if exe.is_empty() {
                let raw = read_session_display_name(&ctrl);
                if raw.is_empty() {
                    continue;
                }
                let k = raw.to_lowercase();
                (k, raw.clone(), raw)
            } else {
                let friendly = friendly_app_name(&exe);
                let k = exe.to_lowercase();
                (k, friendly, exe)
            }
        };

        let Ok(simple_vol): windows::core::Result<ISimpleAudioVolume> =
            windows::core::Interface::cast(&ctrl)
        else {
            continue;
        };
        let scalar = simple_vol.GetMasterVolume().unwrap_or(1.0);
        let volume = (scalar * 100.0).round().clamp(0.0, 100.0) as u8;
        let muted = simple_vol.GetMute().map(|b| b.as_bool()).unwrap_or(false);

        let peak = windows::core::Interface::cast::<IAudioMeterInformation>(&ctrl)
            .ok()
            .and_then(|m| m.GetPeakValue().ok())
            .unwrap_or(0.0)
            .clamp(0.0, 1.0);

        let is_active = state == AudioSessionStateActive;

        if let Some(existing) = grouped.get_mut(&key) {
            if peak > existing.peak {
                existing.peak = peak;
            }
            if is_active {
                existing.is_active = true;
                existing.volume = volume;
                existing.muted = muted;
            }
        } else {
            order.push(key.clone());
            grouped.insert(
                key.clone(),
                AudioAppSession {
                    id: key,
                    name: display_name,
                    exe_name,
                    is_system,
                    volume,
                    muted,
                    peak,
                    is_active,
                },
            );
        }
    }

    let mut result: Vec<AudioAppSession> = order
        .into_iter()
        .filter_map(|k| grouped.remove(&k))
        .collect();

    // System Sounds first, then active sessions, then alphabetical
    result.sort_by(|a, b| {
        b.is_system
            .cmp(&a.is_system)
            .then_with(|| b.is_active.cmp(&a.is_active))
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    result
}

fn collect_session_peaks() -> HashMap<String, f32> {
    let mut peaks = HashMap::new();
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let Ok(enumerator): windows::core::Result<IMMDeviceEnumerator> =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_INPROC_SERVER)
        else {
            return peaks;
        };
        let Ok(device) = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia) else {
            return peaks;
        };
        let Ok(mgr): windows::core::Result<IAudioSessionManager2> = device.Activate(CLSCTX_ALL, None)
        else {
            return peaks;
        };
        let Ok(enum_sess) = mgr.GetSessionEnumerator() else {
            return peaks;
        };
        let Ok(count) = enum_sess.GetCount() else {
            return peaks;
        };

        for i in 0..count {
            let Ok(ctrl) = enum_sess.GetSession(i) else {
                continue;
            };
            let Ok(ctrl2): windows::core::Result<IAudioSessionControl2> =
                windows::core::Interface::cast(&ctrl)
            else {
                continue;
            };
            let key = if ctrl2.IsSystemSoundsSession() == S_OK {
                "system_sounds".to_string()
            } else {
                let pid = ctrl2.GetProcessId().unwrap_or(0);
                process_exe_name(pid)
                    .map(|e| e.to_lowercase())
                    .unwrap_or_default()
            };
            if key.is_empty() {
                continue;
            }
            let peak = windows::core::Interface::cast::<IAudioMeterInformation>(&ctrl)
                .ok()
                .and_then(|m| m.GetPeakValue().ok())
                .unwrap_or(0.0)
                .clamp(0.0, 1.0);
            let entry = peaks.entry(key).or_insert(0.0f32);
            if peak > *entry {
                *entry = peak;
            }
        }
    }
    peaks
}

fn modify_matching_sessions<F: Fn(&ISimpleAudioVolume)>(app_id: &str, f: F) {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let Ok(enumerator): windows::core::Result<IMMDeviceEnumerator> =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_INPROC_SERVER)
        else {
            return;
        };
        let Ok(device) = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia) else {
            return;
        };
        let Ok(mgr): windows::core::Result<IAudioSessionManager2> = device.Activate(CLSCTX_ALL, None)
        else {
            return;
        };
        let Ok(enum_sess) = mgr.GetSessionEnumerator() else {
            return;
        };
        let Ok(count) = enum_sess.GetCount() else {
            return;
        };

        for i in 0..count {
            let Ok(ctrl) = enum_sess.GetSession(i) else {
                continue;
            };
            let Ok(ctrl2): windows::core::Result<IAudioSessionControl2> =
                windows::core::Interface::cast(&ctrl)
            else {
                continue;
            };
            let is_sys = ctrl2.IsSystemSoundsSession() == S_OK;
            let matched = if app_id == "system_sounds" {
                is_sys
            } else if !is_sys {
                let pid = ctrl2.GetProcessId().unwrap_or(0);
                let exe = process_exe_name(pid).unwrap_or_default().to_lowercase();
                if !exe.is_empty() {
                    exe == app_id
                } else {
                    read_session_display_name(&ctrl).to_lowercase() == app_id
                }
            } else {
                false
            };

            if matched {
                if let Ok(vol) = windows::core::Interface::cast::<ISimpleAudioVolume>(&ctrl) {
                    f(&vol);
                }
            }
        }
    }
}

unsafe fn read_session_display_name(ctrl: &IAudioSessionControl) -> String {
    let Ok(pwstr) = ctrl.GetDisplayName() else {
        return String::new();
    };
    let s = pwstr.to_string().unwrap_or_default();
    CoTaskMemFree(Some(pwstr.0 as *const _));
    s.trim().to_string()
}

unsafe fn process_exe_name(pid: u32) -> Option<String> {
    if pid == 0 {
        return None;
    }
    let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
    let mut buf = [0u16; 512];
    let mut len = buf.len() as u32;
    let ok = QueryFullProcessImageNameW(
        handle,
        PROCESS_NAME_WIN32,
        windows::core::PWSTR(buf.as_mut_ptr()),
        &mut len,
    )
    .is_ok();
    let _ = CloseHandle(handle);
    if !ok || len == 0 {
        return None;
    }
    let full = String::from_utf16_lossy(&buf[..len as usize]);
    let fname = std::path::Path::new(&full)
        .file_name()
        .and_then(|s| s.to_str())
        .map(|s| s.to_string())?;
    Some(fname)
}

fn friendly_app_name(exe: &str) -> String {
    let lower = exe.to_lowercase();
    match lower.as_str() {
        "spotify.exe" => "Spotify".to_string(),
        "chrome.exe" => "Google Chrome".to_string(),
        "msedge.exe" => "Microsoft Edge".to_string(),
        "firefox.exe" => "Firefox".to_string(),
        "discord.exe" => "Discord".to_string(),
        "vlc.exe" => "VLC media player".to_string(),
        "applemusic.exe" => "Apple Music".to_string(),
        "steam.exe" => "Steam".to_string(),
        "code.exe" => "Visual Studio Code".to_string(),
        "obs64.exe" => "OBS Studio".to_string(),
        "brave.exe" => "Brave".to_string(),
        "opera.exe" => "Opera".to_string(),
        "telegram.exe" => "Telegram".to_string(),
        _ => {
            let stem = exe.strip_suffix(".exe").or_else(|| exe.strip_suffix(".EXE")).unwrap_or(exe);
            let mut chars = stem.chars();
            match chars.next() {
                None => "App".to_string(),
                Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
            }
        }
    }
}
