import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Work, gist, plain, took } from '../ui/work.js';
import { LINES } from '../ui/lines.js';

const news = (event, session = 'a', more = {}) => ({ event, session, project: `proj-${session}`, kind: '', message: '', busy: false, ask: null, ...more });
const ask = (id) => ({ id, tool: 'Bash', detail: 'npm test' });

test('a session starts, works and finishes', () => {
  const w = new Work();
  assert.equal(w.hear(news('UserPromptSubmit'), 0).type, 'start');
  assert.equal(w.active.length, 1);
  const done = w.hear(news('Stop', 'a', { message: 'All **done**.' }), 90_000);
  assert.deepEqual(done, { type: 'done', project: 'proj-a', folder: '', ms: 90_000, long: true, message: 'All done.' });
  assert.equal(w.active.length, 0);
});

test('tiny replies are not announced', () => {
  const w = new Work();
  w.hear(news('UserPromptSubmit'), 0);
  assert.equal(w.hear(news('Stop'), 3000), null);
});

test('stopping with background work still going keeps the hat on, and time adds up', () => {
  const w = new Work();
  w.hear(news('UserPromptSubmit'), 0);
  assert.equal(w.hear(news('Stop', 'a', { busy: true }), 50_000), null);
  assert.equal(w.active.length, 1);
  w.hear(news('UserPromptSubmit'), 200_000);
  assert.equal(w.hear(news('Stop'), 230_000).ms, 230_000);
});

test('questions queue up and leave when answered or when the session moves on', () => {
  const w = new Work();
  w.hear(news('PermissionRequest', 'a', { ask: ask(1) }), 0);
  w.hear(news('PermissionRequest', 'b', { ask: ask(2) }), 0);
  assert.deepEqual(w.asks.map((a) => a.id), [1, 2]);
  w.answered(1);
  assert.equal(w.asks[0].project, 'proj-b');
  w.hear(news('Interrupt', 'b'), 10);
  assert.equal(w.asks.length, 0);
});

test('a question that needs words never becomes an allow button', () => {
  const w = new Work();
  assert.equal(w.hear(news('PermissionRequest', 'a', { kind: 'question' }), 0).type, 'question');
  assert.equal(w.asks.length, 0);
});

test('silent sessions are forgotten, waiting ones are not', () => {
  const w = new Work();
  w.hear(news('UserPromptSubmit', 'a'), 0);
  w.hear(news('PermissionRequest', 'b', { ask: ask(3) }), 0);
  w.sweep(60 * 60_000);
  assert.deepEqual(w.active.map((s) => s.id), ['b']);
});

test('hidden characters in a command are made visible', () => {
  assert.equal(plain('rm \u202etxt.exe'), 'rm <U+202e>txt.exe');
  assert.equal(plain('a\r\nb\tc'), 'a\nb\tc');
});

test('messages shrink to something readable', () => {
  assert.equal(gist('## Done\n- fixed [the bug](x.js:1)\n```js\ncode\n```'), 'fixed the bug');
  assert.ok(gist('word '.repeat(100)).length <= 153);
  assert.equal(took(252_000), '4m 12s');
});

test('he has something to say for each kind of news', () => {
  for (const k of ['workStart', 'workDone', 'workLong', 'workFailed', 'workLimit', 'workQuestion', 'workAsk', 'allowed', 'denied', 'watching', 'unwatching', 'watchFail']) assert.ok(LINES[k]?.length, k);
  assert.ok(!/allow/.test(readFileSync(new URL('../ui/work.js', import.meta.url), 'utf8').match(/case 'Notification'[\s\S]*?null;/)[0]));
});
