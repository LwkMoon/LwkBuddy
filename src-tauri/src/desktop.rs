//! Everything he can sense about the desktop: cursor, window edges, monitors, idle time.
//! Only positions and sizes are read here. Window titles and contents never are.

use serde::Serialize;
use std::{ffi::c_void, mem::size_of, ptr::null_mut};
use windows_sys::core::BOOL;
use windows_sys::Win32::{
    Foundation::{HWND, LPARAM, POINT, RECT},
    Graphics::{
        Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS},
        Gdi::{
            EnumDisplayMonitors, GetMonitorInfoW, MonitorFromWindow, HDC, HMONITOR, MONITORINFO,
            MONITOR_DEFAULTTONEAREST,
        },
    },
    System::SystemInformation::GetTickCount,
    UI::{
        HiDpi::GetDpiForWindow,
        Input::KeyboardAndMouse::{
            GetAsyncKeyState, GetLastInputInfo, LASTINPUTINFO, VK_LBUTTON, VK_RBUTTON,
        },
        WindowsAndMessaging::*,
    },
};

#[derive(Serialize, Clone, Copy, PartialEq)]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
}

impl From<RECT> for Rect {
    fn from(r: RECT) -> Self {
        Rect { x: r.left, y: r.top, w: r.right - r.left, h: r.bottom - r.top }
    }
}

#[derive(Serialize)]
pub struct Monitor {
    full: Rect,
    work: Rect,
}

#[derive(Serialize)]
pub struct Platform {
    id: i64,
    #[serde(flatten)]
    rect: Rect,
}

#[derive(Serialize)]
pub struct World {
    monitors: Vec<Monitor>,
    /// Visible windows, front to back.
    windows: Vec<Platform>,
    idle_ms: u32,
    /// LwkNotch, the other one living on this screen, while it is showing.
    notch: Option<Rect>,
}

pub fn cursor() -> (i32, i32) {
    let mut p = POINT { x: 0, y: 0 };
    unsafe { GetCursorPos(&mut p) };
    (p.x, p.y)
}

/// True while the main mouse button is held, respecting swapped buttons.
pub fn primary_down() -> bool {
    unsafe {
        let key = if GetSystemMetrics(SM_SWAPBUTTON) != 0 { VK_RBUTTON } else { VK_LBUTTON };
        GetAsyncKeyState(key as i32) < 0
    }
}

fn class_name(hwnd: HWND) -> String {
    let mut buf = [0u16; 64];
    let n = unsafe { GetClassNameW(hwnd, buf.as_mut_ptr(), buf.len() as i32) };
    String::from_utf16_lossy(&buf[..n.max(0) as usize])
}

fn is_shell(hwnd: HWND) -> bool {
    matches!(
        class_name(hwnd).as_str(),
        "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd" | "Windows.UI.Core.CoreWindow"
    )
}

fn frame_rect(hwnd: HWND) -> Option<RECT> {
    let mut r = RECT { left: 0, top: 0, right: 0, bottom: 0 };
    let ok = unsafe {
        DwmGetWindowAttribute(
            hwnd,
            DWMWA_EXTENDED_FRAME_BOUNDS as u32,
            &mut r as *mut _ as *mut c_void,
            size_of::<RECT>() as u32,
        )
    };
    (ok == 0).then_some(r)
}

fn is_cloaked(hwnd: HWND) -> bool {
    let mut v = 0u32;
    unsafe {
        DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED as u32, &mut v as *mut _ as *mut c_void, 4);
    }
    v != 0
}

fn is_ours(hwnd: HWND) -> bool {
    let mut pid = 0;
    unsafe { GetWindowThreadProcessId(hwnd, &mut pid) };
    pid == std::process::id()
}

fn is_real_window(hwnd: HWND) -> bool {
    unsafe {
        IsWindowVisible(hwnd) != 0
            && IsIconic(hwnd) == 0
            && GetWindowLongW(hwnd, GWL_EXSTYLE) as u32 & (WS_EX_TOOLWINDOW | WS_EX_TRANSPARENT) == 0
            && !is_ours(hwnd)
            && !is_shell(hwnd)
            && !is_cloaked(hwnd)
    }
}

/// Where a window is now, or None once it is closed, minimised or hidden.
pub fn window_rect(id: i64) -> Option<Rect> {
    let hwnd = id as isize as HWND;
    unsafe {
        if IsWindow(hwnd) == 0 || !is_real_window(hwnd) {
            return None;
        }
    }
    frame_rect(hwnd).map(Rect::from)
}

unsafe extern "system" fn on_window(hwnd: HWND, out: LPARAM) -> BOOL {
    let list = &mut *(out as *mut Vec<Platform>);
    if is_real_window(hwnd) {
        if let Some(r) = frame_rect(hwnd) {
            let rect = Rect::from(r);
            if rect.w > 40 && rect.h > 20 {
                list.push(Platform { id: hwnd as isize as i64, rect });
            }
        }
    }
    (list.len() < 48) as BOOL
}

