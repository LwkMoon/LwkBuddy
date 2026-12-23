//! Hold a key and talk to him. The recording stays in memory, his sharper ears or else the speech
//! engine inside Windows turn it into words on this PC, and then the recording is gone.

use crate::sharp;
use serde::Serialize;
use std::{
    mem::size_of,
    sync::{atomic::{AtomicBool, AtomicU32, Ordering::Relaxed}, mpsc::{channel, Receiver, RecvTimeoutError, Sender}, Mutex},
    time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter, Manager};
use windows::{
    core::{GUID, PSTR, PWSTR},
    Win32::{
        Media::{Audio::*, Speech::*},
        System::Com::{CoCreateInstance, CoInitializeEx, CoTaskMemFree, CLSCTX_ALL, COINIT_MULTITHREADED},
        UI::Shell::SHCreateMemStream,
    },
};

const RATE: u32 = 16_000;
const LONGEST: Duration = Duration::from_secs(60);
/// SPDFID_WaveFormatEx
const WAVE: GUID = GUID::from_u128(0xc31adbae_527f_4ff5_a230_f62bb61ff70c);

/// The key is held down right now.
static HELD: AtomicBool = AtomicBool::new(false);
/// Nobody is holding anything, so he works out for himself when you are done.
static ALONE: AtomicBool = AtomicBool::new(false);
/// It was not meant for him. Forget what was recorded.
static NEVER: AtomicBool = AtomicBool::new(false);
static LEVEL: AtomicU32 = AtomicU32::new(0);

#[derive(Default)]
pub struct Ears(Mutex<Option<Sender<()>>>);

#[derive(Serialize, Clone)]
struct Heard {
    /// words, silence, nomic, deaf or never
    kind: &'static str,
    text: String,
    /// How sure the engine is, 0 to 1.
    sure: f32,
}

/// The key went down: start recording at once, and wake the engine up meanwhile.
pub fn open(app: &AppHandle, alone: bool) {
    if HELD.swap(true, Relaxed) {
        return;
    }
    ALONE.store(alone, Relaxed);
    NEVER.store(false, Relaxed);
    let _ = app.emit("hold", true);
    let ears = app.state::<Ears>();
    let mut line = ears.0.lock().unwrap();
    if line.as_ref().is_some_and(|l| l.send(()).is_ok()) {
        return;
    }
    let (send, orders) = channel();
    let _ = send.send(());
    *line = Some(send);
    let app = app.clone();
    std::thread::spawn(move || listen(app, orders));
}

pub fn close() {
    HELD.store(false, Relaxed);
}

pub fn never() {
    NEVER.store(true, Relaxed);
    close();
}

/// The same from the page: the microphone button, or holding him.
#[tauri::command]
pub fn ears_open(app: AppHandle, alone: bool) {
    open(&app, alone);
}

#[tauri::command]
pub fn ears_close(forget: bool) {
    if forget { never() } else { close() }
}

/// How loud you are, for the little bars. 0 to 1.
#[tauri::command]
pub fn ears_level() -> f32 {
    f32::from_bits(LEVEL.load(Relaxed))
}

/// Lives for two minutes after the last time you talked, so the engine is not in memory all day.
fn listen(app: AppHandle, orders: Receiver<()>) {
    unsafe { let _ = CoInitializeEx(None, COINIT_MULTITHREADED); }
    let mut engine: Option<Engine> = None;
    loop {
        match orders.recv_timeout(Duration::from_secs(120)) {
            Ok(()) => {}
            Err(RecvTimeoutError::Timeout | RecvTimeoutError::Disconnected) => return,
        }
        let tape = std::thread::spawn(record);
        let sharp = sharp::ready();
        if sharp {
            sharp::warm_up();
        } else if engine.is_none() {
            engine = Engine::new().ok();
        }
        let tape = tape.join().unwrap_or(Err(()));
        let _ = app.emit("hold", false);
        if NEVER.load(Relaxed) {
            let _ = app.emit("heard", Heard { kind: "never", text: String::new(), sure: 0.0 });
            continue;
        }
        if let (true, Ok(sound)) = (sharp, &tape) {
            let said = if has_voice(sound) { sharp::understand(&louder(sound)) } else { Some(String::new()) };
            if let Some(text) = said {
                let _ = app.emit("heard", Heard { kind: if text.is_empty() { "silence" } else { "words" }, text, sure: 1.0 });
                continue;
            }
            engine = engine.or_else(|| Engine::new().ok());
        }
        let heard = match (tape, &engine) {
            (Err(()), _) => Heard { kind: "nomic", text: String::new(), sure: 0.0 },
            (_, None) => Heard { kind: "deaf", text: String::new(), sure: 0.0 },
            (Ok(sound), Some(e)) => match e.understand(&sound) {
                Ok((text, sure)) if !text.is_empty() => Heard { kind: "words", text, sure },
                Ok(_) => Heard { kind: "silence", text: String::new(), sure: 0.0 },
                Err(_) => { engine = None; Heard { kind: "deaf", text: String::new(), sure: 0.0 } }
            },
        };
        let _ = app.emit("heard", heard);
    }
}

