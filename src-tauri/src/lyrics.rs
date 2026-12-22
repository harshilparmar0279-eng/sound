use base64::Engine;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::Read;
use std::sync::{Arc, Mutex};
use std::time::Duration;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LyricWord {
    pub word: String,
    pub start_ms: u64,
    pub end_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LyricLine {
    pub time_ms: u64,
    pub end_ms: u64,
    pub text: String,
    pub words: Vec<LyricWord>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct LyricsResult {
    pub synced: Vec<LyricLine>,
    pub plain: Option<String>,
    pub found: bool,
}

pub struct LyricsService {
    cache: Arc<Mutex<HashMap<String, LyricsResult>>>,
    artwork_cache: Arc<Mutex<HashMap<String, Option<String>>>>,
}

impl LyricsService {
    pub fn new() -> Self {
        Self {
            cache: Arc::new(Mutex::new(HashMap::new())),
            artwork_cache: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    pub fn clone_ref(&self) -> Self {
        Self {
            cache: Arc::clone(&self.cache),
            artwork_cache: Arc::clone(&self.artwork_cache),
        }
    }

    pub fn fetch_hd_artwork(&self, track_name: &str, artist_name: &str) -> Option<String> {
        let track = clean_track_title(track_name.trim());
        let artist = artist_name.trim();
        if track.is_empty() {
            return None;
        }
        let key = format!("{}||{}", track.to_lowercase(), artist.to_lowercase());
        if let Ok(guard) = self.artwork_cache.lock() {
            if let Some(cached) = guard.get(&key) {
                return cached.clone();
            }
        }

        let res = fetch_itunes_hd_artwork(&track, artist);
        if res.is_some() {
            if let Ok(mut guard) = self.artwork_cache.lock() {
                if guard.len() >= 50 {
                    guard.clear();
                }
                guard.insert(key, res.clone());
            }
        }
        res
    }

    pub fn fetch(&self, track_name: &str, artist_name: &str) -> LyricsResult {
        let track = track_name.trim();
        let artist = artist_name.trim();
        if track.is_empty() {
            return LyricsResult::default();
        }

        let key = format!("{}||{}", track.to_lowercase(), artist.to_lowercase());
        if let Ok(guard) = self.cache.lock() {
            if let Some(cached) = guard.get(&key) {
                return cached.clone();
            }
        }

        let result = fetch_from_lrclib(track, artist);
        // Only cache found results so transient network timeouts can recover on next track poll
        if result.found {
            if let Ok(mut guard) = self.cache.lock() {
                if guard.len() >= 50 {
                    guard.clear();
                }
                guard.insert(key, result.clone());
            }
        }
        result
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct LrcLibItem {
    synced_lyrics: Option<String>,
    plain_lyrics: Option<String>,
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

fn fetch_from_lrclib(track: &str, artist: &str) -> LyricsResult {
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(7))
        .build();

    let exact_url = format!(
        "https://lrclib.net/api/get?track_name={}&artist_name={}",
        url_encode(track),
        url_encode(artist)
    );

    if let Ok(resp) = agent.get(&exact_url).call() {
        if let Ok(item) = resp.into_json::<LrcLibItem>() {
            let parsed = build_result(item);
            if parsed.found {
                return parsed;
            }
        }
    }

    let q = if artist.is_empty() {
        track.to_string()
    } else {
        format!("{track} {artist}")
    };
    let search_url = format!("https://lrclib.net/api/search?q={}", url_encode(&q));
    if let Ok(resp) = agent.get(&search_url).call() {
        if let Ok(items) = resp.into_json::<Vec<LrcLibItem>>() {
            if let Some(best) = items
                .into_iter()
                .find(|i| i.synced_lyrics.is_some() || i.plain_lyrics.is_some())
            {
                return build_result(best);
            }
        }
    }

    // Fallback: strip "(feat. ...)", "[...]", "- Remastered..." suffixes from track title
    let cleaned = clean_track_title(track);
    if !cleaned.is_empty() && cleaned != track {
        let q_clean = if artist.is_empty() {
            cleaned
        } else {
            format!("{cleaned} {artist}")
        };
        let fallback_url = format!("https://lrclib.net/api/search?q={}", url_encode(&q_clean));
        if let Ok(resp) = agent.get(&fallback_url).call() {
            if let Ok(items) = resp.into_json::<Vec<LrcLibItem>>() {
                if let Some(best) = items
                    .into_iter()
                    .find(|i| i.synced_lyrics.is_some() || i.plain_lyrics.is_some())
                {
                    return build_result(best);
                }
            }
        }
    }

    LyricsResult::default()
}

fn clean_track_title(raw: &str) -> String {
    let mut s = raw.to_string();
    for (open, close) in [('(', ')'), ('[', ']')] {
        while let Some(start) = s.find(open) {
            if let Some(end_rel) = s[start..].find(close) {
                s.replace_range(start..=start + end_rel, "");
            } else {
                break;
            }
        }
    }
    if let Some(idx) = s.find(" - ") {
        s.truncate(idx);
    }
    s.split_whitespace().collect::<Vec<_>>().join(" ")
}

#[derive(Deserialize)]
struct ItunesSearchResp {
    results: Vec<ItunesTrackItem>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ItunesTrackItem {
    artwork_url100: Option<String>,
}

fn fetch_itunes_hd_artwork(track: &str, artist: &str) -> Option<String> {
    let agent = ureq::AgentBuilder::new()
        .timeout(Duration::from_secs(4))
        .build();
    let term = if artist.is_empty() {
        track.to_string()
    } else {
        format!("{track} {artist}")
    };
    let search_url = format!(
        "https://itunes.apple.com/search?term={}&entity=song&limit=3",
        url_encode(&term)
    );
    let resp = agent.get(&search_url).call().ok()?;
    let parsed: ItunesSearchResp = resp.into_json().ok()?;
    let raw_url = parsed
        .results
        .into_iter()
        .find_map(|item| item.artwork_url100)?;
    let hd_url = raw_url
        .replace("100x100bb", "1200x1200bb")
        .replace("100x100", "1200x1200");

    let img_resp = agent.get(&hd_url).call().ok()?;
    let content_type = img_resp.content_type().to_string();
    let mime = if content_type.starts_with("image/") {
        content_type
    } else {
        "image/jpeg".to_string()
    };

    let mut bytes = Vec::with_capacity(128 * 1024);
    let mut reader = img_resp.into_reader().take(4 * 1024 * 1024);
    reader.read_to_end(&mut bytes).ok()?;
    if bytes.is_empty() {
        return None;
    }
    let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
    Some(format!("data:{mime};base64,{b64}"))
}

fn build_result(item: LrcLibItem) -> LyricsResult {
    let synced = item
        .synced_lyrics
        .as_deref()
        .map(parse_lrc)
        .unwrap_or_default();
    let plain = item.plain_lyrics.filter(|s| !s.trim().is_empty());
    let found = !synced.is_empty() || plain.is_some();
    LyricsResult {
        synced,
        plain,
        found,
    }
}

fn parse_lrc(raw: &str) -> Vec<LyricLine> {
    struct RawLine {
        time_ms: u64,
        raw_text: String,
    }

    let mut raw_lines = Vec::new();
    for line in raw.lines() {
        let trimmed = line.trim();
        if !trimmed.starts_with('[') {
            continue;
        }
        let Some(close_idx) = trimmed.find(']') else {
            continue;
        };
        let tag = &trimmed[1..close_idx];
        let body = trimmed[close_idx + 1..].trim();
        if let Some(time_ms) = parse_lrc_timestamp(tag) {
            if !body.is_empty() {
                raw_lines.push(RawLine {
                    time_ms,
                    raw_text: body.to_string(),
                });
            }
        }
    }

    raw_lines.sort_by_key(|l| l.time_ms);

    let mut out = Vec::with_capacity(raw_lines.len());
    for i in 0..raw_lines.len() {
        let start_ms = raw_lines[i].time_ms;
        let next_start = raw_lines
            .get(i + 1)
            .map(|n| n.time_ms)
            .unwrap_or(start_ms + 4200);
        let end_ms = next_start.max(start_ms + 600);

        let (clean_text, words) = parse_words_or_interpolate(&raw_lines[i].raw_text, start_ms, end_ms);

        out.push(LyricLine {
            time_ms: start_ms,
            end_ms,
            text: clean_text,
            words,
        });
    }

    out
}

fn parse_words_or_interpolate(raw_body: &str, line_start: u64, line_end: u64) -> (String, Vec<LyricWord>) {
    // Check for Enhanced LRC inline word timestamps: `<mm:ss.xx> word`
    if raw_body.contains('<') && raw_body.contains('>') {
        let mut words = Vec::new();
        let mut clean_parts = Vec::new();
        let mut rest = raw_body;
        let mut cur_start = line_start;

        while let Some(open) = rest.find('<') {
            let before = rest[..open].trim();
            if !before.is_empty() {
                for w in before.split_whitespace() {
                    clean_parts.push(w.to_string());
                    words.push(LyricWord {
                        word: w.to_string(),
                        start_ms: cur_start,
                        end_ms: cur_start + 250,
                    });
                }
            }
            let after_open = &rest[open + 1..];
            let Some(close) = after_open.find('>') else {
                break;
            };
            let tag = &after_open[..close];
            if let Some(ts) = parse_lrc_timestamp(tag) {
                if let Some(prev) = words.last_mut() {
                    prev.end_ms = ts.max(prev.start_ms + 80);
                }
                cur_start = ts;
            }
            rest = &after_open[close + 1..];
        }

        let tail = rest.trim();
        if !tail.is_empty() {
            for w in tail.split_whitespace() {
                clean_parts.push(w.to_string());
                words.push(LyricWord {
                    word: w.to_string(),
                    start_ms: cur_start,
                    end_ms: line_end.max(cur_start + 150),
                });
            }
        }

        if !words.is_empty() {
            return (clean_parts.join(" "), words);
        }
    }

    // Standard LRC line: interpolate word timings proportionally by character length
    let tokens: Vec<&str> = raw_body.split_whitespace().collect();
    if tokens.is_empty() {
        return (raw_body.to_string(), Vec::new());
    }

    let weights: Vec<usize> = tokens
        .iter()
        .map(|w| w.chars().count().max(1) + 1)
        .collect();
    let total_weight: usize = weights.iter().sum::<usize>().max(1);
    let total_dur = line_end.saturating_sub(line_start).max(400);

    let mut words = Vec::with_capacity(tokens.len());
    let mut acc_weight = 0usize;

    for (idx, token) in tokens.iter().enumerate() {
        let w_start = line_start + (total_dur * acc_weight as u64) / total_weight as u64;
        acc_weight += weights[idx];
        let w_end = if idx + 1 == tokens.len() {
            line_end
        } else {
            line_start + (total_dur * acc_weight as u64) / total_weight as u64
        };
        words.push(LyricWord {
            word: (*token).to_string(),
            start_ms: w_start,
            end_ms: w_end.max(w_start + 80),
        });
    }

    (tokens.join(" "), words)
}

fn parse_lrc_timestamp(tag: &str) -> Option<u64> {
    let (min_str, rest) = tag.split_once(':')?;
    let mins: u64 = min_str.trim().parse().ok()?;
    let secs: f64 = rest.trim().parse().ok()?;
    Some((mins * 60_000) + (secs * 1000.0).round() as u64)
}
