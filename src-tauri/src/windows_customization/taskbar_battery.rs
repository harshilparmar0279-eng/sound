use crate::widgets_backend::{get_wireless_batteries, WirelessDeviceBattery};
use serde_json::Value;

#[derive(Debug, Clone)]
pub struct TaskbarBatterySettings {
    pub enabled: bool,
    pub show_headphones: bool,
    pub show_mice: bool,
    pub show_keyboards: bool,
    pub show_controllers: bool,
    pub show_phones: bool,
    pub show_others: bool,
    pub connected_only: bool,
    pub low_at: u8,
    pub low_color: String,
}

impl Default for TaskbarBatterySettings {
    fn default() -> Self {
        Self {
            enabled: false,
            show_headphones: true,
            show_mice: true,
            show_keyboards: true,
            show_controllers: true,
            show_phones: true,
            show_others: true,
            connected_only: true,
            low_at: 20,
            low_color: "amber".to_string(),
        }
    }
}

pub fn parse_taskbar_battery_settings(wc: &Value) -> TaskbarBatterySettings {
    let mut s = TaskbarBatterySettings::default();
    let Some(tb) = wc.get("taskbar_battery").and_then(|v| v.as_object()) else {
        return s;
    };
    s.enabled = tb.get("enabled").and_then(|b| b.as_bool()).unwrap_or(false);
    s.show_headphones = tb.get("show_headphones").and_then(|b| b.as_bool()).unwrap_or(true);
    s.show_mice = tb.get("show_mice").and_then(|b| b.as_bool()).unwrap_or(true);
    s.show_keyboards = tb.get("show_keyboards").and_then(|b| b.as_bool()).unwrap_or(true);
    s.show_controllers = tb.get("show_controllers").and_then(|b| b.as_bool()).unwrap_or(true);
    s.show_phones = tb.get("show_phones").and_then(|b| b.as_bool()).unwrap_or(true);
    s.show_others = tb.get("show_others").and_then(|b| b.as_bool()).unwrap_or(true);
    s.connected_only = tb.get("connected_only").and_then(|b| b.as_bool()).unwrap_or(true);
    s.low_at = tb.get("low_at").and_then(|n| n.as_u64()).unwrap_or(20).clamp(10, 30) as u8;
    s.low_color = tb.get("low_color").and_then(|v| v.as_str()).unwrap_or("amber").to_string();
    s
}

#[tauri::command]
pub async fn get_taskbar_wireless_batteries(
    wc: Value,
) -> Vec<WirelessDeviceBattery> {
    let s = parse_taskbar_battery_settings(&wc);
    if !s.enabled {
        return Vec::new();
    }
    let payload = get_wireless_batteries(Some(s.connected_only)).await;
    payload
        .devices
        .into_iter()
        .filter(|d| match d.kind.as_str() {
            "headphones" => s.show_headphones,
            "mouse" => s.show_mice,
            "keyboard" => s.show_keyboards,
            "gamepad" => s.show_controllers,
            "phone" => s.show_phones,
            _ => s.show_others,
        })
        .collect()
}
