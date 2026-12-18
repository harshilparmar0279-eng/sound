use crate::config::AppConfig;
use serde::Serialize;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize)]
pub struct PerformanceProfile {
    pub mode: String,
    pub max_fps: u32,
    pub resolution_scale: f32,
}

impl PerformanceProfile {
    pub fn from_mode(mode: &str) -> Self {
        match mode {
            "balanced" => Self {
                mode: "balanced".to_string(),
                max_fps: 60,
                resolution_scale: 0.75,
            },
            "light" => Self {
                mode: "light".to_string(),
                max_fps: 30,
                resolution_scale: 0.5,
            },
            _ => Self {
                mode: "best".to_string(),
                max_fps: 60,
                resolution_scale: 1.0,
            },
        }
    }
}

pub struct PerformanceController {
    app: AppHandle,
    mode: Mutex<String>,
}

impl PerformanceController {
    pub fn new(app: AppHandle, cfg: &AppConfig) -> Self {
        Self {
            app,
            mode: Mutex::new(cfg.performance_mode.clone()),
        }
    }

    pub fn sync_from_config(&self, cfg: &AppConfig) {
        let changed = {
            let Ok(mut guard) = self.mode.lock() else {
                return;
            };
            if *guard != cfg.performance_mode {
                *guard = cfg.performance_mode.clone();
                true
            } else {
                false
            }
        };

        if changed {
            let profile = PerformanceProfile::from_mode(&cfg.performance_mode);
            let _ = self.app.emit("performance-mode-changed", &profile);
        }
    }

    pub fn current_profile(&self) -> PerformanceProfile {
        let mode = self
            .mode
            .lock()
            .map(|g| g.clone())
            .unwrap_or_else(|_| "best".to_string());
        PerformanceProfile::from_mode(&mode)
    }
}

#[tauri::command]
pub fn get_performance_profile(
    perf: tauri::State<'_, PerformanceController>,
) -> PerformanceProfile {
    perf.current_profile()
}
