<div align="center">

<img src="docs/lwk.gif" width="240" alt="Lwk dancing">

# LwkBuddy

**A tiny lowkey companion that lives on your Windows desktop.**

He walks on the taskbar, sits on your windows, peeks from behind them, naps when you leave,
and pretends not to care. Talk to him by voice or text. He thinks with a free brain, or with your own Claude Code.

<img src="docs/chat.png" width="380" alt="Chatting with him"> <img src="docs/menu.png" width="380" alt="His menu">

</div>

## Get him

1. Download `LwkBuddy-Setup.exe` from the [latest release](https://github.com/LwkMoon/LwkBuddy/releases/latest) and open it. No admin rights needed.
2. He walks in, says hi and shows you around. It takes a minute, and clicking him skips ahead. The icon he puts on your desktop starts him again after you
   quit, or calls him over when he is already there.
3. To chat, he needs a brain. He offers one at the end, or right click him, pick **Get him a brain**, then **Get a free brain** and sign in to a free
   [OpenRouter](https://openrouter.ai) account (18+). Or use [Claude Code](https://claude.com/claude-code) if you have a paid Claude plan. Without a brain he
   still walks around, plays, keeps reminders, finds files and handles your music.
4. Right click him, open **Habits and settings**, and pick **Sharper ears** if you want to talk out loud.

Windows 10 or 11, 64-bit. The file is not signed, so Windows may warn about an unknown publisher the first time. You can also [build him yourself](#build-and-test).
Uninstall him from Windows' list of apps.

## Controls

| Do this | He does this |
|---|---|
| Click | Pokes him |
| Rub the cursor over him | Pets him |
| Drag, then let go | Carries or throws him |
| Right click him | His menu: music, games, outfits, his room, clips, settings |
| Hold the right Ctrl key | Listens while you talk. Let go and he answers in text. He never speaks out loud |
| Press and hold him, without moving | The same, with just the mouse |
| Tap the right Ctrl key twice, or double click him | Opens the chat box. Enter sends, Up recalls, Esc closes, the microphone listens until you stop talking. Poke him to interrupt |
| Ctrl+Alt+B | Calls him over |
| Ctrl+Alt+H | Sends him home to his tent, or brings him out |
| Ctrl+Alt+G | Hands you his magnifying glass: drag over part of the screen, then ask about it |
| Ctrl+Alt+P | Puts your last copied text in his pocket |
| Drop files on him | He eats them and tells you what is inside |

The talk key can also be F8 or F9, or off: right click him, Habits and settings. Shortcuts such as right Ctrl+C keep
working as always. Ctrl+Alt+T and holding Ctrl+Alt+V do the same two things.

While driving: arrow keys or WASD to move, up to jump, down to hop off a window, Esc to stop.

## His brain

You pick one of two, and can switch any time: right click him, **Habits and settings**, **His brain**.

| | Free brain | Your Claude Code |
|---|---|---|
| Needs | A free OpenRouter account, 18 or older | A paid Claude plan and Claude Code on this PC |
| Messages | About 50 a day, counted by OpenRouter | Draws on your plan |
| Chatting, reading files you feed him, quizzes, dreams | Yes | Yes |
| Research trips, using your PC for you | No | Yes |

**Free brain:** he opens openrouter.ai in your browser, you sign in there, and he gets a key of his own. There is nothing to copy. The key is kept in
the Windows Credential Manager, and you can sign him out in the same menu or delete it on OpenRouter's site. He only ever picks free models. He asks for ones
that don't learn from your chats, and uses the others when those are busy or too slow, so don't tell him secrets.

**Claude Code:** he uses the one already installed, under your own sign in. He wakes it when you open the chat box, so answers come quickly, and
lets it go after ten quiet minutes. Claude API keys on the PC are ignored on purpose.

With Claude Code, how much of your PC he may use is up to you. Right click him, **Habits and settings**, **PC**:

| Setting | What he can do |
|---|---|
| Off (how he starts) | Sees only what you hand him |
| Look | Finds and reads your files. Changes nothing and has no web access while doing it |
| Ask | Reads, writes, runs commands and uses the web. Shows you a card with Allow and Deny before he changes something |
| Full | All of that without asking. A misheard sentence or a nasty file could make him do something you did not want, so pick it knowingly |

His file tools always stay out of places that hold keys and passwords, such as `.env` files, `.ssh` and saved browser logins. With Full access that is a
habit and not a wall, because commands can reach anything you can. Bigger jobs use more of your plan than chatting.

With Claude Code he stops after 100 messages a day. Change `dailyLimit` in `settings.json` to move that.

Everything he keeps is plain text in `~/.lwkbuddy`, yours to read, edit or delete:
`memory.md` is what he remembers about you, `chat.jsonl` is what you have said to each other.

## His ears

Out of the box he listens with the speech engine inside Windows, which is old and struggles with accents. **Sharper ears** in his settings fetches
[whisper.cpp](https://github.com/ggml-org/whisper.cpp) and a small English model, about 70 MB, from their official pages and checks both files
before using them. It runs on your PC, only while you talk to him, and takes about two seconds per sentence on a ten year old laptop. Delete the
`ears` folder in `~/.lwkbuddy` to go back.

## His day job

Right click him and pick **Watch my Claude Code**. He puts on a hard hat while a session works, holds
up a note when it finishes, and shows permission requests as a card: Allow once, Deny, or Later, which
hands it back to Claude Code's own prompt. Extra sessions get their own mini buddies.

Switching it on adds his hooks to `~/.claude/settings.json` and leaves everything else in there alone.
The previous file is kept next to it as `settings.json.lwkbuddy-backup`. Switching it off removes only
his hooks. The events stay on this PC, behind a random key that changes every time he starts.

## Study buddy

Drop your notes on him, a PDF, a text file or a photo of the page, and say `quiz me`. Or say `quiz me on photosynthesis`. He writes up to ten questions,
asks them in his menu, and tells you why an answer is right. What you get wrong comes back in the same round and again the next day. What you know comes
back after 1, 3, 7, 16 and 35 days. Once a day he mentions what is waiting. Writing a quiz takes one message of the free brain, or counts as two
with Claude Code. Answering costs nothing.

He can be wrong, so check anything that matters against your notes.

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

## Your PC and your music

- **Music:** `what's this song`, `skip`, `pause`, `i love this song`, `my top songs`. The menu shows what is playing, with buttons
  and a volume slider. He notices when you play the same song a lot, and says so. Works with players that show up in the Windows media controls.
- **Apps and volume:** `open spotify`, `open youtube`, `volume 30`, `louder`, `mute`.
- **Files:** `find that pdf from yesterday`, `find my essay from last week`. He looks by name in your own folders and shows a list.
- **Screenshots:** `screenshot` saves one to Pictures/Screenshots and copies it.
- **Disk detective:** `what's eating my disk`. He puts on a hat, looks around, and comes back with the biggest suspects.
  Nothing is deleted until you pick it and say yes. He can sweep old temporary files, empty the Recycle Bin, or move one of your own
  big files to the Recycle Bin. For everything else he only shows you where it is.

## His little life

- **Dreams and a diary:** when you are away and he naps, he writes a diary page, dreams, and thinks of new things
  to say. At most once every 15 hours, and only if something happened. It counts as three messages. Open his
  scrapbook from the menu, or say `scrapbook`, to read it all. Once he knows 25 things about you he also tidies
  `memory.md` while he sleeps, and keeps the old version as `memory-before-tidying.md`.
- **A plant** grows with your focus time, four hours from seed to flower. Finished flowers go in his garden.
- **Outfits** are earned by things you do together. The menu shows how far along each one is. Five of them only open with a secret code. Say it, type it, or click the outfit in the menu.
- **Your week with him:** every Sunday he holds up a card with your top song, focus time, quiz score and how often you threw him. One click saves it as a
  picture, sized for a story. It is in the menu all week.
- **Weather:** off until you say `my city is oslo`. He then dresses for it, and warns you about rain in the morning
  note. `weather` asks, `forget my city` switches it off.
- **Music:** he puts on headphones and dances when something is playing.
- **His room:** the inside of his tent fills up with things you earn together, and his flowers. Click a thing to put it out or away.
- **Clips:** pick a scene and he performs for five seconds. You get a square MP4 and a GIF in Pictures/LwkBuddy.
- **LwkNotch:** if [LwkNotch](https://github.com/LwkMoon/LwkNotch) is showing, he sometimes hangs from it upside down, and knocks on it when a Claude Code job finishes.
- **Games:** `hide and seek`, `rock`, `flip a coin`, `roll a d20`, `dance`, and `breathe` for one calm minute.
- **Small worries:** a nudge after 100 minutes without a break, a warning at 15% battery, and one when the
  Windows drive has less than 3 GB left. `battery` asks.
- **Habits** in the menu: start with Windows, mumble out loud, dancing, and talking about your music. The first two are off until you pick them.

## Privacy

He hides during fullscreen games and videos. He reads window positions, the cursor, and how long the PC
has been idle. He never records your typing: for
the talk key he only asks Windows whether that one key is down, and whether another key joined in while it is. These read more, and only when you use them:

- The magnifying glass takes one picture and sends only the part you pick.
- Focus time checks the front window's title against your distractions list, on this PC, without keeping it.
- Chatting sends your message, the latest ones before it, what he remembers about you, and what you fed him to the brain you picked: your own Claude, or OpenRouter and the
  company that runs the free model. Some of those may learn from it.
- Dreams send the latest chats and what he remembers to that same brain. Quizzes send the notes you picked. The questions and your results stay in `~/.lwkbuddy`.
- Updates: twice a day he reads one small file from his GitHub releases to see if there is a newer version. Nothing about you is sent. He installs it only when you say yes,
  after checking the file. Switch the looking off in Habits.
- The microphone is on only while you hold the talk key or him, or after you click the microphone in the chat box, until you stop talking.
  The sound stays in memory, gets turned into words on this PC, and then it is gone. Only the words go to his brain, and only if he can't handle the request himself.
- His access to your PC is off until you switch it on. What he reads then goes to your own Claude, the same as chatting does.
- The week card is made on this PC, from counts he keeps in `~/.lwkbuddy/life.json`. It goes nowhere unless you share the picture.
- **Tell Moon something** opens Instagram or a GitHub form in your browser. He sends nothing himself, you press send there.
- Songs: the title and artist, from the Windows media controls. Counts are kept in `~/.lwkbuddy/songs.json`. Switch it off in Habits.
- The disk detective and the file search read names, sizes and dates, never what is inside.
- The weather comes from open-meteo.com, which gets the city you typed, then its position rounded to about 10 km.
- Dancing reads one number, how loud the PC is right now. The sound itself is never read. Switch it off in Habits.
- The day job receives project folders, permission requests and the last message of each Claude Code reply.

## Build and test

You need [Rust](https://rustup.rs) with the MSVC build tools, and Git Bash. The tests want Node 22 or newer.

```
sh build.sh
node --test tests/*.test.js
```

`sh build.sh setup` also makes `dist/LwkBuddy-Setup.exe`, one file that installs him for the current user, and `dist/update.json`, which tells the ones already out there
about it. Nothing of yours is inside them.

`tests/looks.html` shows every outfit and prop. `tests/playground.html` is a fake desktop for trying him in a normal browser. Serve the project
folder with `python -m http.server` and open it from there.

[CONTRIBUTING.md](CONTRIBUTING.md) shows where everything is.

## License

[MIT](LICENSE). LwkBuddy is a fan project and is not made or endorsed by Anthropic or OpenRouter. Sharper ears uses whisper.cpp and OpenAI's Whisper model, both MIT, downloaded
from their own pages.
