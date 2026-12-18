use crate::config::AppConfig;
use crate::tray;
use std::sync::Mutex;
use tauri::AppHandle;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

pub struct MixerShortcutController {
    app: AppHandle,
    registered: Mutex<Option<(String, Shortcut)>>,
}

impl MixerShortcutController {
    pub fn sync_from_config(&self, cfg: &AppConfig) {
        let Ok(mut guard) = self.registered.lock() else {
            return;
        };

        let normalized = normalize_shortcut(&cfg.mixer_shortcut);
        if let Some((prev_raw, _)) = guard.as_ref() {
            if prev_raw == &normalized {
                return;
            }
        }

        if let Some((_, prev_sc)) = guard.take() {
            let _ = self.app.global_shortcut().unregister(prev_sc);
        }

        if let Ok(parsed) = normalized.parse::<Shortcut>() {
            let app_clone = self.app.clone();
            if self
                .app
                .global_shortcut()
                .on_shortcut(parsed, move |_app, _sc, event| {
                    if event.state == ShortcutState::Pressed {
                        tray::toggle_tray_mixer_near_corner(&app_clone);
                    }
                })
                .is_ok()
            {
                *guard = Some((normalized, parsed));
            }
        }
    }

    pub fn unregister(&self) {
        if let Ok(mut guard) = self.registered.lock() {
            if let Some((_, prev_sc)) = guard.take() {
                let _ = self.app.global_shortcut().unregister(prev_sc);
            }
        }
    }
}

pub fn start_mixer_shortcut_controller(
    app: AppHandle,
    cfg: &AppConfig,
) -> MixerShortcutController {
    let ctrl = MixerShortcutController {
        app,
        registered: Mutex::new(None),
    };
    ctrl.sync_from_config(cfg);
    ctrl
}

fn normalize_shortcut(raw: &str) -> String {
    raw.split('+')
        .map(|part| {
            let t = part.trim();
            match t.to_ascii_lowercase().as_str() {
                "win" | "meta" | "cmd" => "Super".to_string(),
                "ctrl" => "Control".to_string(),
                other => other.to_string(),
            }
        })
        .collect::<Vec<_>>()
        .join("+")
}
