//! His hands: files you feed him, the part of the screen you show him, his pockets, and research trips.

use crate::{
    desktop::front,
    mind::{command, find_claude, folder, NO_WINDOW},
    parse,
};
use serde::Serialize;
use serde_json::{json, Value};
use std::{
    fs,
    io::{BufRead, BufReader, Read, Write},
    mem::size_of,
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    ptr::null_mut,
    sync::{Arc, Mutex},
    time::Duration,
};
use tauri::{ipc::Response, AppHandle, Emitter, State, WebviewWindow};
use windows_sys::Win32::{
    Foundation::{CloseHandle, HWND},
    Graphics::Gdi::*,
    System::{
        DataExchange::*,
        Diagnostics::Debug::MessageBeep,
        Memory::{GlobalAlloc, GlobalLock, GlobalSize, GlobalUnlock, GMEM_MOVEABLE},
        Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION},
    },
    UI::WindowsAndMessaging::*,
};

// ---- His own small files -----------------------------------------------------

const STORES: [&str; 7] = ["reminders", "pockets", "days", "life", "diary", "songs", "study"];

fn store(name: &str) -> Option<PathBuf> {
    STORES.contains(&name).then(|| folder().map(|f| f.join(format!("{name}.json"))))?
}

#[tauri::command(async)]
pub fn store_load(name: String) -> Value {
    store(&name).and_then(|p| fs::read_to_string(p).ok()).and_then(|s| serde_json::from_str(&s).ok()).unwrap_or(Value::Null)
}

#[tauri::command(async)]
pub fn store_save(name: String, value: Value) -> Result<(), String> {
    write_whole(&store(&name).ok_or("unknown store")?, value.to_string().as_bytes())
}

/// Writes beside the file and swaps, so a crash never leaves half of one.
pub fn write_whole(path: &Path, bytes: &[u8]) -> Result<(), String> {
    fs::create_dir_all(path.parent().ok_or("no folder")?).map_err(|e| e.to_string())?;
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, bytes).map_err(|e| e.to_string())?;
    fs::rename(&tmp, path).map_err(|e| e.to_string())
}

// ---- Feeding him files -------------------------------------------------------

const BITE: usize = 60_000; // characters of a document he reads
const BIG: u64 = 12 * 1024 * 1024;

#[derive(Serialize, Default)]
pub struct Taste {
    name: String,
    /// text, image, pdf, folder, secret, big, empty or unknown
    kind: &'static str,
    text: String,
    /// Only the first part was read.
    cut: bool,
}

/// Looks at something dropped on him. Only ever called with what you just handed over.
#[tauri::command(async)]
pub fn taste(path: PathBuf) -> Result<Taste, String> {
    let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| path.display().to_string());
    let of = |kind, name| Ok(Taste { name, kind, ..Default::default() });
    let meta = path.metadata().map_err(|e| e.to_string())?;
    if meta.is_dir() {
        let mut names: Vec<String> = fs::read_dir(&path).map_err(|e| e.to_string())?.flatten().map(|e| {
            let dir = e.file_type().is_ok_and(|t| t.is_dir());
            format!("{}{}", e.file_name().to_string_lossy(), if dir { "/" } else { "" })
        }).collect();
        names.sort();
        let cut = names.len() > 300;
        names.truncate(300);
        return Ok(Taste { name, kind: "folder", text: names.join("\n"), cut });
    }
    if parse::is_secret(&name) {
        return of("secret", name);
    }
    let ext = path.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    match ext.as_str() {
        _ if meta.len() == 0 => return of("empty", name),
        "png" | "jpg" | "jpeg" | "gif" | "webp" | "bmp" => return of(if meta.len() > BIG * 3 { "big" } else { "image" }, name),
        "pdf" => return of(if meta.len() > BIG { "big" } else { "pdf" }, name),
        _ => {}
    }
    let text = match ext.as_str() {
        "docx" => office(&path, "word/document.xml"),
        "pptx" => office(&path, "ppt/slides/slide*.xml"),
        "xlsx" => office(&path, "xl/sharedStrings.xml"),
        _ => {
            let mut bytes = Vec::new();
            fs::File::open(&path).and_then(|f| f.take(BITE as u64 * 4).read_to_end(&mut bytes)).map_err(|e| e.to_string())?;
            parse::as_text(&bytes)
        }
    };
    match text.filter(|t| !t.trim().is_empty()) {
        Some(t) => {
            let end = t.char_indices().nth(BITE).map(|(i, _)| i);
            Ok(Taste { name, kind: "text", cut: end.is_some(), text: t[..end.unwrap_or(t.len())].to_string() })
        }
        None => of("unknown", name),
    }
}

