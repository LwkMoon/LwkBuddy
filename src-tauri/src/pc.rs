//! What he can do on this PC when you ask: open apps, find files, look for what fills the disk,
//! and keep pictures. He only opens or removes things from a list he has just shown you.

use crate::mind::NO_WINDOW;
use serde::{Deserialize, Serialize};
use std::{
    collections::VecDeque,
    fs::{self, Metadata},
    os::windows::{fs::MetadataExt, process::CommandExt},
    path::{Path, PathBuf},
    process::Command,
    sync::Mutex,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tauri::{ipc::{InvokeBody, Request}, AppHandle, Manager};
use windows::{
    core::{w, PCWSTR, PWSTR},
    Win32::{
        System::Com::{CoInitializeEx, CoTaskMemFree, COINIT_MULTITHREADED},
        UI::Shell::*,
    },
};

// ---- Apps --------------------------------------------------------------------

/// Name and Windows' own id for every app in the Start menu.
static APPS: Mutex<Vec<(String, String)>> = Mutex::new(Vec::new());

unsafe fn text(p: PWSTR) -> String {
    let s = p.to_string().unwrap_or_default();
    CoTaskMemFree(Some(p.0 as _));
    s
}

fn installed() -> windows::core::Result<Vec<(String, String)>> {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let folder: IShellItem = SHCreateItemFromParsingName(w!("shell:AppsFolder"), None)?;
        let items: IEnumShellItems = folder.BindToHandler(None, &BHID_EnumItems)?;
        let mut out = Vec::new();
        loop {
            let (mut one, mut got) = ([None], 0);
            if items.Next(&mut one, Some(&mut got)).is_err() || got == 0 {
                return Ok(out);
            }
            let Some(item) = one[0].take() else { return Ok(out) };
            if let (Ok(name), Ok(id)) = (item.GetDisplayName(SIGDN_NORMALDISPLAY), item.GetDisplayName(SIGDN_PARENTRELATIVEPARSING)) {
                out.push((text(name), text(id)));
            }
        }
    }
}

/// Their names. The place in the list is what `app_open` takes.
#[tauri::command(async)]
pub fn apps() -> Vec<String> {
    let list = installed().unwrap_or_default();
    let names = list.iter().map(|(n, _)| n.clone()).collect();
    *APPS.lock().unwrap() = list;
    names
}

/// Opens a place where you can tell Moon something, with your words already in it where that is possible.
/// Nothing is sent from here: you still press send there yourself.
#[tauri::command]
pub fn tell_moon(place: String, words: String) -> bool {
    explorer(told(&place, &words).as_ref())
}

fn told(place: &str, words: &str) -> String {
    if place == "dm" {
        return "https://ig.me/m/lwk.devv".into();
    }
    // A link can only be so long.
    let words: String = words.chars().take(900).flat_map(|c| c.to_string().into_bytes()).map(|b| if b.is_ascii_alphanumeric() { (b as char).to_string() } else { format!("%{b:02X}") }).collect();
    format!("https://github.com/LwkMoon/LwkBuddy/issues/new?template=feedback.yml&words={words}")
}

fn explorer(arg: &std::ffi::OsStr) -> bool {
    Command::new("explorer.exe").arg(arg).spawn().is_ok()
}

#[tauri::command(async)]
pub fn app_open(id: usize) -> bool {
    let Some((_, app)) = APPS.lock().unwrap().get(id).cloned() else { return false };
    explorer(format!("shell:AppsFolder\\{app}").as_ref())
}

/// Only plain https addresses.
fn plain_site(site: &str) -> bool {
    let host = site.split('/').next().unwrap_or("");
    host.contains('.') && !host.starts_with(['.', '-']) && site.len() < 200
        && host.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-'))
        && site.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_' | '/' | '~'))
}

#[tauri::command(async)]
pub fn site_open(site: String) -> bool {
    plain_site(&site) && explorer(format!("https://{site}").as_ref())
}

