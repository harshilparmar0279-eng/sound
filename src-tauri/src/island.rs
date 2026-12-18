use crate::display::{DisplayController, DisplayState};
use tauri::{AppHandle, LogicalSize, Manager, PhysicalPosition, State, WebviewWindow};
use windows::Win32::Foundation::RECT;

fn get_island_window(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window("island")
}

pub fn compute_island_logical_size(state: &DisplayState) -> (f64, f64) {
    if state.expanded {
        if state.size_mode == "big" {
            return (640.0, 268.0);
        }
        return (332.0, 224.0);
    }

    let scale_ratio = if state.size_mode == "compact" {
        (state.scale_pct as f64 / 100.0).clamp(0.75, 1.35)
    } else {
        1.0
    };

    if state.moment_active {
        return ((290.0 * scale_ratio).ceil(), (60.0 * scale_ratio).ceil());
    }

    ((232.0 * scale_ratio).ceil(), (52.0 * scale_ratio).ceil())
}

pub fn position_and_show_island(
    app: &AppHandle,
    mon_rect: RECT,
    scale_factor: f64,
    state: &DisplayState,
) -> Result<(), String> {
    let Some(window) = get_island_window(app) else {
        return Err("Island window not found".to_string());
    };

    let (logical_w, logical_h) = compute_island_logical_size(state);

    window
        .set_size(LogicalSize::new(logical_w, logical_h))
        .map_err(|e| format!("Failed to resize island window: {e}"))?;

    let mon_width = mon_rect.right - mon_rect.left;
    let physical_w = (logical_w * scale_factor).round() as i32;
    let x = mon_rect.left + ((mon_width - physical_w) / 2);
    let y = mon_rect.top;

    window
        .set_position(PhysicalPosition::new(x, y))
        .map_err(|e| format!("Failed to position island window: {e}"))?;

    let is_visible = window.is_visible().unwrap_or(false);
    if !is_visible {
        window
            .show()
            .map_err(|e| format!("Failed to show island window: {e}"))?;
    }

    Ok(())
}

pub fn hide_island_only(app: &AppHandle) -> Result<(), String> {
    if let Some(window) = get_island_window(app) {
        if window.is_visible().unwrap_or(false) {
            window
                .hide()
                .map_err(|e| format!("Failed to hide island window: {e}"))?;
        }
    }
    Ok(())
}

#[tauri::command]
pub fn set_island_expanded(
    expanded: bool,
    display: State<'_, DisplayController>,
    stats: State<'_, crate::system_stats::SystemStatsController>,
    cfg: State<'_, std::sync::Mutex<crate::config::AppConfig>>,
) -> Result<(), String> {
    let is_big = cfg
        .lock()
        .map(|c| c.island_size == "big")
        .unwrap_or(false);
    stats.set_active(expanded && is_big);
    display.set_expanded(expanded);
    Ok(())
}

#[tauri::command]
pub fn set_island_moment_active(
    active: bool,
    display: State<'_, DisplayController>,
) -> Result<(), String> {
    display.set_moment_active(active);
    Ok(())
}
