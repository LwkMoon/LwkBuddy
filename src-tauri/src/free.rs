//! His free brain: OpenRouter's free models, under a free account of your own. You sign in on their
//! page, in your browser. He gets a key for that account, and Windows keeps it for him.

use crate::{
    mind::{self, NO_WINDOW},
    sharp::{hash, system},
};
use serde::Serialize;
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    fs,
    io::{BufRead, BufReader, Read, Write},
    net::{TcpListener, TcpStream},
    os::windows::process::CommandExt,
    path::PathBuf,
    process::{Child, Command, Stdio},
    ptr::null_mut,
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering::Relaxed},
        Arc, Mutex,
    },
    time::{Duration, Instant},
};
use tauri::{AppHandle, State};
use windows::{
    core::{w, HSTRING, PCWSTR},
    Win32::UI::{Shell::ShellExecuteW, WindowsAndMessaging::SW_SHOWNORMAL},
};
use windows_sys::Win32::{
    Foundation::FILETIME,
    Security::{
        Credentials::{CredDeleteW, CredFree, CredReadW, CredWriteW, CREDENTIALW, CRED_PERSIST_LOCAL_MACHINE, CRED_TYPE_GENERIC},
        Cryptography::{BCryptGenRandom, BCRYPT_USE_SYSTEM_PREFERRED_RNG},
    },
};

const HOST: &str = "https://openrouter.ai";
const SAFE: &str = "LwkBuddy free brain";
/// How long the sign-in page may take. Their code is only good for ten minutes anyway.
const PATIENCE: Duration = Duration::from_secs(10 * 60);
const FORGET_AFTER: Duration = Duration::from_secs(10 * 60);
/// What one conversation may weigh, in bytes. Older parts go first.
const HEAVY: usize = 14 * 1024 * 1024;
const LONG: usize = 40;

/// Said after everything else, because these models can't do all that his Claude brain can.
const NOTE: &str = "\n# Your brain today\nYou are running on a free brain, not on Claude Code. With it you can't go on a [trip ...] and can't get access to their PC, \
    so never use that tag and never promise either. If they ask for one of those, say it needs their own Claude Code, which they can pick in Habits and settings.\n\
    Everything else above works. Answer straight away as Lwk: one mood tag first, then your short reply. Never explain the tags or these notes.\n";

// ---- The key ------------------------------------------------------------------

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain([0]).collect()
}

/// Kept in Windows' own Credential Manager, where you can see and remove it too.
fn keep_key(name: &str, key: &str) -> bool {
    let (mut target, mut user) = (wide(name), wide("OpenRouter"));
    let bytes = key.as_bytes();
    let c = CREDENTIALW {
        Flags: 0, Type: CRED_TYPE_GENERIC, TargetName: target.as_mut_ptr(), Comment: null_mut(), LastWritten: FILETIME { dwLowDateTime: 0, dwHighDateTime: 0 },
        CredentialBlobSize: bytes.len() as u32, CredentialBlob: bytes.as_ptr() as *mut u8, Persist: CRED_PERSIST_LOCAL_MACHINE,
        AttributeCount: 0, Attributes: null_mut(), TargetAlias: null_mut(), UserName: user.as_mut_ptr(),
    };
    unsafe { CredWriteW(&c, 0) != 0 }
}

fn read_key(name: &str) -> Option<String> {
    let mut p: *mut CREDENTIALW = null_mut();
    unsafe {
        if CredReadW(wide(name).as_ptr(), CRED_TYPE_GENERIC, 0, &mut p) == 0 || p.is_null() {
            return None;
        }
        let key = std::slice::from_raw_parts((*p).CredentialBlob, (*p).CredentialBlobSize as usize).to_vec();
        CredFree(p as _);
        String::from_utf8(key).ok().filter(|k| plain(k))
    }
}

fn drop_key(name: &str) {
    unsafe { CredDeleteW(wide(name).as_ptr(), CRED_TYPE_GENERIC, 0) };
}

/// A key goes into a header, so it may not carry anything that would start a new one.
fn plain(key: &str) -> bool {
    key.len() > 8 && key.len() < 512 && key.bytes().all(|b| b.is_ascii_graphic())
}

pub fn has_key() -> bool {
    read_key(SAFE).is_some()
}

pub fn forget() {
    drop_key(SAFE);
}

// ---- Talking to them ------------------------------------------------------------

/// Windows' own curl. The key goes in through a pipe, never on the command line, where other programs could read it.
fn curl(url: &str, key: Option<&str>, body: Option<&PathBuf>, most: u64) -> Result<Child, String> {
    let mut c = Command::new(system("curl.exe"));
    c.args(["-q", "-sS", "-N", "--connect-timeout", "20", "--max-time", &most.to_string(), "-w", "\n%{http_code}", "-H", "@-", "-H", "Content-Type: application/json"]);
    if let Some(b) = body {
        // "Expect" would only add a round trip before anything is sent.
        c.args(["-H", "Expect:", "--data-binary"]).arg(format!("@{}", b.display()));
    }
    let mut child = c.arg(url).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).creation_flags(NO_WINDOW).spawn().map_err(|e| e.to_string())?;
    let mut pipe = child.stdin.take().ok_or("no stdin")?;
    if let Some(k) = key {
        let _ = pipe.write_all(format!("Authorization: Bearer {k}\n").as_bytes());
    }
    Ok(child)
}

/// Something small with a whole answer: the status, then the text.
fn fetch(url: &str, key: Option<&str>, body: Option<&Value>) -> Result<(u16, String), String> {
    let file = body.map(Letter::write).transpose()?;
    let mut child = curl(url, key, file.as_ref().map(|f| &f.0), 30)?;
    let mut all = String::new();
    child.stdout.take().ok_or("no stdout")?.take(24 << 20).read_to_string(&mut all).map_err(|e| e.to_string())?;
    let _ = child.wait();
    let (text, code) = all.rsplit_once('\n').unwrap_or(("", &all));
    match code.trim().parse() {
        Ok(0) | Err(_) => Err("offline".into()),
        Ok(n) => Ok((n, text.to_string())),
    }
}