fn format() -> WAVEFORMATEX {
    WAVEFORMATEX { wFormatTag: WAVE_FORMAT_PCM as u16, nChannels: 1, nSamplesPerSec: RATE, nAvgBytesPerSec: RATE * 2, nBlockAlign: 2, wBitsPerSample: 16, cbSize: 0 }
}

/// Records the microphone until the key is let go.
fn record() -> Result<Vec<u8>, ()> {
    unsafe {
        let mut mic = HWAVEIN::default();
        if waveInOpen(Some(&mut mic), WAVE_MAPPER, &format(), None, None, CALLBACK_NULL) != 0 {
            HELD.store(false, Relaxed);
            return Err(());
        }
        // A tenth of a second each. They must not move while the driver has them.
        let mut sound = vec![vec![0u8; RATE as usize / 5]; 6];
        let mut heads: Vec<WAVEHDR> = sound.iter_mut().map(|b| WAVEHDR { lpData: bytes(b), dwBufferLength: b.len() as u32, ..Default::default() }).collect();
        let size = size_of::<WAVEHDR>() as u32;
        for h in &mut heads {
            waveInPrepareHeader(mic, h, size);
            waveInAddBuffer(mic, h, size);
        }
        waveInStart(mic);
        let (start, mut tape, mut next, mut let_go) = (Instant::now(), Vec::new(), 0, None);
        let mut patience = Patience::default();
        loop {
            // People let go a moment before they finish the last word.
            if let_go.is_none() && (!HELD.load(Relaxed) || start.elapsed() > LONGEST) {
                let_go = Some(Instant::now());
            }
            if let_go.is_some_and(|t: Instant| t.elapsed() > Duration::from_millis(250)) {
                break;
            }
            std::thread::sleep(Duration::from_millis(15));
            while { std::sync::atomic::fence(std::sync::atomic::Ordering::Acquire); std::ptr::addr_of!(heads[next].dwFlags).read_unaligned() } & WHDR_DONE != 0 {
                let got = &sound[next][..heads[next].dwBytesRecorded as usize];
                LEVEL.store(loudness(got).to_bits(), Relaxed);
                tape.extend_from_slice(got);
                if ALONE.load(Relaxed) && patience.over(got) {
                    HELD.store(false, Relaxed);
                }
                waveInAddBuffer(mic, &mut heads[next], size);
                next = (next + 1) % heads.len();
            }
        }
        waveInReset(mic);
        for h in &mut heads {
            waveInUnprepareHeader(mic, h, size);
        }
        waveInClose(mic);
        LEVEL.store(0, Relaxed);
        HELD.store(false, Relaxed);
        Ok(tape)
    }
}

/// An empty room with a laptop fan stays under this.
const QUIET: f32 = 90.0;

/// Knows when you have finished talking, for when there is no key to let go of.
#[derive(Default)]
struct Patience {
    awake: bool,
    floor: f32,
    spoke: bool,
    quiet: u32,
    heard: u32,
}

impl Patience {
    /// Takes a tenth of a second of sound at a time.
    fn over(&mut self, sound: &[u8]) -> bool {
        let now = volume(sound);
        // Many microphones send nothing at all while they switch on, which says nothing about the room.
        if self.heard == 0 && (now == 0.0 || !std::mem::replace(&mut self.awake, true)) {
            return false;
        }
        // The room's own noise: falls at once, rises slowly.
        self.floor = if self.heard == 0 || now < self.floor { now } else { self.floor + (now - self.floor) * 0.02 };
        self.heard += 1;
        let voice = now > (self.floor * 2.5).max(QUIET);
        self.spoke |= voice;
        self.quiet = if voice { 0 } else { self.quiet + 1 };
        self.quiet >= if self.spoke { 13 } else { 60 }
    }
}

