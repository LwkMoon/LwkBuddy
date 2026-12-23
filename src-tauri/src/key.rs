//! One key to talk with. Hold it and speak, tap it twice to type. It only ever asks Windows whether
//! that one key is down, and while it is, whether another one joined in, which makes it a shortcut
//! that was meant for somebody else. Nothing is recorded or intercepted.

use crate::{ears, Shared};
use std::{sync::atomic::{AtomicU16, Ordering::Relaxed}, time::{Duration, Instant}};
use tauri::{AppHandle, Emitter, Manager};
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_F8, VK_F9, VK_RCONTROL};

static KEY: AtomicU16 = AtomicU16::new(0);

/// Held this long it means talking. Anything shorter is a tap.
const HOLD: u64 = 220;
const TWICE: u64 = 450;

#[derive(Debug, PartialEq)]
enum Did {
    Nothing,
    Talk,
    Done,
    /// It turned into a shortcut after all.
    Never,
    Type,
}

#[derive(Default)]
struct Watch {
    since: Option<u64>,
    joined: bool,
    talking: bool,
    tapped: Option<u64>,
}

impl Watch {
    /// `other` is whether some other key or mouse button went down since this one did.
    fn step(&mut self, now: u64, down: bool, other: bool) -> Did {
        match (self.since, down) {
            (None, false) => Did::Nothing,
            (None, true) => {
                self.since = Some(now);
                self.joined = false;
                Did::Nothing
            }
            (Some(at), true) => {
                if other && !self.joined {
                    self.joined = true;
                    self.tapped = None;
                    if std::mem::take(&mut self.talking) { return Did::Never; }
                } else if !self.joined && !self.talking && now - at >= HOLD {
                    self.talking = true;
                    self.tapped = None;
                    return Did::Talk;
                }
                Did::Nothing
            }
            (Some(at), false) => {
                self.since = None;
                if std::mem::take(&mut self.talking) { return Did::Done; }
                if self.joined || now - at >= HOLD { self.tapped = None; return Did::Nothing; }
                if self.tapped.take().is_some_and(|t| now - t < TWICE) { return Did::Type; }
                self.tapped = Some(now);
                Did::Nothing
            }
        }
    }
}

#[tauri::command]
pub fn talk_key(key: String) {
    KEY.store(match key.as_str() { "rctrl" => VK_RCONTROL, "f8" => VK_F8, "f9" => VK_F9, _ => 0 }, Relaxed);
}

fn is_down(k: i32) -> bool {
    unsafe { GetAsyncKeyState(k) as u16 & 0x8000 != 0 }
}

pub fn watch(app: AppHandle) {
    let (start, mut w, mut key, mut before) = (Instant::now(), Watch::default(), 0, [false; 256]);
    loop {
        std::thread::sleep(Duration::from_millis(if key == 0 { 400 } else if w.since.is_some() { 20 } else { 40 }));
        let now = KEY.load(Relaxed);
        if now != key {
            if w.talking { ears::never(); }
            (key, w) = (now, Watch::default());
        }
        if key == 0 { continue; }
        let down = is_down(key as i32);
        let mut other = false;
        if down {
            // Compared with the moment it went down, so a stuck or already held key does not count.
            for k in 1..255 {
                // 16 and 17 are "any Shift" and "any Ctrl", which includes the key itself.
                if k == key as usize || k == 16 || k == 17 { continue; }
                let held = is_down(k as i32);
                if w.since.is_none() { before[k] = held; } else if held && !before[k] { other = true; } else if !held { before[k] = false; }
            }
        }
        match w.step(start.elapsed().as_millis() as u64, down, other) {
            Did::Nothing => {}
            // Games use these keys too.
            Did::Talk if app.state::<Shared>().is_away() => {}
            Did::Talk => ears::open(&app, false),
            Did::Done => ears::close(),
            Did::Never => ears::never(),
            Did::Type if app.state::<Shared>().is_away() => {}
            Did::Type => { let _ = app.emit("menu", "talk"); }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn play(steps: &[(u64, bool, bool)]) -> Vec<Did> {
        let mut w = Watch::default();
        steps.iter().map(|&(t, d, o)| w.step(t, d, o)).filter(|d| *d != Did::Nothing).collect()
    }

    #[test]
    fn hold_taps_and_shortcuts() {
        assert_eq!(play(&[(0, true, false), (100, true, false), (230, true, false), (900, true, false), (2000, false, false)]), [Did::Talk, Did::Done]);
        assert_eq!(play(&[(0, true, false), (80, false, false), (200, true, false), (280, false, false)]), [Did::Type]);
        assert_eq!(play(&[(0, true, false), (80, false, false), (900, true, false), (980, false, false)]), []);
        // Right Ctrl and C, fast or slow.
        assert_eq!(play(&[(0, true, false), (60, true, true), (400, true, true), (500, false, false)]), []);
        assert_eq!(play(&[(0, true, false), (240, true, false), (300, true, true), (400, true, true), (500, false, false)]), [Did::Talk, Did::Never]);
        // Two quick copies are not two taps, and three taps open the box once.
        assert_eq!(play(&[(0, true, false), (40, true, true), (90, false, false), (150, true, false), (200, true, true), (260, false, false)]), []);
        assert_eq!(play(&[(0, true, false), (60, false, false), (150, true, false), (210, false, false), (300, true, false), (360, false, false)]), [Did::Type]);
    }
}
