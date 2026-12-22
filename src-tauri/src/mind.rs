//! His brain: the Claude Code already on this PC, signed in by its owner.
//! It runs only while you are chatting, with no tools, so it can talk but never touch anything.

use serde::Serialize;
use serde_json::{json, Value};
use std::{
    fs,
    io::{BufRead, BufReader, Write},
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::{Child, ChildStdin, Command, Stdio},
    sync::{Arc, Mutex},
    time::{Duration, Instant, SystemTime},
};
use tauri::{AppHandle, Emitter, State};

pub const NO_WINDOW: u32 = 0x0800_0000;
const NEW_CONSOLE: u32 = 0x0000_0010;
const REST_AFTER: Duration = Duration::from_secs(5 * 60);
const RECALL: usize = 14; // past exchanges he is reminded of when he wakes up
pub const PERSONA: &str = include_str!("persona.md");

struct Running {
    id: u64,
    model: String,
    child: Child,
    stdin: ChildStdin,
}

#[derive(Default)]
struct Inner {
    running: Option<Running>,
    next: u64,
    used: Option<Instant>,
    busy: bool,
}

#[derive(Default, Clone)]
pub struct Mind(Arc<Mutex<Inner>>);

#[derive(Serialize, Clone)]
struct Thought {
    run: u64,
    kind: &'static str,
    text: String,
}

pub fn folder() -> Option<PathBuf> {
    std::env::var_os("USERPROFILE").map(|h| PathBuf::from(h).join(".lwkbuddy"))
}

fn memory_path() -> Option<PathBuf> {
    folder().map(|f| f.join("memory.md"))
}

fn newest(found: Vec<PathBuf>) -> Option<PathBuf> {
    found.into_iter().max_by_key(|p| p.metadata().and_then(|m| m.modified()).unwrap_or(SystemTime::UNIX_EPOCH))
}

/// Looks for `claude.exe` up to `depth` folders down.
fn search(dir: &Path, depth: u8, found: &mut Vec<PathBuf>) {
    let exe = dir.join("claude.exe");
    if exe.is_file() {
        found.push(exe);
        return;
    }
    if depth == 0 {
        return;
    }
    for entry in fs::read_dir(dir).into_iter().flatten().flatten() {
        if entry.file_type().map(|t| t.is_dir()).unwrap_or(false) {
            search(&entry.path(), depth - 1, found);
        }
    }
}

/// A normal install if there is one, otherwise the copy that ships with the desktop app.
pub fn find_claude() -> Option<PathBuf> {
    let home = PathBuf::from(std::env::var_os("USERPROFILE")?);
    let on_path = std::env::var_os("PATH")
        .map(|p| std::env::split_paths(&p).map(|d| d.join("claude.exe")).collect::<Vec<_>>())
        .unwrap_or_default();
    if let Some(p) = on_path.into_iter().chain([home.join(".local/bin/claude.exe")]).find(|p| p.is_file()) {
        return Some(p);
    }
    let mut found = Vec::new();
    for (var, sub) in [("LOCALAPPDATA", "Claude-Data"), ("APPDATA", "Claude\\claude-code")] {
        if let Some(root) = std::env::var_os(var).map(|r| PathBuf::from(r).join(sub)) {
            if sub == "Claude-Data" {
                for app in fs::read_dir(&root).into_iter().flatten().flatten() {
                    search(&app.path().join("claude-code"), 2, &mut found);
                }
            } else {
                search(&root, 2, &mut found);
            }
        }
    }
    newest(found)
}

/// Only your own Claude sign-in is ever used. Dropping inherited settings also means a stray
/// API key can never turn chatting into a separate bill.
pub fn command(exe: &Path) -> Command {
    let mut c = Command::new(exe);
    for (key, _) in std::env::vars_os() {
        let k = key.to_string_lossy().to_uppercase();
        if (k.starts_with("CLAUDE") || k.starts_with("ANTHROPIC")) && k != "CLAUDE_CONFIG_DIR" {
            c.env_remove(&key);
        }
    }
    // So his own chats are never mistaken for your work.
    c.env("LWKBUDDY_CHAT", "1");
    c
}

pub fn clip(s: &str, max: usize) -> &str {
    match s.char_indices().nth(max) {
        Some((i, _)) => &s[..i],
        None => s,
    }
}

