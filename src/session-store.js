const fs = require('node:fs');
const path = require('node:path');
const session = require('express-session');

class FileSessionStore extends session.Store {
  constructor(filename) {
    super();
    this.filename = filename;
    this.sessions = new Map();
    fs.mkdirSync(path.dirname(filename), { recursive: true });
    if (fs.existsSync(filename)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(filename, 'utf8'));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('format de session invalide');
        for (const [sid, value] of Object.entries(parsed)) {
          if (value && Number.isFinite(value.expires) && value.data && typeof value.data === 'object') this.sessions.set(sid, value);
        }
      } catch (error) {
        throw new Error(`Le fichier de sessions est illisible (${error.message}). Sauvegarde-le avant de le remplacer.`);
      }
    }
    this.cleanupTimer = setInterval(() => this.cleanup(), 60 * 60 * 1000);
    this.cleanupTimer.unref?.();
  }

  persist() {
    const temporary = `${this.filename}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(Object.fromEntries(this.sessions)), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(temporary, this.filename);
    fs.chmodSync(this.filename, 0o600);
  }

  get(sid, callback) {
    const entry = this.sessions.get(sid);
    if (!entry || entry.expires <= Date.now()) {
      if (entry) {
        this.sessions.delete(sid);
        try { this.persist(); } catch (error) { return process.nextTick(callback, error); }
      }
      return process.nextTick(callback, null, null);
    }
    process.nextTick(callback, null, JSON.parse(JSON.stringify(entry.data)));
  }

  set(sid, value, callback = () => {}) {
    const cookie = value.cookie || {};
    const expires = cookie.expires ? Date.parse(cookie.expires) : Date.now() + (Number(cookie.maxAge) || 24 * 60 * 60 * 1000);
    try { this.sessions.set(sid, { expires, data: value }); this.persist(); process.nextTick(callback, null); }
    catch (error) { process.nextTick(callback, error); }
  }

  touch(sid, value, callback = () => {}) {
    const entry = this.sessions.get(sid);
    if (!entry) return process.nextTick(callback, null);
    const cookie = value.cookie || {};
    entry.expires = cookie.expires ? Date.parse(cookie.expires) : Date.now() + (Number(cookie.maxAge) || 24 * 60 * 60 * 1000);
    try { this.persist(); process.nextTick(callback, null); }
    catch (error) { process.nextTick(callback, error); }
  }

  destroy(sid, callback = () => {}) {
    try { this.sessions.delete(sid); this.persist(); process.nextTick(callback, null); }
    catch (error) { process.nextTick(callback, error); }
  }

  cleanup() {
    const now = Date.now();
    let changed = false;
    for (const [sid, entry] of this.sessions) {
      if (!Number.isFinite(entry.expires) || entry.expires <= now) { this.sessions.delete(sid); changed = true; }
    }
    if (changed) {
      try { this.persist(); }
      catch (error) { console.error('[sessions] nettoyage impossible :', error.message); }
    }
  }

  close() { clearInterval(this.cleanupTimer); }
}

module.exports = FileSessionStore;
