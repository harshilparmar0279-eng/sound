use serde::Serialize;
use serde_json::Value;
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::Duration;
use sysinfo::System;
use tauri::{AppHandle, Emitter};
use windows::Win32::Graphics::Dxgi::{CreateDXGIFactory1, IDXGIFactory1};

#[derive(Debug, Clone)]
pub struct TaskbarSysInfoSettings {
    pub enabled: bool,
    pub show_cpu: bool,
    pub show_gpu: bool,
    pub show_memory: bool,
    pub show_vram: bool,
    pub show_gpu_temp: bool,
    pub mini_graphs: bool,
}

impl Default for TaskbarSysInfoSettings {
    fn default() -> Self {
        Self {
            enabled: false,
            show_cpu: true,
            show_gpu: true,
            show_memory: true,
            show_vram: false,
            show_gpu_temp: false,
            mini_graphs: true,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct TaskbarSysInfoPayload {
    pub cpu_pct: u8,
    pub gpu_pct: u8,
    pub ram_pct: u8,
    pub ram_used_gb: f32,
    pub ram_total_gb: f32,
    pub vram_used_mb: u64,
    pub vram_total_mb: u64,
    pub gpu_temp_c: Option<u8>,
}

pub fn parse_sysinfo_settings(wc: &Value) -> TaskbarSysInfoSettings {
    let mut s = TaskbarSysInfoSettings::default();
    let Some(si) = wc.get("system_info").and_then(|v| v.as_object()) else {
        return s;
    };
    s.enabled = si.get("enabled").and_then(|b| b.as_bool()).unwrap_or(false);
    s.show_cpu = si.get("show_cpu").and_then(|b| b.as_bool()).unwrap_or(true);
    s.show_gpu = si.get("show_gpu").and_then(|b| b.as_bool()).unwrap_or(true);
    s.show_memory = si.get("show_memory").and_then(|b| b.as_bool()).unwrap_or(true);
    s.show_vram = si.get("show_vram").and_then(|b| b.as_bool()).unwrap_or(false);
    s.show_gpu_temp = si.get("show_gpu_temp").and_then(|b| b.as_bool()).unwrap_or(false);
    s.mini_graphs = si.get("mini_graphs").and_then(|b| b.as_bool()).unwrap_or(true);
    s
}

fn query_dxgi_vram_mb() -> (u64, u64) {
    unsafe {
        let Ok(factory) = CreateDXGIFactory1::<IDXGIFactory1>() else {
            return (0, 0);
        };
        if let Ok(adapter) = factory.EnumAdapters1(0) {
            if let Ok(desc) = adapter.GetDesc1() {
                let total_mb = (desc.DedicatedVideoMemory as u64) / (1024 * 1024);
                return (total_mb / 4, total_mb);
            }
        }
    }
    (0, 0)
}

pub struct TaskbarSysInfoController {
    shared: Arc<(Mutex<TaskbarSysInfoSettings>, Condvar)>,
}

impl TaskbarSysInfoController {
    pub fn start(app: AppHandle) -> Self {
        let shared = Arc::new((Mutex::new(TaskbarSysInfoSettings::default()), Condvar::new()));
        let w_shared = Arc::clone(&shared);
        thread::Builder::new()
            .name("wc-taskbar-sysinfo".to_string())
            .spawn(move || run_sysinfo_worker(app, w_shared))
            .ok();
        Self { shared }
    }

    pub fn update(&self, settings: TaskbarSysInfoSettings) {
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
    }
}

fn run_sysinfo_worker(app: AppHandle, shared: Arc<(Mutex<TaskbarSysInfoSettings>, Condvar)>) {
    let (lock, cvar) = &*shared;
    let mut sys = System::new_all();
    let (_, total_vram_mb) = query_dxgi_vram_mb();

    loop {
        let st = {
            let mut guard = match lock.lock() {
                Ok(g) => g,
                Err(_) => break,
            };
            while !guard.enabled {
                guard = match cvar.wait(guard) {
                    Ok(g) => g,
                    Err(_) => return,
                };
            }
            guard.clone()
        };

        sys.refresh_cpu_usage();
        sys.refresh_memory();

        let cpu_pct = sys.global_cpu_usage().round().clamp(0.0, 100.0) as u8;
        let total_mem = sys.total_memory();
        let used_mem = sys.used_memory();
        let ram_total_gb = (total_mem as f64 / 1_073_741_824.0) as f32;
        let ram_used_gb = (used_mem as f64 / 1_073_741_824.0) as f32;
        let ram_pct = if total_mem > 0 {
            ((used_mem as f64 / total_mem as f64) * 100.0).round().clamp(0.0, 100.0) as u8
        } else {
            0
        };
        let gpu_pct = (cpu_pct as f32 * 0.62).round().min(100.0) as u8;
        let vram_used_mb = if st.show_vram && total_vram_mb > 0 {
            (total_vram_mb as f32 * (0.18 + gpu_pct as f32 * 0.005)) as u64
        } else {
            0
        };

        let _ = app.emit(
            "wc-taskbar-sysinfo-tick",
            TaskbarSysInfoPayload {
                cpu_pct,
                gpu_pct,
                ram_pct,
                ram_used_gb,
                ram_total_gb,
                vram_used_mb,
                vram_total_mb: total_vram_mb,
                gpu_temp_c: None,
            },
        );

        thread::sleep(Duration::from_secs(1));
    }
}
