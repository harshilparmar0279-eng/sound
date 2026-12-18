use windows::Media::Control::GlobalSystemMediaTransportControlsSession;

pub fn detect_browser(source_app_id: &str) -> Option<&'static str> {
    let lower = source_app_id.to_ascii_lowercase();
    if lower.contains("msedge") || lower.contains("microsoftedge") {
        Some("Edge")
    } else if lower.contains("chrome") {
        Some("Chrome")
    } else if lower.contains("firefox") || lower.contains("mozilla") {
        Some("Firefox")
    } else if lower.contains("brave") {
        Some("Brave")
    } else if lower.contains("opera") {
        Some("Opera")
    } else if lower.contains("vivaldi") {
        Some("Vivaldi")
    } else if lower.contains("arc") {
        Some("Arc")
    } else {
        None
    }
}

pub fn infer_site_label(
    browser_name: &str,
    artist: &str,
    album_title: &str,
    title: &str,
) -> String {
    let combined = format!("{artist} {album_title} {title}").to_ascii_lowercase();
    let site = if combined.contains("youtube") {
        Some("YouTube")
    } else if combined.contains("twitch") {
        Some("Twitch")
    } else if combined.contains("netflix") {
        Some("Netflix")
    } else if combined.contains("vimeo") {
        Some("Vimeo")
    } else if combined.contains("prime video") || combined.contains("amazon") {
        Some("Prime Video")
    } else if combined.contains("disney") {
        Some("Disney+")
    } else if combined.contains("kick") {
        Some("Kick")
    } else {
        None
    };

    match site {
        Some(s) => format!("{s} · {browser_name}"),
        None => browser_name.to_string(),
    }
}

pub fn seek_relative_ms(session: &GlobalSystemMediaTransportControlsSession, delta_ms: i64) {
    let Ok(tl) = session.GetTimelineProperties() else {
        return;
    };

    let start_ticks = tl.StartTime().map(|t| t.Duration).unwrap_or(0);
    let end_ticks = tl.EndTime().map(|t| t.Duration).unwrap_or(0);
    let pos_ticks = tl.Position().map(|t| t.Duration).unwrap_or(0);

    let mut target = pos_ticks.saturating_add(delta_ms.saturating_mul(10_000));
    if target < start_ticks {
        target = start_ticks;
    }
    if end_ticks > start_ticks && target > end_ticks {
        target = end_ticks;
    }

    if let Ok(op) = session.TryChangePlaybackPositionAsync(target) {
        let _ = op.get();
    }
}

pub fn seek_to_ms(session: &GlobalSystemMediaTransportControlsSession, position_ms: u64) {
    let Ok(tl) = session.GetTimelineProperties() else {
        return;
    };

    let start_ticks = tl.StartTime().map(|t| t.Duration).unwrap_or(0);
    let end_ticks = tl.EndTime().map(|t| t.Duration).unwrap_or(0);
    let mut target = start_ticks.saturating_add((position_ms as i64).saturating_mul(10_000));

    if end_ticks > start_ticks && target > end_ticks {
        target = end_ticks;
    }

    if let Ok(op) = session.TryChangePlaybackPositionAsync(target) {
        let _ = op.get();
    }
}