/// What he is about to send, in a file only for as long as sending takes.
struct Letter(PathBuf);

impl Letter {
    fn write(body: &Value) -> Result<Letter, String> {
        static N: AtomicU64 = AtomicU64::new(0);
        let room = mind::folder().ok_or("no home folder")?.join("mind");
        fs::create_dir_all(&room).map_err(|e| e.to_string())?;
        let path = room.join(format!("letter-{}-{}.json", std::process::id(), N.fetch_add(1, Relaxed)));
        let letter = Letter(path);
        fs::write(&letter.0, body.to_string()).map_err(|e| e.to_string())?;
        Ok(letter)
    }
}

impl Drop for Letter {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.0);
    }
}

/// Puts an answer together while it streams in.
#[derive(Default)]
struct Answer {
    text: String,
    trouble: Option<(u16, String)>,
    rest: String,
    code: u16,
    /// Which model it was.
    who: String,
}

impl Answer {
    /// Reads one line, and returns what is new in it.
    fn line(&mut self, line: &str) -> Option<String> {
        let line = line.trim();
        if let Some(data) = line.strip_prefix("data:") {
            let v: Value = serde_json::from_str(data.trim()).ok()?;
            self.wrong(&v);
            if let Some(m) = v["model"].as_str().filter(|_| self.who.is_empty()) {
                self.who = m.into();
            }
            let more = v["choices"][0]["delta"]["content"].as_str().filter(|t| !t.is_empty())?;
            self.text += more;
            return Some(more.into());
        }
        if line.len() == 3 && line.bytes().all(|b| b.is_ascii_digit()) {
            self.code = line.parse().unwrap_or(0);
        } else if !line.is_empty() && !line.starts_with(':') && self.rest.len() < 20_000 {
            self.rest += line;
        }
        None
    }

    fn wrong(&mut self, v: &Value) {
        let e = &v["error"];
        if e.is_object() {
            let code = e["code"].as_u64().or_else(|| e["code"].as_str()?.parse().ok()).unwrap_or(500);
            self.trouble = Some((code as u16, format!("{} {}", e["message"].as_str().unwrap_or(""), e["metadata"]["raw"].as_str().unwrap_or(""))));
        }
    }

    fn end(mut self) -> Result<String, String> {
        if let Ok(v) = serde_json::from_str::<Value>(&self.rest) {
            self.wrong(&v);
        }
        if let Some((code, words)) = self.trouble {
            return Err(name(code, &words).into());
        }
        match self.code {
            0 => Err(if self.text.is_empty() { "offline" } else { "free:busy" }.into()),
            200..=299 if self.text.trim().is_empty() => Err("free:empty".into()),
            200..=299 => Ok(self.text),
            c => Err(name(c, "").into()),
        }
    }
}

/// What went wrong, in one word the page knows.
fn name(code: u16, words: &str) -> &'static str {
    let w = words.to_lowercase();
    match code {
        401 => "free:out",
        402 => "free:owes",
        429 if w.contains("per-day") || w.contains("per day") || w.contains("daily") => "free:used",
        404 | 403 if w.contains("data policy") || w.contains("privacy") || w.contains("guardrail") => "free:private",
        413 => "free:heavy",
        400 if w.contains("context") || w.contains("too long") || w.contains("token") => "free:heavy",
        400 | 403 => "free:empty",
        _ => "free:busy",
    }
}

// ---- Which free model -----------------------------------------------------------

#[derive(Clone, Debug, PartialEq)]
struct Model {
    id: String,
    sees: bool,
    /// It always thinks first, so it is asked to keep that short.
    ponders: bool,
    born: u64,
}

/// For chatting: quick ones with a nice way of talking. For quizzes: the ones that get facts right.
const CHATTY: [&str; 7] = ["google/gemma", "z-ai/glm", "nvidia/nemotron-3.5-super", "nvidia/nemotron-3-ultra", "qwen/", "meta-llama/", "mistralai/"];
const CLEVER: [&str; 7] = ["z-ai/glm", "nvidia/nemotron-3-ultra", "google/gemma", "nvidia/nemotron-3.5-super", "qwen/", "openai/gpt-oss", "deepseek/"];
/// Theirs: it picks any free model that is up. The last resort.
const ANY: &str = "openrouter/free";

fn listed(text: &str) -> Vec<Model> {
    let v: Value = serde_json::from_str(text).unwrap_or(Value::Null);
    let has = |v: &Value, k: &str| v.as_array().is_some_and(|a| a.iter().any(|x| x == k));
    v["data"].as_array().into_iter().flatten().filter_map(|m| {
        let id = m["id"].as_str()?;
        let a = &m["architecture"];
        (id.ends_with(":free") && !id.starts_with('~') && m["context_length"].as_u64()? >= 60_000 && has(&a["output_modalities"], "text"))
            .then(|| Model { id: id.into(), sees: has(&a["input_modalities"], "image"), ponders: m["reasoning"]["mandatory"] == true, born: m["created"].as_u64().unwrap_or(0) })
    }).collect()
}

/// The favourites that answer straight away, or the ones that always think first. The two are never
/// asked together, because they need different settings. They take three at most.
fn pick(all: &[Model], order: &[&str], picture: bool, ponders: bool) -> Vec<String> {
    let mut best: Vec<&Model> = Vec::new();
    for kind in order {
        if let Some(m) = all.iter().filter(|m| m.id.starts_with(kind) && m.ponders == ponders && (m.sees || !picture)).max_by_key(|m| m.born) {
            best.push(m);
        }
    }
    best.truncate(3);
    best.into_iter().map(|m| m.id.clone()).collect()
}

