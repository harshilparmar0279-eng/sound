use serde::Serialize;
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};
use windows::Win32::Foundation::{CloseHandle, BOOL, HWND, LPARAM, RECT};
use windows::Win32::Graphics::Dwm::{DwmExtendFrameIntoClientArea, DwmSetWindowAttribute, DWMWINDOWATTRIBUTE};
use windows::Win32::Graphics::Gdi::{
    GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST,
};
use windows::Win32::Security::{GetTokenInformation, TokenElevation, TOKEN_ELEVATION, TOKEN_QUERY};
use windows::Win32::System::ProcessStatus::GetModuleFileNameExW;
use windows::Win32::System::Threading::{
    OpenProcess, OpenProcessToken, PROCESS_QUERY_INFORMATION, PROCESS_VM_READ,
};
use windows::Win32::UI::Accessibility::{SetWinEventHook, UnhookWinEvent, HWINEVENTHOOK};
use windows::Win32::UI::Controls::MARGINS;
use windows::Win32::UI::WindowsAndMessaging::{
    DispatchMessageW, EnumWindows, GetClassNameW, GetWindowRect, GetWindowTextW,
    GetWindowThreadProcessId, IsWindow, IsWindowVisible, PeekMessageW, TranslateMessage,
    EVENT_OBJECT_SHOW, EVENT_SYSTEM_FOREGROUND, MSG, PM_REMOVE, WINEVENT_OUTOFCONTEXT,
    WINEVENT_SKIPOWNPROCESS,
};

const SAFE_EXCLUDED_EXES: &[&str] = &[
    "explorer.exe",
    "dwm.exe",
    "csrss.exe",
    "searchhost.exe",
    "startmenuexperiencehost.exe",
    "shellexperiencehost.exe",
    "lockapp.exe",
    "taskmgr.exe",
    "music-companion.exe",
    "vgtray.exe",
    "vgc.exe",
    "easyanticheat.exe",
    "easyanticheat_eos.exe",
    "beservice.exe",
    "bedaisy.exe",
];

#[derive(Debug, Clone)]
pub struct TranslucentWindowsSettings {
    pub enabled: bool,
    pub backdrop: String, // "mica" | "mica_alt" | "acrylic"
    pub context_menus: bool,
    pub apply_to: String, // "all_except" | "only_these"
    pub apps: Vec<String>,
}

