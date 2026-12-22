//! The careful bits: editing the Claude Code settings file, and describing a request truthfully.

use serde_json::{json, Value};

const SHOWN: usize = 6000;
const QUIET_EVENTS: [&str; 7] = ["SessionStart", "UserPromptSubmit", "Notification", "Stop", "StopFailure", "Interrupt", "SessionEnd"];

pub fn clip(s: &str, max: usize) -> (String, bool) {
    match s.char_indices().nth(max) {
        Some((i, _)) => (s[..i].to_string(), false),
        None => (s.to_string(), true),
    }
}

/// Exactly what is being asked for, in full, or clearly marked as cut short.
pub fn describe(tool: &str, input: &Value) -> (String, bool) {
    let get = |k: &str| input[k].as_str();
    if let (Some(command), true) = (get("command"), matches!(tool, "Bash" | "PowerShell")) {
        return clip(command, SHOWN);
    }
    if let (Some(path), "Write") = (get("file_path"), tool) {
        let lines = get("content").map(|c| c.lines().count()).unwrap_or(0);
        return (format!("{path}\n({lines} lines)"), true);
    }
    if let (Some(path), "Read") = (get("file_path"), tool) {
        return (path.to_string(), true);
    }
    if let (Some(path), "Edit") = (get("file_path"), tool) {
        let (old, a) = clip(get("old_string").unwrap_or(""), SHOWN / 2);
        let (new, b) = clip(get("new_string").unwrap_or(""), SHOWN / 2);
        return (format!("{path}\n\nreplace:\n{old}\n\nwith:\n{new}"), a && b);
    }
    clip(&serde_json::to_string_pretty(input).unwrap_or_default(), SHOWN)
}

pub fn is_ours(hook: &Value) -> bool {
    hook["command"].as_str().is_some_and(|c| c.to_lowercase().contains("lwkbuddy.exe\" hook"))
}

/// The same settings with his hooks taken out and, if `exe` is given, put back in.
/// Everyone else's hooks and settings stay exactly as they were.
pub fn rewrite(mut settings: Value, exe: Option<&str>) -> Result<Value, String> {
    let root = settings.as_object_mut().ok_or("settings.json is not an object")?;
    // Edited in place, so the file keeps its order.
    let hooks = root
        .entry("hooks")
        .or_insert_with(|| json!({}))
        .as_object_mut()
        .ok_or("the hooks setting has an unexpected shape")?;
    for groups in hooks.values_mut().filter_map(Value::as_array_mut) {
        groups.retain_mut(|g| {
            let Some(list) = g.get_mut("hooks").and_then(Value::as_array_mut) else { return true };
            let before = list.len();
            list.retain(|h| !is_ours(h));
            before == list.len() || !list.is_empty()
        });
    }
    hooks.retain(|_, g| g.as_array().is_none_or(|a| !a.is_empty()));
    if let Some(exe) = exe {
        let mut add = |event: &str, hook: Value| {
            let list = hooks.entry(event).or_insert_with(|| json!([]));
            if let Some(a) = list.as_array_mut() {
                a.push(json!({ "hooks": [hook] }));
            }
        };
        for event in QUIET_EVENTS {
            add(event, json!({ "type": "command", "command": format!("\"{exe}\" hook"), "async": true, "timeout": 10 }));
        }
        add("PermissionRequest", json!({ "type": "command", "command": format!("\"{exe}\" hook ask"), "timeout": 600 }));
    }
    if hooks.is_empty() {
        root.shift_remove("hooks");
    }
    Ok(settings)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn existing() -> Value {
        json!({ "theme": "dark", "hooks": {
            "Stop": [{ "hooks": [{ "type": "command", "command": "\"C:/x/lwknotch.exe\" hook" }] }],
            "Notification": [{ "matcher": "", "hooks": [{ "type": "command", "command": "\"C:/x/lwknotch.exe\" hook" }] }]
        }, "model": "opus" })
    }

    #[test]
    fn linking_keeps_other_hooks_and_unlinking_restores_the_file() {
        let on = rewrite(existing(), Some("C:/b/lwkbuddy.exe")).unwrap();
        assert_eq!(on["hooks"]["Stop"].as_array().unwrap().len(), 2);
        assert_eq!(on["hooks"]["Stop"][0], existing()["hooks"]["Stop"][0]);
        assert_eq!(on["theme"], "dark");
        assert_eq!(rewrite(on.clone(), Some("C:/b/lwkbuddy.exe")).unwrap(), on);
        assert_eq!(rewrite(on, None).unwrap(), existing());
    }

    #[test]
    fn odd_settings_are_refused_not_overwritten() {
        assert!(rewrite(json!([]), Some("x")).is_err());
        assert!(rewrite(json!({ "hooks": "nope" }), Some("x")).is_err());
    }

    #[test]
    fn long_requests_are_marked_as_cut_short() {
        assert_eq!(describe("Bash", &json!({ "command": "ls" })), ("ls".into(), true));
        assert!(!describe("Bash", &json!({ "command": "a".repeat(9000) })).1);
        assert!(!describe("mcp__x__y", &json!({ "q": "é".repeat(9000) })).1);
    }
}