fn models(host: &str) -> Vec<Model> {
    static KNOWN: Mutex<Option<(String, Instant, Vec<Model>)>> = Mutex::new(None);
    if let Some((h, at, m)) = &*KNOWN.lock().unwrap() {
        if h == host && at.elapsed() < Duration::from_secs(6 * 3600) {
            return m.clone();
        }
    }
    let found = fetch(&format!("{host}/api/v1/models"), None, None).map(|(_, t)| listed(&t)).unwrap_or_default();
    if !found.is_empty() {
        *KNOWN.lock().unwrap() = Some((host.into(), Instant::now(), found.clone()));
    }
    found
}

// ---- One question ------------------------------------------------------------------

/// Pictures and files the way they want them.
fn translate(block: &Value) -> Value {
    let s = &block["source"];
    let data = || format!("data:{};base64,{}", s["media_type"].as_str().unwrap_or(""), s["data"].as_str().unwrap_or(""));
    match block["type"].as_str() {
        Some("image") => json!({ "type": "image_url", "image_url": { "url": data() } }),
        Some("document") => json!({ "type": "file", "file": { "filename": block["title"].as_str().unwrap_or("file.pdf"), "file_data": data() } }),
        _ => json!({ "type": "text", "text": block["text"].as_str().unwrap_or("") }),
    }
}

fn said(role: &str, extras: &[Value], text: &str) -> Value {
    if extras.is_empty() {
        return json!({ "role": role, "content": text });
    }
    let mut parts: Vec<Value> = extras.iter().map(translate).collect();
    parts.push(json!({ "type": "text", "text": text }));
    json!({ "role": role, "content": parts })
}

/// Which ones he asks. The first two groups only hold models that don't learn from what they are told.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
enum Try {
    CarefulQuick,
    CarefulPonder,
    Quick,
    Any,
}

struct Question {
    messages: Vec<Value>,
    clever: bool,
    most: u32,
    seconds: u64,
    /// How long the first word may take.
    patience: Duration,
}

impl Question {
    fn has(&self, kind: &str) -> bool {
        self.messages.iter().filter_map(|m| m["content"].as_array()).flatten().any(|c| c["type"] == kind)
    }

    /// What to send for one group, or nothing when there is nobody in it.
    fn body(&self, all: &[Model], which: Try) -> Option<Value> {
        let order = if self.clever { &CLEVER } else { &CHATTY };
        let models = if which == Try::Any { vec![ANY.to_string()] } else { pick(all, order, self.has("image_url"), which == Try::CarefulPonder) };
        if models.is_empty() {
            return None;
        }
        // Left alone, some of them think for minutes before the first word.
        let thinking = match which {
            Try::CarefulQuick | Try::Quick => json!({ "enabled": false }),
            Try::CarefulPonder | Try::Any => json!({ "effort": "low", "exclude": true }),
        };
        let mut b = json!({ "models": models, "messages": self.messages, "stream": true, "max_tokens": self.most, "reasoning": thinking });
        if matches!(which, Try::CarefulQuick | Try::CarefulPonder) {
            b["provider"] = json!({ "data_collection": "deny" });
        }
        if self.has("file") {
            // Their usual PDF reader costs money. This one is free.
            b["plugins"] = json!([{ "id": "file-parser", "pdf": { "engine": "cloudflare-ai" } }]);
        }
        Some(b)
    }

    /// Asks one group after the other until somebody answers. `held` lets someone else stop it halfway.
    fn ask(&self, host: &str, key: &str, held: &Mutex<Option<Child>>, going: impl Fn() -> bool + Sync, mut tell: impl FnMut(&str)) -> Result<String, String> {
        /// Who was no help just now, and until when they are left alone.
        static RESTING: Mutex<Option<HashMap<(String, bool, bool, Try), Instant>>> = Mutex::new(None);
        let all = models(host);
        let picture = self.has("image_url");
        let id = |t: Try| (host.to_string(), self.clever, picture, t);
        let rested = |t: &Try| RESTING.lock().unwrap().as_ref().and_then(|m| m.get(&id(*t)).copied()).is_none_or(|until| Instant::now() >= until);
        let order = if self.clever { [Try::CarefulPonder, Try::CarefulQuick, Try::Quick, Try::Any] } else { [Try::CarefulQuick, Try::CarefulPonder, Try::Quick, Try::Any] };
        let mut tries: Vec<Try> = order.into_iter().filter(rested).collect();
        if tries.is_empty() {
            tries = order.to_vec();
        }
        let mut worst: Option<String> = None;
        for which in tries {
            let Some(body) = self.body(&all, which) else { continue };
            let (result, silent, code, _) = self.once(host, key, &body, held, &going, &mut tell)?;
            let Err(e) = result else { return result };
            // Somebody else may still know. The rest is the same for all of them.
            if !silent || !going() || !matches!(e.as_str(), "free:busy" | "free:private" | "free:empty") {
                return Err(e);
            }
            let rest = if e == "free:private" || code == 404 { 12 * 3600 } else { 10 * 60 };
            RESTING.lock().unwrap().get_or_insert_default().insert(id(which), Instant::now() + Duration::from_secs(rest));
            // When only some of them say no because of your settings, that is not the reason.
            worst = Some(match worst {
                Some(w) if w != e => "free:busy".into(),
                _ => e,
            });
        }
        Err(worst.unwrap_or("free:busy".into()))
    }

