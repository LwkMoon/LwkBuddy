//! His life of his own: dreams, what he hears, how the PC is doing, and starting with Windows.

use crate::{
    hands::write_whole,
    mind::{clip, command, find_claude, folder, NO_WINDOW, PERSONA},
};
use serde::Serialize;
use serde_json::Value;
use std::{
    ffi::c_void,
    fs,
    io::{BufRead, BufReader, Write},
    os::windows::process::CommandExt,
    path::Path,
    process::{Command, Stdio},
    ptr::null_mut,
    sync::{
        atomic::{AtomicBool, AtomicU32, Ordering::Relaxed},
        Mutex,
    },
    time::Duration,
};
use tauri::State;
use windows_sys::{
    core::{GUID, HRESULT},
    Win32::{
        Storage::FileSystem::GetDiskFreeSpaceExW,
        System::{
            Com::{CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED},
            Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS},
            Registry::*,
        },
    },
};

// ---- Dreams ------------------------------------------------------------------

const DREAM: &str = include_str!("dream.md");
const DREAM_TIME: Duration = Duration::from_secs(150);
const TIDY_FROM: usize = 25; // facts in memory.md before he starts tidying it

/// What his memory said when he fell asleep, so he never overwrites something you changed since.
#[derive(Default)]
pub struct Asleep(Mutex<Option<String>>);

fn facts(memory: &str) -> Vec<&str> {
    memory.lines().map(str::trim).filter(|l| !l.is_empty()).collect()
}

