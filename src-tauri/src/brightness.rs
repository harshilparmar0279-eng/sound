use serde::Serialize;
use windows::core::{BSTR, HRESULT, VARIANT};
use windows::Win32::Devices::Display::{
    DestroyPhysicalMonitors, GetMonitorBrightness, GetNumberOfPhysicalMonitorsFromHMONITOR,
    GetPhysicalMonitorsFromHMONITOR, SetMonitorBrightness, PHYSICAL_MONITOR,
};
use windows::Win32::Foundation::POINT;
use windows::Win32::Graphics::Gdi::{MonitorFromPoint, MONITOR_DEFAULTTOPRIMARY};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoSetProxyBlanket, CoUninitialize, CLSCTX_INPROC_SERVER,
    COINIT_MULTITHREADED, EOAC_NONE, RPC_C_AUTHN_LEVEL_CALL, RPC_C_IMP_LEVEL_IMPERSONATE,
};
use windows::Win32::System::Wmi::{
    IWbemClassObject, IWbemLocator, IWbemServices, WbemLocator, WBEM_FLAG_FORWARD_ONLY,
    WBEM_FLAG_RETURN_IMMEDIATELY, WBEM_INFINITE,
};

const RPC_C_AUTHN_WINNT: u32 = 10;
const RPC_C_AUTHZ_NONE: u32 = 0;

#[derive(Debug, Clone, Serialize)]
pub struct BrightnessInfo {
    pub brightness: u8,
    pub supported: bool,
}

#[tauri::command]
pub fn get_display_brightness() -> BrightnessInfo {
    if let Some(b) = wmi_get_brightness() {
        return BrightnessInfo {
            brightness: b,
            supported: true,
        };
    }
    if let Some(b) = ddcci_get_brightness() {
        return BrightnessInfo {
            brightness: b,
            supported: true,
        };
    }
    BrightnessInfo {
        brightness: 100,
        supported: false,
    }
}

#[tauri::command]
pub fn set_display_brightness(level: u8) -> Result<u8, String> {
    let clamped = level.min(100);
    if wmi_set_brightness(clamped).is_ok() {
        return Ok(clamped);
    }
    if ddcci_set_brightness(clamped).is_ok() {
        return Ok(clamped);
    }
    Err("Display brightness control is not supported on this monitor".to_string())
}

struct ComGuard(bool);

impl ComGuard {
    fn init() -> Self {
        let hr: HRESULT = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) };
        // S_OK (0) or S_FALSE (1) means we balanced CoInitializeEx and should uninit
        Self(hr.is_ok())
    }
}

impl Drop for ComGuard {
    fn drop(&mut self) {
        if self.0 {
            unsafe { CoUninitialize() };
        }
    }
}

unsafe fn connect_wmi() -> windows::core::Result<IWbemServices> {
    let locator: IWbemLocator = CoCreateInstance(&WbemLocator, None, CLSCTX_INPROC_SERVER)?;
    let services = locator.ConnectServer(
        &BSTR::from("ROOT\\WMI"),
        &BSTR::new(),
        &BSTR::new(),
        &BSTR::new(),
        0,
        &BSTR::new(),
        None,
    )?;

    let _ = CoSetProxyBlanket(
        &services,
        RPC_C_AUTHN_WINNT,
        RPC_C_AUTHZ_NONE,
        None,
        RPC_C_AUTHN_LEVEL_CALL,
        RPC_C_IMP_LEVEL_IMPERSONATE,
        None,
        EOAC_NONE,
    );

    Ok(services)
}

fn wmi_get_brightness() -> Option<u8> {
    let _com = ComGuard::init();
    unsafe {
        let services = connect_wmi().ok()?;
        let enumerator = services
            .ExecQuery(
                &BSTR::from("WQL"),
                &BSTR::from("SELECT CurrentBrightness FROM WmiMonitorBrightness WHERE Active=TRUE"),
                WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
                None,
            )
            .ok()?;

        let mut objs: [Option<IWbemClassObject>; 1] = [None];
        let mut returned = 0u32;
        if enumerator
            .Next(WBEM_INFINITE, &mut objs, &mut returned)
            .is_ok()
            && returned > 0
        {
            if let Some(obj) = objs[0].take() {
                let mut val = VARIANT::default();
                if obj
                    .Get(
                        windows::core::w!("CurrentBrightness"),
                        0,
                        &mut val,
                        None,
                        None,
                    )
                    .is_ok()
                {
                    if let Ok(b) = i32::try_from(&val) {
                        return Some(b.clamp(0, 100) as u8);
                    }
                    if let Ok(b) = val.to_string().trim().parse::<u8>() {
                        return Some(b.min(100));
                    }
                }
            }
        }
    }
    None
}

