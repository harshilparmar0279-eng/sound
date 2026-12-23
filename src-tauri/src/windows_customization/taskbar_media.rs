use serde_json::Value;
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone)]
pub struct TaskbarMediaSettings {
    pub active_style: Option<String>, // "island_media" | "fluent_player" | "music_lounge"
    pub place: String,
    pub show_cover: bool,
    pub show_progress: bool,
    pub size: String,
}

impl Default for TaskbarMediaSettings {
    fn default() -> Self {
        Self {
            active_style: None,
            place: "by_tray".to_string(),
            show_cover: true,
            show_progress: true,
            size: "medium".to_string(),
        }
    }
}

pub fn parse_taskbar_media_settings(wc: &Value) -> TaskbarMediaSettings {
    for key in ["island_media", "fluent_player", "music_lounge"] {
        if let Some(obj) = wc.get(key).and_then(|v| v.as_object()) {
            if obj.get("enabled").and_then(|b| b.as_bool()).unwrap_or(false) {
                return TaskbarMediaSettings {
                    active_style: Some(key.to_string()),
                    place: obj.get("place").and_then(|v| v.as_str()).unwrap_or("by_tray").to_string(),
                    show_cover: obj.get("show_cover").and_then(|b| b.as_bool()).unwrap_or(true),
                    show_progress: obj.get("show_progress").and_then(|b| b.as_bool()).unwrap_or(true),
                    size: obj.get("size").and_then(|v| v.as_str()).unwrap_or("medium").to_string(),
                };
            }
        }
    }
    TaskbarMediaSettings::default()
}

pub fn sync_taskbar_media(app: &AppHandle, s: &TaskbarMediaSettings) {
    let _ = app.emit(
        "wc-taskbar-media-sync",
        serde_json::json!({
            "active_style": s.active_style,
            "place": s.place,
            "show_cover": s.show_cover,
            "show_progress": s.show_progress,
            "size": s.size,
        }),
    );
}
