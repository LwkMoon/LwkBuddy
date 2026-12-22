# LwkBuddy

A tiny lowkey companion that lives on your Windows desktop. He walks on the taskbar, sits on your
windows, peeks from behind them, naps when you leave, and pretends not to care.

## Controls

| Do this | He does this |
|---|---|
| Click | Pokes him |
| Rub the cursor over him | Pets him |
| Drag, then let go | Carries or throws him |
| Right click him, or the tray icon | Menu: games, outfits, naps, driving, habits, quit |
| Ctrl+Alt+T, or double click him | Opens the chat box. Enter sends, Up recalls, Esc closes. Poke him to interrupt |
| Ctrl+Alt+B | Calls him over |
| Ctrl+Alt+H | Sends him home to his tent, or brings him out |
| Ctrl+Alt+G | Hands you his magnifying glass: drag over part of the screen, then ask about it |
| Ctrl+Alt+P | Puts your last copied text in his pocket |
| Drop files on him | He eats them and tells you what is inside |

While driving: arrow keys or WASD to move, up to jump, down to hop off a window, Esc to stop.

## His brain

He thinks with the Claude Code already installed on this PC, under your own sign in, so chatting
draws on your plan. He only runs it while you are talking and lets it go after five quiet minutes.
In chat it gets no tools: he sees only what you hand him, and cannot change files. API keys are ignored on purpose.

He stops after 100 messages a day. Change `dailyLimit` in `settings.json` to move that.

Everything he keeps is plain text in `~/.lwkbuddy`, yours to read, edit or delete:
`memory.md` is what he remembers about you, `chat.jsonl` is what you have said to each other.

## His day job

Right click him and pick **Watch my Claude Code**. He puts on a hard hat while a session works, holds
up a note when it finishes, and shows permission requests as a card: Allow once, Deny, or Later, which
hands it back to Claude Code's own prompt. Extra sessions get their own mini buddies.

Switching it on adds his hooks to `~/.claude/settings.json` and leaves everything else in there alone.
The previous file is kept next to it as `settings.json.lwkbuddy-backup`. Switching it off removes only
his hooks. The events stay on this PC, behind a random key that changes every time he starts.

## His hands

- **Files:** text, code, PDFs, pictures, Word, PowerPoint, Excel and folders (names only). Up to five at a time.
  He refuses files that usually hold passwords or keys, such as `.env` and `.pem`.
- **Reminders and timers:** say `remind me at 5 to call mum`, `timer 10m for tea`, or ask in your own words.
  They survive a restart. If one comes due while he is off, he tells you when he is back.
- **Focus time:** say `focus 45`, or pick it from the menu. He sits still with a tiny sword, saves up finished
  Claude Code news for the end, and glares if you open something on the `distractions` list in `settings.json`.
- **Pockets:** keeps up to 12 bits of text. Click one in the menu to copy it again. "Hold my recent copies too"
  is off until you switch it on. Those are never saved, and copies marked private by password managers are skipped.
- **Research trips:** say `go find the best budget mic`. He walks off, searches the web, and comes back with a
  postcard. A trip counts as five messages. He takes only the question with him, not what he remembers about you.
- **Daily notes:** a note in the morning, a recap after 9pm, and a nudge when a project you worked on with Claude
  Code has gone three hours or more without a commit. He only looks at git. He never commits anything.

Plain requests like the ones above are understood on this PC and use none of your plan.

## His little life

- **Dreams and a diary:** when you are away and he naps, he writes a diary page, dreams, and thinks of new things
  to say. At most once every 15 hours, and only if something happened. It counts as three messages. Open his
  scrapbook from the menu, or say `scrapbook`, to read it all. Once he knows 25 things about you he also tidies
  `memory.md` while he sleeps, and keeps the old version as `memory-before-tidying.md`.
- **A plant** grows with your focus time, four hours from seed to flower. Finished flowers go in his garden.
- **Outfits** are earned by things you do together. The menu shows how far along each one is.
- **Weather:** off until you say `my city is oslo`. He then dresses for it, and warns you about rain in the morning
  note. `weather` asks, `forget my city` switches it off.
- **Music:** he puts on headphones and dances when something is playing.
- **Games:** `hide and seek`, `rock`, `flip a coin`, `roll a d20`, `dance`, and `breathe` for one calm minute.
- **Small worries:** a nudge after 100 minutes without a break, a warning at 15% battery, and one when the
  Windows drive has less than 3 GB left. `battery` asks.
- **Habits** in the menu: start with Windows, mumble out loud, and dancing. The first two are off until you pick them.

## Privacy

He hides during fullscreen games and videos. He reads window positions, the cursor, and how long the PC
has been idle. He never records your typing. These read more, and only when you use them:

- The magnifying glass takes one picture and sends only the part you pick.
- Focus time checks the front window's title against your distractions list, on this PC, without keeping it.
- Dreams send the latest chats and what he remembers to your own Claude, the same as chatting does.
- The weather comes from open-meteo.com, which gets the city you typed, then its position rounded to about 10 km.
- Dancing reads one number, how loud the PC is right now. The sound itself is never read. Switch it off in Habits.
- The day job receives project folders, permission requests and the last message of each Claude Code reply.

## Build and test

```
cd src-tauri && cargo build --release
node --test tests/*.test.js
```

`tests/looks.html` shows every outfit and prop. `tests/playground.html` is a fake desktop for trying him in a normal browser. Serve the project
folder with `python -m http.server` and open it from there.
