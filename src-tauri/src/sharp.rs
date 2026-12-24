//! His sharper ears: whisper.cpp, run on this PC for one sentence at a time. Nothing stays in memory
//! between sentences and no sound ever leaves the computer. It is fetched once, when you ask for it.

use crate::mind::{self, NO_WINDOW};
use std::{
    fs, io,
    io::{Read, Write},
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::atomic::{AtomicBool, Ordering::Relaxed},
    time::{Duration, Instant},
};
use tauri::{AppHandle, Emitter};
use windows_sys::Win32::Security::Cryptography::{BCryptHash, BCRYPT_SHA256_ALG_HANDLE};

pub struct Piece<'a> {
    pub url: &'a str,
    pub size: u64,
    pub sha: &'a str,
}

const PROGRAM: Piece = Piece {
    url: "https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip",
    size: 9_168_428,
    sha: "ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b",
};
const MODEL: Piece = Piece {
    url: "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en-q5_1.bin",
    size: 59_721_011,
    sha: "4baf70dd0d7c4247ba2b81fafd9c01005ac77c2f9ef064e00dcf195d0e2fdd2f",
};
const CLI: &str = "whisper-cli.exe";
const WORDS: &str = "words.bin";

/// The kind of thing people say to him, so it picks "disk" over "disc".
const HINT: &str = "Hey Lwk. What is eating my disk? Skip this song, volume to 30. Open Chrome.";

fn folder() -> Option<PathBuf> {
    mind::folder().map(|h| h.join("ears"))
}

fn parts() -> Option<(PathBuf, PathBuf)> {
    let f = folder()?;
    let (cli, words) = (f.join(CLI), f.join(WORDS));
    (cli.is_file() && words.is_file()).then_some((cli, words))
}

pub fn ready() -> bool {
    parts().is_some()
}

/// Reads the model once while you are still talking, so a slow disk does not cost you time afterwards.
pub fn warm_up() {
    if let Some((_, words)) = parts() {
        std::thread::spawn(move || fs::File::open(words).and_then(|mut f| io::copy(&mut f, &mut io::sink())));
    }
}

/// It always looks at 30 seconds unless told otherwise. A short sentence needs far less, and that is most of the work.
fn window(sound: &[u8]) -> usize {
    let seconds = sound.len() as f32 / 32_000.0;
    if seconds > 26.0 { return 0; }
    (((seconds * 50.0) as usize + 130).div_ceil(64) * 64).clamp(256, 1500)
}

fn wav(sound: &[u8]) -> Vec<u8> {
    let n = sound.len() as u32;
    let mut w = Vec::with_capacity(sound.len() + 44);
    w.extend(b"RIFF"); w.extend((36 + n).to_le_bytes()); w.extend(b"WAVEfmt "); w.extend(16u32.to_le_bytes());
    w.extend(1u16.to_le_bytes()); w.extend(1u16.to_le_bytes()); w.extend(16_000u32.to_le_bytes()); w.extend(32_000u32.to_le_bytes());
    w.extend(2u16.to_le_bytes()); w.extend(16u16.to_le_bytes()); w.extend(b"data"); w.extend(n.to_le_bytes());
    w.extend(sound);
    w
}

/// None when it could not run at all. An empty answer means there were no words.
pub fn understand(sound: &[u8]) -> Option<String> {
    let (cli, words) = parts()?;
    run(&cli, &words, sound)
}

fn run(cli: &Path, words: &Path, sound: &[u8]) -> Option<String> {
    let threads = std::thread::available_parallelism().map_or(2, |n| n.get()).min(4);
    let mut child = Command::new(cli)
        .arg("-m").arg(words)
        .args(["-f", "-", "-otxt", "-nt", "-sns", "-nf", "-bs", "1", "-bo", "1", "-t", &threads.to_string(), "-ac", &window(sound).to_string(), "--prompt", HINT])
        .stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null())
        .creation_flags(NO_WINDOW).spawn().ok()?;
    let mut mouth = child.stdin.take()?;
    let data = wav(sound);
    std::thread::spawn(move || { let _ = mouth.write_all(&data); });
    let mut out = child.stdout.take()?;
    let said = std::thread::spawn(move || { let mut s = Vec::new(); let _ = out.read_to_end(&mut s); s });
    if !finished(&mut child, Duration::from_secs(45)) {
        return None;
    }
    Some(tidy(&String::from_utf8_lossy(&said.join().ok()?)))
}