// ---- Files -------------------------------------------------------------------

/// The files he showed you last. Nothing outside this list can be opened.
static SHOWN: Mutex<Vec<PathBuf>> = Mutex::new(Vec::new());

#[derive(Deserialize, Default)]
pub struct Wanted {
    words: Vec<String>,
    exts: Vec<String>,
    /// Milliseconds since 1970, like in the page.
    from: Option<u64>,
    to: Option<u64>,
}

#[derive(Serialize, Debug)]
pub struct Found {
    id: usize,
    name: String,
    folder: String,
    at: u64,
}

fn millis(t: std::io::Result<SystemTime>) -> u64 {
    t.ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map_or(0, |d| d.as_millis() as u64)
}

const HIDDEN: u32 = 2;
/// Kept in the cloud only, so it takes no room here and opening it would download it.
const CLOUD: u32 = 0x0040_0000 | 0x1000;

fn search(root: &Path, want: &Wanted, patience: Duration) -> Vec<(u64, PathBuf)> {
    let (start, mut out, mut until) = (Instant::now(), Vec::new(), patience);
    let mut rooms = VecDeque::from([root.to_path_buf()]);
    // "reasons" should find "reason" as well.
    let words: Vec<&str> = want.words.iter().map(|w| if w.len() > 4 { w.trim_end_matches('s') } else { w }).collect();
    while let Some(room) = rooms.pop_front() {
        if start.elapsed() > until {
            break;
        }
        let inside_of = room.file_name().map(|n| n.to_string_lossy().to_lowercase()).unwrap_or_default();
        let mut likely = Vec::new();
        for e in fs::read_dir(&room).into_iter().flatten().flatten() {
            let (Ok(kind), Ok(meta)) = (e.file_type(), e.metadata()) else { continue };
            let name = e.file_name().to_string_lossy().to_lowercase();
            if kind.is_symlink() || meta.file_attributes() & HIDDEN != 0 || name.starts_with('.') {
                continue;
            }
            if kind.is_dir() {
                if !matches!(name.as_str(), "appdata" | "node_modules" | "target" | "__pycache__" | "venv") {
                    if words.iter().any(|w| name.contains(w)) { likely.push(e.path()) } else { rooms.push_back(e.path()) }
                }
                continue;
            }
            let ext = name.rsplit_once('.').map_or("", |(_, x)| x);
            // A download keeps the date it was made, so the day it arrived counts as well.
            let (changed, made) = (millis(meta.modified()), millis(meta.created()));
            let inside = |t: u64| want.from.is_none_or(|f| t >= f) && want.to.is_none_or(|l| t < l);
            if (want.exts.is_empty() || want.exts.iter().any(|x| x == ext))
                && words.iter().all(|w| name.contains(w) || (room != root && inside_of.contains(w)))
                && (inside(changed) || inside(made))
            {
                // Several words in one name is hardly a coincidence, so look around a little more and leave it at that.
                if out.is_empty() && words.len() > 1 { until = until.min(start.elapsed() + Duration::from_secs(3)); }
                out.push((changed.max(made), e.path()));
            }
        }
        // A folder with the right name goes first.
        for l in likely { rooms.push_front(l); }
    }
    out.sort_by(|a, b| b.0.cmp(&a.0));
    out.truncate(25);
    out
}

fn show(files: Vec<(u64, PathBuf)>) -> Vec<Found> {
    let home = std::env::var("USERPROFILE").unwrap_or_default();
    // Numbers are never used twice, so an old card can't open a newer file.
    let mut shown = SHOWN.lock().unwrap();
    let out = files.iter().enumerate().map(|(i, (at, p))| Found {
        id: shown.len() + i,
        at: *at,
        name: p.file_name().unwrap_or_default().to_string_lossy().into(),
        folder: p.parent().map(|f| f.display().to_string().replace(&home, "~")).unwrap_or_default(),
    }).collect();
    shown.extend(files.into_iter().map(|f| f.1));
    out
}