/// One quiet thought with no tools. Returns his raw answer, which the page checks before using.
#[tauri::command(async)]
pub fn dream(asleep: State<Asleep>, notes: String, chats: usize, model: String) -> Result<String, String> {
    let model = if matches!(model.as_str(), "haiku" | "opus") { model } else { "sonnet".into() };
    let exe = find_claude().ok_or("missing")?;
    let home = folder().ok_or("missing")?;
    let room = home.join("mind");
    fs::create_dir_all(&room).map_err(|e| e.to_string())?;
    let prompt = room.join("dream.md");
    fs::write(&prompt, format!("{PERSONA}\n{DREAM}")).map_err(|e| e.to_string())?;

    let memory = fs::read_to_string(home.join("memory.md")).unwrap_or_default();
    let log = fs::read_to_string(home.join("chat.jsonl")).unwrap_or_default();
    let lines: Vec<&str> = log.lines().collect();
    let talk: String = lines[lines.len().saturating_sub(chats.clamp(1, 40))..]
        .iter()
        .filter_map(|l| serde_json::from_str::<Value>(l).ok())
        .map(|v| {
            let part = |k: &str| clip(v[k].as_str().unwrap_or(""), 500).to_string();
            format!("[{}] them: {}\nyou: {}\n", part("at"), part("you"), part("him"))
        })
        .collect();
    let tidy = facts(&memory).len() >= TIDY_FROM;
    let text = format!(
        "{notes}\n\nWhat you two said lately:\n{}\nWhat you remember about them:\n{}\n\n{}",
        if talk.is_empty() { "nothing\n" } else { &talk },
        clip(&memory, 12_000),
        if tidy { "Please tidy the memory list this time." } else { "Leave the memory list empty this time." }
    );
    *asleep.0.lock().unwrap() = tidy.then_some(memory);

    let mut child = command(&exe)
        .args(["-p", "--output-format", "stream-json", "--verbose", "--no-session-persistence", "--safe-mode", "--strict-mcp-config"])
        .args(["--tools", "", "--effort", "low", "--model", &model, "--system-prompt-file"])
        .arg(&prompt)
        .current_dir(&room)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .creation_flags(NO_WINDOW)
        .spawn()
        .map_err(|e| e.to_string())?;
    child.stdin.take().ok_or("no stdin")?.write_all(text.as_bytes()).map_err(|e| e.to_string())?;
    let stdout = child.stdout.take().ok_or("no stdout")?;
    let (done, wait) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        let last = BufReader::new(stdout)
            .lines()
            .map_while(Result::ok)
            .filter_map(|l| serde_json::from_str::<Value>(&l).ok())
            .find(|v| v["type"] == "result");
        let _ = done.send(last);
    });
    let answer = wait.recv_timeout(DREAM_TIME);
    // He leaves by himself when he is done. Cutting him off could spoil your sign-in.
    for _ in 0..100 {
        if !matches!(child.try_wait(), Ok(None)) {
            break;
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    let _ = child.kill();
    let _ = child.wait();
    let v = answer.map_err(|_| "timed out")?.ok_or("stopped")?;
    let said = v["result"].as_str().unwrap_or("").to_string();
    if v["is_error"].as_bool().unwrap_or(false) { Err(said) } else { Ok(said) }
}

/// Is a tidied list safe to use in place of the old one?
fn tidied(old: &str, new: &[String]) -> Option<String> {
    let before = facts(old).len();
    let new: Vec<String> = new.iter().map(|f| f.trim().replace(['\n', '\r'], " ")).filter(|f| !f.is_empty()).map(|f| clip(&f, 260).to_string()).collect();
    // Losing more than half would be forgetting, not tidying.
    (before >= TIDY_FROM && new.len() * 2 >= before && new.len() <= before).then(|| new.iter().map(|f| format!("- {}\n", f.trim_start_matches("- "))).collect())
}

/// Swaps in the tidied memory and keeps the old one next to it.
#[tauri::command(async)]
pub fn memory_tidy(asleep: State<Asleep>, facts: Vec<String>) -> bool {
    let Some(old) = asleep.0.lock().unwrap().take() else { return false };
    let Some(home) = folder() else { return false };
    let path = home.join("memory.md");
    if fs::read_to_string(&path).unwrap_or_default() != old {
        return false;
    }
    let Some(new) = tidied(&old, &facts) else { return false };
    write_whole(&home.join("memory-before-tidying.md"), old.as_bytes()).and_then(|_| write_whole(&path, new.as_bytes())).is_ok()
}

/// Writes his scrapbook page and opens it in your browser.
#[tauri::command(async)]
pub fn scrapbook_open(page: String) -> Result<(), String> {
    let path = folder().ok_or("no home folder")?.join("scrapbook.html");
    write_whole(&path, page.as_bytes())?;
    Command::new("explorer.exe").arg(path).spawn().map(|_| ()).map_err(|e| e.to_string())
}

// ---- Hearing music -----------------------------------------------------------

static LISTENING: AtomicBool = AtomicBool::new(false);
static LOUDNESS: AtomicU32 = AtomicU32::new(0);

/// How loud the PC is playing right now, 0 to 1. Only this one number is ever read, never the sound.
#[tauri::command]
pub fn hear(on: bool) -> f32 {
    LISTENING.store(on, Relaxed);
    if on { f32::from_bits(LOUDNESS.load(Relaxed)) } else { 0.0 }
}

const ENUMERATOR: GUID = GUID::from_u128(0xBCDE0395_E52F_467C_8E3D_C4579291692E);
const IENUMERATOR: GUID = GUID::from_u128(0xA95664D2_9614_4F35_A746_DE8DB63617E6);
const IMETER: GUID = GUID::from_u128(0xC02216F6_8C67_4B5B_9D00_D008E73E0064);

/// A COM object: a pointer to a pointer to its table of functions. Released when dropped.
struct Com(*mut c_void);

impl Com {
    unsafe fn call(&self, slot: usize) -> *const c_void {
        *(*(self.0 as *const *const *const c_void)).add(slot)
    }
}

impl Drop for Com {
    fn drop(&mut self) {
        unsafe {
            let release: unsafe extern "system" fn(*mut c_void) -> u32 = std::mem::transmute(self.call(2));
            release(self.0);
        }
    }
}

/// The loudness meter of the current speakers or headphones.
unsafe fn meter() -> Option<Com> {
    let made = |hr: HRESULT, p: *mut c_void| (hr >= 0 && !p.is_null()).then_some(Com(p));
    let mut p = null_mut();
    let all = made(CoCreateInstance(&ENUMERATOR, null_mut(), CLSCTX_ALL, &IENUMERATOR, &mut p), p)?;
    // IMMDeviceEnumerator::GetDefaultAudioEndpoint(eRender, eMultimedia)
    let endpoint: unsafe extern "system" fn(*mut c_void, i32, i32, *mut *mut c_void) -> HRESULT = std::mem::transmute(all.call(4));
    let mut p = null_mut();
    let device = made(endpoint(all.0, 0, 1, &mut p), p)?;
    // IMMDevice::Activate(IAudioMeterInformation)
    let activate: unsafe extern "system" fn(*mut c_void, *const GUID, u32, *const c_void, *mut *mut c_void) -> HRESULT = std::mem::transmute(device.call(3));
    let mut p = null_mut();
    made(activate(device.0, &IMETER, CLSCTX_ALL, std::ptr::null(), &mut p), p)
}

/// Reads the meter a few times a second while he is interested.
pub fn keep_listening() {
    unsafe {
        CoInitializeEx(std::ptr::null(), COINIT_MULTITHREADED as u32);
        let (mut now, mut age) = (None, 0);
        loop {
            std::thread::sleep(Duration::from_millis(250));
            if !LISTENING.load(Relaxed) {
                now = None;
                LOUDNESS.store(0, Relaxed);
                continue;
            }
            // Look again now and then, in case you switched to headphones.
            if now.is_none() || age > 40 {
                now = meter();
                age = 0;
            }
            age += 1;
            let mut peak = 0f32;
            if let Some(m) = &now {
                let get: unsafe extern "system" fn(*mut c_void, *mut f32) -> HRESULT = std::mem::transmute(m.call(3));
                if get(m.0, &mut peak) < 0 {
                    now = None;
                    peak = 0.0;
                }
            }
            LOUDNESS.store(if peak.is_finite() { peak.to_bits() } else { 0 }, Relaxed);
        }
    }
}

// ---- How the PC is doing -----------------------------------------------------

#[derive(Serialize)]
pub struct Health {
    /// Percent, or null on a PC without a battery.
    battery: Option<u8>,
    plugged: bool,
    /// Free space on the Windows drive.
    free_gb: f64,
    total_gb: f64,
}

#[tauri::command(async)]
pub fn health() -> Health {
    unsafe {
        let mut p: SYSTEM_POWER_STATUS = std::mem::zeroed();
        let known = GetSystemPowerStatus(&mut p) != 0;
        let root: Vec<u16> = std::env::var("SystemDrive").unwrap_or("C:".into()).encode_utf16().chain([b'\\' as u16, 0]).collect();
        let (mut free, mut total) = (0u64, 0u64);
        GetDiskFreeSpaceExW(root.as_ptr(), &mut free, &mut total, null_mut());
        let gb = |n: u64| (n as f64 / 1_073_741_824.0 * 10.0).round() / 10.0;
        let has = known && p.BatteryFlag & 128 == 0 && p.BatteryLifePercent <= 100;
        Health { battery: has.then_some(p.BatteryLifePercent), plugged: p.ACLineStatus == 1, free_gb: gb(free), total_gb: gb(total) }
    }
}

// ---- Starting with Windows ---------------------------------------------------

const RUN: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain([0]).collect()
}

