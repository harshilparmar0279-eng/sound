use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

fn default_true() -> bool {
    true
}
fn default_island_style() -> String {
    "macos".to_string()
}
fn default_island_size() -> String {
    "compact".to_string()
}
fn default_island_scale() -> u16 {
    100
}
fn default_island_open_mode() -> String {
    "click".to_string()
}
fn default_island_look() -> String {
    "black".to_string()
}
fn default_glass_opacity() -> u16 {
    35
}
fn default_island_shape() -> String {
    "classic".to_string()
}
fn default_weather_place() -> String {
    "Current Location".to_string()
}
fn default_screen_mode() -> String {
    "main".to_string()
}

// Phase 3 Lock Screen defaults
fn default_ls_bg_source() -> String {
    "cover".to_string()
}
fn default_100() -> u16 {
    100
}
fn default_ls_live_scene() -> String {
    "light-wall".to_string()
}
fn default_ls_clock_style() -> String {
    "Mono".to_string()
}
fn default_ls_clock_ampm() -> String {
    "auto".to_string()
}
fn default_ls_clock_position() -> String {
    "top-center".to_string()
}
fn default_clock_x() -> f64 {
    50.0
}
fn default_clock_y() -> f64 {
    20.0
}
fn default_ls_player_glass() -> String {
    "liquid".to_string()
}
fn default_ls_player_placement() -> String {
    "with-clock".to_string()
}
fn default_player_x() -> f64 {
    50.0
}
fn default_player_y() -> f64 {
    64.0
}
fn default_ls_shortcut() -> String {
    "Ctrl+Alt+L".to_string()
}

// Phase 4 Desktop defaults
fn default_desktop_style() -> String {
    "turntable".to_string()
}
fn default_lyrics_style() -> String {
    "lines".to_string()
}
fn default_lyrics_bg() -> String {
    "black".to_string()
}
fn default_lyrics_color() -> String {
    "#ffffff".to_string()
}
fn default_lyrics_accent() -> String {
    "rgba(255, 255, 255, 0.42)".to_string()
}
fn default_40() -> u16 {
    40
}
fn default_35() -> u16 {
    35
}
fn default_50() -> u16 {
    50
}
fn default_55() -> u16 {
    55
}
fn default_65() -> u16 {
    65
}
fn default_70() -> u16 {
    70
}
fn default_lyrics_font() -> String {
    "Inter".to_string()
}

// Phase 6 Sound & Beat Glow defaults
fn default_5u8() -> u8 {
    5
}
fn default_liquid() -> String {
    "liquid".to_string()
}
fn default_dark() -> String {
    "dark".to_string()
}
fn default_accent_blue() -> String {
    "#0a84ff".to_string()
}
fn default_26() -> u16 {
    26
}
fn default_22() -> u16 {
    22
}
fn default_inter() -> String {
    "Inter".to_string()
}
fn default_auto() -> String {
    "auto".to_string()
}
fn default_sound_x() -> f64 {
    82.0
}
fn default_sound_y() -> f64 {
    50.0
}
fn default_bg_rim() -> String {
    "rim".to_string()
}
fn default_45() -> u16 {
    45
}
fn default_80() -> u16 {
    80
}
fn default_beat() -> String {
    "to_the_beat".to_string()
}
fn default_album() -> String {
    "album".to_string()
}
fn default_bg_c1() -> String {
    "#60a5fa".to_string()
}
fn default_bg_c2() -> String {
    "#f472b6".to_string()
}

// Phase 7 General defaults
fn default_general_look() -> String {
    "black".to_string()
}
fn default_5u16() -> u16 {
    5
}
fn default_perf_mode() -> String {
    "best".to_string()
}
fn default_mixer_shortcut() -> String {
    "Win+Ctrl+Alt+M".to_string()
}

