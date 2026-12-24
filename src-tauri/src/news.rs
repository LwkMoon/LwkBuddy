//! News about himself: looks for a newer version now and then, and moves over when you say yes.
//! He reads one small file that comes with every release, checks the program against it, and only then runs it.

use crate::{
    mind::{self, NO_WINDOW},
    sharp::{download, system, Piece},
};
use serde::{Deserialize, Serialize};
use std::{
    fs,
    os::windows::process::CommandExt,
    path::PathBuf,
    process::{Command, Stdio},
    sync::atomic::{AtomicBool, Ordering::Relaxed},
    time::Duration,
};
use tauri::{AppHandle, Emitter};

const HOME: &str = "https://github.com/LwkMoon/LwkBuddy/releases";
const SETUP: &str = "LwkBuddy-Setup.exe";

#[derive(Deserialize, Serialize, Clone, Debug, PartialEq)]
pub struct News {
    version: String,
    size: u64,
    #[serde(skip_serializing)]
    sha256: String,
    #[serde(default)]
    notes: Vec<String>,
}

#[tauri::command]
pub fn version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

fn number(v: &str) -> Option<[u32; 3]> {
    let mut parts = v.split('.').map(|p| if p.len() < 6 && p.bytes().all(|b| b.is_ascii_digit()) { p.parse().ok() } else { None });
    let n = [parts.next()??, parts.next()??, parts.next()??];
    parts.next().is_none().then_some(n)
}

/// Reads the note of a release. Only something newer that makes sense counts as news.
fn read(text: &str, mine: &str) -> Option<News> {
    let mut n: News = serde_json::from_str(text).ok()?;
    let fine = number(&n.version)? > number(mine)? && (500_000..80_000_000).contains(&n.size) && n.sha256.len() == 64 && n.sha256.bytes().all(|b| b.is_ascii_hexdigit());
    n.sha256 = n.sha256.to_lowercase();
    n.notes.truncate(12);
    n.notes = n.notes.iter().map(|l| mind::clip(l.trim(), 200).to_string()).filter(|l| !l.is_empty()).collect();
    fine.then_some(n)
}

fn look() -> Result<Option<News>, String> {
    let out = Command::new(system("curl.exe"))
        .args(["-q", "-sSL", "--proto", "=https", "--connect-timeout", "20", "--max-time", "40", "--max-filesize", "65536", "-w", "\n%{http_code}"])
        .arg(format!("{HOME}/latest/download/update.json"))
        .stdin(Stdio::null()).stderr(Stdio::null()).creation_flags(NO_WINDOW).output().map_err(|e| e.to_string())?;
    let all = String::from_utf8_lossy(&out.stdout);
    let (text, code) = all.rsplit_once('\n').unwrap_or(("", &all));
    match code.trim() {
        "200" => Ok(read(text, version())),
        // The newest release has no note, so there is nothing newer that he could move to by himself.
        "404" => Ok(None),
        _ => Err("offline".into()),
    }
}

/// Is there a newer him? Tells them nothing except that somebody asked.
#[tauri::command(async)]
pub fn news_look() -> Result<Option<News>, String> {
    look()
}

static BUSY: AtomicBool = AtomicBool::new(false);

fn room() -> Option<PathBuf> {
    mind::folder().map(|f| f.join("update"))
}

/// Fetches the new him, checks it, and lets him take over. This one is asked to leave a moment later.
#[tauri::command]
pub async fn news_get(app: AppHandle) -> Result<(), String> {
    if BUSY.swap(true, Relaxed) {
        return Err("busy".into());
    }
    let done = tauri::async_runtime::spawn_blocking(move || {
        let n = look()?.ok_or("nothing new")?;
        let (room, me) = (room().ok_or("no home folder")?, std::env::current_exe().map_err(|e| e.to_string())?);
        fs::create_dir_all(&room).map_err(|e| e.to_string())?;
        let setup = room.join(SETUP);
        let url = format!("{HOME}/download/v{}/{SETUP}", n.version);
        download(&Piece { url: &url, size: n.size, sha: &n.sha256 }, &setup, |got| { let _ = app.emit("news", got * 100 / n.size); }).inspect_err(|_| { let _ = fs::remove_file(&setup); })?;
        Command::new(&setup).args(["/s", "/over"]).arg(me).current_dir(&room).spawn().map(|_| ()).map_err(|e| e.to_string())
    }).await;
    BUSY.store(false, Relaxed);
    done.map_err(|e| e.to_string())?
}

/// Throws the setup file away after moving. It may still be finishing up right after the start.
pub fn tidy_up() {
    let Some(room) = room() else { return };
    for _ in 0..5 {
        std::thread::sleep(Duration::from_secs(15));
        if BUSY.load(Relaxed) || !room.exists() || (fs::remove_file(room.join(SETUP)).is_ok() && fs::remove_dir(&room).is_ok()) {
            return;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_newer_versions_are_news() {
        let note = |v: &str, sha: &str, size: u64| serde_json::json!({ "version": v, "size": size, "sha256": sha, "notes": [" a free brain ", ""] }).to_string();
        let sha = "AB".repeat(32);
        let n = read(&note("0.10.0", &sha, 5_000_000), "0.9.9").unwrap();
        assert_eq!((n.version.as_str(), n.sha256.as_str(), n.notes.as_slice()), ("0.10.0", "ab".repeat(32).as_str(), &["a free brain".to_string()][..]));
        for (v, mine) in [("0.3.0", "0.3.0"), ("0.2.9", "0.3.0"), ("1.0", "0.3.0"), ("v1.0.0", "0.3.0"), ("1.0.0/../x", "0.3.0"), ("1.0.0.0", "0.3.0"), ("", "0.3.0")] {
            assert_eq!(read(&note(v, &sha, 5_000_000), mine), None, "{v}");
        }
        assert_eq!(read(&note("9.0.0", "abc", 5_000_000), "0.3.0"), None);
        assert_eq!(read(&note("9.0.0", &sha, 10), "0.3.0"), None);
        assert_eq!(read("<html>", "0.3.0"), None);
        assert!(number(version()).is_some());
    }
}