pub fn read_value(key: &str, name: &str) -> Option<String> {
    let (key, name) = (wide(key), wide(name));
    let mut buf = [0u16; 1024];
    let mut size = std::mem::size_of_val(&buf) as u32;
    let r = unsafe { RegGetValueW(HKEY_CURRENT_USER, key.as_ptr(), name.as_ptr(), RRF_RT_REG_SZ, null_mut(), buf.as_mut_ptr() as _, &mut size) };
    (r == 0).then(|| String::from_utf16_lossy(&buf[..(size as usize / 2).saturating_sub(1)]))
}

pub fn write_value(key: &str, name: &str, value: Option<&str>) -> bool {
    let (key, name) = (wide(key), wide(name));
    unsafe {
        match value.map(wide) {
            Some(v) => RegSetKeyValueW(HKEY_CURRENT_USER, key.as_ptr(), name.as_ptr(), REG_SZ, v.as_ptr() as _, (v.len() * 2) as u32) == 0,
            None => matches!(RegDeleteKeyValueW(HKEY_CURRENT_USER, key.as_ptr(), name.as_ptr()), 0 | 2),
        }
    }
}

pub fn write_number(key: &str, name: &str, value: u32) -> bool {
    unsafe { RegSetKeyValueW(HKEY_CURRENT_USER, wide(key).as_ptr(), wide(name).as_ptr(), REG_DWORD, &value as *const u32 as _, 4) == 0 }
}

/// Removes one of his own keys, which never has others below it.
pub fn forget_key(key: &str) {
    unsafe { RegDeleteKeyW(HKEY_CURRENT_USER, wide(key).as_ptr()) };
}

fn quoted(exe: &Path) -> String {
    format!("\"{}\"", exe.display())
}

/// True when Windows will start this copy of him.
#[tauri::command(async)]
pub fn wakes_with_windows() -> bool {
    std::env::current_exe().is_ok_and(|exe| read_value(RUN, "LwkBuddy").is_some_and(|v| v.eq_ignore_ascii_case(&quoted(&exe))))
}

/// Only ever changed by you, from his menu. It is the normal list you can also see in Task Manager.
#[tauri::command(async)]
pub fn wake_with_windows(on: bool) -> bool {
    let Ok(exe) = std::env::current_exe() else { return false };
    write_value(RUN, "LwkBuddy", on.then(|| quoted(&exe)).as_deref())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn registry_values_round_trip() {
        let key = "Software\\LwkBuddyTest";
        let path = quoted(Path::new("C:\\Some Folder\\lwkbuddy.exe"));
        assert_eq!(read_value(key, "LwkBuddy"), None);
        assert!(write_value(key, "LwkBuddy", Some(&path)));
        assert_eq!(read_value(key, "LwkBuddy").as_deref(), Some("\"C:\\Some Folder\\lwkbuddy.exe\""));
        assert!(write_value(key, "LwkBuddy", None));
        assert!(write_value(key, "LwkBuddy", None), "removing it twice is fine");
        assert_eq!(read_value(key, "LwkBuddy"), None);
        unsafe { RegDeleteKeyW(HKEY_CURRENT_USER, wide(key).as_ptr()) };
    }

    #[test]
    fn tidying_never_forgets_too_much() {
        let old: String = (0..30).map(|i| format!("- fact {i}\n")).collect();
        let some = |n: usize| (0..n).map(|i| format!("- fact {i}")).collect::<Vec<_>>();
        assert!(tidied(&old, &some(24)).unwrap().starts_with("- fact 0\n- fact 1\n"));
        assert!(tidied(&old, &some(9)).is_none());
        assert!(tidied(&old, &some(31)).is_none());
        assert!(tidied("- one\n", &some(1)).is_none());
    }

    #[test]
    fn health_makes_sense() {
        let h = health();
        assert!(h.total_gb > h.free_gb && h.free_gb > 0.0);
        assert!(h.battery.is_none_or(|b| b <= 100));
    }
}