/// Waits for a helper program, and never longer than it should take.
fn finished(child: &mut Child, most: Duration) -> bool {
    let start = Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(s)) => return s.success(),
            Ok(None) if start.elapsed() < most => std::thread::sleep(Duration::from_millis(20)),
            _ => { let _ = child.kill(); let _ = child.wait(); return false; }
        }
    }
}

/// Drops notes like [BLANK_AUDIO] or (music), and the words it makes up out of nothing.
fn tidy(text: &str) -> String {
    let (mut out, mut deep) = (String::new(), 0);
    for c in text.chars() {
        match c {
            '[' | '(' => deep += 1,
            ']' | ')' => deep = (deep - 1).max(0),
            '*' | '\u{266a}' => {}
            c if deep == 0 => out.push(c),
            _ => {}
        }
    }
    let out = out.split_whitespace().collect::<Vec<_>>().join(" ");
    let bare: String = out.chars().filter(|c| c.is_alphanumeric()).collect::<String>().to_lowercase();
    if bare.is_empty() || bare == "you" { String::new() } else { out }
}

// ---- Fetching them ------------------------------------------------------------

static BUSY: AtomicBool = AtomicBool::new(false);

#[tauri::command]
pub fn ears_sharp() -> bool {
    ready()
}

/// Downloads both parts from their official pages, checks each one, and puts them in his folder.
#[tauri::command]
pub async fn ears_get(app: AppHandle) -> Result<(), String> {
    if ready() {
        return Ok(());
    }
    if BUSY.swap(true, Relaxed) {
        return Err("busy".into());
    }
    let done = tauri::async_runtime::spawn_blocking(move || {
        let to = folder().ok_or("no home folder")?;
        fetch(&to, &PROGRAM, &MODEL, |p| { let _ = app.emit("ears", p); })
    }).await;
    BUSY.store(false, Relaxed);
    done.map_err(|e| e.to_string())?
}

pub fn system(name: &str) -> PathBuf {
    PathBuf::from(std::env::var_os("SystemRoot").unwrap_or_else(|| "C:\\Windows".into())).join("System32").join(name)
}

fn fetch(to: &Path, program: &Piece, model: &Piece, progress: impl Fn(u32)) -> Result<(), String> {
    let part = to.with_file_name("ears-part");
    let _ = fs::remove_dir_all(&part);
    fs::create_dir_all(&part).map_err(|e| e.to_string())?;
    let result = (|| {
        let total = program.size + model.size;
        let zip = part.join("program.zip");
        download(program, &zip, |n| progress((n * 100 / total) as u32))?;
        download(model, &part.join(WORDS), |n| progress(((program.size + n) * 100 / total) as u32))?;
        let mut tar = Command::new(system("tar.exe")).arg("-xf").arg(&zip).arg("-C").arg(&part).creation_flags(NO_WINDOW).spawn().map_err(|e| e.to_string())?;
        if !finished(&mut tar, Duration::from_secs(120)) {
            return Err("could not unpack".to_string());
        }
        // Only the listening program and what it needs. The rest of the archive goes away again.
        fs::create_dir_all(to).map_err(|e| e.to_string())?;
        for f in fs::read_dir(part.join("Release")).map_err(|e| e.to_string())?.flatten() {
            let name = f.file_name().to_string_lossy().to_string();
            if name == CLI || name == "whisper.dll" || (name.starts_with("ggml") && name.ends_with(".dll")) {
                fs::rename(f.path(), to.join(&name)).map_err(|e| e.to_string())?;
            }
        }
        // The model goes last: he only trusts his ears once it is there.
        fs::rename(part.join(WORDS), to.join(WORDS)).map_err(|e| e.to_string())
    })();
    let _ = fs::remove_dir_all(&part);
    result
}

