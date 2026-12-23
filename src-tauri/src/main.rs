#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod audio_fft;
mod audio_mixer;
mod autostart;
mod beat_glow;
mod brightness;
mod browser_video;
mod config;
mod desktop_layer;
mod discord_rpc;
mod display;
mod island;
mod keys;
mod launcher;
mod lockscreen;
mod lyrics;
mod media;
mod mixer_shortcut;
mod moments;
mod notifications;
mod onboarding;
mod performance;
mod power;
mod screensaver;
mod stats;
mod system_stats;
mod tray;
mod weather;
mod widgets_backend;
mod windows_customization;

use audio_fft::{start_audio_fft_worker, AudioFftController};
use audio_mixer::start_audio_mixer_worker;
use beat_glow::{start_beat_glow_controller, BeatGlowController};
use config::{load_config, save_config, AppConfig};
use desktop_layer::{start_desktop_layer_worker, DesktopLayerController};
use discord_rpc::{start_discord_rpc_worker, DiscordRpcController};
use display::{start_display_watcher, DisplayController};
use keys::{start_keys_worker, KeysController};
use lockscreen::{start_lockscreen_controller, LockScreenController, PickedPicture};
use lyrics::{LyricsResult, LyricsService};
use media::{start_media_listener, MediaController, MediaState};
use mixer_shortcut::{start_mixer_shortcut_controller, MixerShortcutController};
use moments::{start_moments_listener, MomentsController};
use notifications::{start_notifications_listener, NotificationsController};
use performance::PerformanceController;
use power::{start_power_worker, PowerController};
use screensaver::{start_screensaver_worker, ScreenSaverController};
use serde::Serialize;
use std::path::Path;
use std::sync::Mutex;
use system_stats::start_system_stats_worker;
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};
use tray::{start_tray_and_widget, TrayAndWidgetController};
use weather::{WeatherData, WeatherService};
use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};

#[derive(Debug, Clone, Serialize)]
struct PowerStatusPayload {
    battery_percent: u8,
    has_battery: bool,
    is_charging: bool,
}

#[tauri::command]
fn get_config(cfg: State<'_, Mutex<AppConfig>>) -> Result<AppConfig, String> {
    cfg.lock()
        .map(|c| c.clone())
        .map_err(|e| format!("Failed to read config state: {e}"))
}

#[tauri::command]
fn get_media_state(media: State<'_, MediaController>) -> MediaState {
    media.get_state()
}

#[tauri::command]
fn media_play_pause(media: State<'_, MediaController>) {
    media.play_pause();
}

#[tauri::command]
fn media_next(media: State<'_, MediaController>) {
    media.next();
}

#[tauri::command]
fn media_prev(media: State<'_, MediaController>) {
    media.prev();
}

#[tauri::command]
fn media_seek_relative(delta_ms: i64, media: State<'_, MediaController>) {
    media.seek_relative(delta_ms);
}

#[tauri::command]
fn media_seek_to(position_ms: u64, media: State<'_, MediaController>) {
    media.seek_to(position_ms);
}

#[tauri::command]
fn get_weather(
    force: Option<bool>,
    cfg: State<'_, Mutex<AppConfig>>,
    weather_svc: State<'_, WeatherService>,
) -> Result<WeatherData, String> {
    let place = cfg
        .lock()
        .map(|c| c.weather_place.clone())
        .unwrap_or_else(|_| "Current Location".to_string());
    weather_svc.get_weather(&place, force.unwrap_or(false))
}

#[tauri::command]
fn open_windows_calendar() {
    notifications::open_windows_calendar();
}

#[tauri::command]
fn open_notification_app(app_id: String) {
    notifications::open_app_or_notifications(&app_id);
}

#[tauri::command]
fn open_lockscreen(mode: Option<String>, app: AppHandle) -> Result<(), String> {
    lockscreen::open_lockscreen_window(&app, mode.as_deref().unwrap_or("normal"))
}

#[tauri::command]
fn close_lockscreen(app: AppHandle) -> Result<(), String> {
    lockscreen::close_lockscreen_window(&app)
}

#[tauri::command]
async fn get_desktop_wallpaper() -> Option<String> {
    tauri::async_runtime::spawn_blocking(lockscreen::read_desktop_wallpaper_data_url)
        .await
        .ok()
        .flatten()
}