/// Office files are zips of XML. Windows' own tar can read one part without unpacking anything.
fn office(path: &Path, part: &str) -> Option<String> {
    let tar = PathBuf::from(std::env::var_os("SystemRoot")?).join("System32\\tar.exe");
    let mut child = Command::new(tar).arg("-xOf").arg(path).arg(part)
        .stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::null()).creation_flags(NO_WINDOW).spawn().ok()?;
    let mut bytes = Vec::new();
    let read = child.stdout.take()?.take(BIG).read_to_end(&mut bytes);
    let _ = child.kill();
    let _ = child.wait();
    read.ok()?;
    Some(parse::office_words(&String::from_utf8_lossy(&bytes)))
}

/// The raw bytes of a picture or PDF he was just handed.
#[tauri::command(async)]
pub fn bite(path: PathBuf) -> Result<Response, String> {
    let t = taste(path.clone())?;
    if !matches!(t.kind, "image" | "pdf") {
        return Err("not a picture".into());
    }
    fs::read(path).map(Response::new).map_err(|e| e.to_string())
}

// ---- Looking at a piece of the screen ----------------------------------------

struct Picture {
    w: i32,
    h: i32,
    bgra: Vec<u8>,
}

#[derive(Default)]
pub struct Glass(Mutex<Option<Picture>>);

/// Takes one still of the screen he is on and keeps it in memory until you have picked a part.
#[tauri::command(async)]
pub fn snap(window: WebviewWindow, glass: State<Glass>) -> bool {
    if !window.is_visible().unwrap_or(false) {
        return false;
    }
    let Ok(own) = window.hwnd().map(|h| h.0 as HWND) else { return false };
    unsafe {
        // Leave him out of the picture.
        let hidden = SetWindowDisplayAffinity(own, WDA_EXCLUDEFROMCAPTURE) != 0;
        if hidden {
            std::thread::sleep(Duration::from_millis(60));
        }
        let shot = capture(own);
        if hidden {
            SetWindowDisplayAffinity(own, WDA_NONE);
        }
        let ok = shot.is_some();
        *glass.0.lock().unwrap() = shot;
        ok
    }
}

unsafe fn capture(own: HWND) -> Option<Picture> {
    let mut info: MONITORINFO = std::mem::zeroed();
    info.cbSize = size_of::<MONITORINFO>() as u32;
    if GetMonitorInfoW(MonitorFromWindow(own, MONITOR_DEFAULTTONEAREST), &mut info) == 0 {
        return None;
    }
    let r = info.rcMonitor;
    let (w, h) = (r.right - r.left, r.bottom - r.top);
    let screen = GetDC(null_mut());
    let dc = CreateCompatibleDC(screen);
    let bmp = CreateCompatibleBitmap(screen, w, h);
    let old = SelectObject(dc, bmp as _);
    let drawn = BitBlt(dc, 0, 0, w, h, screen, r.left, r.top, SRCCOPY | CAPTUREBLT) != 0;
    SelectObject(dc, old);
    let mut head: BITMAPINFO = std::mem::zeroed();
    head.bmiHeader = BITMAPINFOHEADER { biSize: size_of::<BITMAPINFOHEADER>() as u32, biWidth: w, biHeight: -h, biPlanes: 1, biBitCount: 32, ..std::mem::zeroed() };
    let mut bgra = vec![0u8; (w * h * 4) as usize];
    let rows = GetDIBits(screen, bmp, 0, h as u32, bgra.as_mut_ptr() as _, &mut head, DIB_RGB_COLORS);
    DeleteObject(bmp as _);
    DeleteDC(dc);
    ReleaseDC(null_mut(), screen);
    (drawn && rows == h).then_some(Picture { w, h, bgra })
}

