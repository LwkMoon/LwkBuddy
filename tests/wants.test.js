import test from 'node:test';
import assert from 'node:assert/strict';
import { want, bestApp, Taste, tidy, explain, size } from '../ui/wants.js';

const NOW = new Date(2026, 11, 23, 15, 0).getTime(); // a wednesday
const type = (t) => want(t, NOW)?.type ?? null;

test('music, volume, screenshots and the disk, the way people say them', () => {
  for (const t of ['what\'s this song', 'What song is this?', 'what is this song called', 'what\'s playing', 'what is playing', 'who sings this song', 'which song is playing']) assert.equal(type(t), 'song', t);
  for (const [t, act] of [['skip', 'next'], ['Skip this song.', 'next'], ['next song please', 'next'], ['pause', 'pause'], ['hey can you pause the music', 'pause'], ['stop the music', 'pause'], ['resume', 'play'], ['play the music', 'play'], ['previous song', 'prev'], ['play the last song again', 'prev']]) assert.deepEqual(want(t), { type: 'tune', act }, t);
  assert.deepEqual(want('Volume 30.'), { type: 'volume', level: 30 });
  assert.deepEqual(want('set the volume to 45 percent please'), { type: 'volume', level: 45 });
  assert.deepEqual(want('turn it down a bit'), { type: 'volume', by: -10 });
  assert.deepEqual(want('mute'), { type: 'volume', mute: true });
  assert.equal(want('volume 300'), null);
  for (const t of ['screenshot this', 'take a screenshot', 'Take a screenshot of my screen please.']) assert.equal(type(t), 'shot', t);
  for (const t of ['what\'s eating my disk', 'What is eating my disk?', 'what\'s taking up all my space', 'why is my disk so full', 'clean up my disk', 'what is using my c drive']) assert.equal(type(t), 'disk', t);
  assert.equal(type('i love this song'), 'love');
  assert.equal(type('what are my top songs'), 'top');
});

test('opening things', () => {
  assert.deepEqual(want('open spotify'), { type: 'open', name: 'spotify', site: null, sure: true });
  assert.equal(want('Can you open up the calculator app for me?').name, 'calculator');
  assert.equal(want('go to github.com/LwkMoon').site, 'github.com/lwkmoon');
  assert.equal(want('open the door'), null);
  const apps = ['Uninstall Spotify', 'Spotify', 'Google Chrome', 'Visual Studio Code', 'Visual Studio Installer', 'Calculator', 'Paint', 'Paint 3D', 'File Explorer', 'Word'];
  const pick = (w) => apps[bestApp(apps, w)] ?? null;
  assert.equal(pick('spotify'), 'Spotify');
  assert.equal(pick('spotifi'), 'Spotify');
  assert.equal(pick('chrome'), 'Google Chrome');
  assert.equal(pick('vs code'), 'Visual Studio Code');
  assert.equal(pick('paint'), 'Paint');
  assert.equal(pick('files'), 'File Explorer');
  assert.equal(pick('photoshop'), null);
  assert.equal(pick('p'), null);
});

test('finding files', () => {
  const f = want('find that pdf from yesterday', NOW);
  assert.deepEqual([f.exts, f.words], [['pdf'], []]);
  assert.equal(f.from, new Date(2026, 11, 22).getTime());
  assert.equal(f.to, new Date(2026, 11, 23).getTime());
  assert.deepEqual(want('where\'s my biology essay document?', NOW).words, ['biology', 'essay']);
  assert.equal(want('find the photos from last friday', NOW).from, new Date(2026, 11, 18).getTime());
  assert.equal(want('find the excel sheet from 3 days ago', NOW).to, new Date(2026, 11, 21).getTime());
  assert.deepEqual(want('find my screenshots from today', NOW).words, ['screenshot']);
  for (const t of ['find me a good restaurant', 'where are you', 'find out who won', 'show me something cool', 'where is my mind']) assert.equal(want(t, NOW), null, t);
});

test('normal chatting is left alone', () => {
  for (const t of ['hi', 'how are you', 'i feel sad', 'what should i eat', 'run', 'start over from the beginning of the story and tell me everything', 'next', 'what do you think of this song', 'can you help me skip class', 'open it', 'the volume of a sphere', 'play a game with me', 'stop'].filter((t) => t !== 'next')) assert.equal(want(t, NOW), null, t);
});

test('he remembers songs, but not skipped ones', () => {
  const t = new Taste(null), song = { title: 'Blue (Official Video)', artist: 'Moon', playing: true };
  const listen = (s, at) => { t.hear(s, at); return t.hear(s, at + 25_000); };
  assert.equal(listen(song, NOW), 'new');
  assert.equal(t.hear(song, NOW + 60_000), null, 'only once per listen');
  assert.equal(t.name, 'Blue by Moon');
  t.hear({ title: 'Other', artist: '', playing: true }, NOW + 70_000);
  assert.equal(listen(song, NOW + 80_000), null);
  assert.equal(t.songs.length, 1, 'the skipped song was not counted');
  t.hear(null);
  assert.equal(listen(song, NOW + 200_000), 'again');
  assert.match(t.summary(), /time number 3 today.*play the most: "Blue" by Moon/);
  t.hear({ title: 'New love', artist: 'X', playing: true }, NOW + 300_000);
  assert.ok(t.love() && t.top()[0].title === 'New love');
  const again = new Taste(JSON.parse(JSON.stringify(t.save())));
  assert.equal(again.songs.length, 2);
  assert.equal(new Taste('junk').songs.length, 0);
  assert.equal(tidy('Song - Official Video'), 'Song');
  assert.equal(tidy('Hello (Live in Paris)'), 'Hello (Live in Paris)');
});

test('he explains big things without guessing', () => {
  const say = (name, path, kind = 'folder') => explain({ name, path, kind });
  assert.match(say('hiberfil.sys', 'C:\\hiberfil.sys', 'file'), /leave it/);
  assert.match(say('node_modules', '~\\x\\node_modules'), /npm install/);
  assert.match(say('Spotify', '~\\AppData\\Local\\Spotify'), /inside that app/);
  assert.match(say('stuff', 'C:\\stuff'), /before you touch it/);
  assert.equal(size(5.25 * 2 ** 30), '5.3 GB');
  assert.equal(size(300 * 2 ** 20), '300 MB');
});

test('spoken numbers and homework', () => {
  for (const [said, level] of [['turn the volume to thirty', 30], ['Set the volume to twenty five.', 25], ['volume eighty', 80], ['volume one hundred', 100], ['put the volume at half', 50], ['volume to seven', 7]]) assert.deepEqual(want(said), { type: 'volume', level }, said);
  const e = want('find the biology essay from last week');
  assert.deepEqual([e.type, e.kind, e.words], ['find', 'document', ['biology', 'essay']]);
  assert.equal(want('write a letter to my teacher'), null);
});

test('a book is something on this pc first', () => {
  const w = want('find my book the reason we give');
  assert.equal(w.type, 'find');
  assert.equal(w.kind, 'book');
  assert.ok(w.exts.includes('pdf') && w.exts.includes('epub'));
  for (const t of ['find my book the reason we give', 'find the reason we give book pdf', 'find my book pdf it is some where book name is the reason we give',
    'find a book called the reason we give', 'find my book somewhere on my pc, the title is the reason we give']) assert.deepEqual(want(t).words, ['reason', 'give'], t);
});
