use serde::Serialize;
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use windows::Win32::Media::Audio::{
    eConsole, eRender, IAudioCaptureClient, IAudioClient, IMMDeviceEnumerator, MMDeviceEnumerator,
    AUDCLNT_SHAREMODE_SHARED, AUDCLNT_STREAMFLAGS_LOOPBACK, WAVEFORMATEX,
};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_ALL,
    COINIT_MULTITHREADED,
};

const AUDCLNT_BUFFERFLAGS_SILENT_FLAG: u32 = 0x2;

#[derive(Debug, Clone, Copy, Serialize, Default)]
pub struct AudioFftPayload {
    pub bass: f32,
    pub mid: f32,
    pub high: f32,
}

pub struct AudioFftController {
    active: Arc<(Mutex<bool>, Condvar)>,
    demands: Mutex<(bool, bool, bool, bool)>, // (main, lockscreen, desktop, beat_glow)
}

impl AudioFftController {
    pub fn set_demand(&self, source: &str, enabled: bool) {
        let any_on = {
            let Ok(mut d) = self.demands.lock() else {
                return;
            };
            match source {
                "main" => d.0 = enabled,
                "desktop" => d.2 = enabled,
                "beat_glow" => d.3 = enabled,
                _ => d.1 = enabled,
            }
            d.0 || d.1 || d.2 || d.3
        };

        let (lock, cvar) = &*self.active;
        if let Ok(mut guard) = lock.lock() {
            if *guard != any_on {
                *guard = any_on;
                cvar.notify_all();
            }
        }
    }
}

pub fn start_audio_fft_worker(app: AppHandle) -> AudioFftController {
    let active = Arc::new((Mutex::new(false), Condvar::new()));
    let worker_active = Arc::clone(&active);

    thread::Builder::new()
        .name("wasapi-fft".to_string())
        .spawn(move || run_fft_worker(app, worker_active))
        .expect("Failed to spawn audio FFT thread");

    AudioFftController {
        active,
        demands: Mutex::new((false, false, false, false)),
    }
}

fn run_fft_worker(app: AppHandle, active: Arc<(Mutex<bool>, Condvar)>) {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
    }

    let (lock, cvar) = &*active;
    loop {
        {
            let mut guard = match lock.lock() {
                Ok(g) => g,
                Err(_) => break,
            };
            while !*guard {
                guard = match cvar.wait(guard) {
                    Ok(g) => g,
                    Err(_) => {
                        unsafe { CoUninitialize() };
                        return;
                    }
                };
            }
        }

        // Run WASAPI loopback while active == true
        capture_while_active(&app, &active);

        // Brief backoff if audio device wasn't ready
        let guard = match lock.lock() {
            Ok(g) => g,
            Err(_) => break,
        };
        if *guard {
            let _ = cvar.wait_timeout(guard, Duration::from_millis(500));
        }
    }

    unsafe { CoUninitialize() };
}

