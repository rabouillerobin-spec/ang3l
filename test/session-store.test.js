const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const FileSessionStore = require('../src/session-store');

function callbackCall(invoke) {
  return new Promise((resolve, reject) => invoke((error, value) => error ? reject(error) : resolve(value)));
}

test('file session store persists, reads, expires and deletes sessions', async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ang3l-sessions-'));
  const filename = path.join(directory, 'sessions.json');
  const store = new FileSessionStore(filename);
  t.after(() => { store.close(); fs.rmSync(directory, { recursive: true, force: true }); });

  await callbackCall((callback) => store.set('active', { cookie: { maxAge: 60_000 }, user: { id: 'member' } }, callback));
  const current = await callbackCall((callback) => store.get('active', callback));
  assert.equal(current.user.id, 'member');
  assert.equal(fs.existsSync(filename), true);

  await callbackCall((callback) => store.set('expired', { cookie: { expires: new Date(Date.now() - 1000) }, user: { id: 'old' } }, callback));
  assert.equal(await callbackCall((callback) => store.get('expired', callback)), null);
  await callbackCall((callback) => store.destroy('active', callback));
  assert.equal(await callbackCall((callback) => store.get('active', callback)), null);
});