fn recent_chat() -> String {
    let Some(text) = folder().and_then(|f| fs::read_to_string(f.join("chat.jsonl")).ok()) else { return String::new() };
    let lines: Vec<&str> = text.lines().collect();
    let mut out = String::new();
    for l in &lines[lines.len().saturating_sub(RECALL)..] {
        if let Ok(v) = serde_json::from_str::<Value>(l) {
            let (you, him) = (v["you"].as_str().unwrap_or(""), v["him"].as_str().unwrap_or(""));
            out += &format!("[{}]\nthem: {}\nyou: {}\n", v["at"].as_str().unwrap_or(""), clip(you, 600), clip(him, 600));
        }
    }
    out
}

fn prompt() -> String {
    let mut p = PERSONA.to_string();
    let memory = memory_path().and_then(|m| fs::read_to_string(m).ok()).unwrap_or_default();
    if !memory.trim().is_empty() {
        p += &format!("\n# What you remember about them\n{}\n", clip(&memory, 9000));
    }
    let chat = recent_chat();
    if !chat.is_empty() {
        p += &format!("\n# Your last few conversations\n{chat}");
    }
    p
}

fn start(app: &AppHandle, mind: &Mind, inner: &mut Inner, model: &str) -> Result<(), String> {
    let exe = find_claude().ok_or("missing")?;
    let home = folder().ok_or("missing")?;
    let room = home.join("mind");
    fs::create_dir_all(&room).map_err(|e| e.to_string())?;
    let file = room.join("prompt.md");
    fs::write(&file, prompt()).map_err(|e| e.to_string())?;

    let mut child = command(&exe)
        .args(["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose"])
        .args(["--include-partial-messages", "--no-session-persistence", "--safe-mode", "--strict-mcp-config"])
        .args(["--tools", "", "--effort", "low", "--model", model, "--system-prompt-file"])
        .arg(&file)
        .current_dir(&room)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .creation_flags(NO_WINDOW)
        .spawn()
        .map_err(|e| e.to_string())?;

    inner.next += 1;
    let id = inner.next;
    let stdin = child.stdin.take().ok_or("no stdin")?;
    let stdout = child.stdout.take().ok_or("no stdout")?;
    inner.running = Some(Running { id, model: model.into(), child, stdin });

    let (app, mind) = (app.clone(), mind.clone());
    std::thread::spawn(move || {
        let tell = |kind, text: &str| {
            let _ = app.emit("mind", Thought { run: id, kind, text: text.into() });
        };
        for line in BufReader::new(stdout).lines().map_while(Result::ok) {
            let Ok(v) = serde_json::from_str::<Value>(&line) else { continue };
            match v["type"].as_str() {
                Some("stream_event") => {
                    if let Some(t) = v["event"]["delta"]["text"].as_str() {
                        tell("delta", t);
                    }
                }
                Some("rate_limit_event") => {
                    tell("limit", v["rate_limit_info"]["status"].as_str().unwrap_or(""));
                }
                Some("result") => {
                    let mut inner = mind.0.lock().unwrap();
                    inner.busy = false;
                    inner.used = Some(Instant::now());
                    drop(inner);
                    let failed = v["is_error"].as_bool().unwrap_or(false);
                    tell(if failed { "error" } else { "done" }, v["result"].as_str().unwrap_or(""));
                }
                _ => {}
            }
        }
        // The process ended. If it was still the current one and mid-thought, say so.
        let mut inner = mind.0.lock().unwrap();
        if inner.running.as_ref().is_some_and(|r| r.id == id) {
            let was_busy = std::mem::take(&mut inner.busy);
            if let Some(mut r) = inner.running.take() {
                let _ = r.child.wait();
            }
            drop(inner);
            if was_busy {
                tell("error", "stopped");
            }
        }
    });
    Ok(())
}

fn stop(inner: &mut Inner) {
    inner.busy = false;
    if let Some(mut r) = inner.running.take() {
        let _ = r.child.kill();
        let _ = r.child.wait();
    }
}

/// Frees his memory when the conversation has gone quiet. He keeps his notes, so he picks up where you left off.
pub fn rest_when_quiet(mind: Mind) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(20));
        let mut inner = mind.0.lock().unwrap();
        if !inner.busy && inner.running.is_some() && inner.used.is_some_and(|t| t.elapsed() > REST_AFTER) {
            stop(&mut inner);
        }
    });
}

impl Mind {
    pub fn shut_down(&self) {
        stop(&mut self.0.lock().unwrap());
    }
}

