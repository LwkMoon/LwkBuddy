//! What you are listening to, and the buttons for it. Windows shares this for every player.

use serde::Serialize;
use windows::{
    Media::Control::{
        GlobalSystemMediaTransportControlsSession as Session, GlobalSystemMediaTransportControlsSessionManager as Manager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
    },
    Win32::{
        Media::Audio::{eMultimedia, eRender, Endpoints::IAudioEndpointVolume, IMMDeviceEnumerator, MMDeviceEnumerator},
        System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED},
    },
};

#[derive(Serialize)]
pub struct Song {
    title: String,
    artist: String,
    playing: bool,
}

fn session() -> windows::core::Result<Session> {
    unsafe { let _ = CoInitializeEx(None, COINIT_MULTITHREADED); }
    let all = Manager::RequestAsync()?.join()?;
    // Prefer whatever is really playing over a tab that was paused an hour ago.
    if let Ok(list) = all.GetSessions() {
        for s in list {
            if s.GetPlaybackInfo().and_then(|i| i.PlaybackStatus()) == Ok(Status::Playing) {
                return Ok(s);
            }
        }
    }
    all.GetCurrentSession()
}

#[tauri::command(async)]
pub fn tune_now() -> Option<Song> {
    let s = session().ok()?;
    let p = s.TryGetMediaPropertiesAsync().ok()?.join().ok()?;
    let title = p.Title().ok()?.to_string_lossy();
    (!title.trim().is_empty()).then(|| Song {
        title,
        artist: p.Artist().map(|a| a.to_string_lossy()).unwrap_or_default(),
        playing: s.GetPlaybackInfo().and_then(|i| i.PlaybackStatus()) == Ok(Status::Playing),
    })
}

/// next, prev, play or pause. False when nothing took it.
#[tauri::command(async)]
pub fn tune_do(what: String) -> bool {
    let go = || -> windows::core::Result<bool> {
        let s = session()?;
        match what.as_str() {
            "next" => s.TrySkipNextAsync()?.join(),
            "prev" => s.TrySkipPreviousAsync()?.join(),
            "play" => s.TryPlayAsync()?.join(),
            "pause" => s.TryPauseAsync()?.join(),
            _ => Ok(false),
        }
    };
    go().unwrap_or(false)
}

fn knob() -> windows::core::Result<IAudioEndpointVolume> {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let all: IMMDeviceEnumerator = CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)?;
        all.GetDefaultAudioEndpoint(eRender, eMultimedia)?.Activate(CLSCTX_ALL, None)
    }
}

/// 0 to 100, and whether it is muted.
#[tauri::command(async)]
pub fn volume() -> Option<(u32, bool)> {
    let k = knob().ok()?;
    unsafe { Some(((k.GetMasterVolumeLevelScalar().ok()? * 100.0).round() as u32, k.GetMute().ok()?.as_bool())) }
}

#[tauri::command(async)]
pub fn volume_set(level: Option<u32>, mute: Option<bool>) -> bool {
    let Ok(k) = knob() else { return false };
    unsafe {
        let a = level.map_or(true, |l| k.SetMasterVolumeLevelScalar(l.min(100) as f32 / 100.0, std::ptr::null()).is_ok());
        let b = mute.map_or(true, |m| k.SetMute(m, std::ptr::null()).is_ok());
        a && b
    }
}
