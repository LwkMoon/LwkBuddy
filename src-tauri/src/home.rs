//! Moving in on someone's PC. The same program is its own installer: named like "LwkBuddy-Setup.exe"
//! it copies itself into your own programs folder. No admin rights, and nothing outside your account.

use crate::{free, pc::afterwards, soul, work};
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
    time::Duration,
};
use windows::{
    core::{Interface, HSTRING},
    Win32::{
        System::Com::{CoCreateInstance, CoInitializeEx, IPersistFile, CLSCTX_ALL, COINIT_APARTMENTTHREADED},
        UI::{Shell::{IShellLinkW, ShellLink}, WindowsAndMessaging::{MessageBoxW, IDYES, MB_ICONERROR, MB_ICONINFORMATION, MB_ICONQUESTION, MESSAGEBOX_STYLE, MB_TOPMOST, MB_YESNO}},
    },
};

const UNINSTALL: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\LwkBuddy";

struct Places {
    exe: PathBuf,
    shortcut: PathBuf,
    key: String,
}

fn places() -> Option<Places> {
    let local = PathBuf::from(std::env::var_os("LOCALAPPDATA")?);
    let menu = PathBuf::from(std::env::var_os("APPDATA")?);
    Some(Places {
        exe: local.join("Programs\\LwkBuddy\\lwkbuddy.exe"),
        shortcut: menu.join("Microsoft\\Windows\\Start Menu\\Programs\\LwkBuddy.lnk"),
        key: UNINSTALL.into(),
    })
}

fn tell(text: &str, style: MESSAGEBOX_STYLE) -> bool {
    unsafe { MessageBoxW(None, &HSTRING::from(text), &HSTRING::from("LwkBuddy"), style | MB_TOPMOST) == IDYES }
}

/// Handles setup and uninstall. True when that was all this run was for.
pub fn moving(args: &[String]) -> bool {
    let quiet = args.iter().any(|a| a.eq_ignore_ascii_case("/s"));
    // Updating: the new him takes the old one's place, wherever that is.
    let over = args.iter().position(|a| a.eq_ignore_ascii_case("/over")).and_then(|i| args.get(i + 1)).map(PathBuf::from);
    if args.first().is_some_and(|a| a == "uninstall") {
        if quiet || tell("Say goodbye to Lwk?\n\nWhat he remembers stays in the .lwkbuddy folder in your user folder, in case he comes back. Delete that folder too if you want everything gone.", MB_YESNO | MB_ICONQUESTION) {
            if let Some(p) = places() {
                stop_running(&p.exe);
                let _ = work::work_watch(false);
                soul::wake_with_windows(false);
                free::forget();
                move_out(&p);
                if let Some(room) = p.exe.parent() {
                    afterwards(&format!("rmdir /s /q \"{}\"", room.display()));
                }
            }
        }
        return true;
    }
    let setup = std::env::current_exe().ok().and_then(|e| Some(e.file_stem()?.to_string_lossy().to_lowercase())).is_some_and(|n| n.contains("setup"));
    if !setup {
        return false;
    }
    if tauri::webview_version().is_err() {
        tell("Lwk needs Microsoft Edge WebView2, which is missing on this PC. Search for \"WebView2 Runtime\" on microsoft.com, install it, then open this again.", MB_ICONERROR);
        return true;
    }
    if !quiet && !tell("Hi. I'm Lwk. Can I live on your screen?\n\nI only need a small folder in your own account. I can think with a free brain or with your own Claude Code, whichever you pick. You can remove me any time in Windows Settings, under Apps.", MB_YESNO | MB_ICONINFORMATION) {
        return true;
    }
    let done = places().ok_or("no home folder".to_string()).and_then(|p| {
        let me = std::env::current_exe().map_err(|e| e.to_string())?;
        let exe = over.filter(|o| replaceable(o)).unwrap_or(p.exe.clone());
        stop_running(&exe);
        let moved = if exe == p.exe { move_in(&me, &p) } else { swap(&me, &exe).map(|_| ()) };
        // Whatever happened, he comes back: as the new one, or as he was.
        let back = Command::new(&exe).current_dir(exe.parent().unwrap()).spawn().map(|_| ()).map_err(|e| e.to_string());
        moved.and(back)
    });
    if let Err(e) = done {
        tell(&format!("I couldn't move in.\n\n{e}"), MB_ICONERROR);
    }
    true
}

