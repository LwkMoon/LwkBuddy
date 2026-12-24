#![windows_subsystem = "windows"]

mod desktop;
mod ears;
mod free;
mod hands;
mod home;
mod hooks;
mod key;
mod mind;
mod news;
mod parse;
mod pc;
mod sharp;
mod soul;
mod study;
mod tune;
mod work;

use serde::{Deserialize, Serialize};
use std::{path::PathBuf, sync::{atomic::{AtomicBool, Ordering::Relaxed}, Mutex}, time::{Duration, Instant}};
use tauri::{
    menu::{CheckMenuItemBuilder, Menu, MenuBuilder, MenuItemBuilder, SubmenuBuilder},
    tray::{MouseButton, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, RunEvent, State, WebviewWindow, Wry,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use windows_sys::Win32::Foundation::HWND;

const HOTKEYS: [(&str, &str); 5] =
    [("ctrl+alt+t", "talk"), ("ctrl+alt+b", "call"), ("ctrl+alt+h", "home"), ("ctrl+alt+g", "look"), ("ctrl+alt+p", "pocket:add")];

/// Held down while you speak to him.
const HOLD: &str = "ctrl+alt+v";

/// What the tray menu should currently show.
#[derive(Deserialize, Clone, Default)]
#[serde(rename_all = "camelCase", default)]
struct MenuState {
    asleep: bool,
    home: bool,
    stay: bool,
    drive: bool,
    quiet: bool,
    talking: bool,
    signed_out: bool,
    /// Thinks with the free brain instead of Claude Code.
    free: bool,
    watching: bool,
    /// Remembers recent copies while he runs.
    copies: bool,
    /// When focus time ends, or empty.
    focus: String,
    /// What the lists in his menu say, with the id each line sends back.
    reminders: Vec<(String, String)>,
    pockets: Vec<(String, String)>,
    postcards: Vec<(String, String)>,
    /// Outfits: id, label, and whether he has earned it yet.
    outfits: Vec<(String, String, bool)>,
    /// How his plant is doing, and what it is like outside.
    plant: String,
    sky: String,
    music: bool,
    songs: bool,
    mumble: bool,
    wakes: bool,
    brain: String,
    outfit: String,
    size: String,
}

#[derive(Default)]
struct Shared {
    menu: Mutex<MenuState>,
    ghost: Mutex<Option<bool>>,
    /// The window you were using before he took the keyboard.
    before_focus: Mutex<isize>,
    /// Out of the way for a game or a video.
    away: AtomicBool,
}

impl Shared {
    pub fn is_away(&self) -> bool {
        self.away.load(Relaxed)
    }
}

#[derive(Serialize)]
struct Frame {
    cx: i32,
    cy: i32,
    down: bool,
    ride: Option<desktop::Rect>,
}

fn hwnd(w: &WebviewWindow) -> HWND {
    w.hwnd().map(|h| h.0 as HWND).unwrap_or(std::ptr::null_mut())
}

/// Always through the framework: it keeps its own idea of whether he is visible, and
/// would hide him again on the next style change if we showed the window directly.
fn set_shown(window: &WebviewWindow, shown: bool) {
    let w = window.clone();
    let _ = window.run_on_main_thread(move || {
        if shown {
            let front = desktop::front();
            let _ = w.show();
            desktop::raise(hwnd(&w));
            desktop::give_focus_back(hwnd(&w), front);
        } else {
            let _ = w.hide();
        }
    });
}

/// Called once per drawn frame: moves him, and reports the cursor and whatever he is standing on.
#[tauri::command]
fn frame(window: WebviewWindow, shared: State<Shared>, x: i32, y: i32, solid: bool, ride: Option<i64>) -> Frame {
    desktop::move_to(hwnd(&window), x, y);
    touchable(&window, &shared, solid);
    look_around(ride)
}

/// The same while he sits still. Answers as soon as there is something to react to, or after `max` milliseconds.
/// The mouse only counts after `min`, so moving it around does not keep him busy.
#[tauri::command]
async fn rest(window: WebviewWindow, solid: bool, ride: Option<i64>, min: u64, max: u64) -> Result<Frame, ()> {
    tauri::async_runtime::spawn_blocking(move || {
        touchable(&window, &window.state::<Shared>(), solid);
        let (start, first) = (Instant::now(), look_around(ride));
        loop {
            std::thread::sleep(Duration::from_millis(15));
            let (now, spent) = (look_around(ride), start.elapsed().as_millis() as u64);
            // Behind a fullscreen game or video there is nothing to do at all.
            if window.state::<Shared>().is_away() && spent < 1000 {
                continue;
            }
            let moved = (now.cx - first.cx).abs() + (now.cy - first.cy).abs() > 2;
            if spent >= max.min(1000) || now.down != first.down || now.ride != first.ride || (moved && spent >= min) {
                return now;
            }
        }
    }).await.map_err(|_| ())
}

fn look_around(ride: Option<i64>) -> Frame {
    let (cx, cy) = desktop::cursor();
    Frame { cx, cy, down: desktop::primary_down(), ride: ride.and_then(desktop::window_rect) }
}

/// Clicks pass straight through everywhere except on him.
fn touchable(window: &WebviewWindow, shared: &Shared, solid: bool) {
    let mut ghost = shared.ghost.lock().unwrap();
    if *ghost != Some(!solid) {
        if window.set_ignore_cursor_events(!solid).is_ok() {
            *ghost = Some(!solid);
            if solid {
                // Other programs keep invisible strips on top that would swallow the click.
                desktop::raise(hwnd(window));
            }
        }
    }
}

#[tauri::command]
fn world() -> desktop::World {
    desktop::world()
}

#[tauri::command]
fn ready(window: WebviewWindow) {
    set_shown(&window, true);
}

#[tauri::command]
fn resize(window: WebviewWindow, x: i32, y: i32, w: i32, h: i32) {
    desktop::place(hwnd(&window), x, y, w, h);
}

/// He only takes keyboard focus while being driven or talked to.
#[tauri::command]
fn take_focus(window: WebviewWindow, shared: State<Shared>, on: bool) {
    let mut before = shared.before_focus.lock().unwrap();
    if on {
        let front = desktop::front();
        if front != hwnd(&window) {
            *before = front as isize;
        }
        let _ = window.set_focusable(true);
        let _ = window.set_focus();
        desktop::raise(hwnd(&window));
    } else {
        desktop::give_focus_back(hwnd(&window), *before as HWND);
        let _ = window.set_focusable(false);
    }
}

#[tauri::command]
fn sync_menu(app: AppHandle, shared: State<Shared>, state: MenuState) {
    *shared.menu.lock().unwrap() = state.clone();
    if let (Some(tray), Ok(menu)) = (app.tray_by_id("tray"), build_menu(&app, &state)) {
        let _ = tray.set_menu(Some(menu));
    }
}

/// Quits after a moment to say goodnight, but he never holds you up.
#[tauri::command]
fn goodnight(app: AppHandle) {
    let _ = app.emit("menu", "quit");
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(1700));
        app.exit(0);
    });
}