/// The part you picked, as plain pixels. The rest of the still is thrown away.
#[tauri::command(async)]
pub fn crop(glass: State<Glass>, x: i32, y: i32, w: i32, h: i32) -> Result<Response, String> {
    let p = glass.0.lock().unwrap().take().ok_or("no picture")?;
    if x < 0 || y < 0 || w < 1 || h < 1 || x + w > p.w || y + h > p.h {
        return Err("outside the screen".into());
    }
    let mut out = Vec::with_capacity((w * h * 4) as usize);
    for row in y..y + h {
        let from = ((row * p.w + x) * 4) as usize;
        for c in p.bgra[from..from + (w * 4) as usize].chunks_exact(4) {
            out.extend([c[2], c[1], c[0], 255]);
        }
    }
    Ok(Response::new(out))
}

/// Puts the whole still on the clipboard, ready to paste. Returns its size for `crop`.
#[tauri::command(async)]
pub fn snap_copy(glass: State<Glass>) -> Option<(i32, i32)> {
    let held = glass.0.lock().unwrap();
    let p = held.as_ref()?;
    let head = size_of::<BITMAPINFOHEADER>();
    let row = (p.w * 4) as usize;
    unsafe {
        let info = BITMAPINFOHEADER { biSize: head as u32, biWidth: p.w, biHeight: p.h, biPlanes: 1, biBitCount: 32, biSizeImage: p.bgra.len() as u32, ..std::mem::zeroed() };
        with_clipboard(|| {
            let handle = GlobalAlloc(GMEM_MOVEABLE, head + p.bgra.len());
            let to = GlobalLock(handle) as *mut u8;
            if to.is_null() {
                return None;
            }
            std::ptr::copy_nonoverlapping(&info as *const _ as *const u8, to, head);
            // Pictures on the clipboard are stored bottom row first.
            for (i, line) in p.bgra.chunks_exact(row).rev().enumerate() {
                std::ptr::copy_nonoverlapping(line.as_ptr(), to.add(head + i * row), row);
            }
            GlobalUnlock(handle);
            EmptyClipboard();
            SetClipboardData(8, handle); // CF_DIB
            Some(())
        });
    }
    Some((p.w, p.h))
}

#[tauri::command]
pub fn snap_forget(glass: State<Glass>) {
    *glass.0.lock().unwrap() = None;
}

// ---- Pockets -----------------------------------------------------------------

const TEXT: u32 = 13; // CF_UNICODETEXT
const POCKET: usize = 20_000;

/// Changes every time anything is copied.
#[tauri::command]
pub fn copies() -> u32 {
    unsafe { GetClipboardSequenceNumber() }
}

/// Runs something with the clipboard open, trying again if another program is using it.
unsafe fn with_clipboard<T>(work: impl FnOnce() -> Option<T>) -> Option<T> {
    for _ in 0..8 {
        if OpenClipboard(null_mut()) != 0 {
            let out = work();
            CloseClipboard();
            return out;
        }
        std::thread::sleep(Duration::from_millis(15));
    }
    None
}

fn format(name: &str) -> u32 {
    let wide: Vec<u16> = name.encode_utf16().chain([0]).collect();
    unsafe { RegisterClipboardFormatW(wide.as_ptr()) }
}

unsafe fn read_words(kind: u32) -> Option<Vec<u16>> {
    let handle = GetClipboardData(kind);
    if handle.is_null() {
        return None;
    }
    let p = GlobalLock(handle) as *const u16;
    if p.is_null() {
        return None;
    }
    let all = std::slice::from_raw_parts(p, GlobalSize(handle) / 2).to_vec();
    GlobalUnlock(handle);
    Some(all)
}

/// Password managers mark their copies as private. Those are never picked up.
unsafe fn private() -> bool {
    IsClipboardFormatAvailable(format("ExcludeClipboardContentFromMonitorProcessing")) != 0
        || IsClipboardFormatAvailable(format("Clipboard Viewer Ignore")) != 0
        || read_words(format("CanIncludeInClipboardHistory")).is_some_and(|v| v.first() == Some(&0))
}

#[tauri::command(async)]
pub fn copied() -> Option<String> {
    unsafe {
        with_clipboard(|| {
            if private() {
                return None;
            }
            let words = read_words(TEXT)?;
            let end = words.iter().position(|c| *c == 0).unwrap_or(words.len());
            let text: String = String::from_utf16_lossy(&words[..end]).chars().take(POCKET).collect();
            (!text.trim().is_empty()).then_some(text)
        })
    }
}

