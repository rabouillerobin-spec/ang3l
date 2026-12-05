const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'public', 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'public', 'style.css'), 'utf8');

test('dashboard references its served CSS and deferred app script', () => {
  assert.match(html, /href="\/style\.css"/);
  assert.match(html, /src="\/app\.js" defer/);
  assert.equal(fs.existsSync(path.join(root, 'public', 'style.css')), true);
  assert.equal(fs.existsSync(path.join(root, 'public', 'app.js')), true);
});

test('mobile navigation controls target a real sidebar and have a backdrop', () => {
  assert.match(html, /id="mobile-nav-toggle"[^>]+aria-controls="sidebar-navigation"/);
  assert.match(html, /id="sidebar-navigation" class="sidebar"/);
  assert.match(html, /id="sidebar-backdrop" class="sidebar-backdrop"/);
  assert.match(app, /function closeMobileNav\(/);
  assert.match(css, /body\.sidebar-open \.sidebar-backdrop\{display:block\}/);
});

test('overview dashboard is wired to live health, command and announcement metrics', () => {
  for (const id of ['health-ping', 'health-uptime', 'health-guilds', 'health-channels', 'stat-commands', 'stat-announcements']) {
    assert.ok(html.includes(`id="${id}"`) || app.includes(`'${id}'`), `missing dashboard field ${id}`);
  }
  assert.match(app, /nextAnnouncements/);
  assert.match(app, /activeCommands/);
});

test('command explorer has a category sidebar, live search and reset controls', () => {
  assert.match(html, /id="command-category-nav"/);
  assert.match(html, /id="command-search"[^>]+autocomplete="off"/);
  assert.match(html, /id="command-reset"/);
  assert.match(app, /data-command-category/);
  assert.match(app, /commandCatalogCategory='all'/);
  assert.match(app, /data-command-page/);
  assert.match(css, /\.command-explorer\{display:grid/);
  assert.match(css, /@media\(max-width:760px\)\{\.command-explorer\{grid-template-columns:1fr\}/);
});

test('stylesheet braces are balanced and retired social commands stay absent', () => {
  assert.equal((css.match(/{/g) || []).length, (css.match(/}/g) || []).length);
  assert.doesNotMatch(`${html}\n${app}`, /!lilia|!naia/i);
});