unsafe extern "system" fn on_monitor(m: HMONITOR, _: HDC, _: *mut RECT, out: LPARAM) -> BOOL {
    let list = &mut *(out as *mut Vec<Monitor>);
    if let Some(info) = monitor_info(m) {
        list.push(Monitor { full: info.rcMonitor.into(), work: info.rcWork.into() });
    }
    1
}

fn monitor_info(m: HMONITOR) -> Option<MONITORINFO> {
    unsafe {
        let mut info: MONITORINFO = std::mem::zeroed();
        info.cbSize = size_of::<MONITORINFO>() as u32;
        (GetMonitorInfoW(m, &mut info) != 0).then_some(info)
    }
}

pub fn world() -> World {
    let mut windows: Vec<Platform> = Vec::new();
    let mut monitors: Vec<Monitor> = Vec::new();
    unsafe {
        EnumWindows(Some(on_window), &mut windows as *mut _ as LPARAM);
        EnumDisplayMonitors(null_mut(), std::ptr::null(), Some(on_monitor), &mut monitors as *mut _ as LPARAM);
        let mut last = LASTINPUTINFO { cbSize: size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
        GetLastInputInfo(&mut last);
        World { monitors, windows, idle_ms: GetTickCount().wrapping_sub(last.dwTime), notch: notch() }
    }
}

/// How big the closed notch is, from its own settings. Read once: it hardly ever changes.
fn notch_size() -> (f64, f64) {
    static SIZE: std::sync::OnceLock<(f64, f64)> = std::sync::OnceLock::new();
    *SIZE.get_or_init(|| {
        let v: serde_json::Value = std::env::var_os("APPDATA")
            .and_then(|a| std::fs::read_to_string(std::path::Path::new(&a).join("LwkNotch\\settings.json")).ok())
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_default();
        (v["collapsed_width"].as_f64().unwrap_or(190.0), v["collapsed_height"].as_f64().unwrap_or(32.0))
    })
}

/// Its window is as big as the open notch and mostly empty, so this works out where the closed one is.
fn notch() -> Option<Rect> {
    let class: Vec<u16> = "LwkNotchWindow\0".encode_utf16().collect();
    let mut w: HWND = null_mut();
    unsafe {
        loop {
            w = FindWindowExW(null_mut(), w, class.as_ptr(), std::ptr::null());
            if w.is_null() {
                return None;
            }
            let mut r = RECT { left: 0, top: 0, right: 0, bottom: 0 };
            if IsWindowVisible(w) == 0 || GetWindowRect(w, &mut r) == 0 || r.right <= r.left {
                continue;
            }
            let scale = GetDpiForWindow(w) as f64 / 96.0;
            let (wide, high) = notch_size();
            let (wide, high) = ((wide * scale) as i32, (high * scale) as i32);
            return Some(Rect { x: (r.left + r.right - wide) / 2, y: r.top, w: wide, h: high });
        }
    }
}

/// A game, video or presentation covering the same monitor he is on.
pub fn fullscreen_over(own: HWND) -> bool {
    unsafe {
        let front = GetForegroundWindow();
        if front.is_null() || is_ours(front) || is_shell(front) || IsWindowVisible(front) == 0 {
            return false;
        }
        let m = MonitorFromWindow(front, MONITOR_DEFAULTTONEAREST);
        if m != MonitorFromWindow(own, MONITOR_DEFAULTTONEAREST) {
            return false;
        }
        let has_caption = GetWindowLongW(front, GWL_STYLE) as u32 & WS_CAPTION == WS_CAPTION;
        let mut r = RECT { left: 0, top: 0, right: 0, bottom: 0 };
        GetWindowRect(front, &mut r);
        match monitor_info(m) {
            Some(i) => {
                let s = i.rcMonitor;
                !has_caption && r.left <= s.left && r.top <= s.top && r.right >= s.right && r.bottom >= s.bottom
            }
            None => false,
        }
    }
}

/// Moves and resizes in one step, so he never appears to jump.
pub fn place(hwnd: HWND, x: i32, y: i32, w: i32, h: i32) {
    unsafe {
        SetWindowPos(hwnd, null_mut(), x, y, w, h, SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOOWNERZORDER);
    }
}

pub fn move_to(hwnd: HWND, x: i32, y: i32) {
    unsafe {
        SetWindowPos(hwnd, null_mut(), x, y, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOOWNERZORDER);
    }
}

/// Back on top of everything, without taking focus.
pub fn raise(hwnd: HWND) {
    unsafe {
        SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOSIZE | SWP_NOMOVE | SWP_NOACTIVATE);
    }
}

pub fn front() -> HWND {
    unsafe { GetForegroundWindow() }
}

/// If he has the keyboard, return it to what you were doing, or to the next window if that is gone.
pub fn give_focus_back(own: HWND, before: HWND) {
    unsafe {
        if before == own || GetForegroundWindow() != own {
            return;
        }
        // A notification or the start menu must not get it back: nothing could take it from them again.
        let popup = class_name(before) == "Windows.UI.Core.CoreWindow";
        if !before.is_null() && !popup && IsWindowVisible(before) != 0 {
            SetForegroundWindow(before);
        } else if let Some(next) = world().windows.first() {
            SetForegroundWindow(next.id as isize as HWND);
        }
    }
}