// Phase 8 Keys & Keycap Companion defaults
fn default_keys_profile() -> String {
    "retro".to_string()
}
fn default_75() -> u16 {
    75
}
fn default_stars_motion() -> String {
    "static".to_string()
}
fn default_stars_line_width() -> f64 {
    1.0
}
fn default_pet_char() -> String {
    "mochi".to_string()
}
fn default_pet_x() -> f64 {
    85.0
}
fn default_pet_y() -> f64 {
    72.0
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct ChecklistItem {
    pub id: String,
    pub text: String,
    pub done: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct AppConfig {
    // Phase 1 toggles
    pub island: bool,
    pub lock_screen: bool,
    pub desktop: bool,
    pub beat_glow: bool,
    pub keys: bool,

    // Phase 2: STYLE
    #[serde(default = "default_island_style")]
    pub island_style: String,
    #[serde(default = "default_island_size")]
    pub island_size: String,
    #[serde(default = "default_island_scale")]
    pub island_scale: u16,
    #[serde(default = "default_island_open_mode")]
    pub island_open_mode: String,
    #[serde(default = "default_true")]
    pub island_hover_instant: bool,

    // Phase 2: GLASS
    #[serde(default = "default_island_look")]
    pub island_look: String,
    #[serde(default = "default_glass_opacity")]
    pub island_glass_opacity: u16,

    // Phase 2: SHAPE
    #[serde(default = "default_island_shape")]
    pub island_shape: String,

    // Phase 2: PAGES
    #[serde(default = "default_true")]
    pub page_weather: bool,
    #[serde(default = "default_weather_place")]
    pub weather_place: String,
    #[serde(default = "default_true")]
    pub when_nothing_plays: bool,
    #[serde(default = "default_true")]
    pub page_timer: bool,
    #[serde(default = "default_true")]
    pub page_notes: bool,
    #[serde(default)]
    pub notes_text: String,
    #[serde(default)]
    pub checklist_items: Vec<ChecklistItem>,

    // Phase 2: VIDEOS
    #[serde(default = "default_true")]
    pub videos_in_browser: bool,

    // Phase 2: MOMENTS
    #[serde(default = "default_true")]
    pub moment_volume_brightness: bool,
    #[serde(default = "default_true")]
    pub moment_charging: bool,

    // Phase 2: NOTIFICATIONS
    #[serde(default)]
    pub notifications_enabled: bool,

    // Phase 2: SCREEN
    #[serde(default = "default_screen_mode")]
    pub island_screen_mode: String,
    #[serde(default = "default_true")]
    pub away_in_fullscreen: bool,

    // Phase 3: LOCK SCREEN — BACKGROUND
    #[serde(default = "default_ls_bg_source")]
    pub ls_bg_source: String,
    #[serde(default = "default_100")]
    pub ls_bg_blur: u16,
    #[serde(default)]
    pub ls_picture_path: String,
    #[serde(default)]
    pub ls_picture_name: String,
    #[serde(default)]
    pub ls_gallery_id: String,
    #[serde(default = "default_ls_live_scene")]
    pub ls_live_scene: String,

    // Phase 3: LOCK SCREEN — CLOCK
    #[serde(default = "default_ls_clock_style")]
    pub ls_clock_style: String,
    #[serde(default)]
    pub ls_clock_glass: bool,
    #[serde(default = "default_100")]
    pub ls_clock_size: u16,
    #[serde(default = "default_true")]
    pub ls_clock_date: bool,
    #[serde(default = "default_ls_clock_ampm")]
    pub ls_clock_ampm: String,
    #[serde(default = "default_ls_clock_position")]
    pub ls_clock_position: String,
    #[serde(default = "default_clock_x")]
    pub ls_clock_x: f64,
    #[serde(default = "default_clock_y")]
    pub ls_clock_y: f64,
    #[serde(default)]
    pub ls_clock_battery: bool,

    // Phase 3: LOCK SCREEN — SOUNDS
    #[serde(default = "default_true")]
    pub ls_lock_sound: bool,
    #[serde(default = "default_true")]
    pub ls_unlock_sound: bool,

    // Phase 3: LOCK SCREEN — PLAYER
    #[serde(default = "default_true")]
    pub ls_player_record: bool,
    #[serde(default = "default_ls_player_glass")]
    pub ls_player_glass: String,
    #[serde(default = "default_100")]
    pub ls_player_opacity: u16,
    #[serde(default = "default_100")]
    pub ls_player_size: u16,
    #[serde(default = "default_ls_player_placement")]
    pub ls_player_placement: String,
    #[serde(default = "default_player_x")]
    pub ls_player_x: f64,
    #[serde(default = "default_player_y")]
    pub ls_player_y: f64,

    // Phase 3: LOCK SCREEN — BEHAVIOR
    #[serde(default = "default_ls_shortcut")]
    pub ls_shortcut: String,
    #[serde(default)]
    pub ls_idle_minutes: u16,
    #[serde(default)]
    pub ls_windows_lock_sync: bool,

    // Phase 4: DESKTOP
    #[serde(default)]
    pub desktop_enabled: bool,
    #[serde(default = "default_desktop_style")]
    pub desktop_style: String,
    #[serde(default = "default_ls_live_scene")]
    pub desktop_live_scene: String,
    #[serde(default = "default_true")]
    pub desktop_live_keep_when_idle: bool,
    #[serde(default = "default_true")]
    pub mirror_all_displays: bool,

    // Phase 5: LYRICS
    #[serde(default = "default_lyrics_style")]
    pub lyrics_style: String,
    #[serde(default = "default_lyrics_bg")]
    pub lyrics_bg: String,
    #[serde(default = "default_lyrics_color")]
    pub lyrics_color: String,
    #[serde(default = "default_lyrics_accent")]
    pub lyrics_accent_color: String,
    #[serde(default = "default_100")]
    pub lyrics_text_size: u16,
    #[serde(default = "default_lyrics_font")]
    pub lyrics_font: String,
    #[serde(default = "default_40")]
    pub lyrics_scatter: u16,
    #[serde(default = "default_35")]
    pub lyrics_tilt: u16,
    #[serde(default = "default_50")]
    pub lyrics_glass: u16,
    #[serde(default = "default_65")]
    pub lyrics_glow: u16,
    #[serde(default = "default_70")]
    pub lyrics_intensity: u16,
    #[serde(default = "default_true")]
    pub lyrics_beat_invert: bool,
    #[serde(default = "default_55")]
    pub lyrics_glitch: u16,
    #[serde(default = "default_true")]
    pub lyrics_heart_wipe: bool,
    #[serde(default = "default_70")]
    pub lyrics_orbit: u16,
    #[serde(default = "default_65")]
    pub lyrics_grain: u16,
    #[serde(default = "default_true")]
    pub lyrics_color_flash: bool,
    #[serde(default = "default_75")]
    pub lyrics_sheen: u16,
    #[serde(default = "default_true")]
    pub lyrics_light_leaks: bool,
    #[serde(default = "default_75")]
    pub lyrics_energy: u16,
    #[serde(default = "default_true")]
    pub lyrics_light_flashes: bool,
    #[serde(default = "default_stars_motion")]
    pub lyrics_stars_motion: String,
    #[serde(default = "default_stars_line_width")]
    pub stars_line_width: f64,
    #[serde(default = "default_true")]
    pub lyrics_pictures: bool,
    #[serde(default)]
    pub lyrics_cover_inside_words: bool,
    #[serde(default)]
    pub lyrics_open_when_locked: bool,
    #[serde(default)]
    pub lyrics_on_desktop: bool,
    #[serde(default = "default_true")]
    pub lyrics_keep_screen_on: bool,

    // Phase 6: SOUND
    #[serde(default = "default_true")]
    pub sound_tray_icon: bool,
    #[serde(default)]
    pub sound_desktop_show: bool,
    #[serde(default = "default_5u8")]
    pub sound_desktop_max_apps: u8,
    #[serde(default = "default_liquid")]
    pub sound_desktop_style: String,
    #[serde(default = "default_dark")]
    pub sound_desktop_tone: String,
    #[serde(default = "default_accent_blue")]
    pub sound_desktop_accent: String,
    #[serde(default = "default_26")]
    pub sound_desktop_opacity: u16,
    #[serde(default = "default_22")]
    pub sound_desktop_corners: u16,
    #[serde(default = "default_inter")]
    pub sound_desktop_font: String,
    #[serde(default = "default_auto")]
    pub sound_desktop_text_color: String,
    #[serde(default = "default_100")]
    pub sound_desktop_size: u16,
    #[serde(default = "default_sound_x")]
    pub sound_desktop_x: f64,
    #[serde(default = "default_sound_y")]
    pub sound_desktop_y: f64,
    #[serde(default)]
    pub app_output_routes: HashMap<String, String>,

    // Phase 6: BEAT GLOW
    #[serde(default = "default_bg_rim")]
    pub beat_glow_style: String,
    #[serde(default = "default_45")]
    pub beat_glow_thickness: u16,
    #[serde(default = "default_80")]
    pub beat_glow_brightness: u16,
    #[serde(default = "default_beat")]
    pub beat_glow_motion: String,
    #[serde(default = "default_album")]
    pub beat_glow_color_mode: String,
    #[serde(default = "default_bg_c1")]
    pub beat_glow_color1: String,
    #[serde(default = "default_bg_c2")]
    pub beat_glow_color2: String,
    #[serde(default = "default_true")]
    pub beat_glow_on_lockscreen: bool,

    // Phase 7: GENERAL
    #[serde(default = "default_general_look")]
    pub general_look: String,
    #[serde(default = "default_true")]
    pub open_at_login: bool,
    #[serde(default)]
    pub screen_saver_enabled: bool,
    #[serde(default = "default_5u16")]
    pub screen_saver_minutes: u16,
    #[serde(default = "default_true")]
    pub screen_saver_ask_password: bool,
    #[serde(default = "default_perf_mode")]
    pub performance_mode: String,
    #[serde(default = "default_mixer_shortcut")]
    pub mixer_shortcut: String,
    #[serde(default)]
    pub discord_rpc_enabled: bool,

    // Phase 8: KEYS & KEYCAP COMPANION
    #[serde(default)]
    pub keys_sound_enabled: bool,
    #[serde(default = "default_keys_profile")]
    pub keys_profile: String,
    #[serde(default = "default_75")]
    pub keys_volume: u16,
    #[serde(default)]
    pub keys_sound_on_release: bool,
    #[serde(default)]
    pub pet_enabled: bool,
    #[serde(default = "default_pet_char")]
    pub pet_character: String,
    #[serde(default = "default_pet_x")]
    pub pet_x: f64,
    #[serde(default = "default_pet_y")]
    pub pet_y: f64,
    #[serde(default)]
    pub pet_best_wpm: u16,

    // First-Run Onboarding & Desktop Extras
    #[serde(default)]
    pub onboarding_completed: bool,
    #[serde(default = "default_preferred_player")]
    pub preferred_player: String,
    #[serde(default)]
    pub desktop_clock_enabled: bool,
    #[serde(default)]
    pub desktop_player_enabled: bool,
    #[serde(default)]
    pub desktop_mouse_parallax: bool,

    // Phase 10: WIDGETS MAP
    #[serde(default = "default_widgets_map")]
    pub widgets: serde_json::Value,
    #[serde(default = "default_true")]
    pub widgets_snap_to_grid: bool,

    // Phase 11: WINDOWS CUSTOMIZATION
    #[serde(default = "default_windows_customization")]
    pub windows_customization: serde_json::Value,
}

fn default_widgets_map() -> serde_json::Value {
    serde_json::json!({})
}

fn default_windows_customization() -> serde_json::Value {
    serde_json::json!({})
}

fn merge_json_object(dst: &mut serde_json::Value, src: &serde_json::Value) {
    if let (Some(dst_obj), Some(src_obj)) = (dst.as_object_mut(), src.as_object()) {
        for (k, v) in src_obj {
            if v.is_object() {
                let entry = dst_obj
                    .entry(k.clone())
                    .or_insert_with(|| serde_json::json!({}));
                if !entry.is_object() {
                    *entry = serde_json::json!({});
                }
                merge_json_object(entry, v);
            } else {
                dst_obj.insert(k.clone(), v.clone());
            }
        }
    }
}

fn default_preferred_player() -> String {
    "auto".to_string()
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            island: false,
            lock_screen: false,
            desktop: false,
            beat_glow: false,
            keys: false,
            island_style: default_island_style(),
            island_size: default_island_size(),
            island_scale: default_island_scale(),
            island_open_mode: default_island_open_mode(),
            island_hover_instant: true,
            island_look: default_island_look(),
            island_glass_opacity: default_glass_opacity(),
            island_shape: default_island_shape(),
            page_weather: true,
            weather_place: default_weather_place(),
            when_nothing_plays: true,
            page_timer: true,
            page_notes: true,
            notes_text: String::new(),
            checklist_items: Vec::new(),
            videos_in_browser: true,
            moment_volume_brightness: true,
            moment_charging: true,
            notifications_enabled: false,
            island_screen_mode: default_screen_mode(),
            away_in_fullscreen: true,
            ls_bg_source: default_ls_bg_source(),
            ls_bg_blur: 100,
            ls_picture_path: String::new(),
            ls_picture_name: String::new(),
            ls_gallery_id: String::new(),
            ls_live_scene: default_ls_live_scene(),
            ls_clock_style: default_ls_clock_style(),
            ls_clock_glass: false,
            ls_clock_size: 100,
            ls_clock_date: true,
            ls_clock_ampm: default_ls_clock_ampm(),
            ls_clock_position: default_ls_clock_position(),
            ls_clock_x: default_clock_x(),
            ls_clock_y: default_clock_y(),
            ls_clock_battery: false,
            ls_lock_sound: true,
            ls_unlock_sound: true,
            ls_player_record: true,
            ls_player_glass: default_ls_player_glass(),
            ls_player_opacity: 100,
            ls_player_size: 100,
            ls_player_placement: default_ls_player_placement(),
            ls_player_x: default_player_x(),
            ls_player_y: default_player_y(),
            ls_shortcut: default_ls_shortcut(),
            ls_idle_minutes: 0,
            ls_windows_lock_sync: false,
            desktop_enabled: false,
            desktop_style: default_desktop_style(),
            desktop_live_scene: default_ls_live_scene(),
            desktop_live_keep_when_idle: true,
            mirror_all_displays: true,
            lyrics_style: default_lyrics_style(),
            lyrics_bg: default_lyrics_bg(),
            lyrics_color: default_lyrics_color(),
            lyrics_accent_color: default_lyrics_accent(),
            lyrics_text_size: 100,
            lyrics_font: default_lyrics_font(),
            lyrics_scatter: 40,
            lyrics_tilt: 35,
            lyrics_glass: 50,
            lyrics_glow: 65,
            lyrics_intensity: 70,
            lyrics_beat_invert: true,
            lyrics_glitch: 55,
            lyrics_heart_wipe: true,
            lyrics_orbit: 70,
            lyrics_grain: 65,
            lyrics_color_flash: true,
            lyrics_sheen: 75,
            lyrics_light_leaks: true,
            lyrics_energy: 75,
            lyrics_light_flashes: true,
            lyrics_stars_motion: default_stars_motion(),
            stars_line_width: default_stars_line_width(),
            lyrics_pictures: true,
            lyrics_cover_inside_words: false,
            lyrics_open_when_locked: false,
            lyrics_on_desktop: false,
            lyrics_keep_screen_on: true,
            sound_tray_icon: true,
            sound_desktop_show: false,
            sound_desktop_max_apps: 5,
            sound_desktop_style: default_liquid(),
            sound_desktop_tone: default_dark(),
            sound_desktop_accent: default_accent_blue(),
            sound_desktop_opacity: 26,
            sound_desktop_corners: 22,
            sound_desktop_font: default_inter(),
            sound_desktop_text_color: default_auto(),
            sound_desktop_size: 100,
            sound_desktop_x: default_sound_x(),
            sound_desktop_y: default_sound_y(),
            app_output_routes: HashMap::new(),
            beat_glow_style: default_bg_rim(),
            beat_glow_thickness: 45,
            beat_glow_brightness: 80,
            beat_glow_motion: default_beat(),
            beat_glow_color_mode: default_album(),
            beat_glow_color1: default_bg_c1(),
            beat_glow_color2: default_bg_c2(),
            beat_glow_on_lockscreen: true,
            general_look: default_general_look(),
            open_at_login: true,
            screen_saver_enabled: false,
            screen_saver_minutes: 5,
            screen_saver_ask_password: true,
            performance_mode: default_perf_mode(),
            mixer_shortcut: default_mixer_shortcut(),
            discord_rpc_enabled: false,
            keys_sound_enabled: false,
            keys_profile: default_keys_profile(),
            keys_volume: 75,
            keys_sound_on_release: false,
            pet_enabled: false,
            pet_character: default_pet_char(),
            pet_x: 85.0,
            pet_y: 72.0,
            pet_best_wpm: 0,
            onboarding_completed: false,
            preferred_player: default_preferred_player(),
            desktop_clock_enabled: false,
            desktop_player_enabled: false,
            desktop_mouse_parallax: false,
            widgets: default_widgets_map(),
            widgets_snap_to_grid: true,
            windows_customization: default_windows_customization(),
        }
    }
}