#[tauri::command]
async fn pick_wallpaper_file() -> Option<PickedPicture> {
    tauri::async_runtime::spawn_blocking(lockscreen::pick_picture_dialog)
        .await
        .ok()
        .flatten()
}

#[tauri::command]
async fn load_wallpaper_file(path: String) -> Option<String> {
    if path.trim().is_empty() {
        return None;
    }
    tauri::async_runtime::spawn_blocking(move || lockscreen::read_file_as_data_url(Path::new(&path)))
        .await
        .ok()
        .flatten()
}

#[tauri::command]
fn set_audio_fft_active(
    active: bool,
    source: Option<String>,
    fft: State<'_, AudioFftController>,
) {
    fft.set_demand(source.as_deref().unwrap_or("lockscreen"), active);
}

#[tauri::command]
async fn fetch_lyrics(
    track_name: String,
    artist_name: String,
    lyrics_svc: State<'_, LyricsService>,
) -> Result<LyricsResult, String> {
    let svc = LyricsService::clone_ref(&lyrics_svc);
    tauri::async_runtime::spawn_blocking(move || svc.fetch(&track_name, &artist_name))
        .await
        .map_err(|e| format!("Lyrics task failed: {e}"))
}

#[tauri::command]
async fn fetch_hd_artwork(
    track_name: String,
    artist_name: String,
    lyrics_svc: State<'_, LyricsService>,
) -> Result<Option<String>, String> {
    let svc = LyricsService::clone_ref(&lyrics_svc);
    tauri::async_runtime::spawn_blocking(move || svc.fetch_hd_artwork(&track_name, &artist_name))
        .await
        .map_err(|e| format!("Artwork task failed: {e}"))
}

#[tauri::command]
fn get_power_status() -> PowerStatusPayload {
    let mut sps = SYSTEM_POWER_STATUS::default();
    if unsafe { GetSystemPowerStatus(&mut sps).is_ok() } {
        let no_bat = sps.BatteryFlag == 128 || sps.BatteryLifePercent == 255;
        let pct = if no_bat {
            100
        } else {
            sps.BatteryLifePercent.min(100)
        };
        PowerStatusPayload {
            battery_percent: pct,
            has_battery: !no_bat,
            is_charging: sps.ACLineStatus == 1,
        }
    } else {
        PowerStatusPayload {
            battery_percent: 100,
            has_battery: false,
            is_charging: false,
        }
    }
}

#[allow(clippy::too_many_arguments)]
fn apply_side_effects(
    app: &AppHandle,
    prev: &AppConfig,
    updated: &AppConfig,
    display: &DisplayController,
    media: &MediaController,
    moments: &MomentsController,
    notif: &NotificationsController,
    weather_svc: &WeatherService,
    lockscreen_ctrl: &LockScreenController,
    desktop_ctrl: &DesktopLayerController,
    power_ctrl: &PowerController,
) {
    display.sync_from_config(updated);
    lockscreen_ctrl.sync_from_config(updated);
    desktop_ctrl.sync_from_config(updated);
    power_ctrl.set_keep_screen_on(updated.lyrics_keep_screen_on);

    if let Some(bg) = app.try_state::<BeatGlowController>() {
        bg.sync_from_config(updated);
    }
    if let Some(tw) = app.try_state::<TrayAndWidgetController>() {
        tw.sync_from_config(updated);
    }
    if let Some(ss) = app.try_state::<ScreenSaverController>() {
        ss.sync_from_config(updated);
    }
    if let Some(perf) = app.try_state::<PerformanceController>() {
        perf.sync_from_config(updated);
    }
    if let Some(ms) = app.try_state::<MixerShortcutController>() {
        ms.sync_from_config(updated);
    }
    if let Some(kc) = app.try_state::<KeysController>() {
        kc.sync_from_config(updated);
    }
    if prev.discord_rpc_enabled != updated.discord_rpc_enabled {
        if let Some(drpc) = app.try_state::<DiscordRpcController>() {
            drpc.set_enabled(updated.discord_rpc_enabled);
        }
    }
    if prev.open_at_login != updated.open_at_login {
        autostart::sync_autostart(updated.open_at_login);
    }
    if prev.general_look != updated.general_look {
        apply_window_look(app, &updated.general_look);
    }

    if prev.videos_in_browser != updated.videos_in_browser {
        media.set_videos_in_browser(updated.videos_in_browser);
    }

    moments.update_flags(
        updated.island,
        updated.moment_volume_brightness,
        updated.moment_charging,
    );

    if prev.notifications_enabled != updated.notifications_enabled {
        notif.set_enabled(updated.notifications_enabled);
    }

    if prev.weather_place != updated.weather_place {
        weather_svc.refresh_async(app.clone(), updated.weather_place.clone(), true);
    }

    if updated.ls_windows_lock_sync && !prev.ls_windows_lock_sync {
        let state = media.get_state();
        lockscreen::sync_windows_lock_cover(app, state.thumbnail_base64.as_deref());
    }
}

