//! His study hour: turns what you feed him into questions. Asking, marking and remembering what you
//! got wrong happens on the page, without using his brain again.

use crate::mind::think;
use serde_json::Value;
use std::time::Duration;

const STUDY: &str = include_str!("study.md");

/// Returns his raw answer, which the page checks before using.
#[tauri::command(async)]
pub fn study_make(text: String, extras: Vec<Value>, model: String) -> Result<String, String> {
    think("study.md", STUDY, &text, extras, &model, true, Duration::from_secs(240))
}