#[tauri::command(async)]
pub fn copy_back(text: String) -> bool {
    let wide: Vec<u16> = text.encode_utf16().chain([0]).collect();
    unsafe {
        with_clipboard(|| {
            EmptyClipboard();
            let handle = GlobalAlloc(GMEM_MOVEABLE, wide.len() * 2);
            let p = GlobalLock(handle) as *mut u16;
            if p.is_null() {
                return None;
            }
            std::ptr::copy_nonoverlapping(wide.as_ptr(), p, wide.len());
            GlobalUnlock(handle);
            (!SetClipboardData(TEXT, handle).is_null()).then_some(())
        })
        .is_some()
    }
}

// ---- Focus time, reminders and projects --------------------------------------

/// Only asked during focus time. The title is compared here and never kept or passed on.
#[tauri::command(async)]
pub fn distraction(words: Vec<String>) -> Option<String> {
    unsafe {
        let w = front();
        let mut title = [0u16; 512];
        let n = GetWindowTextW(w, title.as_mut_ptr(), title.len() as i32).max(0) as usize;
        let mut pid = 0;
        GetWindowThreadProcessId(w, &mut pid);
        let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if process.is_null() {
            return None;
        }
        let (mut path, mut len) = ([0u16; 520], 520u32);
        let ok = QueryFullProcessImageNameW(process, 0, path.as_mut_ptr(), &mut len) != 0;
        CloseHandle(process);
        let path = String::from_utf16_lossy(&path[..if ok { len as usize } else { 0 }]);
        parse::distraction(path.rsplit('\\').next()?, &String::from_utf16_lossy(&title[..n]), &words)
    }
}

#[tauri::command]
pub fn ring() {
    unsafe { MessageBeep(MB_ICONASTERISK) };
}

#[derive(Serialize)]
pub struct Project {
    changed: usize,
    /// Seconds since the last commit.
    since: u64,
}

/// How long a project has gone without a commit. Looks only, never changes anything.
#[tauri::command(async)]
pub fn project_state(folder: PathBuf) -> Option<Project> {
    let git = |args: &[&str]| {
        let out = Command::new("git").arg("-C").arg(&folder).args(["-c", "core.fsmonitor=false"]).args(args)
            .env("GIT_OPTIONAL_LOCKS", "0").env("GIT_TERMINAL_PROMPT", "0")
            .stdin(Stdio::null()).stderr(Stdio::null()).creation_flags(NO_WINDOW).output().ok()?;
        out.status.success().then(|| String::from_utf8_lossy(&out.stdout).into_owned())
    };
    if !folder.is_absolute() {
        return None;
    }
    let last: u64 = git(&["log", "-1", "--format=%ct"])?.trim().parse().ok()?;
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).ok()?.as_secs();
    Some(Project { changed: git(&["status", "--porcelain"])?.lines().count(), since: now.saturating_sub(last) })
}

// ---- Research trips ----------------------------------------------------------

const TRIP: &str = include_str!("trip.md");
const TRIP_TIME: Duration = Duration::from_secs(6 * 60);

#[derive(Default)]
struct Out {
    id: u64,
    child: Option<Child>,
}

#[derive(Default, Clone)]
pub struct Trip(Arc<Mutex<Out>>);

#[derive(Serialize, Clone)]
struct Postcard {
    id: u64,
    kind: &'static str,
    text: String,
}

impl Trip {
    pub fn cancel(&self) {
        let mut out = self.0.lock().unwrap();
        out.id += 1;
        if let Some(mut c) = out.child.take() {
            let _ = c.kill();
            let _ = c.wait();
        }
    }
}