/// Looks through your own folders by name, kind and date. Never inside the files.
#[tauri::command(async)]
pub fn find_files(want: Wanted) -> Vec<Found> {
    let Some(home) = std::env::var_os("USERPROFILE") else { return Vec::new() };
    show(search(Path::new(&home), &want, Duration::from_secs(20)))
}

fn reveal(path: &Path) -> bool {
    Command::new("explorer.exe").raw_arg(format!("/select,\"{}\"", path.display())).spawn().is_ok()
}

/// Documents and pictures open. Anything that could run is only shown in its folder.
fn harmless(path: &Path) -> bool {
    let ext = path.extension().unwrap_or_default().to_string_lossy().to_lowercase();
    matches!(ext.as_str(), "pdf" | "txt" | "md" | "csv" | "doc" | "docx" | "ppt" | "pptx" | "xls" | "xlsx" | "odt" | "rtf" | "epub"
        | "png" | "jpg" | "jpeg" | "gif" | "webp" | "bmp" | "heic" | "mp4" | "mov" | "mkv" | "webm" | "avi" | "mp3" | "wav" | "m4a" | "flac" | "ogg" | "zip")
}

#[tauri::command(async)]
pub fn found_open(id: usize, folder: bool) -> bool {
    let Some(path) = SHOWN.lock().unwrap().get(id).cloned() else { return false };
    if folder || !harmless(&path) { reveal(&path) } else { explorer(path.as_os_str()) }
}

/// A file his brain found for you: only ever shown in its folder, never opened.
#[tauri::command(async)]
pub fn pc_show(path: String) -> bool {
    let path = PathBuf::from(path.trim().trim_matches('"').replace('/', "\\"));
    path.is_absolute() && !path.to_string_lossy().contains('"') && path.exists() && reveal(&path)
}

/// Saves a screenshot or a clip he made into your Pictures.
#[tauri::command(async)]
pub fn keep_picture(app: AppHandle, request: Request<'_>) -> Result<Found, String> {
    let InvokeBody::Raw(bytes) = request.body() else { return Err("no picture".into()) };
    let kind = request.headers().get("kind").and_then(|v| v.to_str().ok()).unwrap_or("");
    let (folder, ext) = match kind {
        "shot" => ("Screenshots", "png"),
        "card" => ("LwkBuddy", "png"),
        "gif" => ("LwkBuddy", "gif"),
        "mp4" => ("LwkBuddy", "mp4"),
        "webm" => ("LwkBuddy", "webm"),
        _ => return Err("unknown kind".into()),
    };
    let folder = app.path().picture_dir().map_err(|e| e.to_string())?.join(folder);
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let stamp = request.headers().get("stamp").and_then(|v| v.to_str().ok()).unwrap_or("now");
    let stamp: String = stamp.chars().filter(|c| c.is_ascii_digit() || *c == '-').take(24).collect();
    let path = (1..).map(|n| folder.join(format!("lwk-{stamp}{}.{ext}", if n > 1 { format!("-{n}") } else { String::new() }))).find(|p| !p.exists()).unwrap();
    fs::write(&path, bytes).map_err(|e| e.to_string())?;
    show(vec![(millis(Ok(SystemTime::now())), path)]).pop().ok_or("gone".into())
}

// ---- What fills the disk -----------------------------------------------------

/// Anything smaller is not worth telling you about.
const HEAVY: u64 = 150 << 20;
/// These make sense as a whole, so he does not look for the biggest file inside.
const WHOLE: [&str; 16] = ["node_modules", "target", ".cargo", ".rustup", ".gradle", ".nuget", "npm-cache", "pip", "cache", "code cache", "temp", "packages", "steamapps", ".git", "docker", "cacheddata"];

struct Node {
    path: PathBuf,
    size: u64,
    file: bool,
    big: Vec<Node>,
}