    /// One letter and its answer: the result, whether nothing was said, the code, and which model it was.
    #[allow(clippy::type_complexity)]
    fn once(&self, host: &str, key: &str, body: &Value, held: &Mutex<Option<Child>>, going: &(impl Fn() -> bool + Sync), tell: &mut impl FnMut(&str)) -> Result<(Result<String, String>, bool, u16, String), String> {
        let letter = Letter::write(body)?;
        let mut child = curl(&format!("{host}/api/v1/chat/completions"), Some(key), Some(&letter.0), self.seconds)?;
        let out = child.stdout.take().ok_or("no stdout")?;
        *held.lock().unwrap() = Some(child);
        if !going() {
            stop(held);
            return Err("stopped".into());
        }
        let (spoke, slow) = (AtomicBool::new(false), AtomicBool::new(false));
        let mut answer = Answer::default();
        std::thread::scope(|s| {
            // Whoever says nothing for this long is not worth the wait.
            s.spawn(|| {
                let until = Instant::now() + self.patience;
                while !spoke.load(Relaxed) && going() {
                    if Instant::now() >= until {
                        slow.store(true, Relaxed);
                        return stop(held);
                    }
                    std::thread::sleep(Duration::from_millis(60));
                }
            });
            for line in BufReader::new(out).lines().map_while(Result::ok) {
                if let Some(more) = answer.line(&line) {
                    spoke.store(true, Relaxed);
                    tell(&more);
                }
            }
            spoke.store(true, Relaxed);
        });
        if let Some(mut c) = held.lock().unwrap().take() {
            let _ = c.wait();
        }
        let (silent, code, who) = (answer.text.is_empty(), answer.trouble.as_ref().map_or(answer.code, |t| t.0), answer.who.clone());
        let result = if silent && slow.load(Relaxed) { Err("free:busy".into()) } else { answer.end() };
        Ok((result, silent, code, who))
    }
}

fn stop(held: &Mutex<Option<Child>>) {
    if let Some(mut c) = held.lock().unwrap().take() {
        let _ = c.kill();
        let _ = c.wait();
    }
}

// ---- Chatting -----------------------------------------------------------------------

#[derive(Default)]
struct Chat {
    turn: u64,
    past: Vec<Value>,
    used: Option<Instant>,
}

#[derive(Default, Clone)]
pub struct Free {
    chat: Arc<Mutex<Chat>>,
    held: Arc<Mutex<Option<Child>>>,
}

/// Far from the numbers his other brain hands out, so the two are never mixed up.
const FIRST: u64 = 1 << 40;

/// Lets go of the oldest parts, but never of the notes at the top or of what you just said.
fn lighten(past: &mut Vec<Value>) {
    let weight = |v: &Value| v.to_string().len();
    let mut total: usize = past.iter().map(weight).sum();
    while past.len() > 2 && (total > HEAVY || past.len() > LONG) {
        total -= weight(&past.remove(1));
    }
}

impl Free {
    /// Starts an answer and returns its number. It arrives the same way as from his other brain.
    pub fn send(&self, app: &AppHandle, text: &str, extras: Vec<Value>) -> Result<u64, String> {
        let key = read_key(SAFE).ok_or("missing")?;
        self.hush();
        let (turn, messages) = {
            let mut chat = self.chat.lock().unwrap();
            if chat.past.is_empty() || chat.used.is_some_and(|t| t.elapsed() > FORGET_AFTER) {
                chat.past = vec![said("system", &[], &(mind::plain_prompt() + NOTE))];
            }
            chat.used = Some(Instant::now());
            chat.past.push(said("user", &extras, text));
            lighten(&mut chat.past);
            chat.turn += 1;
            (chat.turn, chat.past.clone())
        };
        let (me, app) = (self.clone(), app.clone());
        std::thread::spawn(move || {
            let mine = || me.chat.lock().unwrap().turn == turn;
            let tell = |kind, text: &str| {
                if mine() {
                    mind::tell(&app, FIRST + turn, kind, text);
                }
            };
            let q = Question { messages, clever: false, most: 3000, seconds: 75, patience: Duration::from_secs(14) };
            let result = q.ask(HOST, &key, &me.held, mine, |more| tell("delta", more));
            {
                let mut chat = me.chat.lock().unwrap();
                if chat.turn != turn {
                    return;
                }
                chat.used = Some(Instant::now());
                match &result {
                    Ok(t) => chat.past.push(said("assistant", &[], t)),
                    Err(_) => { chat.past.pop(); }
                }
            }
            match result {
                Ok(t) => tell("done", &t),
                Err(e) => {
                    if e == "free:out" {
                        forget();
                    }
                    tell("error", &e);
                }
            }
        });
        Ok(FIRST + turn)
    }

    /// Stops the answer. What you said last goes too, or he would answer it next time.
    pub fn hush(&self) {
        {
            let mut chat = self.chat.lock().unwrap();
            chat.turn += 1;
            if chat.past.last().is_some_and(|m| m["role"] == "user") {
                chat.past.pop();
            }
        }
        stop(&self.held);
    }

    pub fn reset(&self) {
        self.hush();
        self.chat.lock().unwrap().past.clear();
    }
}

/// One quiet thought with no conversation around it.
pub fn think(system: &str, text: &str, extras: &[Value], clever: bool, seconds: u64) -> Result<String, String> {
    let key = read_key(SAFE).ok_or("missing")?;
    let q = Question { messages: vec![said("system", &[], system), said("user", extras, text)], clever, most: 9000, seconds, patience: Duration::from_secs(45) };
    let result = q.ask(HOST, &key, &Mutex::new(None), || true, |_| {});
    if result.as_ref().is_err_and(|e| e == "free:out") {
        forget();
    }
    result
}

/// His first message is quicker when he already knows who is around.
pub fn warm_up() {
    std::thread::spawn(|| models(HOST));
}

#[derive(Serialize, Debug, PartialEq)]
pub struct Left {
    left: u64,
    of: u64,
}

/// How many free messages are left today. Asking is not one of them.
#[tauri::command(async)]
pub fn free_left() -> Option<Left> {
    let key = read_key(SAFE)?;
    let (code, text) = fetch(&format!("{HOST}/api/v1/key"), Some(&key), None).ok()?;
    if code == 401 {
        forget();
    }
    left(&text)
}

fn left(text: &str) -> Option<Left> {
    let v: Value = serde_json::from_str(text).ok()?;
    let d = &v["data"]["free_model_daily_requests"];
    Some(Left { left: d["remaining"].as_u64()?, of: d["limit"].as_u64()? })
}

// ---- Signing in ----------------------------------------------------------------------