fn settings_path() -> Option<PathBuf> {
    mind::folder().map(|f| f.join("settings.json"))
}

#[tauri::command]
fn load_settings() -> serde_json::Value {
    settings_path()
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_else(|| serde_json::json!({}))
}

#[tauri::command]
fn save_settings(settings: serde_json::Value) -> Result<(), String> {
    let path = settings_path().ok_or("no home folder")?;
    hands::write_whole(&path, settings.to_string().as_bytes())
}

fn build_menu(app: &AppHandle, s: &MenuState) -> tauri::Result<Menu<Wry>> {
    let pick = |id: &str, label: &str, on: bool| CheckMenuItemBuilder::with_id(id, label).checked(on).build(app);
    let mut outfit = SubmenuBuilder::new(app, "Outfit");
    for (id, label, earned) in &s.outfits {
        outfit = if *earned {
            outfit.item(&pick(&format!("outfit:{id}"), label, s.outfit == *id)?)
        } else {
            outfit.item(&MenuItemBuilder::new(label).enabled(false).build(app)?)
        };
    }
    let outfit = outfit.build()?;
    let play = SubmenuBuilder::new(app, "Play")
        .text("play:hide", "Hide and seek")
        .text("play:rps", "Rock paper scissors")
        .text("play:dance", "Dance")
        .text("play:breathe", "Breathe with him (1 minute)")
        .build()?;
    let mut life = SubmenuBuilder::new(app, "His little life").text("scrapbook", "Open his scrapbook").separator();
    for info in [&s.plant, &s.sky].into_iter().filter(|t| !t.is_empty()) {
        life = life.item(&MenuItemBuilder::new(info).enabled(false).build(app)?);
    }
    let life = life.build()?;
    let habits = SubmenuBuilder::new(app, "Habits")
        .item(&pick("stay", "Stay put", s.stay)?)
        .item(&pick("quiet", "Quiet mode", s.quiet)?)
        .item(&pick("dance", "Dance when music plays", s.music)?)
        .item(&pick("songs", "Talk about my music", s.songs)?)
        .item(&pick("mumble", "Mumble out loud when he talks", s.mumble)?)
        .separator()
        .item(&pick("watch", "Watch my Claude Code", s.watching)?)
        .item(&pick("wakes", "Start with Windows", s.wakes)?)
        .build()?;
    let size = SubmenuBuilder::new(app, "Size")
        .item(&pick("size:small", "Small", s.size == "small")?)
        .item(&pick("size:medium", "Medium", s.size != "small" && s.size != "large")?)
        .item(&pick("size:large", "Large", s.size == "large")?)
        .build()?;
    let brain = SubmenuBuilder::new(app, "Brain")
        .item(&pick("mind:free", "Free (OpenRouter)", s.free)?)
        .item(&pick("brain:haiku", "Claude, quick (uses the least)", !s.free && s.brain == "haiku")?)
        .item(&pick("brain:sonnet", "Claude, smart", !s.free && s.brain != "haiku" && s.brain != "opus")?)
        .item(&pick("brain:opus", "Claude, deep (uses the most)", !s.free && s.brain == "opus")?)
        .build()?;
    let list = |title: &str, items: &[(String, String)], none: &str| {
        let mut sub = SubmenuBuilder::new(app, title);
        for (id, label) in items {
            // A single & would underline the next letter instead of showing up.
            sub = sub.text(id, label.replace('&', "&&"));
        }
        if items.is_empty() {
            sub = sub.item(&MenuItemBuilder::new(none).enabled(false).build(app)?);
        }
        Ok::<_, tauri::Error>(sub)
    };
    let focus = if s.focus.is_empty() {
        SubmenuBuilder::new(app, "Focus time").text("focus:25", "25 minutes").text("focus:50", "50 minutes").text("focus:90", "90 minutes").build()?
    } else {
        SubmenuBuilder::new(app, format!("Focus time (until {})", s.focus)).text("focus:0", "Stop focusing").build()?
    };
    let reminders = list("Reminders (click to cancel)", &s.reminders, "None. Tell him: remind me in 20 min to...")?.build()?;
    let mut pockets = list("Pockets (click to copy)", &s.pockets, "Empty")?
        .separator()
        .text("pocket:add", "Keep my last copy\tCtrl+Alt+P")
        .item(&pick("pocket:watch", "Hold my recent copies too", s.copies)?);
    if !s.pockets.is_empty() {
        pockets = pockets.text("pocket:empty", "Empty his pockets");
    }
    let pockets = pockets.build()?;
    let postcards = list("Postcards", &s.postcards, "None. Tell him: go find the best...")?.build()?;
    let mut menu = MenuBuilder::new(app);
    if s.signed_out {
        menu = menu.text("offer", "Get him a brain");
    }
    menu.text("talk", if s.talking { "Stop talking\tCtrl+Alt+T" } else { "Talk to him\tCtrl+Alt+T" })
        .text("look", "Show him something\tCtrl+Alt+G")
        .separator()
        .text("call", "Come here\tCtrl+Alt+B")
        .text("home", if s.home { "Come out of the tent\tCtrl+Alt+H" } else { "Go home\tCtrl+Alt+H" })
        .text("sleep", if s.asleep { "Wake up" } else { "Take a nap" })
        .separator()
        .item(&focus)
        .text("study", "Study buddy")
        .item(&reminders)
        .item(&pockets)
        .item(&postcards)
        .separator()
        .item(&pick("drive", "Drive him (arrow keys, Esc to stop)", s.drive)?)
        .item(&play)
        .item(&life)
        .separator()
        .item(&habits)
        .item(&outfit)
        .item(&size)
        .item(&brain)
        .text("memory", "Open his memory")
        .separator()
        .text("quit", "Say goodnight (quit)")
        .build()
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    if args.first().is_some_and(|a| a == "hook") {
        return work::hook(args.get(1).is_some_and(|a| a == "ask"));
    }

    if home::moving(&args) {
        return;
    }
    let leaving = args.first().is_some_and(|a| a == "quit");

    tauri::Builder::default()
        // Starting him twice just calls the first one over.
        .plugin(tauri_plugin_single_instance::init(|app, args, _| {
            if args.iter().any(|a| a == "quit") {
                return app.exit(0);
            }
            let _ = app.emit("menu", "call");
        }))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .manage(Shared::default())
        .manage(mind::Mind::default())
        .manage(free::Free::default())
        .manage(work::Desk::default())
        .manage(hands::Glass::default())
        .manage(hands::Trip::default())
        .manage(soul::Asleep::default())
        .manage(ears::Ears::default())
        .invoke_handler(tauri::generate_handler![
            frame, rest, world, ready, resize, take_focus, sync_menu, goodnight, load_settings, save_settings,
            mind::mind_send, mind::mind_permit, mind::mind_stop, mind::mind_reset, mind::mind_wake, mind::mind_status, mind::mind_sign_in, mind::mind_keep,
            mind::mind_open_memory, mind::mind_past, mind::mind_brains, free::free_sign_in, free::free_forget, free::free_left,
            study::study_make, news::version, news::news_look, news::news_get, work::work_watching, work::work_watch, work::work_answer,
            hands::store_load, hands::store_save, hands::taste, hands::bite, hands::snap, hands::crop, hands::snap_forget,
            hands::copies, hands::copied, hands::copy_back, hands::distraction, hands::ring, hands::project_state,
            hands::trip_start, hands::trip_stop, hands::postcard_keep, hands::postcard_list, hands::postcard_open,
            soul::dream, soul::memory_tidy, soul::scrapbook_open, soul::hear, soul::health,
            soul::wakes_with_windows, soul::wake_with_windows, hands::snap_copy, ears::ears_level, ears::ears_open, ears::ears_close,
            sharp::ears_sharp, sharp::ears_get, key::talk_key,
            tune::tune_now, tune::tune_do, tune::volume, tune::volume_set,
            pc::apps, pc::app_open, pc::site_open, pc::find_files, pc::found_open, pc::pc_show, pc::keep_picture, pc::tell_moon,
            pc::disk_look, pc::disk_show, pc::disk_clean
        ])
        .on_menu_event(|app, event| match event.id().as_ref() {
            "quit" => goodnight(app.clone()),
            id => {
                let _ = app.emit("menu", id);
            }
        })
        .setup(move |app| {
            let handle = app.handle().clone();
            if leaving {
                // Nobody was home to ask.
                handle.exit(0);
                return Ok(());
            }
            let _ = app.global_shortcut().on_shortcut(HOLD, |app, _, e| {
                if e.state == ShortcutState::Pressed { ears::open(app, false) } else { ears::close() }
            });
            for (keys, action) in HOTKEYS {
                // Another program may already own a hotkey. The menu still works, so carry on.
                let _ = app.global_shortcut().on_shortcut(keys, move |app, _, e| {
                    if e.state == ShortcutState::Pressed {
                        let _ = app.emit("menu", action);
                    }
                });
            }

            let mut tray = TrayIconBuilder::with_id("tray")
                .tooltip("LwkBuddy")
                .menu(&build_menu(&handle, &MenuState::default())?)
                .show_menu_on_left_click(false)
                .on_tray_icon_event(|tray, e| {
                    if let TrayIconEvent::DoubleClick { button: MouseButton::Left, .. } = e {
                        let _ = tray.app_handle().emit("menu", "call");
                    }
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;

            work::listen(handle.clone(), app.state::<work::Desk>().inner().clone());
            std::thread::spawn(work::keep_linked);
            std::thread::spawn(news::tidy_up);
            std::thread::spawn(soul::keep_listening);
            let keys = handle.clone();
            std::thread::spawn(move || key::watch(keys));
            mind::rest_when_quiet(app.state::<mind::Mind>().inner().clone());

            // Step aside for fullscreen games and videos, come back afterwards.
            let window = app.get_webview_window("buddy").expect("buddy window");
            std::thread::spawn(move || {
                let mut hidden = false;
                loop {
                    std::thread::sleep(Duration::from_millis(700));
                    let full = desktop::fullscreen_over(hwnd(&window));
                    if full != hidden {
                        hidden = full;
                        window.state::<Shared>().away.store(full, Relaxed);
                        set_shown(&window, !full);
                    }
                }
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("LwkBuddy could not start")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                app.state::<free::Free>().hush();
                app.state::<mind::Mind>().shut_down();
                app.state::<hands::Trip>().cancel();
            }
        });
}