#[derive(Serialize, Clone)]
pub struct Hog {
    id: usize,
    name: String,
    path: String,
    size: u64,
    /// folder, file, mine (a file of yours he could move to the bin), temp or bin
    kind: &'static str,
}

#[derive(Serialize)]
pub struct Case {
    hogs: Vec<Hog>,
    looked: u64,
    seconds: u64,
    /// He ran out of patience before seeing everything.
    cut: bool,
}

/// What `disk_clean` may touch: exactly what he showed you.
static HOGS: Mutex<Vec<(PathBuf, &'static str)>> = Mutex::new(Vec::new());

fn weight(m: &Metadata) -> u64 {
    if m.file_attributes() & CLOUD != 0 { 0 } else { m.len() }
}

fn weigh(path: PathBuf, until: Instant, seen: &mut u64) -> Node {
    let mut node = Node { size: 0, file: false, big: Vec::new(), path };
    if Instant::now() > until {
        return node;
    }
    for e in fs::read_dir(&node.path).into_iter().flatten().flatten() {
        let Ok(kind) = e.file_type() else { continue };
        if kind.is_symlink() {
            continue;
        }
        let kid = if kind.is_dir() {
            weigh(e.path(), until, seen)
        } else {
            *seen += 1;
            let size = e.metadata().map_or(0, |m| weight(&m));
            if size < HEAVY {
                node.size += size;
                continue;
            }
            Node { path: e.path(), size, file: true, big: Vec::new() }
        };
        node.size += kid.size;
        if kid.size >= HEAVY {
            node.big.push(kid);
        }
    }
    node
}

/// Goes down to the thing that is really big: a folder is only named when no few things inside explain it.
fn suspects(n: Node, out: &mut Vec<Node>) {
    if n.size < HEAVY {
        return;
    }
    let name = n.path.file_name().unwrap_or_default().to_string_lossy().to_lowercase();
    let explained: u64 = n.big.iter().map(|k| k.size).sum();
    if n.file || WHOLE.contains(&name.as_str()) || explained * 2 < n.size {
        out.push(n);
    } else {
        n.big.into_iter().for_each(|k| suspects(k, out));
    }
}

/// Where he looks, in order: your own folders first, because that is what you can do something about.
/// Slow disks run out of time long before the end. Loose files come back separately.
fn rounds(drive: &Path, home: &Path) -> (VecDeque<PathBuf>, Vec<Node>) {
    // Windows itself is off limits, and the bin is counted by Windows.
    let skip = ["windows", "$recycle.bin", "system volume information", "recovery"];
    let (mut dirs, mut files) = (Vec::new(), Vec::new());
    for (rank, place) in [(0, home), (3, home.parent().unwrap_or(home)), (4, drive)] {
        for e in fs::read_dir(place).into_iter().flatten().flatten() {
            let (path, name) = (e.path(), e.file_name().to_string_lossy().to_lowercase());
            let Ok(kind) = e.file_type() else { continue };
            // Folders that hold your home were opened up already.
            if kind.is_symlink() || (rank == 4 && skip.contains(&name.as_str())) || home.starts_with(&path) {
                continue;
            }
            if kind.is_dir() {
                let first = ["downloads", "videos", "documents", "desktop", "pictures"].contains(&name.as_str());
                dirs.push((if rank == 0 && !first { if name == "appdata" { 2 } else { 1 } } else { rank }, path));
            } else if let Ok(m) = e.metadata() {
                files.push(Node { path, size: weight(&m), file: true, big: Vec::new() });
            }
        }
    }
    dirs.sort_by_key(|d| d.0);
    (dirs.into_iter().map(|d| d.1).collect(), files)
}

/// Walks the Windows drive and names the biggest things on it. Reads sizes only.
#[tauri::command(async)]
pub fn disk_look() -> Case {
    let (start, until) = (Instant::now(), Instant::now() + Duration::from_secs(150));
    let drive = PathBuf::from(format!("{}\\", std::env::var("SystemDrive").unwrap_or("C:".into())));
    let home = std::env::var_os("USERPROFILE").map(PathBuf::from).unwrap_or_default();
    let (jobs, loose) = rounds(&drive, &home);
    let mut found = Vec::new();
    loose.into_iter().for_each(|n| suspects(n, &mut found));
    let jobs = Mutex::new(jobs);
    // Two pairs of eyes, so the PC stays usable.
    let looked: u64 = std::thread::scope(|s| {
        let team: Vec<_> = (0..2).map(|_| s.spawn(|| {
            let (mut seen, mut mine) = (0, Vec::new());
            loop {
                let Some(next) = jobs.lock().unwrap().pop_front() else { return (seen, mine) };
                mine.push(weigh(next, until, &mut seen));
            }
        })).collect();
        team.into_iter().filter_map(|t| t.join().ok()).map(|(seen, mine)| {
            mine.into_iter().for_each(|n| suspects(n, &mut found));
            seen
        }).sum()
    });
    let temp = std::env::temp_dir();
    let mut hogs: Vec<(PathBuf, u64, &'static str)> = found.into_iter().map(|n| {
        let kind = if n.path == temp || Some(n.path.as_path()) == temp.parent().map(|p| p.join("Temp")).as_deref() { "temp" }
            else if n.file && n.path.starts_with(&home) && !n.path.starts_with(home.join("AppData")) { "mine" }
            else if n.file { "file" } else { "folder" };
        (n.path, n.size, kind)
    }).collect();
    unsafe {
        let mut bin = SHQUERYRBINFO { cbSize: std::mem::size_of::<SHQUERYRBINFO>() as u32, ..Default::default() };
        if SHQueryRecycleBinW(PCWSTR::null(), &mut bin).is_ok() && bin.i64Size > 20 << 20 {
            hogs.push((PathBuf::from("Recycle Bin"), bin.i64Size as u64, "bin"));
        }
    }
    hogs.sort_by(|a, b| b.1.cmp(&a.1));
    hogs.truncate(14);
    *HOGS.lock().unwrap() = hogs.iter().map(|(p, _, k)| (p.clone(), *k)).collect();
    let home = home.display().to_string();
    let hogs = hogs.into_iter().enumerate().map(|(id, (p, size, kind))| Hog {
        id, size, kind,
        name: p.file_name().unwrap_or(p.as_os_str()).to_string_lossy().into(),
        path: p.display().to_string().replace(&home, "~"),
    }).collect();
    Case { hogs, looked, seconds: start.elapsed().as_secs(), cut: Instant::now() > until }
}