fn url64(bytes: &[u8]) -> String {
    const ABC: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let mut out = String::new();
    for c in bytes.chunks(3) {
        let n = (c[0] as u32) << 16 | (*c.get(1).unwrap_or(&0) as u32) << 8 | *c.get(2).unwrap_or(&0) as u32;
        for i in 0..=c.len() {
            out.push(ABC[(n >> (18 - 6 * i)) as usize & 63] as char);
        }
    }
    out
}

fn random() -> Result<String, String> {
    let mut b = [0u8; 32];
    let bad = unsafe { BCryptGenRandom(null_mut(), b.as_mut_ptr(), b.len() as u32, BCRYPT_USE_SYSTEM_PREFERRED_RNG) };
    if bad != 0 { Err("no random numbers".into()) } else { Ok(url64(&b)) }
}

struct Visit {
    verifier: String,
    state: String,
    page: String,
}

fn visit(host: &str, port: u16) -> Result<Visit, String> {
    let (verifier, state) = (random()?, random()?);
    let page = format!(
        "{host}/auth?callback_url=http%3A%2F%2Flocalhost%3A{port}%2Fcallback&code_challenge={}&code_challenge_method=S256&key_label=LwkBuddy&state={state}",
        url64(&hash(verifier.as_bytes()))
    );
    Ok(Visit { verifier, state, page })
}

#[derive(Debug, PartialEq)]
enum Knock {
    Code(String),
    /// They came back without a yes.
    No,
    /// Something else looked at this address. It gets nothing.
    Other,
}

fn knock(first_line: &str, state: &str) -> Knock {
    let mut words = first_line.split(' ');
    let (Some("GET"), Some(path)) = (words.next(), words.next()) else { return Knock::Other };
    let Some(query) = path.strip_prefix("/callback") else { return Knock::Other };
    let get = |k: &str| query.trim_start_matches('?').split('&').find_map(|p| p.strip_prefix(k)?.strip_prefix('='));
    match get("code") {
        None => Knock::No,
        Some(c) if get("state") == Some(state) && !c.is_empty() && c.len() < 600 && c.bytes().all(|b| b.is_ascii_alphanumeric() || b"-_.~".contains(&b)) => Knock::Code(c.into()),
        Some(_) => Knock::Other,
    }
}

fn answer_door(mut s: TcpStream, title: &str, text: &str) {
    let page = format!(
        "<!doctype html><meta charset=utf-8><title>LwkBuddy</title><script>history.replaceState(0,'','/')</script><style>body{{margin:0;height:100vh;display:grid;place-content:center;text-align:center;\
         background:#15151d;color:#eefaf2;font:500 17px/1.5 \"Segoe UI\",sans-serif}}h1{{font-size:30px;margin:0 0 6px;color:#86f5b0}}p{{margin:0;color:#9aa5a0}}</style><h1>{title}</h1><p>{text}</p>"
    );
    let _ = write!(s, "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n{page}", page.len());
    let _ = s.flush();
}

/// Waits at the door of this PC until your browser comes back from their page.
fn wait(door: &TcpListener, host: &str, v: &Visit, still: impl Fn() -> bool) -> Result<String, String> {
    door.set_nonblocking(true).map_err(|e| e.to_string())?;
    let until = Instant::now() + PATIENCE;
    while Instant::now() < until && still() {
        let Ok((s, _)) = door.accept() else {
            std::thread::sleep(Duration::from_millis(120));
            continue;
        };
        let _ = s.set_nonblocking(false);
        let _ = s.set_read_timeout(Some(Duration::from_secs(3)));
        // The whole request is read, or closing early could look like a broken page.
        let (mut first, mut r) = (String::new(), BufReader::new(&s).take(16_384));
        let _ = r.read_line(&mut first);
        let mut more = String::new();
        while r.read_line(&mut more).is_ok_and(|n| n > 2) {
            more.clear();
        }
        drop(r);
        match knock(first.trim_end(), &v.state) {
            Knock::Other => { let _ = (&s).write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"); }
            Knock::No => {
                answer_door(s, "ok. maybe later.", "You can close this tab.");
                return Err("cancelled".into());
            }
            Knock::Code(code) => {
                let key = trade(host, &code, &v.verifier);
                match &key {
                    Ok(_) => answer_door(s, "he can think now.", "You can close this tab and say hi."),
                    Err(_) => answer_door(s, "that didn't work.", "Close this tab, right click him and try again."),
                }
                return key;
            }
        }
    }
    Err("cancelled".into())
}

fn trade(host: &str, code: &str, verifier: &str) -> Result<String, String> {
    let body = json!({ "code": code, "code_verifier": verifier, "code_challenge_method": "S256" });
    let (_, text) = fetch(&format!("{host}/api/v1/auth/keys"), None, Some(&body))?;
    let v: Value = serde_json::from_str(&text).map_err(|_| "free:busy")?;
    v["key"].as_str().filter(|k| plain(k)).map(String::from).ok_or("free:busy".into())
}

/// Opens their sign-in page in your browser and waits for you. A second click starts over.
#[tauri::command]
pub async fn free_sign_in(free: State<'_, Free>) -> Result<(), String> {
    static TRY: AtomicU64 = AtomicU64::new(0);
    let mine = TRY.fetch_add(1, Relaxed) + 1;
    let free = free.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let door = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
        let v = visit(HOST, door.local_addr().map_err(|e| e.to_string())?.port())?;
        let opened = unsafe { ShellExecuteW(None, w!("open"), &HSTRING::from(&v.page), PCWSTR::null(), PCWSTR::null(), SW_SHOWNORMAL) };
        if opened.0 as usize <= 32 {
            return Err("no browser".to_string());
        }
        let key = wait(&door, HOST, &v, || TRY.load(Relaxed) == mine)?;
        if !keep_key(SAFE, &key) {
            return Err("windows would not keep the key".into());
        }
        free.reset();
        warm_up();
        Ok(())
    }).await.map_err(|e| e.to_string())?
}