/// Asks the one that is running to leave, so his file can be replaced.
fn stop_running(exe: &Path) {
    if exe.exists() {
        if let Ok(mut c) = Command::new(exe).arg("quit").spawn() {
            let _ = c.wait();
            std::thread::sleep(Duration::from_millis(1200));
        }
    }
}

/// Only an old copy of him may be replaced, never some other file.
fn replaceable(exe: &Path) -> bool {
    exe.is_absolute() && exe.is_file() && exe.file_name().is_some_and(|n| n.eq_ignore_ascii_case("lwkbuddy.exe"))
}

/// Puts a complete copy beside the old one first and then swaps, so there is never half of him. Returns his size.
fn swap(from: &Path, exe: &Path) -> Result<u64, String> {
    let new = exe.with_extension("new");
    let size = fs::copy(from, &new).map_err(|e| e.to_string())?;
    // The old one may need a moment to close.
    let mut done = fs::rename(&new, exe);
    for _ in 0..20 {
        if done.is_ok() {
            return Ok(size);
        }
        std::thread::sleep(Duration::from_millis(400));
        done = fs::rename(&new, exe);
    }
    let _ = fs::remove_file(&new);
    done.map(|_| size).map_err(|e| e.to_string())
}

fn move_in(from: &Path, p: &Places) -> Result<(), String> {
    let room = p.exe.parent().ok_or("no folder")?;
    fs::create_dir_all(room).map_err(|e| e.to_string())?;
    let size = swap(from, &p.exe)?;
    shortcut(&p.exe, &p.shortcut).map_err(|e| e.to_string())?;
    let exe = p.exe.display();
    let words = [
        ("DisplayName", "LwkBuddy".to_string()), ("DisplayVersion", env!("CARGO_PKG_VERSION").into()), ("Publisher", "LwkMoon".into()),
        ("DisplayIcon", format!("\"{exe}\"")), ("InstallLocation", room.display().to_string()),
        ("UninstallString", format!("\"{exe}\" uninstall")), ("QuietUninstallString", format!("\"{exe}\" uninstall /s")),
    ];
    for (name, value) in words {
        soul::write_value(&p.key, name, Some(&value));
    }
    for (name, value) in [("NoModify", 1), ("NoRepair", 1), ("EstimatedSize", (size / 1024) as u32)] {
        soul::write_number(&p.key, name, value);
    }
    Ok(())
}

fn move_out(p: &Places) {
    let _ = fs::remove_file(&p.shortcut);
    soul::forget_key(&p.key);
}

fn shortcut(exe: &Path, link: &Path) -> windows::core::Result<()> {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
        let s: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_ALL)?;
        s.SetPath(&HSTRING::from(exe.as_os_str()))?;
        s.SetWorkingDirectory(&HSTRING::from(exe.parent().unwrap_or(exe).as_os_str()))?;
        s.SetDescription(&HSTRING::from("A tiny lowkey companion that lives on your screen"))?;
        s.cast::<IPersistFile>()?.Save(&HSTRING::from(link.as_os_str()), true)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn moves_in_and_out() {
        let r = std::env::temp_dir().join(format!("lwk-test-home-{}", std::process::id()));
        fs::create_dir_all(&r).unwrap();
        fs::write(r.join("Setup.exe"), "new him").unwrap();
        let p = Places { exe: r.join("Programs\\LwkBuddy\\lwkbuddy.exe"), shortcut: r.join("LwkBuddy.lnk"), key: "Software\\LwkBuddyMoveTest".into() };
        for _ in 0..2 { move_in(&r.join("Setup.exe"), &p).unwrap(); } // updating over himself is fine
        assert_eq!(fs::read_to_string(&p.exe).unwrap(), "new him");
        assert!(p.shortcut.exists());
        assert_eq!(soul::read_value(&p.key, "UninstallString").unwrap(), format!("\"{}\" uninstall", p.exe.display()));
        // An update that can't get in leaves the old one as he was.
        assert!(replaceable(&p.exe) && !replaceable(&r.join("Setup.exe")) && !replaceable(Path::new("lwkbuddy.exe")));
        assert!(swap(&r.join("gone.exe"), &p.exe).is_err());
        assert_eq!(fs::read_to_string(&p.exe).unwrap(), "new him");
        assert_eq!(fs::read_dir(p.exe.parent().unwrap()).unwrap().count(), 1, "nothing left beside him");
        move_out(&p);
        assert!(!p.shortcut.exists() && soul::read_value(&p.key, "DisplayName").is_none());
        fs::remove_dir_all(r).unwrap();
    }
}