fn volume(sound: &[u8]) -> f32 {
    let n = (sound.len() / 2).max(1) as f32;
    (sound.chunks_exact(2).map(|s| (i16::from_le_bytes([s[0], s[1]]) as f32).powi(2)).sum::<f32>() / n).sqrt()
}

/// A voice comes and goes. A fan or an empty room does not, and his sharper ears would make words up out of it.
pub fn has_voice(sound: &[u8]) -> bool {
    let mut parts: Vec<f32> = sound.chunks_exact(960).map(volume).skip_while(|v| *v == 0.0).skip(1).collect();
    parts.sort_by(f32::total_cmp);
    let Some(floor) = parts.get(parts.len() / 5) else { return false };
    let line = (floor * 2.5).max(QUIET);
    parts.iter().filter(|v| **v > line).count() >= 7
}

fn bytes(b: &mut [u8]) -> PSTR {
    PSTR(b.as_mut_ptr())
}

fn loudness(sound: &[u8]) -> f32 {
    (volume(sound) / 32768.0 * 6.0).min(1.0)
}

/// Quiet microphones confuse the engine, so bring the loudest moment close to full.
pub fn louder(sound: &[u8]) -> Vec<u8> {
    let top = sound.chunks_exact(2).map(|s| (i16::from_le_bytes([s[0], s[1]]) as i32).abs()).max().unwrap_or(0);
    let gain = if top > 200 { (26_000.0 / top as f32).clamp(1.0, 12.0) } else { 1.0 };
    sound.chunks_exact(2).flat_map(|s| ((i16::from_le_bytes([s[0], s[1]]) as f32 * gain) as i16).to_le_bytes()).collect()
}

struct Engine {
    ears: ISpRecognizer,
    talk: ISpRecoContext,
    words: ISpRecoGrammar,
}

const fn interest(e: SPEVENTENUM) -> u64 {
    // The two reserved bits must always be set.
    1 << e.0 | 1 << 30 | 1 << 33
}

impl Engine {
    fn new() -> windows::core::Result<Engine> {
        unsafe {
            let ears: ISpRecognizer = CoCreateInstance(&SpInprocRecognizer, None, CLSCTX_ALL)?;
            let talk = ears.CreateRecoContext()?;
            talk.SetNotifyWin32Event()?;
            let all = interest(SPEI_RECOGNITION) | interest(SPEI_END_SR_STREAM);
            talk.SetInterest(all, all)?;
            let words = talk.CreateGrammar(1)?;
            words.LoadDictation(None, SPLO_STATIC)?;
            Ok(Engine { ears, talk, words })
        }
    }