pub fn download(piece: &Piece, to: &Path, progress: impl Fn(u64)) -> Result<(), String> {
    let mut curl = Command::new(system("curl.exe"))
        .args(["-L", "--fail", "--silent", "--connect-timeout", "20", "--speed-limit", "1000", "--speed-time", "60", "-o"]).arg(to).arg(piece.url)
        .creation_flags(NO_WINDOW).spawn().map_err(|e| e.to_string())?;
    let ok = loop {
        match curl.try_wait() {
            Ok(Some(s)) => break s.success(),
            Ok(None) => {
                let got = fs::metadata(to).map_or(0, |m| m.len());
                if got > piece.size { let _ = curl.kill(); let _ = curl.wait(); break false; }
                progress(got);
                std::thread::sleep(Duration::from_millis(300));
            }
            Err(_) => break false,
        }
    };
    if !ok {
        return Err("download failed".into());
    }
    if sha256(&fs::read(to).map_err(|e| e.to_string())?) != piece.sha {
        return Err("the file is not the one i expected".into());
    }
    progress(piece.size);
    Ok(())
}

/// All zeros if Windows could not do it, which matches nothing.
pub fn hash(data: &[u8]) -> [u8; 32] {
    let mut out = [0u8; 32];
    let bad = unsafe { BCryptHash(BCRYPT_SHA256_ALG_HANDLE, std::ptr::null(), 0, data.as_ptr(), data.len() as u32, out.as_mut_ptr(), 32) };
    if bad != 0 { [0; 32] } else { out }
}

pub fn sha256(data: &[u8]) -> String {
    hash(data).iter().map(|b| format!("{b:02x}")).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn made_up_words_are_dropped() {
        for s in ["[BLANK_AUDIO]", " you ", "You.", ".", "(soft music)", "*", ""] {
            assert_eq!(tidy(s), "", "{s}");
        }
        assert_eq!(tidy(" What is [noise] eating\n my disk? "), "What is eating my disk?");
        assert_eq!(tidy("thank you"), "thank you");
    }

    #[test]
    fn looks_only_as_far_as_you_talked() {
        assert_eq!(window(&vec![0; 32_000]), 256);
        assert_eq!(window(&vec![0; 32_000 * 5]), 384);
        assert_eq!(window(&vec![0; 32_000 * 25]), 1408);
        assert_eq!(window(&vec![0; 32_000 * 40]), 0);
    }

    #[test]
    fn knows_the_right_file() {
        assert_eq!(sha256(b"abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    }

    /// Set LWK_EARS to a folder with whisper.zip and the model, and LWK_WAVS to one with recordings.
    /// Fetches from there the same way as from the internet, then listens.
    #[test]
    fn fetches_checks_and_listens() {
        let (Ok(from), Ok(wavs)) = (std::env::var("LWK_EARS"), std::env::var("LWK_WAVS")) else { return };
        let leak = |s: String| -> &'static str { Box::leak(s.into_boxed_str()) };
        let program = Piece { url: leak(format!("file:///{from}/whisper.zip")), ..PROGRAM };
        let model = Piece { url: leak(format!("file:///{from}/ggml-base.en-q5_1.bin")), ..MODEL };
        let to = PathBuf::from(&wavs).join("ears-test").join("ears");
        let _ = fs::remove_dir_all(&to);
        let wrong = Piece { sha: "00", ..PROGRAM };
        assert!(fetch(&to, &Piece { url: program.url, ..wrong }, &model, |_| {}).is_err() && !to.join(CLI).exists());
        let last = std::cell::Cell::new(0);
        fetch(&to, &program, &model, |p| last.set(p)).unwrap();
        assert_eq!(last.get(), 100);
        let mut files: Vec<_> = fs::read_dir(&wavs).unwrap().flatten().map(|f| f.path()).filter(|p| p.extension().is_some_and(|x| x == "wav")).collect();
        files.sort();
        for f in files {
            let sound = &fs::read(&f).unwrap()[44..];
            let start = Instant::now();
            let voice = crate::ears::has_voice(sound);
            let said = if voice { run(&to.join(CLI), &to.join(WORDS), &crate::ears::louder(sound)).unwrap() } else { String::new() };
            println!("{:?} voice={voice} {:?} {said}", f.file_name().unwrap(), start.elapsed());
            let quiet = ["sil.wav", "fan.wav", "hum.wav"].contains(&f.file_name().unwrap().to_str().unwrap());
            assert_eq!(said.is_empty(), quiet);
        }
    }
}
