//! Small decisions about files and window names. No Windows calls, so they are easy to test.

/// Files that tend to hold passwords or keys. He will not eat these.
pub fn is_secret(name: &str) -> bool {
    let n = name.to_lowercase();
    let ends = [".pem", ".key", ".ppk", ".pfx", ".p12", ".kdbx", ".keystore", ".jks", ".ovpn"];
    let is = [".npmrc", ".pgpass", ".netrc", ".git-credentials", "credentials", "credentials.json", ".credentials.json", "secrets.json"];
    n.starts_with(".env") || n.ends_with(".env") || n.starts_with("id_rsa") || n.starts_with("id_ed25519") || n.starts_with("id_ecdsa")
        || ends.iter().any(|e| n.ends_with(e)) || is.contains(&n.as_str())
}

/// The text in some bytes, or None if they are not text.
pub fn as_text(bytes: &[u8]) -> Option<String> {
    if let [0xff, 0xfe, rest @ ..] = bytes {
        let units: Vec<u16> = rest.chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
        return Some(String::from_utf16_lossy(&units));
    }
    let bytes = bytes.strip_prefix(&[0xef, 0xbb, 0xbf]).unwrap_or(bytes);
    if bytes.contains(&0) {
        return None;
    }
    let text = String::from_utf8_lossy(bytes);
    let odd = text.chars().filter(|c| *c == '\u{fffd}').count();
    (odd * 20 <= text.chars().count()).then(|| text.into_owned())
}

/// The words inside an Office file's XML, with paragraphs kept apart.
pub fn office_words(xml: &str) -> String {
    let mut out = String::new();
    let mut rest = xml;
    while let Some(open) = rest.find('<') {
        out += &rest[..open];
        let Some(close) = rest[open..].find('>') else { return tidy(&out) };
        let tag = &rest[open + 1..open + close];
        if matches!(tag, "/w:p" | "/a:p" | "/si" | "w:br/" | "a:br/") {
            out.push('\n');
        } else if matches!(tag, "/w:tc" | "w:tab/") {
            out.push('\t');
        }
        rest = &rest[open + close + 1..];
    }
    tidy(&(out + rest))
}

fn tidy(s: &str) -> String {
    let plain = s.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&apos;", "'").replace("&amp;", "&");
    let lines: Vec<&str> = plain.lines().map(str::trim_end).filter(|l| !l.trim().is_empty()).collect();
    lines.join("\n")
}

const BROWSERS: [&str; 10] = ["chrome", "msedge", "firefox", "brave", "opera", "vivaldi", "zen", "arc", "chromium", "librewolf"];

/// During focus time only: is the window in front one of the places you wanted to stay away from?
/// Looks for a whole site name in a browser's title, so "youtube-clone" on GitHub does not count.
pub fn distraction(program: &str, title: &str, words: &[String]) -> Option<String> {
    let program = program.to_lowercase();
    let program = program.strip_suffix(".exe").unwrap_or(&program);
    if let Some(w) = words.iter().find(|w| w.to_lowercase() == program) {
        return Some(w.clone());
    }
    if !BROWSERS.contains(&program) {
        return None;
    }
    let mut t = title.to_lowercase();
    for mark in [" - ", " | ", " \u{2014} ", " \u{2013} ", " \u{2022} ", " \u{b7} ", " / ", " : "] {
        t = t.replace(mark, "\n");
    }
    let parts: Vec<&str> = t.lines().map(clean_part).collect();
    words.iter().find(|w| {
        let w = w.to_lowercase();
        parts.iter().any(|p| *p == w || (w == "instagram" && p.starts_with("instagram photos")) || (w == "reddit" && p.starts_with("r/")))
    }).cloned()
}

/// "(3) youtube and 2 more pages" becomes "youtube".
fn clean_part(p: &str) -> &str {
    let mut p = p.trim();
    if p.starts_with('(') {
        if let Some(i) = p.find(") ") {
            if p[1..i].chars().all(|c| c.is_ascii_digit() || c == '+') {
                p = &p[i + 2..];
            }
        }
    }
    p.find(" and ").filter(|i| p[*i..].contains(" more page")).map_or(p, |i| &p[..i])
}

/// A safe file name made from a question.
pub fn slug(s: &str) -> String {
    let mut out = String::new();
    for c in s.to_lowercase().chars() {
        if c.is_alphanumeric() {
            out.push(c);
        } else if !out.is_empty() && !out.ends_with('-') {
            out.push('-');
        }
        if out.chars().count() >= 48 {
            break;
        }
    }
    let out = out.trim_matches('-');
    if out.is_empty() { "postcard".into() } else { out.into() }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn seen(program: &str, title: &str) -> Option<String> {
        distraction(program, title, &["youtube", "x", "reddit", "instagram", "steam"].map(String::from))
    }

    #[test]
    fn notices_distractions_but_not_lookalikes() {
        assert_eq!(seen("chrome.exe", "(3) lofi beats - YouTube - Google Chrome").as_deref(), Some("youtube"));
        assert_eq!(seen("msedge.exe", "YouTube and 2 more pages - Personal - Microsoft Edge").as_deref(), Some("youtube"));
        assert_eq!(seen("chrome.exe", "Home / X - Google Chrome").as_deref(), Some("x"));
        assert_eq!(seen("firefox.exe", "help me : r/rust \u{2014} Mozilla Firefox").as_deref(), Some("reddit"));
        assert_eq!(seen("steam.exe", "Store").as_deref(), Some("steam"));
        assert_eq!(seen("chrome.exe", "me/youtube-clone: a YouTube clone - GitHub - Google Chrome"), None);
        assert_eq!(seen("Code.exe", "youtube - Visual Studio Code"), None);
    }

    #[test]
    fn refuses_secrets() {
        for n in [".env", ".env.local", "prod.env", "id_rsa", "Server.PEM", "vault.kdbx", "credentials.json"] {
            assert!(is_secret(n), "{n}");
        }
        for n in ["environment.md", "keyboard.txt", "monkey.png"] {
            assert!(!is_secret(n), "{n}");
        }
    }

    #[test]
    fn tells_text_from_other_things() {
        assert_eq!(as_text(b"\xef\xbb\xbfhi").as_deref(), Some("hi"));
        assert_eq!(as_text(&[0xff, 0xfe, b'h', 0, b'i', 0]).as_deref(), Some("hi"));
        assert!(as_text(&[0x4d, 0x5a, 0, 1, 2]).is_none());
        assert!(as_text(&[0x80, 0x81, 0x82, 0x83, b'a']).is_none());
    }

    #[test]
    fn reads_office_text() {
        assert_eq!(office_words("<w:p><w:r><w:t>Tom &amp;amp; Jerry</w:t></w:r></w:p><w:p><w:t>two</w:t></w:p>"), "Tom &amp; Jerry\ntwo");
    }

    #[test]
    fn names_files_safely() {
        assert_eq!(slug("../../Best budget mic?!"), "best-budget-mic");
        assert_eq!(slug("???"), "postcard");
    }
}