/// Sends him off with one question. He can search and read the web, and nothing else:
/// no files, no commands, and none of what he remembers about you.
#[tauri::command(async)]
pub fn trip_start(app: AppHandle, trip: State<Trip>, question: String, model: String) -> Result<u64, String> {
    let model = if matches!(model.as_str(), "haiku" | "opus") { model } else { "sonnet".into() };
    trip.cancel();
    let exe = find_claude().ok_or("missing")?;
    let room = folder().ok_or("missing")?.join("mind");
    fs::create_dir_all(&room).map_err(|e| e.to_string())?;
    let prompt = room.join("trip.md");
    fs::write(&prompt, TRIP).map_err(|e| e.to_string())?;
    let mut child = command(&exe)
        .args(["-p", "--output-format", "stream-json", "--verbose", "--no-session-persistence", "--safe-mode", "--strict-mcp-config"])
        .args(["--tools", "WebSearch,WebFetch", "--allowedTools", "WebSearch,WebFetch", "--effort", "low", "--model", &model])
        .arg("--system-prompt-file").arg(&prompt)
        .current_dir(&room)
        .stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null())
        .creation_flags(NO_WINDOW)
        .spawn()
        .map_err(|e| e.to_string())?;
    // Through stdin, so a question can never be mistaken for an option.
    child.stdin.take().ok_or("no stdin")?.write_all(question.as_bytes()).map_err(|e| e.to_string())?;
    let stdout = child.stdout.take().ok_or("no stdout")?;
    let trip = trip.inner().clone();
    let id = {
        let mut out = trip.0.lock().unwrap();
        out.id += 1;
        out.child = Some(child);
        out.id
    };

    let late = trip.clone();
    std::thread::spawn(move || {
        std::thread::sleep(TRIP_TIME);
        let mut out = late.0.lock().unwrap();
        if out.id == id {
            if let Some(c) = out.child.as_mut() {
                let _ = c.kill();
            }
        }
    });

    std::thread::spawn(move || {
        let tell = |kind, text: &str| {
            if trip.0.lock().unwrap().id == id {
                let _ = app.emit("trip", Postcard { id, kind, text: text.into() });
            }
        };
        let mut finished = false;
        for line in BufReader::new(stdout).lines().map_while(Result::ok) {
            let Ok(v) = serde_json::from_str::<Value>(&line) else { continue };
            if v["type"] == "assistant" {
                for c in v["message"]["content"].as_array().into_iter().flatten().filter(|c| c["type"] == "tool_use") {
                    let what = c["input"]["query"].as_str().or(c["input"]["url"].as_str()).unwrap_or("");
                    tell("step", what);
                }
            } else if v["type"] == "result" {
                finished = true;
                let failed = v["is_error"].as_bool().unwrap_or(false);
                tell(if failed { "error" } else { "done" }, v["result"].as_str().unwrap_or(""));
            }
        }
        if !finished {
            tell("error", "timed out");
        }
        let mut out = trip.0.lock().unwrap();
        if out.id == id {
            if let Some(mut c) = out.child.take() {
                let _ = c.wait();
            }
        }
    });
    Ok(id)
}

#[tauri::command(async)]
pub fn trip_stop(trip: State<Trip>) {
    trip.cancel();
}

fn postcards() -> Option<PathBuf> {
    folder().map(|f| f.join("postcards"))
}

/// Saves a finished postcard and returns its file name.
#[tauri::command(async)]
pub fn postcard_keep(day: String, title: String, page: String) -> Result<String, String> {
    let dir = postcards().ok_or("no home folder")?;
    let base = format!("{}-{}", parse::slug(&day), parse::slug(&title));
    let name = (1..100)
        .map(|n| if n == 1 { format!("{base}.html") } else { format!("{base}-{n}.html") })
        .find(|n| !dir.join(n).exists())
        .ok_or("too many")?;
    write_whole(&dir.join(&name), page.as_bytes())?;
    Ok(name)
}

/// Newest first.
#[tauri::command(async)]
pub fn postcard_list() -> Vec<String> {
    let mut all: Vec<_> = postcards()
        .and_then(|d| fs::read_dir(d).ok())
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.path().extension().is_some_and(|x| x == "html"))
        .map(|e| (e.metadata().and_then(|m| m.modified()).ok(), e.file_name().to_string_lossy().into_owned()))
        .collect();
    all.sort_by(|a, b| b.cmp(a));
    all.into_iter().take(8).map(|(_, n)| n).collect()
}

/// Opens one of his postcards in your browser.
#[tauri::command(async)]
pub fn postcard_open(name: String) -> Result<(), String> {
    let path = postcards().ok_or("no home folder")?.join(&name);
    if Path::new(&name).components().count() != 1 || !name.ends_with(".html") || !path.is_file() {
        return Err("no such postcard".into());
    }
    Command::new("explorer.exe").arg(path).spawn().map(|_| ()).map_err(|e| e.to_string())
}

/// Builds the message you send him, with any pictures or files attached.
pub fn message(text: &str, extras: Vec<Value>) -> String {
    let mut content = extras;
    content.push(json!({ "type": "text", "text": text }));
    json!({ "type": "user", "message": { "role": "user", "content": content } }).to_string() + "\n"
}
