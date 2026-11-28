const session = require('express-session');
const sqlite3 = require('sqlite3');

class SQLiteSessionStore extends session.Store {
  constructor(filename) {
    super();
    this.db = new sqlite3.Database(filename);
    this.db.serialize(() => {
      this.db.run('PRAGMA journal_mode = WAL');
      this.db.run('CREATE TABLE IF NOT EXISTS sessions (sid TEXT PRIMARY KEY, expires INTEGER NOT NULL, data TEXT NOT NULL)');
      this.db.run('CREATE INDEX IF NOT EXISTS sessions_expires_idx ON sessions(expires)');
    });
    this.cleanupTimer = setInterval(() => {
      this.db.run('DELETE FROM sessions WHERE expires <= ?', Date.now());
    }, 60 * 60 * 1000);
    this.cleanupTimer.unref?.();
  }

  get(sid, callback) {
    this.db.get('SELECT expires, data FROM sessions WHERE sid = ?', sid, (error, row) => {
      if (error) return callback(error);
      if (!row || row.expires <= Date.now()) {
        if (row) this.destroy(sid, () => {});
        return callback(null, null);
      }
      try { return callback(null, JSON.parse(row.data)); }
      catch (parseError) { return callback(parseError); }
    });
  }

  set(sid, sessionData, callback = () => {}) {
    const cookie = sessionData.cookie || {};
    const expires = cookie.expires ? Date.parse(cookie.expires) : Date.now() + (Number(cookie.maxAge) || 24 * 60 * 60 * 1000);
    this.db.run('INSERT INTO sessions(sid, expires, data) VALUES(?, ?, ?) ON CONFLICT(sid) DO UPDATE SET expires = excluded.expires, data = excluded.data', sid, expires, JSON.stringify(sessionData), callback);
  }

  touch(sid, sessionData, callback = () => {}) {
    const cookie = sessionData.cookie || {};
    const expires = cookie.expires ? Date.parse(cookie.expires) : Date.now() + (Number(cookie.maxAge) || 24 * 60 * 60 * 1000);
    this.db.run('UPDATE sessions SET expires = ? WHERE sid = ?', expires, sid, callback);
  }

  destroy(sid, callback = () => {}) {
    this.db.run('DELETE FROM sessions WHERE sid = ?', sid, callback);
  }

  close() {
    clearInterval(this.cleanupTimer);
    this.db.close();
  }
}

module.exports = SQLiteSessionStore;