/// Forgets the key on this PC. The account stays yours, and so does the key in it until you delete it there.
#[tauri::command(async)]
pub fn free_forget(free: State<Free>) {
    free.reset();
    forget();
}

#[cfg(test)]
mod tests {
    use super::*;

    const WAIT: Duration = Duration::from_secs(20);

    /// A pretend OpenRouter. Answers each request with what `reply` returns and remembers what it was sent.
    fn pretend(reply: impl Fn(&str, &str) -> (u16, String) + Send + 'static) -> (String, Arc<Mutex<Vec<(String, String)>>>) {
        let door = TcpListener::bind("127.0.0.1:0").unwrap();
        let host = format!("http://{}", door.local_addr().unwrap());
        let seen = Arc::new(Mutex::new(Vec::new()));
        let log = seen.clone();
        std::thread::spawn(move || {
            for s in door.incoming().flatten() {
                let mut r = BufReader::new(&s);
                let (mut head, mut size) = (String::new(), 0);
                loop {
                    let mut l = String::new();
                    if r.read_line(&mut l).unwrap_or(0) <= 2 { break; }
                    if let Some(n) = l.to_lowercase().strip_prefix("content-length:") { size = n.trim().parse().unwrap(); }
                    head += &l;
                }
                let mut body = vec![0; size];
                r.read_exact(&mut body).unwrap();
                let body = String::from_utf8(body).unwrap();
                let (code, text) = reply(&head, &body);
                log.lock().unwrap().push((head, body));
                let _ = write!(&s, "HTTP/1.1 {code} X\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{text}", text.len());
            }
        });
        (host, seen)
    }

    fn list() -> String {
        let m = |id: &str, see: bool, must: bool, born: u64| json!({ "id": id, "context_length": 262144, "created": born, "reasoning": { "mandatory": must },
            "architecture": { "input_modalities": if see { vec!["text", "image"] } else { vec!["text"] }, "output_modalities": ["text"] } });
        json!({ "data": [m("google/gemma-4-31b-it:free", true, false, 5), m("google/gemma-3-4b:free", true, false, 1), m("z-ai/glm-5.3:free", false, true, 9), m("openai/gpt-9", true, false, 99), m("~z-ai/glm-latest:free", false, true, 99)] }).to_string()
    }

    #[test]
    fn only_ever_picks_free_models() {
        let all = listed(&list());
        assert_eq!(all.len(), 3);
        assert_eq!(pick(&all, &CHATTY, false, false), ["google/gemma-4-31b-it:free"]);
        assert_eq!(pick(&all, &CHATTY, false, true), ["z-ai/glm-5.3:free"]);
        assert!(pick(&all, &CLEVER, true, true).is_empty(), "only the ones that can see");
        assert!(pick(&[], &CHATTY, false, false).is_empty());
        // Nobody gets to think for minutes: off where it can be, and short where it can't.
        let q = Question { messages: vec![said("user", &[], "hi")], clever: false, most: 50, seconds: 5, patience: WAIT };
        for (which, thinking) in [(Try::CarefulQuick, json!({ "enabled": false })), (Try::Quick, json!({ "enabled": false })), (Try::CarefulPonder, json!({ "effort": "low", "exclude": true })), (Try::Any, json!({ "effort": "low", "exclude": true }))] {
            let b = q.body(&all, which).unwrap();
            assert_eq!(b["reasoning"], thinking, "{which:?}");
            assert_eq!(b["provider"]["data_collection"] == "deny", matches!(which, Try::CarefulQuick | Try::CarefulPonder));
        }
        assert!(q.body(&[], Try::Quick).is_none() && q.body(&[], Try::Any).is_some());
    }

    #[test]
    fn puts_an_answer_together() {
        let mut a = Answer::default();
        let lines = [": OPENROUTER PROCESSING", "", "data: {\"choices\":[{\"delta\":{\"content\":\"[mood happy] \"}}]}", "data: {\"choices\":[{\"delta\":{\"content\":\"\",\"reasoning\":\"hm\"}}]}",
            "data: {\"choices\":[{\"delta\":{\"content\":\"hi. 200\"}}]}", "data: {\"choices\":[],\"usage\":{}}", "data: [DONE]", "", "200"];
        let parts: Vec<String> = lines.iter().filter_map(|l| a.line(l)).collect();
        assert_eq!(parts, ["[mood happy] ", "hi. 200"]);
        assert_eq!(a.end().unwrap(), "[mood happy] hi. 200");
        let fail = |lines: &[&str]| { let mut a = Answer::default(); for l in lines { a.line(l); } a.end().unwrap_err() };
        assert_eq!(fail(&["{\"error\":{\"code\":429,\"message\":\"Rate limit exceeded: free-models-per-day\"}}", "429"]), "free:used");
        assert_eq!(fail(&["{\"error\":{\"code\":429,\"message\":\"Provider returned error\",\"metadata\":{\"raw\":\"temporarily rate-limited upstream\"}}}", "429"]), "free:busy");
        assert_eq!(fail(&["{\"error\":{\"code\":401,\"message\":\"User not found.\"}}", "401"]), "free:out");
        assert_eq!(fail(&["data: {\"choices\":[{\"delta\":{\"content\":\"half an\"}}]}", "data: {\"error\":{\"code\":502,\"message\":\"gone\"}}", "200"]), "free:busy");
        assert_eq!(fail(&["", "000"]), "offline");
        assert_eq!(fail(&["data: [DONE]", "200"]), "free:empty");
        assert_eq!(fail(&["<html>bad gateway</html>", "502"]), "free:busy");
    }