fn wmi_set_brightness(level: u8) -> windows::core::Result<()> {
    let _com = ComGuard::init();
    unsafe {
        let services = connect_wmi()?;
        let enumerator = services.ExecQuery(
            &BSTR::from("WQL"),
            &BSTR::from("SELECT * FROM WmiMonitorBrightnessMethods WHERE Active=TRUE"),
            WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
            None,
        )?;

        let mut objs: [Option<IWbemClassObject>; 1] = [None];
        let mut returned = 0u32;
        enumerator
            .Next(WBEM_INFINITE, &mut objs, &mut returned)
            .ok()?;
        let instance = objs[0]
            .take()
            .ok_or_else(|| windows::core::Error::from_win32())?;

        let mut path_var = VARIANT::default();
        instance.Get(windows::core::w!("__PATH"), 0, &mut path_var, None, None)?;
        let instance_path = BSTR::from(path_var.to_string());

        let class_name = BSTR::from("WmiMonitorBrightnessMethods");
        let method_name = BSTR::from("WmiSetBrightness");
        let mut class_obj: Option<IWbemClassObject> = None;
        services.GetObject(&class_name, Default::default(), None, Some(&mut class_obj), None)?;
        let class_obj = class_obj.ok_or_else(|| windows::core::Error::from_win32())?;

        let mut in_params_class: Option<IWbemClassObject> = None;
        class_obj.GetMethod(&method_name, 0, &mut in_params_class, std::ptr::null_mut())?;
        let in_params_class = in_params_class.ok_or_else(|| windows::core::Error::from_win32())?;
        let in_params = in_params_class.SpawnInstance(0)?;

        let timeout_var = VARIANT::from(0i32);
        let brightness_var = VARIANT::from(level);
        in_params.Put(windows::core::w!("Timeout"), 0, &timeout_var, 0)?;
        in_params.Put(windows::core::w!("Brightness"), 0, &brightness_var, 0)?;

        services.ExecMethod(
            &instance_path,
            &method_name,
            Default::default(),
            None,
            &in_params,
            None,
            None,
        )?;
        Ok(())
    }
}

fn ddcci_get_brightness() -> Option<u8> {
    unsafe {
        let hmon = MonitorFromPoint(POINT { x: 0, y: 0 }, MONITOR_DEFAULTTOPRIMARY);
        let mut count: u32 = 0;
        if GetNumberOfPhysicalMonitorsFromHMONITOR(hmon, &mut count).is_err() || count == 0 {
            return None;
        }
        let mut monitors = vec![PHYSICAL_MONITOR::default(); count as usize];
        if GetPhysicalMonitorsFromHMONITOR(hmon, &mut monitors).is_err() {
            return None;
        }
        let mut min_b = 0u32;
        let mut cur_b = 0u32;
        let mut max_b = 0u32;
        let ok = GetMonitorBrightness(
            monitors[0].hPhysicalMonitor,
            &mut min_b,
            &mut cur_b,
            &mut max_b,
        ) != 0;
        let _ = DestroyPhysicalMonitors(&monitors);

        if ok && max_b > min_b {
            let pct = (((cur_b - min_b) as f64 / (max_b - min_b) as f64) * 100.0)
                .round()
                .clamp(0.0, 100.0) as u8;
            Some(pct)
        } else if ok {
            Some(cur_b.min(100) as u8)
        } else {
            None
        }
    }
}

fn ddcci_set_brightness(level: u8) -> Result<(), ()> {
    unsafe {
        let hmon = MonitorFromPoint(POINT { x: 0, y: 0 }, MONITOR_DEFAULTTOPRIMARY);
        let mut count: u32 = 0;
        if GetNumberOfPhysicalMonitorsFromHMONITOR(hmon, &mut count).is_err() || count == 0 {
            return Err(());
        }
        let mut monitors = vec![PHYSICAL_MONITOR::default(); count as usize];
        if GetPhysicalMonitorsFromHMONITOR(hmon, &mut monitors).is_err() {
            return Err(());
        }
        let mut min_b = 0u32;
        let mut cur_b = 0u32;
        let mut max_b = 0u32;
        let got = GetMonitorBrightness(
            monitors[0].hPhysicalMonitor,
            &mut min_b,
            &mut cur_b,
            &mut max_b,
        ) != 0;

        let target = if got && max_b > min_b {
            min_b + (((level as f64 / 100.0) * (max_b - min_b) as f64).round() as u32)
        } else {
            level as u32
        };

        let mut any_ok = false;
        for m in &monitors {
            if SetMonitorBrightness(m.hPhysicalMonitor, target) != 0 {
                any_ok = true;
            }
        }
        let _ = DestroyPhysicalMonitors(&monitors);
        if any_ok {
            Ok(())
        } else {
            Err(())
        }
    }
}