#[tauri::command(async)]
pub fn disk_show(id: usize) -> bool {
    match HOGS.lock().unwrap().get(id) {
        Some((_, "bin")) => explorer("shell:RecycleBinFolder".as_ref()),
        Some((p, _)) => reveal(p),
        None => false,
    }
}

/// Deletes files nobody has touched for a week. Whatever is in use stays. Returns the bytes freed.
fn sweep(folder: &Path, before: SystemTime) -> u64 {
    let mut freed = 0;
    for e in fs::read_dir(folder).into_iter().flatten().flatten() {
        let (Ok(kind), Ok(m)) = (e.file_type(), e.metadata()) else { continue };
        if kind.is_symlink() {
            continue;
        }
        if kind.is_dir() {
            freed += sweep(&e.path(), before);
            // Goes only if it is empty and old.
            if m.modified().is_ok_and(|t| t < before) {
                let _ = fs::remove_dir(e.path());
            }
        } else if m.modified().is_ok_and(|t| t < before) && m.created().is_ok_and(|t| t < before) && fs::remove_file(e.path()).is_ok() {
            freed += m.len();
        }
    }
    freed
}

/// After you said yes to this exact thing. Returns the bytes freed, or None if nothing happened.
/// Your own files only ever go to the Recycle Bin.
#[tauri::command(async)]
pub fn disk_clean(id: usize) -> Option<u64> {
    let (path, kind) = HOGS.lock().unwrap().get(id).cloned()?;
    match kind {
        "temp" => Some(sweep(&path, SystemTime::now() - Duration::from_secs(7 * 24 * 3600))),
        "bin" => unsafe { SHEmptyRecycleBinW(None, PCWSTR::null(), SHERB_NOCONFIRMATION | SHERB_NOPROGRESSUI | SHERB_NOSOUND).ok().map(|_| 0) },
        "mine" => unsafe {
            let from: Vec<u16> = path.as_os_str().to_string_lossy().encode_utf16().chain([0, 0]).collect();
            let mut job = SHFILEOPSTRUCTW {
                wFunc: FO_DELETE,
                pFrom: PCWSTR(from.as_ptr()),
                // If it is too big for the bin, Windows asks you itself before anything is lost.
                fFlags: (FOF_ALLOWUNDO | FOF_NOCONFIRMATION | FOF_WANTNUKEWARNING).0 as u16,
                ..Default::default()
            };
            (SHFileOperationW(&mut job) == 0 && !job.fAnyOperationsAborted.as_bool() && !path.exists()).then_some(0)
        },
        _ => None,
    }
}

