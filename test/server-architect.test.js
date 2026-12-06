const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildLocalPlan, generatePlan, validateBrief, validateSelection } = require('../src/server-architect');

test('brief validation bounds user input', () => {
  assert.throws(() => validateBrief('court'), /8 à 500/);
  assert.throws(() => validateBrief('x'.repeat(501)), /8 à 500/);
  assert.equal(validateBrief('  serveur gaming chill  '), 'serveur gaming chill');
});

test('local fallback builds relevant, normalized French channel proposals', () => {
  const plan = buildLocalPlan('serveur gaming chill et entraide');
  assert.ok(plan.categories.some((category) => category.name === 'jeux'));
  assert.ok(plan.categories.some((category) => category.name === 'entraide'));
  assert.ok(plan.categories.every((category) => category.channels.length > 0));
  assert.ok(plan.categories.flatMap((category) => category.channels).some((channel) => channel.type === 'voice'));
  assert.ok(plan.totalChannels <= 40);
});

test('selection rejects invalid names, duplicate categories and oversized plans', () => {
  assert.throws(() => validateSelection({ categories: [{ name: 'xx', channels: [{ name: 'salon', type: 'text' }] }, { name: 'xx', channels: [{ name: 'autre', type: 'voice' }] }] }), /doublonn|invalide/i);
  assert.throws(() => validateSelection({ categories: [{ name: 'test', channels: [{ name: 'bad name', type: 'category' }] }] }), /invalide/i);
  assert.throws(() => validateSelection({ categories: [{ name: 'test', channels: Array.from({ length: 41 }, (_, i) => ({ name: `salon-${i}`, type: 'text' })) }] }), /40 salons/);
});

test('Gemini errors fall back locally without exposing the API key', async () => {
  const result = await generatePlan('communauté gaming', { apiKey: 'secret-test-key', fetchImpl: async () => ({ ok: false }) });
  assert.equal(result.mode, 'local');
  assert.ok(result.categories.length > 0);
  assert.equal(JSON.stringify(result).includes('secret-test-key'), false);
});

test('dashboard and API expose the architect with guarded server-side generation', () => {
  const root = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'public', 'app.js'), 'utf8');
  const web = fs.readFileSync(path.join(root, 'src', 'web.js'), 'utf8');
  assert.match(html, /data-view="architect"/);
  assert.match(html, /id="view-architect"/);
  assert.match(app, /architect\/generate/);
  assert.match(app, /architect\/create/);
  assert.match(web, /architect\/status/);
  assert.match(web, /architect\/generate/);
  assert.match(web, /requireGuildPermission\(PermissionFlagsBits\.ManageChannels\)/);
  assert.match(web, /botMember\.permissions\.has\(PermissionFlagsBits\.ManageChannels\)/);
});