impl AppConfig {
    pub fn apply_patch(&mut self, patch: &serde_json::Value) {
        let Some(obj) = patch.as_object() else {
            return;
        };

        if let Some(v) = obj.get("island").and_then(|v| v.as_bool()) {
            self.island = v;
        }
        if let Some(v) = obj.get("lock_screen").and_then(|v| v.as_bool()) {
            self.lock_screen = v;
        }
        if let Some(v) = obj.get("desktop").and_then(|v| v.as_bool()) {
            self.desktop = v;
            self.desktop_enabled = v;
        }
        if let Some(v) = obj.get("desktop_enabled").and_then(|v| v.as_bool()) {
            self.desktop = v;
            self.desktop_enabled = v;
        }
        if let Some(v) = obj.get("beat_glow").and_then(|v| v.as_bool()) {
            self.beat_glow = v;
        }
        if let Some(v) = obj.get("keys").and_then(|v| v.as_bool()) {
            self.keys = v;
            self.keys_sound_enabled = v;
        }
        if let Some(v) = obj.get("keys_sound_enabled").and_then(|v| v.as_bool()) {
            self.keys = v;
            self.keys_sound_enabled = v;
        }
        if let Some(v) = obj.get("island_style").and_then(|v| v.as_str()) {
            if matches!(v, "macos" | "windows") {
                self.island_style = v.to_string();
            }
        }
        if let Some(v) = obj.get("island_size").and_then(|v| v.as_str()) {
            if matches!(v, "compact" | "big") {
                self.island_size = v.to_string();
            }
        }
        if let Some(v) = obj.get("island_scale").and_then(|v| v.as_u64()) {
            self.island_scale = (v as u16).clamp(75, 135);
        }
        if let Some(v) = obj.get("island_open_mode").and_then(|v| v.as_str()) {
            if matches!(v, "click" | "hover") {
                self.island_open_mode = v.to_string();
            }
        }
        if let Some(v) = obj.get("island_hover_instant").and_then(|v| v.as_bool()) {
            self.island_hover_instant = v;
        }
        if let Some(v) = obj.get("island_look").and_then(|v| v.as_str()) {
            if matches!(v, "black" | "glass") {
                self.island_look = v.to_string();
            }
        }
        if let Some(v) = obj.get("island_glass_opacity").and_then(|v| v.as_u64()) {
            self.island_glass_opacity = (v as u16).clamp(0, 100);
        }
        if let Some(v) = obj.get("island_shape").and_then(|v| v.as_str()) {
            if matches!(v, "classic" | "floating") {
                self.island_shape = v.to_string();
            }
        }
        if let Some(v) = obj.get("page_weather").and_then(|v| v.as_bool()) {
            self.page_weather = v;
        }
        if let Some(v) = obj.get("weather_place").and_then(|v| v.as_str()) {
            let trimmed = v.trim();
            self.weather_place = if trimmed.is_empty() {
                default_weather_place()
            } else {
                trimmed.to_string()
            };
        }
        if let Some(v) = obj.get("when_nothing_plays").and_then(|v| v.as_bool()) {
            self.when_nothing_plays = v;
        }
        if let Some(v) = obj.get("page_timer").and_then(|v| v.as_bool()) {
            self.page_timer = v;
        }
        if let Some(v) = obj.get("page_notes").and_then(|v| v.as_bool()) {
            self.page_notes = v;
        }
        if let Some(v) = obj.get("notes_text").and_then(|v| v.as_str()) {
            self.notes_text = v.to_string();
        }
        if let Some(v) = obj.get("checklist_items") {
            if let Ok(items) = serde_json::from_value::<Vec<ChecklistItem>>(v.clone()) {
                self.checklist_items = items;
            }
        }
        if let Some(v) = obj.get("videos_in_browser").and_then(|v| v.as_bool()) {
            self.videos_in_browser = v;
        }
        if let Some(v) = obj.get("moment_volume_brightness").and_then(|v| v.as_bool()) {
            self.moment_volume_brightness = v;
        }
        if let Some(v) = obj.get("moment_charging").and_then(|v| v.as_bool()) {
            self.moment_charging = v;
        }
        if let Some(v) = obj.get("notifications_enabled").and_then(|v| v.as_bool()) {
            self.notifications_enabled = v;
        }
        if let Some(v) = obj.get("island_screen_mode").and_then(|v| v.as_str()) {
            if matches!(v, "main" | "mouse") {
                self.island_screen_mode = v.to_string();
            }
        }
        if let Some(v) = obj.get("away_in_fullscreen").and_then(|v| v.as_bool()) {
            self.away_in_fullscreen = v;
        }

        // Phase 3 Lock Screen patches
        if let Some(v) = obj.get("ls_bg_source").and_then(|v| v.as_str()) {
            if matches!(v, "cover" | "desktop" | "picture" | "live") {
                self.ls_bg_source = v.to_string();
            }
        }
        if let Some(v) = obj.get("ls_bg_blur").and_then(|v| v.as_u64()) {
            self.ls_bg_blur = (v as u16).clamp(0, 100);
        }
        if let Some(v) = obj.get("ls_picture_path").and_then(|v| v.as_str()) {
            self.ls_picture_path = v.to_string();
        }
        if let Some(v) = obj.get("ls_picture_name").and_then(|v| v.as_str()) {
            self.ls_picture_name = v.to_string();
        }
        if let Some(v) = obj.get("ls_gallery_id").and_then(|v| v.as_str()) {
            self.ls_gallery_id = v.to_string();
        }
        if let Some(v) = obj.get("ls_live_scene").and_then(|v| v.as_str()) {
            self.ls_live_scene = v.to_string();
        }
        if let Some(v) = obj.get("ls_clock_style").and_then(|v| v.as_str()) {
            if matches!(
                v,
                "Mono" | "Light" | "Classic" | "Rounded" | "Bold" | "Editorial"
            ) {
                self.ls_clock_style = v.to_string();
            }
        }
        if let Some(v) = obj.get("ls_clock_glass").and_then(|v| v.as_bool()) {
            self.ls_clock_glass = v;
        }
        if let Some(v) = obj.get("ls_clock_size").and_then(|v| v.as_u64()) {
            self.ls_clock_size = (v as u16).clamp(50, 160);
        }
        if let Some(v) = obj.get("ls_clock_date").and_then(|v| v.as_bool()) {
            self.ls_clock_date = v;
        }
        if let Some(v) = obj.get("ls_clock_ampm").and_then(|v| v.as_str()) {
            if matches!(v, "auto" | "on" | "off") {
                self.ls_clock_ampm = v.to_string();
            }
        }
        if let Some(v) = obj.get("ls_clock_position").and_then(|v| v.as_str()) {
            if matches!(
                v,
                "top-left"
                    | "top-center"
                    | "top-right"
                    | "middle-left"
                    | "center"
                    | "middle-right"
                    | "bottom-left"
                    | "bottom-center"
                    | "bottom-right"
                    | "custom"
            ) {
                self.ls_clock_position = v.to_string();
            }
        }
        if let Some(v) = obj.get("ls_clock_x").and_then(|v| v.as_f64()) {
            self.ls_clock_x = v.clamp(5.0, 95.0);
        }
        if let Some(v) = obj.get("ls_clock_y").and_then(|v| v.as_f64()) {
            self.ls_clock_y = v.clamp(5.0, 95.0);
        }
        if let Some(v) = obj.get("ls_clock_battery").and_then(|v| v.as_bool()) {
            self.ls_clock_battery = v;
        }
        if let Some(v) = obj.get("ls_lock_sound").and_then(|v| v.as_bool()) {
            self.ls_lock_sound = v;
        }
        if let Some(v) = obj.get("ls_unlock_sound").and_then(|v| v.as_bool()) {
            self.ls_unlock_sound = v;
        }
        if let Some(v) = obj.get("ls_player_record").and_then(|v| v.as_bool()) {
            self.ls_player_record = v;
        }
        if let Some(v) = obj.get("ls_player_glass").and_then(|v| v.as_str()) {
            if matches!(v, "liquid" | "frosted" | "dark") {
                self.ls_player_glass = v.to_string();
            }
        }
        if let Some(v) = obj.get("ls_player_opacity").and_then(|v| v.as_u64()) {
            self.ls_player_opacity = (v as u16).clamp(0, 100);
        }
        if let Some(v) = obj.get("ls_player_size").and_then(|v| v.as_u64()) {
            self.ls_player_size = (v as u16).clamp(60, 150);
        }
        if let Some(v) = obj.get("ls_player_placement").and_then(|v| v.as_str()) {
            if matches!(v, "with-clock" | "bottom" | "own-place") {
                self.ls_player_placement = v.to_string();
            }
        }
        if let Some(v) = obj.get("ls_player_x").and_then(|v| v.as_f64()) {
            self.ls_player_x = v.clamp(5.0, 95.0);
        }
        if let Some(v) = obj.get("ls_player_y").and_then(|v| v.as_f64()) {
            self.ls_player_y = v.clamp(5.0, 95.0);
        }
        if let Some(v) = obj.get("ls_shortcut").and_then(|v| v.as_str()) {
            let s = v.trim();
            if !s.is_empty() {
                self.ls_shortcut = s.to_string();
            }
        }
        if let Some(v) = obj.get("ls_idle_minutes").and_then(|v| v.as_u64()) {
            if matches!(v, 0 | 5 | 10 | 15 | 30) {
                self.ls_idle_minutes = v as u16;
            }
        }
        if let Some(v) = obj.get("ls_windows_lock_sync").and_then(|v| v.as_bool()) {
            self.ls_windows_lock_sync = v;
        }

        // Phase 4 Desktop patches
        if let Some(v) = obj.get("desktop_style").and_then(|v| v.as_str()) {
            if matches!(v, "turntable" | "sleeve" | "aura" | "lyrics" | "live") {
                self.desktop_style = v.to_string();
            }
        }
        if let Some(v) = obj.get("desktop_live_scene").and_then(|v| v.as_str()) {
            self.desktop_live_scene = v.to_string();
        }
        if let Some(v) = obj
            .get("desktop_live_keep_when_idle")
            .and_then(|v| v.as_bool())
        {
            self.desktop_live_keep_when_idle = v;
        }
        if let Some(v) = obj
            .get("mirror_all_displays")
            .and_then(|v| v.as_bool())
        {
            self.mirror_all_displays = v;
        }

        // Phase 5 Lyrics patches
        if let Some(v) = obj.get("lyrics_style").and_then(|v| v.as_str()) {
            if matches!(v, "lines" | "big-words" | "lens" | "stars" | "terminal" | "branch" | "messages" | "ship" | "spider" | "wall" | "collage" | "globe" | "fly-through" | "code" | "bloom" | "flash" | "velvet" | "pillar" | "ember" | "echo" | "kinetic") {
                self.lyrics_style = v.to_string();
                if self.lyrics_style == "terminal" && !matches!(self.lyrics_bg.as_str(), "black" | "white") {
                    self.lyrics_bg = "black".to_string();
                }
            }
        }
        if let Some(v) = obj.get("lyrics_bg").and_then(|v| v.as_str()) {
            if matches!(v, "black" | "white" | "cover" | "aura" | "live") {
                self.lyrics_bg = v.to_string();
            }
        }
        if let Some(v) = obj.get("lyrics_color").and_then(|v| v.as_str()) {
            self.lyrics_color = v.to_string();
        }
        if let Some(v) = obj.get("lyrics_accent_color").and_then(|v| v.as_str()) {
            self.lyrics_accent_color = v.to_string();
        }
        if let Some(v) = obj.get("lyrics_text_size").and_then(|v| v.as_u64()) {
            self.lyrics_text_size = (v as u16).clamp(60, 160);
        }
        if let Some(v) = obj.get("lyrics_font").and_then(|v| v.as_str()) {
            self.lyrics_font = v.to_string();
        }
        if let Some(v) = obj.get("lyrics_scatter").and_then(|v| v.as_u64()) {
            self.lyrics_scatter = (v as u16).clamp(0, 100);
        }
        if let Some(v) = obj.get("lyrics_tilt").and_then(|v| v.as_u64()) {
            self.lyrics_tilt = (v as u16).clamp(0, 100);
        }
        if let Some(v) = obj.get("lyrics_glass").and_then(|v| v.as_u64()) {
            self.lyrics_glass = (v as u16).clamp(0, 100);
        }
        if let Some(v) = obj.get("lyrics_glow").and_then(|v| v.as_u64()) {
            self.lyrics_glow = (v as u16).clamp(0, 100);
        }
        if let Some(v) = obj.get("lyrics_intensity").and_then(|v| v.as_u64()) {
            self.lyrics_intensity = (v as u16).clamp(0, 100);
        }
        if let Some(v) = obj.get("lyrics_beat_invert").and_then(|v| v.as_bool()) {
            self.lyrics_beat_invert = v;
        }
        if let Some(v) = obj.get("lyrics_glitch").and_then(|v| v.as_u64()) {
            self.lyrics_glitch = (v as u16).clamp(0, 100);
        }
        if let Some(v) = obj.get("lyrics_heart_wipe").and_then(|v| v.as_bool()) {
            self.lyrics_heart_wipe = v;
        }
        if let Some(v) = obj.get("lyrics_orbit").and_then(|v| v.as_u64()) {
            self.lyrics_orbit = (v as u16).clamp(0, 100);
        }
        if let Some(v) = obj.get("lyrics_grain").and_then(|v| v.as_u64()) {
            self.lyrics_grain = (v as u16).clamp(0, 100);
        }
        if let Some(v) = obj.get("lyrics_color_flash").and_then(|v| v.as_bool()) {
            self.lyrics_color_flash = v;
        }
        if let Some(v) = obj.get("lyrics_sheen").and_then(|v| v.as_u64()) {
            self.lyrics_sheen = (v as u16).clamp(0, 100);
        }
        if let Some(v) = obj.get("lyrics_light_leaks").and_then(|v| v.as_bool()) {
            self.lyrics_light_leaks = v;
        }
        if let Some(v) = obj.get("lyrics_energy").and_then(|v| v.as_u64()) {
            self.lyrics_energy = (v as u16).clamp(0, 100);
        }
        if let Some(v) = obj.get("lyrics_light_flashes").and_then(|v| v.as_bool()) {
            self.lyrics_light_flashes = v;
        }
        if let Some(v) = obj.get("lyrics_stars_motion").and_then(|v| v.as_str()) {
            if matches!(v, "static" | "breathing") {
                self.lyrics_stars_motion = v.to_string();
            }
        }
        if let Some(v) = obj.get("stars_line_width").and_then(|v| v.as_f64()) {
            if v.is_finite() {
                self.stars_line_width = v.clamp(0.5, 3.0);
            }
        }
        if let Some(v) = obj.get("lyrics_pictures").and_then(|v| v.as_bool()) {
            self.lyrics_pictures = v;
        }
        if let Some(v) = obj.get("lyrics_cover_inside_words").and_then(|v| v.as_bool()) {
            self.lyrics_cover_inside_words = v;
        }
        if let Some(v) = obj.get("lyrics_open_when_locked").and_then(|v| v.as_bool()) {
            self.lyrics_open_when_locked = v;
        }
        if let Some(v) = obj.get("lyrics_keep_screen_on").and_then(|v| v.as_bool()) {
            self.lyrics_keep_screen_on = v;
        }
        if let Some(v) = obj.get("lyrics_on_desktop").and_then(|v| v.as_bool()) {
            if v {
                self.desktop = true;
                self.desktop_enabled = true;
                self.desktop_style = "lyrics".to_string();
            } else {
                self.desktop = false;
                self.desktop_enabled = false;
            }
        }

        self.lyrics_on_desktop = self.desktop_enabled && self.desktop_style == "lyrics";

        // Phase 6 Sound patches
        if let Some(v) = obj.get("sound_tray_icon").and_then(|v| v.as_bool()) {
            self.sound_tray_icon = v;
        }
        if let Some(v) = obj.get("sound_desktop_show").and_then(|v| v.as_bool()) {
            self.sound_desktop_show = v;
        }
        if let Some(v) = obj.get("sound_desktop_max_apps").and_then(|v| v.as_u64()) {
            if matches!(v, 3 | 5 | 8) {
                self.sound_desktop_max_apps = v as u8;
            }
        }
        if let Some(v) = obj.get("sound_desktop_style").and_then(|v| v.as_str()) {
            if matches!(v, "liquid" | "frosted" | "tinted" | "solid" | "clear") {
                self.sound_desktop_style = v.to_string();
            }
        }
        if let Some(v) = obj.get("sound_desktop_tone").and_then(|v| v.as_str()) {
            if matches!(v, "dark" | "light" | "auto") {
                self.sound_desktop_tone = v.to_string();
            }
        }
        if let Some(v) = obj.get("sound_desktop_accent").and_then(|v| v.as_str()) {
            self.sound_desktop_accent = v.to_string();
        }
        if let Some(v) = obj.get("sound_desktop_opacity").and_then(|v| v.as_u64()) {
            self.sound_desktop_opacity = (v as u16).clamp(0, 100);
        }
        if let Some(v) = obj.get("sound_desktop_corners").and_then(|v| v.as_u64()) {
            self.sound_desktop_corners = (v as u16).clamp(0, 36);
        }
        if let Some(v) = obj.get("sound_desktop_font").and_then(|v| v.as_str()) {
            if matches!(v, "Inter" | "System" | "Mono" | "Rounded" | "Serif") {
                self.sound_desktop_font = v.to_string();
            }
        }
        if let Some(v) = obj.get("sound_desktop_text_color").and_then(|v| v.as_str()) {
            if matches!(v, "auto" | "white" | "black" | "accent") {
                self.sound_desktop_text_color = v.to_string();
            }
        }
        if let Some(v) = obj.get("sound_desktop_size").and_then(|v| v.as_u64()) {
            self.sound_desktop_size = (v as u16).clamp(70, 140);
        }
        if let Some(v) = obj.get("sound_desktop_x").and_then(|v| v.as_f64()) {
            self.sound_desktop_x = v.clamp(6.0, 94.0);
        }
        if let Some(v) = obj.get("sound_desktop_y").and_then(|v| v.as_f64()) {
            self.sound_desktop_y = v.clamp(6.0, 94.0);
        }
        if let Some(v) = obj.get("app_output_routes") {
            if let Ok(map) = serde_json::from_value::<HashMap<String, String>>(v.clone()) {
                self.app_output_routes = map;
            }
        }

        // Phase 6 Beat Glow patches
        if let Some(v) = obj.get("beat_glow_style").and_then(|v| v.as_str()) {
            if matches!(v, "rim" | "edges" | "corners" | "sides") {
                self.beat_glow_style = v.to_string();
            }
        }
        if let Some(v) = obj.get("beat_glow_thickness").and_then(|v| v.as_u64()) {
            self.beat_glow_thickness = (v as u16).clamp(10, 100);
        }
        if let Some(v) = obj.get("beat_glow_brightness").and_then(|v| v.as_u64()) {
            self.beat_glow_brightness = (v as u16).clamp(10, 100);
        }
        if let Some(v) = obj.get("beat_glow_motion").and_then(|v| v.as_str()) {
            if matches!(v, "to_the_beat" | "beat" | "steady") {
                self.beat_glow_motion = if v == "beat" {
                    "to_the_beat".to_string()
                } else {
                    v.to_string()
                };
            }
        }
        if let Some(v) = obj.get("beat_glow_color_mode").and_then(|v| v.as_str()) {
            if matches!(v, "album" | "custom" | "rainbow") {
                self.beat_glow_color_mode = v.to_string();
            }
        }
        if let Some(v) = obj.get("beat_glow_color1").and_then(|v| v.as_str()) {
            self.beat_glow_color1 = v.to_string();
        }
        if let Some(v) = obj.get("beat_glow_color2").and_then(|v| v.as_str()) {
            self.beat_glow_color2 = v.to_string();
        }
        if let Some(v) = obj.get("beat_glow_on_lockscreen").and_then(|v| v.as_bool()) {
            self.beat_glow_on_lockscreen = v;
        }

        // Phase 7 General patches
        if let Some(v) = obj.get("general_look").and_then(|v| v.as_str()) {
            if matches!(v, "album" | "black" | "white" | "glass") {
                self.general_look = v.to_string();
            }
        }
        if let Some(v) = obj.get("open_at_login").and_then(|v| v.as_bool()) {
            self.open_at_login = v;
        }
        if let Some(v) = obj.get("screen_saver_enabled").and_then(|v| v.as_bool()) {
            self.screen_saver_enabled = v;
        }
        if let Some(v) = obj.get("screen_saver_minutes").and_then(|v| v.as_u64()) {
            if matches!(v, 1 | 5 | 10 | 15 | 30) {
                self.screen_saver_minutes = v as u16;
            }
        }
        if let Some(v) = obj.get("screen_saver_ask_password").and_then(|v| v.as_bool()) {
            self.screen_saver_ask_password = v;
        }
        if let Some(v) = obj.get("performance_mode").and_then(|v| v.as_str()) {
            if matches!(v, "best" | "balanced" | "light") {
                self.performance_mode = v.to_string();
            }
        }
        if let Some(v) = obj.get("mixer_shortcut").and_then(|v| v.as_str()) {
            let trimmed = v.trim();
            if !trimmed.is_empty() {
                self.mixer_shortcut = trimmed.to_string();
            }
        }
        if let Some(v) = obj.get("discord_rpc_enabled").and_then(|v| v.as_bool()) {
            self.discord_rpc_enabled = v;
        }

        // Phase 8 Keys & Companion patches
        if let Some(v) = obj.get("keys_profile").and_then(|v| v.as_str()) {
            if matches!(v, "office" | "retro" | "thocky" | "clicky") {
                self.keys_profile = v.to_string();
            }
        }
        if let Some(v) = obj.get("keys_volume").and_then(|v| v.as_u64()) {
            self.keys_volume = (v as u16).clamp(0, 100);
        }
        if let Some(v) = obj.get("keys_sound_on_release").and_then(|v| v.as_bool()) {
            self.keys_sound_on_release = v;
        }
        if let Some(v) = obj.get("pet_enabled").and_then(|v| v.as_bool()) {
            self.pet_enabled = v;
        }
        if let Some(v) = obj.get("pet_character").and_then(|v| v.as_str()) {
            if matches!(v, "michael" | "mochi" | "basil" | "luna" | "penny" | "finn") {
                self.pet_character = v.to_string();
            }
        }
        if let Some(v) = obj.get("pet_x").and_then(|v| v.as_f64()) {
            self.pet_x = v.clamp(0.0, 96.0);
        }
        if let Some(v) = obj.get("pet_y").and_then(|v| v.as_f64()) {
            self.pet_y = v.clamp(0.0, 94.0);
        }
        if let Some(v) = obj.get("pet_best_wpm").and_then(|v| v.as_u64()) {
            self.pet_best_wpm = (v as u16).min(350);
        }
        if let Some(v) = obj.get("onboarding_completed").and_then(|v| v.as_bool()) {
            self.onboarding_completed = v;
        }
        if let Some(v) = obj.get("preferred_player").and_then(|v| v.as_str()) {
            if matches!(v, "auto" | "spotify" | "apple" | "youtube") {
                self.preferred_player = v.to_string();
            }
        }
        if let Some(v) = obj.get("desktop_clock_enabled").and_then(|v| v.as_bool()) {
            self.desktop_clock_enabled = v;
            merge_json_object(&mut self.widgets, &serde_json::json!({ "clock": { "enabled": v } }));
        }
        if let Some(v) = obj.get("desktop_player_enabled").and_then(|v| v.as_bool()) {
            self.desktop_player_enabled = v;
            merge_json_object(&mut self.widgets, &serde_json::json!({ "player": { "enabled": v } }));
        }
        if let Some(v) = obj.get("desktop_mouse_parallax").and_then(|v| v.as_bool()) {
            self.desktop_mouse_parallax = v;
            merge_json_object(&mut self.widgets, &serde_json::json!({ "parallax": { "enabled": v } }));
        }
        if let Some(v) = obj.get("widgets_snap_to_grid").and_then(|v| v.as_bool()) {
            self.widgets_snap_to_grid = v;
        }
        if let Some(w_patch) = obj.get("widgets") {
            if !self.widgets.is_object() {
                self.widgets = default_widgets_map();
            }
            merge_json_object(&mut self.widgets, w_patch);
            if let Some(en) = w_patch.get("clock").and_then(|c| c.get("enabled")).and_then(|b| b.as_bool()) {
                self.desktop_clock_enabled = en;
            }
            if let Some(en) = w_patch.get("player").and_then(|c| c.get("enabled")).and_then(|b| b.as_bool()) {
                self.desktop_player_enabled = en;
            }
            if let Some(en) = w_patch.get("parallax").and_then(|c| c.get("enabled")).and_then(|b| b.as_bool()) {
                self.desktop_mouse_parallax = en;
            }
        }
        if let Some(wc_patch) = obj.get("windows_customization") {
            if !self.windows_customization.is_object() {
                self.windows_customization = default_windows_customization();
            }
            merge_json_object(&mut self.windows_customization, wc_patch);
        }
        if let Some(v) = obj.get("lock_screen_enabled").and_then(|v| v.as_bool()) {
            self.lock_screen = v;
        }
        if let Some(v) = obj.get("weather_enabled").and_then(|v| v.as_bool()) {
            self.page_weather = v;
        }
        if let Some(v) = obj.get("beat_glow_enabled").and_then(|v| v.as_bool()) {
            self.beat_glow = v;
        }
    }
}