/// Sends a message, with any pictures or files you showed him, and returns which run will answer it.
#[tauri::command(async)]
pub fn mind_send(app: AppHandle, mind: State<Mind>, text: String, extras: Vec<Value>, model: String) -> Result<u64, String> {
    let model = match model.as_str() {
        "haiku" | "opus" => model,
        _ => "sonnet".into(),
    };
    let mind = mind.inner().clone();
    let mut inner = mind.0.lock().unwrap();
    if inner.busy || inner.running.as_ref().is_some_and(|r| r.model != model) {
        stop(&mut inner);
    }
    let line = crate::hands::message(&text, extras);
    // A process that died quietly only shows up when we write to it, so allow one fresh start.
    for _ in 0..2 {
        if inner.running.is_none() {
            start(&app, &mind, &mut inner, &model)?;
        }
        let r = inner.running.as_mut().unwrap();
        if r.stdin.write_all(line.as_bytes()).and_then(|_| r.stdin.flush()).is_ok() {
            let id = r.id;
            inner.busy = true;
            inner.used = Some(Instant::now());
            return Ok(id);
        }
        stop(&mut inner);
    }
    Err("stopped".into())
}

/// Interrupts him mid-sentence.
#[tauri::command(async)]
pub fn mind_stop(mind: State<Mind>) {
    stop(&mut mind.0.lock().unwrap());
}

/// "ready", "signed-out" or "missing".
#[tauri::command(async)]
pub fn mind_status() -> &'static str {
    let Some(exe) = find_claude() else { return "missing" };
    let out = command(&exe).args(["auth", "status"]).stdin(Stdio::null()).stderr(Stdio::null()).creation_flags(NO_WINDOW).output();
    let signed_in = out
        .ok()
        .and_then(|o| serde_json::from_slice::<Value>(&o.stdout).ok())
        .and_then(|v| v["loggedIn"].as_bool())
        .unwrap_or(false);
    if signed_in { "ready" } else { "signed-out" }
}

/// Opens Claude Code's own sign-in, in its own window. He never sees any of it.
#[tauri::command(async)]
pub fn mind_sign_in() -> Result<(), String> {
    let exe = find_claude().ok_or("missing")?;
    command(&exe).args(["auth", "login", "--claudeai"]).creation_flags(NEW_CONSOLE).spawn().map(|_| ()).map_err(|e| e.to_string())
}

/// Writes down a finished exchange and anything he wants to remember.
#[tauri::command(async)]
pub fn mind_keep(you: String, him: String, at: String, day: String, facts: Vec<String>) -> Result<(), String> {
    let home = folder().ok_or("no home folder")?;
    fs::create_dir_all(&home).map_err(|e| e.to_string())?;
    let add = |name: &str, text: String| {
        fs::OpenOptions::new().create(true).append(true).open(home.join(name)).and_then(|mut f| f.write_all(text.as_bytes()))
    };
    add("chat.jsonl", json!({ "at": at, "you": you, "him": him }).to_string() + "\n").map_err(|e| e.to_string())?;
    let known = fs::read_to_string(home.join("memory.md")).unwrap_or_default().to_lowercase();
    for fact in facts.iter().take(2) {
        let fact = clip(fact.trim(), 240).replace(['\n', '\r'], " ");
        if !fact.is_empty() && !known.contains(&fact.to_lowercase()) {
            add("memory.md", format!("- {fact} ({day})\n")).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

#[derive(Serialize)]
pub struct Past {
    chats: usize,
    since: String,
}

/// How much you two have talked so far, and since which day.
#[tauri::command(async)]
pub fn mind_past() -> Past {
    let log = folder().and_then(|f| fs::read_to_string(f.join("chat.jsonl")).ok()).unwrap_or_default();
    let first = log.lines().next().and_then(|l| serde_json::from_str::<Value>(l).ok());
    let since = first.and_then(|v| v["at"].as_str().map(|a| clip(a, 10).to_string())).unwrap_or_default();
    Past { chats: log.lines().count(), since }
}

/// Opens his notes in your text editor, so you can read, fix or delete anything.
#[tauri::command(async)]
pub fn mind_open_memory() -> Result<(), String> {
    let path = memory_path().ok_or("no home folder")?;
    if !path.exists() {
        fs::create_dir_all(path.parent().unwrap()).map_err(|e| e.to_string())?;
        fs::write(&path, "").map_err(|e| e.to_string())?;
    }
    Command::new("notepad.exe").arg(path).spawn().map(|_| ()).map_err(|e| e.to_string())
}
