pub mod cursors;
pub mod dock_animation;
pub mod lighting_openrgb;
pub mod start_menu_styler;
pub mod taskbar_battery;
pub mod taskbar_clock;
pub mod taskbar_media;
pub mod taskbar_styler;
pub mod taskbar_sysinfo;
pub mod taskbar_transparency;
pub mod translucent_windows;
pub mod tray_icons;

use crate::config::AppConfig;
use cursors::{parse_cursors_settings, CursorsController};
use dock_animation::{check_windows_animations_enabled, parse_dock_settings, DockAnimationController};
use lighting_openrgb::{parse_lighting_settings, LightingController};
use start_menu_styler::{parse_start_menu_settings, StartMenuStylerController};
use std::fs;
use std::path::PathBuf;
use taskbar_clock::{
    parse_taskbar_clock_settings, restore_native_taskbar_clock, TaskbarClockController,
};
use taskbar_media::{parse_taskbar_media_settings, sync_taskbar_media};
use taskbar_styler::{parse_styler_settings, TaskbarStylerController};
use taskbar_sysinfo::{parse_sysinfo_settings, TaskbarSysInfoController};
use taskbar_transparency::{
    parse_transparency_settings, restore_taskbar_defaults, TaskbarTransparencyController,
};
use tauri::{AppHandle, Manager};
use translucent_windows::{parse_translucent_windows_settings, TranslucentWindowsController};
use tray_icons::{apply_tray_icons, parse_tray_icons_settings, restore_tray_icons};

pub struct WindowsCustomizationController {
    app: AppHandle,
    transparency: TaskbarTransparencyController,
    styler: TaskbarStylerController,
    dock: DockAnimationController,
    clock: TaskbarClockController,
    sysinfo: TaskbarSysInfoController,
    start_menu: StartMenuStylerController,
    translucent_windows: TranslucentWindowsController,
    cursors: CursorsController,
    lighting: LightingController,
}

fn recovery_flag_path(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_config_dir()
        .ok()
        .map(|d| d.join("wc_active_recovery.flag"))
}

fn write_recovery_flag(app: &AppHandle, active: bool) {
    let Some(path) = recovery_flag_path(app) else {
        return;
    };
    if active {
        if let Some(parent) = path.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let _ = fs::write(path, b"1");
    } else {
        let _ = fs::remove_file(path);
    }
}

fn run_startup_crash_recovery(app: &AppHandle) {
    let Some(path) = recovery_flag_path(app) else {
        return;
    };
    if path.exists() {
        restore_taskbar_defaults();
        restore_tray_icons();
        restore_native_taskbar_clock();
        let _ = fs::remove_file(path);
    }
}

impl WindowsCustomizationController {
    pub fn start(app: AppHandle, cfg: &AppConfig) -> Self {
        run_startup_crash_recovery(&app);

        let ctrl = Self {
            app: app.clone(),
            transparency: TaskbarTransparencyController::start(),
            styler: TaskbarStylerController::new(),
            dock: DockAnimationController::start(app.clone()),
            clock: TaskbarClockController::start(app.clone()),
            sysinfo: TaskbarSysInfoController::start(app.clone()),
            start_menu: StartMenuStylerController::start(),
            translucent_windows: TranslucentWindowsController::start(app.clone()),
            cursors: CursorsController::start(app.clone()),
            lighting: LightingController::start(app),
        };
        ctrl.sync_from_config(cfg, "#1f2937");
        ctrl
    }

    pub fn sync_from_config(&self, cfg: &AppConfig, album_hex: &str) {
        let wc = &cfg.windows_customization;
        let tt = parse_transparency_settings(wc, album_hex.to_string());
        let st = parse_styler_settings(wc);
        let da = parse_dock_settings(wc);
        let ti = parse_tray_icons_settings(wc);
        let tc = parse_taskbar_clock_settings(wc);
        let si = parse_sysinfo_settings(wc);
        let tm = parse_taskbar_media_settings(wc);
        let sm = parse_start_menu_settings(wc);
        let tw = parse_translucent_windows_settings(wc);
        let cu = parse_cursors_settings(wc);
        let lg = parse_lighting_settings(wc);

        let any_shell_mod = tt.enabled
            || tt.hide_taskbar
            || st.enabled
            || ti.enabled
            || tc.enabled
            || sm.enabled
            || tw.enabled
            || cu.style != "default";
        write_recovery_flag(&self.app, any_shell_mod);

        self.transparency.update(tt);
        self.styler.apply(&st);
        self.dock.update(da);
        apply_tray_icons(&ti);
        self.clock.update(tc);
        self.sysinfo.update(si);
        sync_taskbar_media(&self.app, &tm);
        self.start_menu.update(sm);
        self.translucent_windows.update(tw);
        self.cursors.apply(&cu);
        self.lighting.update(lg);
    }

    pub fn update_beat(&self, bass: f32) {
        self.transparency.update_beat(bass);
        self.lighting.update_beat(bass);
    }

    pub fn cleanup_on_exit(&self) {
        self.lighting.cleanup();
        self.cursors.restore();
        self.translucent_windows.cleanup();
        self.start_menu.cleanup();
        self.sysinfo.cleanup();
        self.clock.cleanup();
        self.dock.cleanup();
        self.transparency.cleanup();
        self.styler.restore();
        restore_tray_icons();
        write_recovery_flag(&self.app, false);
    }
}

#[tauri::command]
pub fn get_windows_animations_enabled() -> bool {
    check_windows_animations_enabled()
}
