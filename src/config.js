const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env') });

const portValue = process.env.PORT || '3000';
const koyebBaseUrl = process.env.KOYEB_PUBLIC_DOMAIN ? `https://${process.env.KOYEB_PUBLIC_DOMAIN}` : null;
const baseUrl = process.env.BASE_URL || process.env.RENDER_EXTERNAL_URL || koyebBaseUrl || `http://localhost:${portValue}`;
const discordRedirectUri = process.env.DISCORD_REDIRECT_URI || `${baseUrl.replace(/\/$/, '')}/auth/discord/callback`;
const config = {
  discordToken: process.env.DISCORD_TOKEN,
  discordClientId: process.env.DISCORD_CLIENT_ID,
  discordClientSecret: process.env.DISCORD_CLIENT_SECRET,
  guildId: process.env.GUILD_ID,
  discordRedirectUri,
  sessionSecret: process.env.SESSION_SECRET,
  port: Number(portValue),
  baseUrl,
  nodeEnv: process.env.NODE_ENV || 'development',
};
process.env.PORT = String(config.port);
process.env.BASE_URL = config.baseUrl;
process.env.DISCORD_REDIRECT_URI = config.discordRedirectUri;
process.env.NODE_ENV = config.nodeEnv;

function isPlaceholder(value) {
  return !value || /^(REMPLACE|REPLACE|ID_DE_|SECRET_OAUTH|COLLE_ICI)/i.test(value.trim());
}

function validateCommon() {
  const missing = [];
  for (const [name, value] of [
    ['DISCORD_TOKEN', config.discordToken],
    ['DISCORD_CLIENT_ID', config.discordClientId],
    ['DISCORD_CLIENT_SECRET', config.discordClientSecret],
    ['DISCORD_REDIRECT_URI', config.discordRedirectUri],
    ['SESSION_SECRET', config.sessionSecret],
  ]) if (isPlaceholder(value)) missing.push(name);

  if (missing.length) return `Configuration incomplète : renseigne ${missing.join(', ')} dans .env.`;
  if (!/^\d{17,20}$/.test(config.discordClientId)) return 'DISCORD_CLIENT_ID doit être un identifiant Discord numérique.';
  if (config.sessionSecret.length < 32) return 'SESSION_SECRET doit contenir au moins 32 caractères aléatoires.';
  if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) return 'PORT doit être un nombre entre 1 et 65535.';
  if (!['development', 'production', 'test'].includes(config.nodeEnv)) return 'NODE_ENV doit valoir development, production ou test.';

  let base;
  let callback;
  try {
    base = new URL(config.baseUrl);
    callback = new URL(config.discordRedirectUri);
  } catch { return 'BASE_URL et DISCORD_REDIRECT_URI doivent être des URL valides.'; }
  if (!['http:', 'https:'].includes(base.protocol) || !['http:', 'https:'].includes(callback.protocol)) return 'BASE_URL et DISCORD_REDIRECT_URI doivent utiliser HTTP ou HTTPS.';
  if (callback.pathname !== '/auth/discord/callback') return 'DISCORD_REDIRECT_URI doit se terminer par /auth/discord/callback.';
  if (callback.origin !== base.origin) return 'DISCORD_REDIRECT_URI et BASE_URL doivent utiliser la même origine.';
  if (config.nodeEnv === 'production' && (base.protocol !== 'https:' || callback.protocol !== 'https:')) return 'En production, BASE_URL et DISCORD_REDIRECT_URI doivent utiliser HTTPS.';
  return null;
}

function validateRuntime() { return validateCommon(); }

function validateRegistration() {
  const missing = [];
  if (isPlaceholder(config.discordToken)) missing.push('DISCORD_TOKEN');
  if (isPlaceholder(config.discordClientId)) missing.push('DISCORD_CLIENT_ID');
  if (isPlaceholder(config.guildId)) missing.push('GUILD_ID');
  if (missing.length) return `Configuration incomplète pour les commandes : renseigne ${missing.join(', ')} dans .env.`;
  if (!/^\d{17,20}$/.test(config.discordClientId)) return 'DISCORD_CLIENT_ID doit être un identifiant Discord numérique.';
  if (!/^\d{17,20}$/.test(config.guildId)) return 'GUILD_ID doit être l’identifiant numérique du serveur où enregistrer les commandes.';
  return null;
}

module.exports = { config, validateRuntime, validateRegistration };
