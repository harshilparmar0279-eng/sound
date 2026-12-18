use chrono::{NaiveDateTime, Timelike};
use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter};

const CACHE_TTL_SECS: u64 = 15 * 60;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HourlyPoint {
    pub time_label: String,
    pub temp_c: i32,
    pub icon: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WeatherData {
    pub location_name: String,
    pub temp_c: i32,
    pub condition: String,
    pub icon: String,
    pub high_c: i32,
    pub low_c: i32,
    pub hourly: Vec<HourlyPoint>,
    pub updated_at_epoch: u64,
}

#[derive(Default)]
struct WeatherCache {
    place_key: String,
    data: Option<WeatherData>,
    last_fetched_epoch: u64,
}

pub struct WeatherService {
    cache: Arc<Mutex<WeatherCache>>,
}

impl WeatherService {
    pub fn new() -> Self {
        Self {
            cache: Arc::new(Mutex::new(WeatherCache::default())),
        }
    }

    pub fn get_weather(&self, place: &str, force: bool) -> Result<WeatherData, String> {
        let key = place.trim().to_lowercase();
        let now = now_epoch();

        if !force {
            if let Ok(guard) = self.cache.lock() {
                if guard.place_key == key && now.saturating_sub(guard.last_fetched_epoch) < CACHE_TTL_SECS {
                    if let Some(ref data) = guard.data {
                        return Ok(data.clone());
                    }
                }
            }
        }

        let fetched = fetch_weather_live(place)?;
        if let Ok(mut guard) = self.cache.lock() {
            guard.place_key = key;
            guard.data = Some(fetched.clone());
            guard.last_fetched_epoch = now;
        }
        Ok(fetched)
    }

    pub fn refresh_async(&self, app: AppHandle, place: String, force: bool) {
        let cache = Arc::clone(&self.cache);
        std::thread::spawn(move || {
            let service = WeatherService { cache };
            if let Ok(data) = service.get_weather(&place, force) {
                let _ = app.emit("weather-updated", &data);
            }
        });
    }
}

fn now_epoch() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn url_encode(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for byte in input.as_bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(*byte as char);
            }
            b' ' => out.push_str("%20"),
            _ => out.push_str(&format!("%{:02X}", byte)),
        }
    }
    out
}

#[derive(Deserialize)]
struct IpWhoResponse {
    success: Option<bool>,
    city: Option<String>,
    latitude: Option<f64>,
    longitude: Option<f64>,
}

#[derive(Deserialize)]
struct IpApiResponse {
    status: Option<String>,
    city: Option<String>,
    lat: Option<f64>,
    lon: Option<f64>,
}

#[derive(Deserialize)]
struct GeocodeResponse {
    results: Option<Vec<GeocodeResult>>,
}

#[derive(Deserialize)]
struct GeocodeResult {
    name: String,
    latitude: f64,
    longitude: f64,
}

#[derive(Deserialize)]
struct OpenMeteoResponse {
    current: OpenMeteoCurrent,
    hourly: OpenMeteoHourly,
    daily: OpenMeteoDaily,
}

#[derive(Deserialize)]
struct OpenMeteoCurrent {
    time: String,
    temperature_2m: f64,
    weather_code: i32,
    is_day: Option<i32>,
}

#[derive(Deserialize)]
struct OpenMeteoHourly {
    time: Vec<String>,
    temperature_2m: Vec<f64>,
    weather_code: Vec<i32>,
    is_day: Option<Vec<i32>>,
}

#[derive(Deserialize)]
struct OpenMeteoDaily {
    temperature_2m_max: Vec<f64>,
    temperature_2m_min: Vec<f64>,
}

fn resolve_coords(place: &str) -> Result<(String, f64, f64), String> {
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(8))
        .build();

    let trimmed = place.trim();
    if trimmed.is_empty() || trimmed.eq_ignore_ascii_case("Current Location") {
        if let Ok(resp) = agent.get("https://ipwho.is/").call() {
            if let Ok(parsed) = resp.into_json::<IpWhoResponse>() {
                if parsed.success.unwrap_or(false) {
                    if let (Some(lat), Some(lon)) = (parsed.latitude, parsed.longitude) {
                        let city = parsed.city.unwrap_or_else(|| "Current Location".to_string());
                        return Ok((city, lat, lon));
                    }
                }
            }
        }

        if let Ok(resp) = agent
            .get("http://ip-api.com/json/?fields=status,city,lat,lon")
            .call()
        {
            if let Ok(parsed) = resp.into_json::<IpApiResponse>() {
                if parsed.status.as_deref() == Some("success") {
                    if let (Some(lat), Some(lon)) = (parsed.lat, parsed.lon) {
                        let city = parsed.city.unwrap_or_else(|| "Current Location".to_string());
                        return Ok((city, lat, lon));
                    }
                }
            }
        }

        return Err("Failed to detect current location".to_string());
    }

    let url = format!(
        "https://geocoding-api.open-meteo.com/v1/search?name={}&count=1&language=en&format=json",
        url_encode(trimmed)
    );
    let resp = agent
        .get(&url)
        .call()
        .map_err(|e| format!("Geocoding request failed: {e}"))?;
    let parsed: GeocodeResponse = resp
        .into_json()
        .map_err(|e| format!("Geocoding parse failed: {e}"))?;

    let first = parsed
        .results
        .and_then(|mut r| if r.is_empty() { None } else { Some(r.remove(0)) })
        .ok_or_else(|| format!("Location '{trimmed}' not found"))?;

    Ok((first.name, first.latitude, first.longitude))
}