    #[test]
    fn asks_careful_models_first_and_hides_the_key() {
        let (host, seen) = pretend(|head, body| {
            if head.starts_with("GET /api/v1/models") { return (200, list()); }
            if body.contains("deny") { return (404, json!({ "error": { "code": 404, "message": "No endpoints found matching your data policy" } }).to_string()); }
            (200, "data: {\"choices\":[{\"delta\":{\"content\":\"h\u{e9}y\"}}]}\n\ndata: [DONE]\n\n".into())
        });
        let pdf = json!({ "type": "document", "title": "n.pdf", "source": { "type": "base64", "media_type": "application/pdf", "data": "QUJD" } });
        let q = Question { messages: vec![said("system", &[], "be \"lwk\"\n"), said("user", &[pdf], "what is it")], clever: false, most: 50, seconds: 20, patience: WAIT };
        let got = Mutex::new(String::new());
        assert_eq!(q.ask(&host, "sk-or-test-123", &Mutex::new(None), || true, |m| *got.lock().unwrap() += m).unwrap(), "h\u{e9}y");
        assert_eq!(*got.lock().unwrap(), "h\u{e9}y");
        let seen = seen.lock().unwrap();
        assert_eq!(seen.len(), 4);
        assert!(!seen[0].0.contains("Bearer"), "the list needs no key");
        for (head, body) in &seen[1..] {
            assert!(head.contains("Authorization: Bearer sk-or-test-123\r\n") && !body.contains("sk-or"));
            let v: Value = serde_json::from_str(body).unwrap();
            assert_eq!(v["plugins"][0]["pdf"]["engine"], "cloudflare-ai", "the one that costs nothing");
            assert_eq!(v["messages"][1]["content"][0]["file"]["file_data"], "data:application/pdf;base64,QUJD");
            assert!(v["models"].as_array().unwrap().iter().all(|m| m.as_str().unwrap().ends_with("free")));
        }
        assert!(seen[1].1.contains("deny") && seen[2].1.contains("deny") && !seen[3].1.contains("deny"));
        // The other tests write letters too, so give them a moment.
        let room = mind::folder().unwrap().join("mind");
        let mine = format!("letter-{}-", std::process::id());
        let left = || fs::read_dir(&room).unwrap().flatten().any(|f| f.file_name().to_string_lossy().starts_with(&mine));
        for _ in 0..100 { if !left() { break; } std::thread::sleep(Duration::from_millis(200)); }
        assert!(!left(), "nothing is left lying around");
    }

    #[test]
    fn nobody_makes_him_wait_forever() {
        // The careful ones only ever say that they are busy with it. That is what "thinking forever" was.
        let door = TcpListener::bind("127.0.0.1:0").unwrap();
        let host = format!("http://{}", door.local_addr().unwrap());
        std::thread::spawn(move || {
            for mut s in door.incoming().flatten() {
                std::thread::spawn(move || {
                    let mut got = Vec::new();
                    let mut b = [0u8; 4096];
                    let _ = s.set_read_timeout(Some(Duration::from_millis(700)));
                    while let Ok(n) = s.read(&mut b) { if n == 0 { break; } got.extend_from_slice(&b[..n]); }
                    let got = String::from_utf8_lossy(&got).to_string();
                    let reply = if got.starts_with("GET") { list() } else { "data: {\"model\":\"m\",\"choices\":[{\"delta\":{\"content\":\"hey\"}}]}\n\ndata: [DONE]\n\n".into() };
                    if got.contains("deny") {
                        let _ = write!(s, "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\n\r\n");
                        while write!(s, ": OPENROUTER PROCESSING\n\n").is_ok() { std::thread::sleep(Duration::from_millis(200)); }
                        return;
                    }
                    let _ = write!(s, "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{reply}", reply.len());
                });
            }
        });
        let q = Question { messages: vec![said("user", &[], "hi")], clever: false, most: 50, seconds: 60, patience: Duration::from_secs(3) };
        let ask = || { let t = Instant::now(); (q.ask(&host, "sk-or-test-123", &Mutex::new(None), || true, |_| {}).unwrap(), t.elapsed()) };
        let (text, took) = ask();
        assert!(text == "hey" && took > Duration::from_secs(6) && took < Duration::from_secs(20), "{text} {took:?}");
        let (text, took) = ask();
        assert!(text == "hey" && took < Duration::from_secs(5), "he remembers who was slow: {took:?}");
    }

    /// Uses the account you signed in with, and a few of today's free messages. Only by hand:
    /// cargo test --release live -- --ignored --nocapture
    #[test]
    #[ignore]
    fn live() {
        let Some(key) = read_key(SAFE) else { return println!("not signed in") };
        let all = models(HOST);
        let small = include_str!("persona.md");
        for (clever, which) in [(false, Try::CarefulQuick), (false, Try::CarefulPonder), (false, Try::Quick), (false, Try::Any), (true, Try::CarefulPonder)] {
            let (system, text) = if clever { (include_str!("study.md"), "The topic: the water cycle") } else { (small, "hey lwk, how is the taskbar today?") };
            let q = Question { messages: vec![said("system", &[], system), said("user", &[], text)], clever, most: 9000, seconds: 60, patience: Duration::from_secs(30) };
            let Some(body) = q.body(&all, which) else { println!("{which:?}: nobody"); continue };
            let (t, mut first) = (Instant::now(), None);
            let r = q.once(HOST, &key, &body, &Mutex::new(None), &|| true, &mut |_| { first.get_or_insert(t.elapsed()); });
            let (r, _, code, who) = r.unwrap();
            println!("{which:?} clever={clever} {} | {code} {who} | first word {:?}, all {:?}\n    {}", body["models"], first, t.elapsed(), match r { Ok(t) => mind::clip(&t, 260).replace('\n', " "), Err(e) => e });
        }
        println!("left today: {:?}", free_left());
    }