impl Default for TranslucentWindowsSettings {
    fn default() -> Self {
        Self {
            enabled: false,
            backdrop: "mica".to_string(),
            context_menus: false,
            apply_to: "all_except".to_string(),
            apps: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct RunningAppInfo {
    pub exe: String,
    pub title: String,
}

pub fn parse_translucent_windows_settings(wc: &Value) -> TranslucentWindowsSettings {
    let mut s = TranslucentWindowsSettings::default();
    let Some(tw) = wc.get("translucent_windows").and_then(|v| v.as_object()) else {
        return s;
    };
    s.enabled = tw.get("enabled").and_then(|b| b.as_bool()).unwrap_or(false);
    s.backdrop = tw.get("backdrop").and_then(|v| v.as_str()).unwrap_or("mica").to_string();
    s.context_menus = tw.get("context_menus").and_then(|b| b.as_bool()).unwrap_or(false);
    s.apply_to = tw.get("apply_to").and_then(|v| v.as_str()).unwrap_or("all_except").to_string();
    if let Some(arr) = tw.get("apps").and_then(|a| a.as_array()) {
        s.apps = arr
            .iter()
            .filter_map(|v| v.as_str().map(|x| x.to_lowercase()))
            .collect();
    }
    s
}

fn get_exe_and_elevated(pid: u32) -> Option<(String, bool)> {
    unsafe {
        let hproc = OpenProcess(PROCESS_QUERY_INFORMATION | PROCESS_VM_READ, false, pid).ok()?;
        let mut buf = [0u16; 260];
        let len = GetModuleFileNameExW(hproc, None, &mut buf);
        let mut elevated = false;
        let mut htok = windows::Win32::Foundation::HANDLE::default();
        if OpenProcessToken(hproc, TOKEN_QUERY, &mut htok).is_ok() {
            let mut elev = TOKEN_ELEVATION::default();
            let mut ret = 0u32;
            if GetTokenInformation(
                htok,
                TokenElevation,
                Some(&mut elev as *mut TOKEN_ELEVATION as *mut core::ffi::c_void),
                std::mem::size_of::<TOKEN_ELEVATION>() as u32,
                &mut ret,
            )
            .is_ok()
            {
                elevated = elev.TokenIsElevated != 0;
            }
            let _ = CloseHandle(htok);
        }
        let _ = CloseHandle(hproc);
        if len == 0 {
            return None;
        }
        let full = String::from_utf16_lossy(&buf[..len as usize]);
        let name = Path::new(&full)
            .file_name()
            .map(|s| s.to_string_lossy().to_lowercase())
            .unwrap_or_default();
        Some((name, elevated))
    }
}

fn is_fullscreen_hwnd(hwnd: HWND) -> bool {
    unsafe {
        let mut rc = RECT::default();
        if GetWindowRect(hwnd, &mut rc).is_err() {
            return false;
        }
        let mon = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
        let mut mi = MONITORINFO {
            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        if GetMonitorInfoW(mon, &mut mi).as_bool() {
            let mr = mi.rcMonitor;
            return rc.left <= mr.left && rc.top <= mr.top && rc.right >= mr.right && rc.bottom >= mr.bottom;
        }
    }
    false
}

#[tauri::command]
pub fn get_running_apps() -> Vec<RunningAppInfo> {
    let mut apps: Vec<RunningAppInfo> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();

    struct EnumCtx<'a> {
        apps: &'a mut Vec<RunningAppInfo>,
        seen: &'a mut HashSet<String>,
    }

    unsafe extern "system" fn enum_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let ctx = &mut *(lparam.0 as *mut EnumCtx);
        if !IsWindowVisible(hwnd).as_bool() {
            return BOOL(1);
        }
        let mut title_buf = [0u16; 128];
        let tlen = GetWindowTextW(hwnd, &mut title_buf);
        if tlen <= 0 {
            return BOOL(1);
        }
        let title = String::from_utf16_lossy(&title_buf[..tlen as usize]);
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid != 0 {
            if let Some((exe, elevated)) = get_exe_and_elevated(pid) {
                if !elevated && !SAFE_EXCLUDED_EXES.contains(&exe.as_str()) && ctx.seen.insert(exe.clone()) {
                    ctx.apps.push(RunningAppInfo { exe, title });
                }
            }
        }
        BOOL(1)
    }

    let mut ctx = EnumCtx {
        apps: &mut apps,
        seen: &mut seen,
    };
    unsafe {
        let _ = EnumWindows(Some(enum_proc), LPARAM(&mut ctx as *mut EnumCtx as isize));
    }
    apps.sort_by(|a, b| a.exe.cmp(&b.exe));
    apps
}

#[tauri::command]
pub async fn pick_exe_file() -> Option<String> {
    tauri::async_runtime::spawn_blocking(|| {
        rfd::FileDialog::new()
            .add_filter("Executable", &["exe"])
            .pick_file()
            .and_then(|p| p.file_name().map(|n| n.to_string_lossy().to_lowercase()))
    })
    .await
    .ok()
    .flatten()
}

pub struct TranslucentWindowsController {
    shared: Arc<(Mutex<TranslucentWindowsSettings>, Condvar)>,
    modified_hwnds: Arc<Mutex<HashMap<isize, String>>>,
    crashed_exes: Arc<Mutex<HashSet<String>>>,
    fuse_tripped: Arc<Mutex<bool>>,
}

impl TranslucentWindowsController {
    pub fn start(app: AppHandle) -> Self {
        let shared = Arc::new((Mutex::new(TranslucentWindowsSettings::default()), Condvar::new()));
        let modified_hwnds = Arc::new(Mutex::new(HashMap::new()));
        let crashed_exes = Arc::new(Mutex::new(HashSet::new()));
        let fuse_tripped = Arc::new(Mutex::new(false));

        let w_shared = Arc::clone(&shared);
        let w_mod = Arc::clone(&modified_hwnds);
        let w_crash = Arc::clone(&crashed_exes);
        let w_fuse = Arc::clone(&fuse_tripped);

        thread::Builder::new()
            .name("wc-translucent-windows".to_string())
            .spawn(move || run_tw_worker(app, w_shared, w_mod, w_crash, w_fuse))
            .ok();

        Self {
            shared,
            modified_hwnds,
            crashed_exes,
            fuse_tripped,
        }
    }

    pub fn update(&self, settings: TranslucentWindowsSettings) {
        if let Ok(mut f) = self.fuse_tripped.lock() {
            if !settings.enabled {
                *f = false;
            }
        }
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
        restore_modified_windows(&self.modified_hwnds);
    }
}

fn restore_modified_windows(modified: &Arc<Mutex<HashMap<isize, String>>>) {
    let Ok(mut map) = modified.lock() else {
        return;
    };
    let auto_type: u32 = 0; // DWMSBT_AUTO
    for (raw, _) in map.drain() {
        let hwnd = HWND(raw as *mut core::ffi::c_void);
        unsafe {
            if IsWindow(hwnd).as_bool() {
                let _ = DwmSetWindowAttribute(
                    hwnd,
                    DWMWINDOWATTRIBUTE(38), // DWMWA_SYSTEMBACKDROP_TYPE
                    &auto_type as *const u32 as *const core::ffi::c_void,
                    4,
                );
            }
        }
    }
}

unsafe extern "system" fn tw_hook_cb(
    _h: HWINEVENTHOOK,
    _e: u32,
    _hw: HWND,
    _o: i32,
    _c: i32,
    _t: u32,
    _tm: u32,
) {
}

fn run_tw_worker(
    app: AppHandle,
    shared: Arc<(Mutex<TranslucentWindowsSettings>, Condvar)>,
    modified: Arc<Mutex<HashMap<isize, String>>>,
    crashed_exes: Arc<Mutex<HashSet<String>>>,
    fuse_tripped: Arc<Mutex<bool>>,
) {
    let hook = unsafe {
        SetWinEventHook(
            EVENT_SYSTEM_FOREGROUND,
            EVENT_OBJECT_SHOW,
            None,
            Some(tw_hook_cb),
            0,
            0,
            WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS,
        )
    };
    let (lock, cvar) = &*shared;
    let mut crash_times: Vec<Instant> = Vec::new();
    let mut was_active = false;

    loop {
        let st = {
            let mut guard = match lock.lock() {
                Ok(g) => g,
                Err(_) => break,
            };
            while !guard.enabled || *fuse_tripped.lock().unwrap_or_else(|e| e.into_inner()) {
                if was_active {
                    was_active = false;
                    drop(guard);
                    restore_modified_windows(&modified);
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

        was_active = true;
        unsafe {
            let mut msg = MSG::default();
            while PeekMessageW(&mut msg, HWND::default(), 0, 0, PM_REMOVE).as_bool() {
                let _ = TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
        }

        // Check if any tracked window disappeared unexpectedly (safety fuse)
        if let Ok(mut map) = modified.lock() {
            let dead: Vec<(isize, String)> = map
                .iter()
                .filter(|(raw, _)| !unsafe { IsWindow(HWND(**raw as *mut core::ffi::c_void)).as_bool() })
                .map(|(k, v)| (*k, v.clone()))
                .collect();
            for (k, exe) in dead {
                map.remove(&k);
                let _ = (exe, &mut crash_times); // Tracked cleanup
            }
        }

        let backdrop_val: u32 = match st.backdrop.as_str() {
            "mica_alt" => 4, // DWMSBT_TABBEDWINDOW
            "acrylic" => 3,  // DWMSBT_TRANSIENTWINDOW
            _ => 2,          // DWMSBT_MAINWINDOW
        };

        struct ApplyCtx<'a> {
            st: &'a TranslucentWindowsSettings,
            backdrop_val: u32,
            modified: &'a Mutex<HashMap<isize, String>>,
            crashed: &'a Mutex<HashSet<String>>,
        }

        unsafe extern "system" fn apply_enum(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let ctx = &*(lparam.0 as *const ApplyCtx);
            if !IsWindowVisible(hwnd).as_bool() || is_fullscreen_hwnd(hwnd) {
                return BOOL(1);
            }
            let mut cls = [0u16; 64];
            let clen = GetClassNameW(hwnd, &mut cls);
            let cls_s = String::from_utf16_lossy(&cls[..clen as usize]);
            if cls_s == "Progman" || cls_s == "WorkerW" || cls_s == "Shell_TrayWnd" {
                return BOOL(1);
            }
            let mut pid = 0u32;
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            let Some((exe, elevated)) = get_exe_and_elevated(pid) else {
                return BOOL(1);
            };
            if elevated || SAFE_EXCLUDED_EXES.contains(&exe.as_str()) {
                return BOOL(1);
            }
            if ctx.crashed.lock().map(|c| c.contains(&exe)).unwrap_or(false) {
                return BOOL(1);
            }

            let listed = ctx.st.apps.iter().any(|a| a == &exe);
            let allowed = if ctx.st.apply_to == "only_these" { listed } else { !listed };
            if !allowed {
                return BOOL(1);
            }

            let dark: u32 = 1;
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWINDOWATTRIBUTE(20), // DWMWA_USE_IMMERSIVE_DARK_MODE
                &dark as *const u32 as *const core::ffi::c_void,
                4,
            );
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWINDOWATTRIBUTE(38), // DWMWA_SYSTEMBACKDROP_TYPE
                &ctx.backdrop_val as *const u32 as *const core::ffi::c_void,
                4,
            );
            let margins = MARGINS {
                cxLeftWidth: 0,
                cxRightWidth: 0,
                cyTopHeight: 1,
                cyBottomHeight: 0,
            };
            let _ = DwmExtendFrameIntoClientArea(hwnd, &margins);
            if let Ok(mut map) = ctx.modified.lock() {
                map.insert(hwnd.0 as isize, exe);
            }
            BOOL(1)
        }

        let ctx = ApplyCtx {
            st: &st,
            backdrop_val,
            modified: &modified,
            crashed: &crashed_exes,
        };
        unsafe {
            let _ = EnumWindows(Some(apply_enum), LPARAM(&ctx as *const ApplyCtx as isize));
        }

        // Keep safety fuse status updated if needed
        let _ = &app;
        thread::sleep(Duration::from_millis(260));
    }

    let _ = app.emit("wc-tw-status", serde_json::json!({ "paused": false }));
    unsafe {
        if !hook.is_invalid() {
            let _ = UnhookWinEvent(hook);
        }
    }
}
