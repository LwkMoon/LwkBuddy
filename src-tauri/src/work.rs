//! How he hears about your Claude Code sessions.
//!
//! Claude Code runs `lwkbuddy.exe hook` on certain events. That tiny run passes the event to the
//! buddy already on screen over a local connection guarded by a random key, then exits. If he is
//! not running it exits straight away, so Claude Code never waits on him.

use crate::hooks::{clip, describe, is_ours, rewrite};
use crate::mind::folder;
use serde::Serialize;
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    fs,
    io::{BufRead, BufReader, Read, Write},
    net::{Ipv4Addr, SocketAddr, TcpListener, TcpStream},
    path::{Path, PathBuf},
    sync::{
        mpsc::{channel, RecvTimeoutError, Sender},
        Arc, Mutex,
    },
    time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter, Manager, State};
use windows_sys::Win32::Security::Cryptography::{BCryptGenRandom, BCRYPT_USE_SYSTEM_PREFERRED_RNG};

const MAX: usize = 16 * 1024 * 1024;
const PATIENCE: Duration = Duration::from_secs(590);

#[derive(Default, Clone)]
pub struct Desk(Arc<Mutex<(u64, HashMap<u64, Sender<Option<bool>>>)>>);

#[derive(Serialize, Clone, Default)]
struct News {
    event: String,
    session: String,
    project: String,
    folder: String,
    /// Notification type or failure reason.
    kind: String,
    message: String,
    /// Background work is still going, so "finished" is not really finished.
    busy: bool,
    ask: Option<Ask>,
}

#[derive(Serialize, Clone)]
struct Ask {
    id: u64,
    tool: String,
    detail: String,
}

// ---- The short-lived side, run by Claude Code -------------------------------

pub fn hook(asking: bool) {
    let _ = pass_on(asking);
}

fn pass_on(asking: bool) -> Option<()> {
    if std::env::var_os("LWKBUDDY_CHAT").is_some() {
        return None;
    }
    let mut body = Vec::new();
    std::io::stdin().take(MAX as u64).read_to_end(&mut body).ok()?;
    let link: Value = serde_json::from_str(&fs::read_to_string(folder()?.join("link.json")).ok()?).ok()?;
    let port = u16::try_from(link["port"].as_u64()?).ok()?;
    let mut s = TcpStream::connect_timeout(&SocketAddr::from((Ipv4Addr::LOCALHOST, port)), Duration::from_millis(250)).ok()?;
    s.write_all(format!("{} {}\n", link["key"].as_str()?, body.len()).as_bytes()).ok()?;
    s.write_all(&body).ok()?;
    if asking {
        let mut reply = String::new();
        s.read_to_string(&mut reply).ok()?;
        print!("{reply}");
        std::io::stdout().flush().ok()?;
    }
    Some(())
}

// ---- The listening side ------------------------------------------------------

fn new_key() -> Option<String> {
    let mut b = [0u8; 24];
    let ok = unsafe { BCryptGenRandom(std::ptr::null_mut(), b.as_mut_ptr(), b.len() as u32, BCRYPT_USE_SYSTEM_PREFERRED_RNG) };
    (ok == 0).then(|| b.iter().map(|x| format!("{x:02x}")).collect())
}

pub fn listen(app: AppHandle, desk: Desk) -> Option<()> {
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).ok()?;
    let key = new_key()?;
    let home = folder()?;
    fs::create_dir_all(&home).ok()?;
    let port = listener.local_addr().ok()?.port();
    fs::write(home.join("link.json"), json!({ "port": port, "key": key }).to_string()).ok()?;
    std::thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            let (app, desk, key) = (app.clone(), desk.clone(), key.clone());
            std::thread::spawn(move || receive(stream, &key, &app, &desk));
        }
    });
    Some(())
}