    /// The same, with a small PDF turned into a quiz.
    #[test]
    #[ignore]
    fn live_notes() {
        if read_key(SAFE).is_none() { return println!("not signed in"); }
        let words = ["Notes on the moon Zorblax", "Zorblax was found in 1987 by Ada Quill.", "It circles its planet every 41 hours.", "Its surface is mostly frozen ammonia.", "It has two volcanoes, called Pim and Tock."];
        let page = format!("BT /F1 16 Tf 60 720 Td {} ET", words.map(|w| format!("({w}) Tj 0 -26 Td")).join(" "));
        let parts = ["<</Type/Catalog/Pages 2 0 R>>".to_string(), "<</Type/Pages/Kids[3 0 R]/Count 1>>".into(),
            "<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>".into(),
            format!("<</Length {}>>stream\n{page}\nendstream", page.len()), "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>".into()];
        let (mut pdf, mut at) = ("%PDF-1.4\n".to_string(), Vec::new());
        for (i, p) in parts.iter().enumerate() { at.push(pdf.len()); pdf += &format!("{} 0 obj{p}endobj\n", i + 1); }
        let table = pdf.len();
        pdf += "xref\n0 6\n0000000000 65535 f \n";
        for a in at { pdf += &format!("{a:010} 00000 n \n"); }
        pdf += &format!("trailer<</Size 6/Root 1 0 R>>\nstartxref\n{table}\n%%EOF");
        const ABC: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        let data: String = pdf.as_bytes().chunks(3).map(|c| {
            let n = (c[0] as u32) << 16 | (*c.get(1).unwrap_or(&0) as u32) << 8 | *c.get(2).unwrap_or(&0) as u32;
            (0..4).map(|i| if i <= c.len() { ABC[(n >> (18 - 6 * i)) as usize & 63] as char } else { '=' }).collect::<String>()
        }).collect();
        let notes = json!({ "type": "document", "title": "zorblax.pdf", "source": { "type": "base64", "media_type": "application/pdf", "data": data } });
        let t = Instant::now();
        let r = think(include_str!("study.md"), "These are their notes. Write the questions about them.", &[notes], true, 240);
        println!("{:?}\n{}", t.elapsed(), r.unwrap_or_else(|e| format!("ERROR {e}")));
        println!("left today: {:?}", free_left());
    }

    #[test]
    fn nobody_home_means_offline() {
        let q = Question { messages: vec![said("user", &[], "hi")], clever: false, most: 50, seconds: 5, patience: WAIT };
        assert_eq!(q.ask("http://127.0.0.1:9", "sk-or-test-123", &Mutex::new(None), || true, |_| {}).unwrap_err(), "offline");
    }

    #[test]
    fn a_long_talk_gets_lighter() {
        let mut past = vec![said("system", &[], "notes")];
        for i in 0..60 { past.push(said("user", &[], &format!("{i}"))); }
        lighten(&mut past);
        assert_eq!((past.len(), past[0]["content"].as_str().unwrap(), past.last().unwrap()["content"].as_str().unwrap()), (LONG, "notes", "59"));
        past.insert(1, said("user", &[], &"x".repeat(HEAVY)));
        lighten(&mut past);
        assert_eq!(past[0]["content"], "notes");
        assert!(past[1]["content"].as_str().unwrap().len() < 5);
    }

    #[test]
    fn the_door_only_opens_for_the_right_visitor() {
        assert_eq!(knock("GET /callback?code=abc-1_2&state=S HTTP/1.1", "S"), Knock::Code("abc-1_2".into()));
        for odd in ["GET /callback?code=abc&state=other HTTP/1.1", "GET /callback?code=abc HTTP/1.1", "GET /favicon.ico HTTP/1.1", "POST /callback?code=abc&state=S HTTP/1.1", "GET /callback?code=a%0Ab&state=S HTTP/1.1", ""] {
            assert_eq!(knock(odd, "S"), Knock::Other, "{odd}");
        }
        assert_eq!(knock("GET /callback HTTP/1.1", "S"), Knock::No);
        // The example from their own guide's standard: RFC 7636, appendix B.
        assert_eq!(url64(&hash(b"dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
    }

    #[test]
    fn signs_in_all_the_way() {
        let (host, seen) = pretend(|head, _| if head.starts_with("POST /api/v1/auth/keys") { (200, "{\"key\":\"sk-or-v1-made-up\"}".into()) } else { (404, String::new()) });
        let door = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = door.local_addr().unwrap().port();
        let v = visit(&host, port).unwrap();
        assert!(v.page.contains(&format!("callback_url=http%3A%2F%2Flocalhost%3A{port}%2Fcallback")) && !v.page.contains(&v.verifier));
        let state = v.state.clone();
        let browser = std::thread::spawn(move || {
            let get = |path: String| { let mut s = TcpStream::connect(("127.0.0.1", port)).unwrap(); write!(s, "GET {path} HTTP/1.1\r\nHost: localhost\r\n\r\n").unwrap(); let mut t = String::new(); let _ = s.read_to_string(&mut t); t };
            assert!(get("/callback?code=evil&state=guess".into()).starts_with("HTTP/1.1 404"));
            get(format!("/callback?code=good&state={state}"))
        });
        assert_eq!(wait(&door, &host, &v, || true).unwrap(), "sk-or-v1-made-up");
        assert!(browser.join().unwrap().contains("he can think now"));
        let sent: Value = serde_json::from_str(&seen.lock().unwrap()[0].1).unwrap();
        assert_eq!((sent["code"].as_str(), sent["code_verifier"].as_str()), (Some("good"), Some(v.verifier.as_str())));
        assert_eq!(wait(&door, &host, &v, || false).unwrap_err(), "cancelled");
    }

    #[test]
    fn windows_keeps_the_key() {
        let name = format!("LwkBuddy test {}", std::process::id());
        assert_eq!(read_key(&name), None);
        assert!(keep_key(&name, "sk-or-v1-made-up"));
        assert_eq!(read_key(&name).as_deref(), Some("sk-or-v1-made-up"));
        drop_key(&name);
        assert_eq!(read_key(&name), None);
        assert!(!plain("sk-or-v1\r\nEvil: yes") && !plain(""));
    }

    #[test]
    fn counts_what_is_left() {
        assert_eq!(left("{\"data\":{\"free_model_daily_requests\":{\"used\":8,\"limit\":50,\"remaining\":42}}}"), Some(Left { left: 42, of: 50 }));
        assert_eq!(left("{\"error\":{}}"), None);
    }
}