fn capture_while_active(app: &AppHandle, active: &Arc<(Mutex<bool>, Condvar)>) {
    unsafe {
        let Ok(enumerator) = CoCreateInstance::<_, IMMDeviceEnumerator>(&MMDeviceEnumerator, None, CLSCTX_ALL) else {
            return;
        };
        let Ok(device) = enumerator.GetDefaultAudioEndpoint(eRender, eConsole) else {
            return;
        };
        let active_device_id = device
            .GetId()
            .ok()
            .map(|pw| {
                let s = pw.to_string().unwrap_or_default();
                CoTaskMemFree(Some(pw.0 as *const _));
                s
            })
            .unwrap_or_default();
        let Ok(audio_client) = device.Activate::<IAudioClient>(CLSCTX_ALL, None) else {
            return;
        };
        let Ok(mix_ptr) = audio_client.GetMixFormat() else {
            return;
        };
        let wave_fmt: WAVEFORMATEX = *mix_ptr;

        let init_res = audio_client.Initialize(
            AUDCLNT_SHAREMODE_SHARED,
            AUDCLNT_STREAMFLAGS_LOOPBACK,
            500_000, // 50ms buffer
            0,
            mix_ptr,
            None,
        );
        CoTaskMemFree(Some(mix_ptr as *const _));

        if init_res.is_err() {
            return;
        }
        let Ok(capture_client) = audio_client.GetService::<IAudioCaptureClient>() else {
            return;
        };
        if audio_client.Start().is_err() {
            return;
        }

        let channels = wave_fmt.nChannels.max(1) as usize;
        let sample_rate = wave_fmt.nSamplesPerSec.max(8000) as f32;
        let bits = wave_fmt.wBitsPerSample;
        let is_float = wave_fmt.wFormatTag == 3 || (wave_fmt.wFormatTag == 0xFFFE && bits == 32);

        let mut mono_ring = Vec::with_capacity(1024);
        let mut smooth_bass = 0.0f32;
        let mut smooth_mid = 0.0f32;
        let mut smooth_high = 0.0f32;
        let mut ticks_since_endpoint_check: u32 = 0;

        loop {
            let still_active = active.0.lock().map(|g| *g).unwrap_or(false);
            if !still_active {
                break;
            }

            ticks_since_endpoint_check += 1;
            if ticks_since_endpoint_check >= 30 {
                ticks_since_endpoint_check = 0;
                if let Ok(cur_dev) = enumerator.GetDefaultAudioEndpoint(eRender, eConsole) {
                    if let Ok(pw) = cur_dev.GetId() {
                        let cur_id = pw.to_string().unwrap_or_default();
                        CoTaskMemFree(Some(pw.0 as *const _));
                        if !active_device_id.is_empty() && cur_id != active_device_id {
                            // Default Windows output changed (e.g., Bluetooth headphones switched); rebind immediately
                            break;
                        }
                    }
                }
            }

            mono_ring.clear();

            match capture_client.GetNextPacketSize() {
                Ok(mut packet_size) => {
                    while packet_size > 0 {
                        let mut data_ptr: *mut u8 = std::ptr::null_mut();
                        let mut frames: u32 = 0;
                        let mut flags: u32 = 0;

                        if capture_client
                            .GetBuffer(&mut data_ptr, &mut frames, &mut flags, None, None)
                            .is_err()
                        {
                            break;
                        }

                        if frames > 0 && (flags & AUDCLNT_BUFFERFLAGS_SILENT_FLAG) == 0 && !data_ptr.is_null() {
                            extract_mono_samples(
                                data_ptr,
                                frames as usize,
                                channels,
                                bits,
                                is_float,
                                &mut mono_ring,
                            );
                        }

                        let _ = capture_client.ReleaseBuffer(frames);
                        packet_size = match capture_client.GetNextPacketSize() {
                            Ok(sz) => sz,
                            Err(_) => break,
                        };
                    }
                }
                Err(_) => {
                    // Device invalidated / unplugged: exit capture loop so run_fft_worker re-binds
                    break;
                }
            }

            let (b, m, h) = if mono_ring.len() >= 32 {
                compute_3_band_energy(&mono_ring, sample_rate)
            } else {
                (0.0, 0.0, 0.0)
            };

            // Fast attack, smooth release
            smooth_bass = smooth_step(smooth_bass, b);
            smooth_mid = smooth_step(smooth_mid, m);
            smooth_high = smooth_step(smooth_high, h);

            let _ = app.emit(
                "audio-fft",
                AudioFftPayload {
                    bass: smooth_bass,
                    mid: smooth_mid,
                    high: smooth_high,
                },
            );

            thread::sleep(Duration::from_millis(33));
        }

        let _ = audio_client.Stop();
    }
}

fn smooth_step(prev: f32, target: f32) -> f32 {
    if target > prev {
        prev * 0.45 + target * 0.55
    } else {
        prev * 0.84 + target * 0.16
    }
}

unsafe fn extract_mono_samples(
    ptr: *const u8,
    frames: usize,
    channels: usize,
    bits: u16,
    is_float: bool,
    out: &mut Vec<f32>,
) {
    let take = frames.min(1024);
    if is_float && bits == 32 {
        let floats = std::slice::from_raw_parts(ptr as *const f32, frames * channels);
        for f in 0..take {
            let mut sum = 0.0f32;
            for c in 0..channels {
                sum += floats[f * channels + c];
            }
            out.push(sum / channels as f32);
        }
    } else if bits == 16 {
        let ints = std::slice::from_raw_parts(ptr as *const i16, frames * channels);
        for f in 0..take {
            let mut sum = 0.0f32;
            for c in 0..channels {
                sum += ints[f * channels + c] as f32 / 32768.0;
            }
            out.push(sum / channels as f32);
        }
    }
}

fn compute_3_band_energy(samples: &[f32], sample_rate: f32) -> (f32, f32, f32) {
    // Goertzel-style lightweight band energy at representative frequencies
    let n = samples.len().min(512);
    let slice = &samples[..n];

    let bass_hz = [60.0f32, 110.0, 170.0];
    let mid_hz = [400.0f32, 850.0, 1600.0];
    let high_hz = [3500.0f32, 6500.0, 10000.0];

    let bass = avg_band(slice, sample_rate, &bass_hz);
    let mid = avg_band(slice, sample_rate, &mid_hz);
    let high = avg_band(slice, sample_rate, &high_hz);

    (
        (bass * 4.2).clamp(0.0, 1.0),
        (mid * 5.0).clamp(0.0, 1.0),
        (high * 6.5).clamp(0.0, 1.0),
    )
}

fn avg_band(samples: &[f32], sample_rate: f32, freqs: &[f32]) -> f32 {
    let n = samples.len() as f32;
    let mut total = 0.0f32;
    for &freq in freqs {
        let omega = 2.0 * std::f32::consts::PI * freq / sample_rate;
        let coeff = 2.0 * omega.cos();
        let mut s_prev = 0.0f32;
        let mut s_prev2 = 0.0f32;
        for &x in samples {
            let s = x + coeff * s_prev - s_prev2;
            s_prev2 = s_prev;
            s_prev = s;
        }
        let mag_sq = (s_prev2 * s_prev2 + s_prev * s_prev - coeff * s_prev * s_prev2).max(0.0);
        total += mag_sq.sqrt() / n;
    }
    total / freqs.len() as f32
}