fn fetch_weather_live(place: &str) -> Result<WeatherData, String> {
    let (location_name, lat, lon) = resolve_coords(place)?;
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(8))
        .build();

    let url = format!(
        "https://api.open-meteo.com/v1/forecast?latitude={lat:.4}&longitude={lon:.4}&current=temperature_2m,weather_code,is_day&hourly=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=2"
    );

    let resp = agent
        .get(&url)
        .call()
        .map_err(|e| format!("Weather request failed: {e}"))?;
    let parsed: OpenMeteoResponse = resp
        .into_json()
        .map_err(|e| format!("Weather parse failed: {e}"))?;

    let is_day_now = parsed.current.is_day.unwrap_or(1) == 1;
    let (condition, icon) = map_wmo(parsed.current.weather_code, is_day_now);

    let high_c = parsed
        .daily
        .temperature_2m_max
        .first()
        .copied()
        .unwrap_or(parsed.current.temperature_2m)
        .round() as i32;
    let low_c = parsed
        .daily
        .temperature_2m_min
        .first()
        .copied()
        .unwrap_or(parsed.current.temperature_2m)
        .round() as i32;

    let current_hour_prefix = parsed
        .current
        .time
        .get(..13)
        .unwrap_or(&parsed.current.time);

    let mut start_idx = parsed
        .hourly
        .time
        .iter()
        .position(|t| t.as_str() > current_hour_prefix)
        .unwrap_or(0);

    // Ensure exact hour boundary starts right after current hour
    if let Some(exact_idx) = parsed
        .hourly
        .time
        .iter()
        .position(|t| t.starts_with(current_hour_prefix))
    {
        start_idx = (exact_idx + 1).min(parsed.hourly.time.len());
    }

    let mut hourly = Vec::with_capacity(6);
    for i in start_idx..(start_idx + 6).min(parsed.hourly.time.len()) {
        let time_str = &parsed.hourly.time[i];
        let temp = parsed
            .hourly
            .temperature_2m
            .get(i)
            .copied()
            .unwrap_or(parsed.current.temperature_2m)
            .round() as i32;
        let code = parsed.hourly.weather_code.get(i).copied().unwrap_or(0);
        let day_flag = parsed
            .hourly
            .is_day
            .as_ref()
            .and_then(|v| v.get(i).copied())
            .unwrap_or(1)
            == 1;
        let (_, h_icon) = map_wmo(code, day_flag);

        hourly.push(HourlyPoint {
            time_label: format_hour_label(time_str),
            temp_c: temp,
            icon: h_icon.to_string(),
        });
    }

    Ok(WeatherData {
        location_name,
        temp_c: parsed.current.temperature_2m.round() as i32,
        condition: condition.to_string(),
        icon: icon.to_string(),
        high_c,
        low_c,
        hourly,
        updated_at_epoch: now_epoch(),
    })
}

fn format_hour_label(iso_time: &str) -> String {
    if let Ok(dt) = NaiveDateTime::parse_from_str(iso_time, "%Y-%m-%dT%H:%M") {
        let hour = dt.hour();
        return match hour {
            0 => "12 AM".to_string(),
            1..=11 => format!("{hour} AM"),
            12 => "12 PM".to_string(),
            _ => format!("{} PM", hour - 12),
        };
    }
    iso_time.get(11..16).unwrap_or(iso_time).to_string()
}

fn map_wmo(code: i32, is_day: bool) -> (&'static str, &'static str) {
    match code {
        0 => (
            "No rain soon",
            if is_day { "sun" } else { "moon" },
        ),
        1 | 2 => (
            "Mostly clear",
            if is_day { "cloud-sun" } else { "cloud" },
        ),
        3 => ("Overcast", "cloud"),
        45 | 48 => ("Foggy", "fog"),
        51 | 53 | 55 | 56 | 57 => ("Light drizzle", "rain"),
        61 | 63 | 65 | 66 | 67 | 80 | 81 | 82 => ("Rainy", "rain"),
        71 | 73 | 75 | 77 | 85 | 86 => ("Snowy", "snow"),
        95 | 96 | 99 => ("Thunderstorm", "thunder"),
        _ => ("Partly cloudy", if is_day { "cloud-sun" } else { "cloud" }),
    }
}