fn receive(stream: TcpStream, key: &str, app: &AppHandle, desk: &Desk) -> Option<()> {
    stream.set_read_timeout(Some(Duration::from_secs(4))).ok()?;
    let mut reader = BufReader::new(stream);
    let mut first = String::new();
    reader.by_ref().take(120).read_line(&mut first).ok()?;
    let (given, len) = first.trim().split_once(' ')?;
    if given != key {
        return None;
    }
    let len = len.parse::<usize>().ok().filter(|n| *n <= MAX)?;
    let mut body = vec![0; len];
    reader.read_exact(&mut body).ok()?;
    let v: Value = serde_json::from_slice(&body).ok()?;
    let mut news = understand(&v);

    // Questions and plans need a real answer, not a yes or no. Requests too long to show in full,
    // or that arrive while he is hidden, are also left to Claude Code's own prompt.
    let tool = v["tool_name"].as_str().unwrap_or("");
    let (detail, whole) = describe(tool, &v["tool_input"]);
    let visible = app.get_webview_window("buddy").is_some_and(|w| w.is_visible().unwrap_or(false));
    if news.event != "PermissionRequest" || matches!(tool, "AskUserQuestion" | "ExitPlanMode") || !whole || !visible {
        if news.event == "PermissionRequest" {
            news.kind = "question".into();
        }
        let _ = app.emit("work", news);
        return Some(());
    }

    let (send, answer) = channel();
    let id = {
        let mut d = desk.0.lock().unwrap();
        d.0 += 1;
        let id = d.0;
        d.1.insert(id, send);
        id
    };
    news.ask = Some(Ask { id, tool: tool.into(), detail });
    let _ = app.emit("work", news);

    let mut stream = reader.into_inner();
    let _ = stream.set_nonblocking(true);
    let since = Instant::now();
    let decided = loop {
        match answer.recv_timeout(Duration::from_millis(250)) {
            Ok(choice) => break choice,
            Err(RecvTimeoutError::Disconnected) => break None,
            Err(RecvTimeoutError::Timeout) => {
                // You answered in Claude Code instead, so the other end hung up.
                let gone = match stream.peek(&mut [0u8; 1]) {
                    Ok(0) => true,
                    Err(e) => e.kind() != std::io::ErrorKind::WouldBlock,
                    Ok(_) => false,
                };
                if gone || since.elapsed() > PATIENCE {
                    break None;
                }
            }
        }
    };
    desk.0.lock().unwrap().1.remove(&id);
    let _ = app.emit("work-answered", id);
    let _ = stream.set_nonblocking(false);
    if let Some(yes) = decided {
        let decision = if yes {
            json!({ "behavior": "allow" })
        } else {
            json!({ "behavior": "deny", "message": "The user said no to this." })
        };
        let out = json!({ "hookSpecificOutput": { "hookEventName": "PermissionRequest", "decision": decision } });
        stream.write_all(out.to_string().as_bytes()).ok()?;
    }
    Some(())
}

fn understand(v: &Value) -> News {
    let text = |k: &str| v[k].as_str().unwrap_or("").to_string();
    let project = Path::new(&text("cwd")).file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    let message = match v["last_assistant_message"].as_str() {
        Some(m) => clip(m, 1200).0,
        None => clip(v["message"].as_str().unwrap_or(""), 400).0,
    };
    let running = |t: &Value| matches!(t["status"].as_str(), Some("running" | "pending"));
    News {
        event: text("hook_event_name"),
        session: text("session_id"),
        project,
        folder: text("cwd"),
        kind: if v["error"].is_string() { text("error") } else { text("notification_type") },
        message,
        busy: v["background_tasks"].as_array().is_some_and(|t| t.iter().any(running)),
        ask: None,
    }
}

/// Yes, no, or nothing, which hands the question back to Claude Code.
#[tauri::command]
pub fn work_answer(desk: State<Desk>, id: u64, allow: Option<bool>) {
    if let Some(s) = desk.0.lock().unwrap().1.remove(&id) {
        let _ = s.send(allow);
    }
}

// ---- Turning it on and off ---------------------------------------------------

fn settings_file() -> Option<PathBuf> {
    let base = std::env::var_os("CLAUDE_CONFIG_DIR")
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("USERPROFILE").map(|h| PathBuf::from(h).join(".claude")))?;
    Some(base.join("settings.json"))
}

fn read_settings(path: &Path) -> Result<Value, String> {
    match fs::read_to_string(path) {
        Ok(s) if s.trim().is_empty() => Ok(json!({})),
        Ok(s) => serde_json::from_str(s.trim_start_matches('\u{feff}')).map_err(|_| "settings.json could not be read".into()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(json!({})),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command(async)]
pub fn work_watching() -> bool {
    let Some(v) = settings_file().and_then(|p| read_settings(&p).ok()) else { return false };
    v["hooks"]["PermissionRequest"]
        .as_array()
        .is_some_and(|g| g.iter().any(|g| g["hooks"].as_array().is_some_and(|h| h.iter().any(is_ours))))
}

#[tauri::command(async)]
pub fn work_watch(on: bool) -> Result<(), String> {
    let path = settings_file().ok_or("no home folder")?;
    let now = read_settings(&path)?;
    let exe = std::env::current_exe().map_err(|e| e.to_string())?.to_string_lossy().replace('\\', "/");
    let next = rewrite(now.clone(), on.then_some(exe.as_str()))?;
    if next == now {
        return Ok(());
    }
    if path.exists() {
        fs::copy(&path, path.with_extension("json.lwkbuddy-backup")).map_err(|e| e.to_string())?;
    } else if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let tmp = path.with_extension("json.lwkbuddy-tmp");
    fs::write(&tmp, serde_json::to_string_pretty(&next).unwrap_or_default() + "\n").map_err(|e| e.to_string())?;
    fs::rename(&tmp, &path).map_err(|e| e.to_string())
}

/// If he was moved to another folder since you switched this on, point the hooks at his new home.
pub fn keep_linked() {
    if work_watching() {
        let _ = work_watch(true);
    }
}
