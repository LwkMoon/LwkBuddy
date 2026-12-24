# Helping out

Ideas, bug reports and pull requests are welcome.

## Getting started

You need Windows 10 or 11, [Rust](https://rustup.rs) with the MSVC build tools, and Node 22 or newer for the tests. Nothing is installed
from npm and there is no bundler: `ui/` is plain JavaScript modules, built into the program by `sh build.sh` (Git Bash).

Most things can be tried without building at all. Run `python -m http.server` in the project folder and open:

- `tests/playground.html`, a fake desktop he can live on
- `tests/looks.html`, every outfit and prop on one page

## Where things are

| Place | What |
|---|---|
| `ui/brain.js` | What he decides to do. No drawing and no Windows in here, so it can be tested |
| `ui/draw.js`, `extras.js`, `room.js`, `fx.js` | How he looks. Everything is drawn in code, there are no image files |
| `ui/main.js` | Joins him to the real desktop |
| `ui/talk.js`, `src-tauri/src/mind.rs`, `free.rs` | Chatting, with Claude Code or the free brain |
| `ui/study.js`, `cards.js`, `src-tauri/src/study.rs` | Quizzes, and when each question comes back |
| `ui/news.js`, `src-tauri/src/news.rs` | Newer versions. A release needs both files from `sh build.sh setup`, and `docs/new.txt` says what is new |
| `ui/meet.js`, `ui/week.js`, `ui/tell.js` | The first meeting, the card of the week, and telling Moon something |
| `ui/pace.js` | When he needs a new picture. This is what keeps him light |
| `ui/skills.js`, `ui/wants.js` | Plain requests he understands by himself |
| `src-tauri/src/ears.rs`, `sharp.rs`, `key.rs` | The microphone, turning speech into words, and the talk key |
| `src-tauri/src/desktop.rs` | Windows, monitors and the cursor |

## Before you send something

```
node --test tests/*.test.js
cd src-tauri && cargo test --release
```

- He is a guest on someone's desktop. He never steals the keyboard, blocks clicks, or makes noise nobody asked for.
- Sitting still has to cost close to nothing. Check the CPU use if you touch the main loop.
- Anything that reads the screen, the microphone or files is off until it is asked for, and is listed under Privacy in the README.
- His lines are lowercase, short, and pretend not to care.