/// Runs `cmd` quietly after this program has closed.
pub fn afterwards(line: &str) {
    let _ = Command::new("cmd.exe").raw_arg(format!("/d /c ping -n 4 127.0.0.1 >nul & {line}")).creation_flags(NO_WINDOW).current_dir(std::env::temp_dir()).spawn();
}

#[cfg(test)]
mod tests {
    use super::*;

    fn room(name: &str) -> PathBuf {
        let p = std::env::temp_dir().join(format!("lwk-test-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&p);
        fs::create_dir_all(&p).unwrap();
        p
    }

    /// A file that claims a size without using the disk.
    fn heavy(path: &Path, mb: u64) {
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        let _ = fs::File::create(path);
        let _ = Command::new("fsutil").args(["sparse", "setflag"]).arg(path).creation_flags(NO_WINDOW).output();
        fs::OpenOptions::new().write(true).open(path).unwrap().set_len(mb << 20).unwrap();
    }

    #[test]
    fn finds_by_name_kind_and_day() {
        let r = room("find");
        for f in ["Essay final.pdf", "essay.docx", "deep/er/notes essay.pdf", "node_modules/essay.pdf", ".secret/essay.pdf"] {
            fs::create_dir_all(r.join(f).parent().unwrap()).unwrap();
            fs::write(r.join(f), "x").unwrap();
        }
        let names = |w: Wanted| { let mut n: Vec<_> = search(&r, &w, Duration::from_secs(5)).into_iter().map(|f| f.1.file_name().unwrap().to_string_lossy().into_owned()).collect(); n.sort(); n };
        let pdf = || Wanted { words: vec!["essay".into()], exts: vec!["pdf".into()], ..Default::default() };
        assert_eq!(names(pdf()), ["Essay final.pdf", "notes essay.pdf"]);
        assert!(names(Wanted { to: Some(1000), ..pdf() }).is_empty());
        assert_eq!(names(Wanted { from: Some(1000), words: vec!["essay".into(), "final".into()], ..Default::default() }), ["Essay final.pdf"]);
        fs::create_dir_all(r.join("a/The Reasons We Give")).unwrap();
        fs::write(r.join("a/The Reasons We Give/kindle.pdf"), "x").unwrap();
        assert_eq!(names(Wanted { words: vec!["reasons".into(), "give".into()], exts: vec!["pdf".into()], ..Default::default() }), ["kindle.pdf"]);
        fs::remove_dir_all(r).unwrap();
        // Set LWK_FIND to a few words to time it on your own folders.
        if let Ok(w) = std::env::var("LWK_FIND") {
            let t = Instant::now();
            let all = search(Path::new(&std::env::var("USERPROFILE").unwrap()), &Wanted { words: w.split(' ').map(String::from).collect(), exts: vec!["pdf".into(), "epub".into()], ..Default::default() }, Duration::from_secs(20));
            println!("{:?} {all:#?}", t.elapsed());
        }
    }

    #[test]
    fn looks_at_your_things_first() {
        let r = std::env::temp_dir().join(format!("lwk-rounds-{}", std::process::id()));
        for d in ["Users/me/AppData", "Users/me/Downloads", "Users/me/code", "Users/guest", "Program Files", "Windows"] { fs::create_dir_all(r.join(d)).unwrap(); }
        fs::write(r.join("page.sys"), "x").unwrap();
        let (dirs, files) = rounds(&r, &r.join("Users/me"));
        let names: Vec<_> = dirs.iter().map(|p| p.file_name().unwrap().to_string_lossy().into_owned()).collect();
        assert_eq!(names, ["Downloads", "code", "AppData", "guest", "Program Files"]);
        assert_eq!(files.len(), 1);
        fs::remove_dir_all(&r).unwrap();
    }

    #[test]
    fn names_the_real_culprit() {
        let r = room("disk");
        heavy(&r.join("videos/holiday/film.mp4"), 900);
        heavy(&r.join("app/node_modules/a.bin"), 200);
        for i in 0..4 { heavy(&r.join(format!("photos/{i}.raw")), 100); }
        fs::write(r.join("small.txt"), "x").unwrap();
        let mut out = Vec::new();
        let mut seen = 0;
        suspects(weigh(r.clone(), Instant::now() + Duration::from_secs(9), &mut seen), &mut out);
        let mut names: Vec<_> = out.iter().map(|n| (n.path.file_name().unwrap().to_string_lossy().into_owned(), n.size >> 20)).collect();
        names.sort();
        assert_eq!(names, [("film.mp4".into(), 900), ("node_modules".into(), 200), ("photos".to_string(), 400)]);
        assert_eq!(seen, 7);
        fs::remove_dir_all(r).unwrap();
    }

    #[test]
    fn sweeps_only_old_files() {
        let r = room("sweep");
        fs::create_dir_all(r.join("a")).unwrap();
        fs::write(r.join("a/file"), "12345").unwrap();
        assert_eq!(sweep(&r, SystemTime::now() - Duration::from_secs(60)), 0);
        assert!(r.join("a/file").exists());
        assert_eq!(sweep(&r, SystemTime::now() + Duration::from_secs(60)), 5);
        assert!(!r.join("a").exists() && r.exists());
        fs::remove_dir_all(r).unwrap();
    }

    #[test]
    fn opens_nothing_he_did_not_show() {
        assert!(!app_open(9999) && !found_open(9999, false) && !disk_show(9999) && disk_clean(9999).is_none());
        assert!(plain_site("youtube.com") && plain_site("github.com/LwkMoon"));
        for bad in ["", "youtube", "a b.com", "x.com?q=1", "x.com:80", "file:///c", "\\\\x.com", "user@x.com", ".com"] { assert!(!plain_site(bad), "{bad}"); }
        assert_eq!(told("dm", "hi"), "https://ig.me/m/lwk.devv");
        assert!(told("git", "add a hat & \"é\"\n#1").ends_with("&words=add%20a%20hat%20%26%20%22%C3%A9%22%0A%231"));
        assert!(harmless(Path::new("a.PDF")) && !harmless(Path::new("a.pdf.exe")) && !harmless(Path::new("a.lnk")));
    }

    #[test]
    fn knows_the_apps() {
        let all = installed().unwrap();
        assert!(all.len() > 5 && all.iter().all(|(n, id)| !n.is_empty() && !id.is_empty()));
    }
}