fn config_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("Failed to resolve app config dir: {e}"))?;
    Ok(dir.join("config.json"))
}

pub fn load_config(app: &AppHandle) -> AppConfig {
    let Ok(path) = config_path(app) else {
        return AppConfig::default();
    };

    let mut cfg = match fs::read_to_string(&path) {
        Ok(raw) => serde_json::from_str::<AppConfig>(&raw).unwrap_or_default(),
        Err(_) => AppConfig::default(),
    };
    let synced = cfg.desktop || cfg.desktop_enabled;
    cfg.desktop = synced;
    cfg.desktop_enabled = synced;
    let keys_synced = cfg.keys || cfg.keys_sound_enabled;
    cfg.keys = keys_synced;
    cfg.keys_sound_enabled = keys_synced;
    if !matches!(
        cfg.lyrics_style.as_str(),
        "lines" | "big-words" | "lens" | "stars" | "terminal" | "branch" | "messages" | "ship" | "spider" | "wall" | "collage" | "globe" | "fly-through" | "code" | "bloom" | "flash" | "velvet" | "pillar" | "ember" | "echo" | "kinetic"
    ) {
        cfg.lyrics_style = "lines".to_string();
    }
    cfg.lyrics_on_desktop = cfg.desktop_enabled && cfg.desktop_style == "lyrics";
    cfg
}

pub fn save_config(app: &AppHandle, config: &AppConfig) -> Result<(), String> {
    let path = config_path(app)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create config directory: {e}"))?;
    }

    let json = serde_json::to_string_pretty(config)
        .map_err(|e| format!("Failed to serialize config: {e}"))?;
    fs::write(&path, json).map_err(|e| format!("Failed to write config file: {e}"))
}