    fn understand(&self, sound: &[u8]) -> windows::core::Result<(String, f32)> {
        // Less than a third of a second is a slip of the finger.
        if sound.len() < RATE as usize * 2 / 3 {
            return Ok((String::new(), 0.0));
        }
        unsafe {
            let mut data = louder(sound);
            data.extend(std::iter::repeat(0).take(RATE as usize)); // half a second of quiet closes the sentence
            let memory = SHCreateMemStream(Some(&data)).ok_or_else(windows::core::Error::from_thread)?;
            let stream: ISpStream = CoCreateInstance(&SpStream, None, CLSCTX_ALL)?;
            stream.SetBaseStream(&memory, &WAVE, &format())?;
            self.words.SetDictationState(SPRS_INACTIVE)?;
            self.ears.SetInput(&stream, true)?;
            self.words.SetDictationState(SPRS_ACTIVE)?;
            let (start, mut said, mut sure, mut n) = (Instant::now(), Vec::new(), 0f32, 0f32);
            'all: while start.elapsed() < Duration::from_secs(25) {
                let _ = self.talk.WaitForNotifyEvent(200);
                loop {
                    let (mut e, mut got) = (SPEVENT::default(), 0);
                    if self.talk.GetEvents(1, &mut e, &mut got).is_err() || got == 0 {
                        break;
                    }
                    let id = e._bitfield & 0xffff;
                    if id == SPEI_RECOGNITION.0 {
                        // The event owns the result, so taking it here also frees it.
                        let r: ISpRecoResult = std::mem::transmute(e.lParam.0);
                        let mut text = PWSTR::null();
                        r.GetText(SPPR_ALL_ELEMENTS.0 as u32, SPPR_ALL_ELEMENTS.0 as u32, true, &mut text, None)?;
                        if !text.is_null() {
                            said.push(text.to_string().unwrap_or_default().trim().to_string());
                            CoTaskMemFree(Some(text.0 as _));
                        }
                        if let Ok(p) = r.GetPhrase() {
                            if !p.is_null() {
                                sure += (*p).Base.Rule.SREngineConfidence;
                                n += 1.0;
                                CoTaskMemFree(Some(p as _));
                            }
                        }
                    } else if id == SPEI_END_SR_STREAM.0 {
                        break 'all;
                    }
                }
            }
            let _ = self.words.SetDictationState(SPRS_INACTIVE);
            let _ = self.ears.SetInput(None, true);
            Ok((said.join(" "), if n > 0.0 { sure / n } else { 0.0 }))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Set LWK_WAVS to a folder of 16 kHz mono recordings to hear what he makes of them.
    #[test]
    fn understands_recordings() {
        let Ok(folder) = std::env::var("LWK_WAVS") else { return };
        unsafe { let _ = CoInitializeEx(None, COINIT_MULTITHREADED); }
        let start = Instant::now();
        let e = Engine::new().expect("a speech engine");
        println!("engine ready after {:?}", start.elapsed());
        let mut files: Vec<_> = std::fs::read_dir(folder).unwrap().flatten().map(|f| f.path()).filter(|p| p.extension().is_some_and(|x| x == "wav") && p.file_name().unwrap().to_string_lossy().starts_with("say")).collect();
        files.sort();
        assert!(!files.is_empty());
        for f in files {
            let start = Instant::now();
            let (text, sure) = e.understand(&std::fs::read(&f).unwrap()[44..]).expect("an answer");
            println!("{:?} {:.2} {:?} {text}", f.file_name().unwrap(), sure, start.elapsed());
            assert!(!text.is_empty());
        }
        assert_eq!(e.understand(&[0; 200]).unwrap().0, "");
        assert_eq!(e.understand(&vec![0; 64_000]).unwrap().0, "");
    }

    fn hiss(loud: i32, tenths: usize) -> Vec<u8> {
        (0..1600 * tenths as i32).flat_map(|i| (((i.wrapping_mul(7919) % 200) - 100) * loud / 100).to_le_bytes()[..2].to_vec()).collect()
    }

    #[test]
    fn stops_by_himself_when_you_are_done() {
        let play = |parts: &[(i32, usize)]| {
            let (mut p, mut t) = (Patience::default(), 0);
            for (loud, n) in parts {
                for s in hiss(*loud, *n).chunks(3200) {
                    t += 1;
                    if p.over(s) { return Some(t); }
                }
            }
            None
        };
        assert_eq!(play(&[(50, 10), (4000, 20), (50, 30)]), Some(43));
        assert_eq!(play(&[(50, 100)]), Some(61));
        assert_eq!(play(&[(0, 2), (100, 6), (140, 80)]), Some(63));
        // A pause for breath is not the end.
        assert_eq!(play(&[(50, 5), (4000, 10), (50, 9), (4000, 10), (50, 5)]), None);
        assert_eq!(play(&[(600, 10), (6000, 20), (600, 30)]), Some(43));
    }

    #[test]
    fn a_fan_is_not_a_voice() {
        assert!(!has_voice(&hiss(600, 30)) && !has_voice(&hiss(3, 30)) && !has_voice(&[]));
        assert!(!has_voice(&[hiss(0, 2), hiss(80, 10), hiss(150, 10)].concat()));
        assert!(has_voice(&[hiss(0, 2), hiss(80, 5), hiss(1500, 4), hiss(80, 3)].concat()));
        assert!(has_voice(&[hiss(100, 8), hiss(4000, 6), hiss(100, 8)].concat()));
    }

    #[test]
    fn loudness_and_gain_stay_in_range() {
        let quiet: Vec<u8> = (0..800).flat_map(|i| (((i % 40) - 20) as i16 * 50).to_le_bytes()).collect();
        assert!(loudness(&quiet) > 0.0 && loudness(&[]) == 0.0);
        assert!(loudness(&louder(&quiet)) > loudness(&quiet));
        let full: Vec<u8> = [i16::MIN, i16::MAX].iter().flat_map(|s| s.to_le_bytes()).collect();
        assert_eq!(louder(&full), full);
    }
}