#[allow(clippy::too_many_arguments)]
fn mutate_and_broadcast(
    app: &AppHandle,
    cfg_state: &State<'_, Mutex<AppConfig>>,
    display: &State<'_, DisplayController>,
    media: &State<'_, MediaController>,
    moments: &State<'_, MomentsController>,
    notif: &State<'_, NotificationsController>,
    weather_svc: &State<'_, WeatherService>,
    lockscreen_ctrl: &State<'_, LockScreenController>,
    desktop_ctrl: &State<'_, DesktopLayerController>,
    power_ctrl: &State<'_, PowerController>,
    mutator: impl FnOnce(&mut AppConfig),
) -> Result<AppConfig, String> {
    let (prev, updated) = {
        let mut guard = cfg_state
            .lock()
            .map_err(|e| format!("Failed to lock config: {e}"))?;
        let prev = guard.clone();
        mutator(&mut guard);
        (prev, guard.clone())
    };

    save_config(app, &updated)?;
    let _ = app.emit("config-changed", &updated);
    apply_side_effects(
        app,
        &prev,
        &updated,
        display,
        media,
        moments,
        notif,
        weather_svc,
        lockscreen_ctrl,
        desktop_ctrl,
        power_ctrl,
    );
    if let Some(w_ctrl) = app.try_state::<widgets_backend::WidgetsOverlayController>() {
        w_ctrl.sync_from_config(&updated);
    }
    if let Some(wc_ctrl) = app.try_state::<windows_customization::WindowsCustomizationController>() {
        wc_ctrl.sync_from_config(&updated, "#1f2937");
    }
    if let Some(fft_ctrl) = app.try_state::<AudioFftController>() {
        let tt = updated.windows_customization.get("transparent_taskbar");
        let need_beat = tt.and_then(|t| t.get("enabled")).and_then(|b| b.as_bool()).unwrap_or(false)
            && tt.and_then(|t| t.get("look")).and_then(|s| s.as_str()) == Some("beat");
        fft_ctrl.set_demand("windows_customization", need_beat);
    }
    if let Some(sys_ctrl) = app.try_state::<system_stats::SystemStatsController>() {
        let sys_on = updated.widgets.get("system").and_then(|s| s.get("enabled")).and_then(|b| b.as_bool()).unwrap_or(false)
            || updated.widgets.get("live_text").and_then(|s| s.get("enabled")).and_then(|b| b.as_bool()).unwrap_or(false);
        sys_ctrl.set_active(sys_on);
    }
    Ok(updated)
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
fn save_island_settings(
    patch: serde_json::Value,
    app: AppHandle,
    cfg: State<'_, Mutex<AppConfig>>,
    display: State<'_, DisplayController>,
    media: State<'_, MediaController>,
    moments: State<'_, MomentsController>,
    notif: State<'_, NotificationsController>,
    weather_svc: State<'_, WeatherService>,
    lockscreen_ctrl: State<'_, LockScreenController>,
    desktop_ctrl: State<'_, DesktopLayerController>,
    power_ctrl: State<'_, PowerController>,
) -> Result<AppConfig, String> {
    mutate_and_broadcast(
        &app,
        &cfg,
        &display,
        &media,
        &moments,
        &notif,
        &weather_svc,
        &lockscreen_ctrl,
        &desktop_ctrl,
        &power_ctrl,
        |c| c.apply_patch(&patch),
    )
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
fn toggle_island(
    app: AppHandle,
    cfg: State<'_, Mutex<AppConfig>>,
    display: State<'_, DisplayController>,
    media: State<'_, MediaController>,
    moments: State<'_, MomentsController>,
    notif: State<'_, NotificationsController>,
    weather_svc: State<'_, WeatherService>,
    lockscreen_ctrl: State<'_, LockScreenController>,
    desktop_ctrl: State<'_, DesktopLayerController>,
    power_ctrl: State<'_, PowerController>,
) -> Result<AppConfig, String> {
    mutate_and_broadcast(
        &app,
        &cfg,
        &display,
        &media,
        &moments,
        &notif,
        &weather_svc,
        &lockscreen_ctrl,
        &desktop_ctrl,
        &power_ctrl,
        |c| c.island = !c.island,
    )
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
fn toggle_lock_screen(
    app: AppHandle,
    cfg: State<'_, Mutex<AppConfig>>,
    display: State<'_, DisplayController>,
    media: State<'_, MediaController>,
    moments: State<'_, MomentsController>,
    notif: State<'_, NotificationsController>,
    weather_svc: State<'_, WeatherService>,
    lockscreen_ctrl: State<'_, LockScreenController>,
    desktop_ctrl: State<'_, DesktopLayerController>,
    power_ctrl: State<'_, PowerController>,
) -> Result<AppConfig, String> {
    mutate_and_broadcast(
        &app,
        &cfg,
        &display,
        &media,
        &moments,
        &notif,
        &weather_svc,
        &lockscreen_ctrl,
        &desktop_ctrl,
        &power_ctrl,
        |c| c.lock_screen = !c.lock_screen,
    )
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
fn toggle_beat_glow(
    app: AppHandle,
    cfg: State<'_, Mutex<AppConfig>>,
    display: State<'_, DisplayController>,
    media: State<'_, MediaController>,
    moments: State<'_, MomentsController>,
    notif: State<'_, NotificationsController>,
    weather_svc: State<'_, WeatherService>,
    lockscreen_ctrl: State<'_, LockScreenController>,
    desktop_ctrl: State<'_, DesktopLayerController>,
    power_ctrl: State<'_, PowerController>,
) -> Result<AppConfig, String> {
    mutate_and_broadcast(
        &app,
        &cfg,
        &display,
        &media,
        &moments,
        &notif,
        &weather_svc,
        &lockscreen_ctrl,
        &desktop_ctrl,
        &power_ctrl,
        |c| c.beat_glow = !c.beat_glow,
    )
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
fn toggle_desktop(
    app: AppHandle,
    cfg: State<'_, Mutex<AppConfig>>,
    display: State<'_, DisplayController>,
    media: State<'_, MediaController>,
    moments: State<'_, MomentsController>,
    notif: State<'_, NotificationsController>,
    weather_svc: State<'_, WeatherService>,
    lockscreen_ctrl: State<'_, LockScreenController>,
    desktop_ctrl: State<'_, DesktopLayerController>,
    power_ctrl: State<'_, PowerController>,
) -> Result<AppConfig, String> {
    mutate_and_broadcast(
        &app,
        &cfg,
        &display,
        &media,
        &moments,
        &notif,
        &weather_svc,
        &lockscreen_ctrl,
        &desktop_ctrl,
        &power_ctrl,
        |c| {
            let next = !c.desktop;
            c.desktop = next;
            c.desktop_enabled = next;
            c.lyrics_on_desktop = next && c.desktop_style == "lyrics";
        },
    )
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .setup(|app| {
            let handle = app.handle().clone();
            let cfg = load_config(&handle);

            let display_ctrl = start_display_watcher(handle.clone(), &cfg);
            let media_ctrl = start_media_listener(handle.clone(), cfg.videos_in_browser);
            let stats_ctrl = start_system_stats_worker(handle.clone());
            let moments_ctrl = start_moments_listener(
                handle.clone(),
                cfg.island,
                cfg.moment_volume_brightness,
                cfg.moment_charging,
            );
            let notif_ctrl =
                start_notifications_listener(handle.clone(), cfg.notifications_enabled);
            let fft_ctrl = start_audio_fft_worker(handle.clone());
            let mixer_ctrl = start_audio_mixer_worker(handle.clone());
            let lockscreen_ctrl = start_lockscreen_controller(handle.clone(), &cfg);
            let desktop_ctrl = start_desktop_layer_worker(handle.clone(), &cfg);
            let power_ctrl = start_power_worker(cfg.lyrics_keep_screen_on);
            let m_state = media_ctrl.get_state();
            let playing = m_state.is_active && m_state.is_playing;
            power_ctrl.set_is_playing(playing);

            let beat_glow_ctrl = start_beat_glow_controller(handle.clone(), &cfg);
            beat_glow_ctrl.set_playback_active(playing);
            let tray_ctrl = start_tray_and_widget(handle.clone(), &cfg);
            let screensaver_ctrl = start_screensaver_worker(handle.clone(), &cfg);
            let perf_ctrl = PerformanceController::new(handle.clone(), &cfg);
            let mixer_shortcut_ctrl = start_mixer_shortcut_controller(handle.clone(), &cfg);
            let discord_ctrl = start_discord_rpc_worker(cfg.discord_rpc_enabled, &m_state);
            let keys_ctrl = start_keys_worker(handle.clone(), &cfg);
            let widgets_ctrl = widgets_backend::start_widgets_overlay_worker(handle.clone(), &cfg);
            let wc_ctrl = windows_customization::WindowsCustomizationController::start(handle.clone(), &cfg);
            let sys_on_boot = cfg.widgets.get("system").and_then(|s| s.get("enabled")).and_then(|b| b.as_bool()).unwrap_or(false)
                || cfg.widgets.get("live_text").and_then(|s| s.get("enabled")).and_then(|b| b.as_bool()).unwrap_or(false);
            stats_ctrl.set_active(sys_on_boot);
            let listening_stats_ctrl = stats::ListeningStatsController::new(handle.clone());

            let stats_tick_handle = handle.clone();
            std::thread::Builder::new()
                .name("listening-stats-ticker".to_string())
                .spawn(move || loop {
                    std::thread::sleep(std::time::Duration::from_secs(2));
                    if let (Some(mc), Some(sc)) = (
                        stats_tick_handle.try_state::<MediaController>(),
                        stats_tick_handle.try_state::<stats::ListeningStatsController>(),
                    ) {
                        sc.tick_media(&mc.get_state());
                    }
                })
                .ok();

            autostart::sync_autostart(cfg.open_at_login);
            apply_window_look(&handle, &cfg.general_look);
            if let Some(main_win) = handle.get_webview_window("main") {
                let _ = main_win.set_icon(crate::tray::build_app_brand_icon(64));
                if !cfg.onboarding_completed || std::env::args().any(|a| a == "--minimized") {
                    let _ = main_win.hide();
                }
            }
            if !cfg.onboarding_completed {
                onboarding::show_onboarding_window(&handle);
            }

            let lyrics_svc = LyricsService::new();
            let weather_svc = WeatherService::new();
            weather_svc.refresh_async(handle, cfg.weather_place.clone(), false);

            app.manage(Mutex::new(cfg));
            app.manage(display_ctrl);
            app.manage(media_ctrl);
            app.manage(stats_ctrl);
            app.manage(moments_ctrl);
            app.manage(notif_ctrl);
            app.manage(fft_ctrl);
            app.manage(mixer_ctrl);
            app.manage(beat_glow_ctrl);
            app.manage(tray_ctrl);
            app.manage(screensaver_ctrl);
            app.manage(perf_ctrl);
            app.manage(mixer_shortcut_ctrl);
            app.manage(discord_ctrl);
            app.manage(keys_ctrl);
            app.manage(widgets_ctrl);
            app.manage(wc_ctrl);
            app.manage(listening_stats_ctrl);
            app.manage(lockscreen_ctrl);
            app.manage(desktop_ctrl);
            app.manage(power_ctrl);
            app.manage(lyrics_svc);
            app.manage(weather_svc);
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let WindowEvent::CloseRequested { .. } = event {
                    perform_clean_shutdown(window.app_handle());
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_config,
            get_media_state,
            media_play_pause,
            media_next,
            media_prev,
            media_seek_relative,
            media_seek_to,
            get_weather,
            open_windows_calendar,
            open_notification_app,
            open_lockscreen,
            close_lockscreen,
            get_desktop_wallpaper,
            pick_wallpaper_file,
            load_wallpaper_file,
            set_audio_fft_active,
            fetch_lyrics,
            fetch_hd_artwork,
            get_power_status,
            save_island_settings,
            toggle_island,
            toggle_lock_screen,
            toggle_beat_glow,
            toggle_desktop,
            island::set_island_expanded,
            island::set_island_moment_active,
            audio_mixer::get_audio_mixer_state,
            audio_mixer::set_audio_mixer_demand,
            audio_mixer::set_master_volume,
            audio_mixer::set_default_audio_device,
            audio_mixer::set_app_session_volume,
            audio_mixer::set_app_session_mute,
            brightness::get_display_brightness,
            brightness::set_display_brightness,
            beat_glow::flash_beat_glow,
            tray::close_tray_mixer,
            tray::open_sound_widget_move,
            tray::close_sound_widget_move,
            tray::update_sound_widget_position,
            performance::get_performance_profile,
            keys::preview_key_sound,
            keys::update_keycap_pet_position,
            onboarding::detect_installed_players,
            onboarding::resize_onboarding,
            onboarding::open_onboarding,
            onboarding::finish_onboarding,
            stats::get_listening_stats,
            widgets_backend::load_widget_notes,
            widgets_backend::save_widget_notes,
            widgets_backend::get_wireless_batteries,
            widgets_backend::pick_app_executable,
            widgets_backend::launch_desktop_app,
            widgets_backend::start_widget_move_mode,
            widgets_backend::stop_widget_move_mode,
            launcher::scan_start_menu_apps,
            launcher::pick_launcher_file,
            launcher::pick_launcher_folder,
            windows_customization::get_windows_animations_enabled,
            windows_customization::taskbar_battery::get_taskbar_wireless_batteries,
            windows_customization::translucent_windows::get_running_apps,
            windows_customization::translucent_windows::pick_exe_file,
            windows_customization::cursors::open_mouse_pointer_settings,
            windows_customization::cursors::import_cursor_pack,
            windows_customization::lighting_openrgb::get_openrgb_status,
            windows_customization::lighting_openrgb::locate_openrgb_exe,
            windows_customization::lighting_openrgb::download_openrgb,
            windows_customization::lighting_openrgb::open_openrgb_website,
            quit_app,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

fn apply_window_look(app: &AppHandle, look: &str) {
    let Some(win) = app.get_webview_window("main") else {
        return;
    };
    if look == "glass" {
        let _ = window_vibrancy::clear_mica(&win);
        let _ = window_vibrancy::apply_acrylic(&win, Some((18, 20, 28, 130)));
    } else {
        let _ = window_vibrancy::clear_acrylic(&win);
        let _ = window_vibrancy::clear_mica(&win);
    }
}

fn perform_clean_shutdown(app: &AppHandle) {
    if let Some(cfg_state) = app.try_state::<Mutex<AppConfig>>() {
        if let Ok(guard) = cfg_state.lock() {
            let _ = save_config(app, &guard);
        }
    }

    for label in [
        "island",
        "lockscreen",
        "desktop_layer",
        "beat_glow",
        "sound_widget",
        "tray_mixer",
        "keycap_pet",
        "onboarding",
        "widgets_overlay",
    ] {
        if let Some(win) = app.get_webview_window(label) {
            let _ = win.hide();
            let _ = win.close();
        }
    }

    for idx in 1..8 {
        for prefix in ["desktop_layer_", "beat_glow_"] {
            let label = format!("{prefix}{idx}");
            if let Some(win) = app.get_webview_window(&label) {
                let _ = win.hide();
                let _ = win.close();
            }
        }
    }

    if let Some(wc_ctrl) = app.try_state::<windows_customization::WindowsCustomizationController>() {
        wc_ctrl.cleanup_on_exit();
    }
    if let Some(kc) = app.try_state::<KeysController>() {
        kc.cleanup_on_exit();
    }

    if let Some(ms) = app.try_state::<MixerShortcutController>() {
        ms.unregister();
    }
    if let Some(drpc) = app.try_state::<DiscordRpcController>() {
        drpc.clear_on_exit();
    }
    if let Some(desktop_ctrl) = app.try_state::<DesktopLayerController>() {
        desktop_ctrl.cleanup_on_exit();
    }
    if let Some(power_ctrl) = app.try_state::<PowerController>() {
        power_ctrl.cleanup_on_exit();
    }

    app.exit(0);
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    perform_clean_shutdown(&app);
}
