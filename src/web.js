const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const crypto = require('node:crypto');
const path = require('node:path');
const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, ChannelType, GatewayIntentBits, PermissionFlagsBits, ActivityType } = require('discord.js');
const FileSessionStore = require('./session-store');
const store = require('./store');
const { getCommandCatalog } = require('./command-catalog');
const { canManageGuild, hasPermission } = require('./permissions');
const { generatePlan, validateBrief, validateSelection } = require('./server-architect');

const app = express();
const isProduction = process.env.NODE_ENV === 'production';
const redirectUri = process.env.DISCORD_REDIRECT_URI;

app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: { directives: { ...helmet.contentSecurityPolicy.getDefaultDirectives(), 'style-src': ["'self'", 'https://fonts.googleapis.com'], 'font-src': ["'self'", 'https://fonts.gstatic.com'], 'img-src': ["'self'", 'data:', 'https://cdn.discordapp.com'], 'connect-src': ["'self'"] } } }));
app.use(express.json({ limit: '32kb' }));
app.use(session({
  name: 'ang3l.sid',
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  store: new FileSessionStore(path.join(__dirname, '..', 'data', 'sessions.json')),
  cookie: { httpOnly: true, sameSite: 'lax', secure: isProduction, maxAge: 7 * 24 * 60 * 60 * 1000 },
}));
app.use(express.static(path.join(__dirname, '..', 'public')));
app.use('/api', rateLimit({ windowMs: 60_000, limit: 90, standardHeaders: true, legacyHeaders: false }));
app.use('/api', (req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const origin = req.get('Origin');
    let expected;
    try { expected = new URL(process.env.BASE_URL || `http://localhost:${process.env.PORT || 3000}`).origin; }
    catch { return res.status(500).json({ error: 'BASE_URL invalide.' }); }
    if (!origin || origin !== expected) return res.status(403).json({ error: 'Origine de la requête refusée.' });
  }
  next();
});

function requireLogin(req, res, next) {
  if (!req.session.user) return res.status(401).json({ error: 'Connecte-toi avec Discord pour continuer.' });
  next();
}

function getAuthorizedGuild(req, guildId) {
  return req.session.guilds?.find((guild) => guild.id === guildId && canManageGuild(guild));
}

function requireGuild(req, res, next) {
  const guild = getAuthorizedGuild(req, req.params.guildId);
  if (!guild) return res.status(403).json({ error: 'Tu dois avoir la permission Gérer le serveur pour cette action.' });
  req.authorizedGuild = guild;
  next();
}

function requireGuildPermission(permission) {
  return (req, res, next) => {
    const guild = getAuthorizedGuild(req, req.params.guildId);
    if (!guild || !hasPermission(guild, permission)) return res.status(403).json({ error: 'La permission Discord requise pour cette action est absente.' });
    req.authorizedGuild = guild;
    next();
  };
}

function recordActivity(req, action, detail) {
  store.addActivity({ guildId: req.params.guildId, action, detail: String(detail || '').slice(0, 300), actorId: req.session.user.id, actorName: req.session.user.username, createdAt: new Date().toISOString() });
}

const SAFE_ROLE_PERMISSIONS = ['ViewChannel', 'SendMessages', 'EmbedLinks', 'ReadMessageHistory', 'AttachFiles', 'AddReactions', 'Connect', 'Speak', 'UseApplicationCommands', 'ManageMessages', 'KickMembers', 'BanMembers', 'ManageChannels', 'ManageRoles', 'ModerateMembers', 'ViewAuditLog'];

function resolvePermissions(names) {
  if (!Array.isArray(names) || names.some((name) => !SAFE_ROLE_PERMISSIONS.includes(name))) return null;
  return names;
}

function cleanChannelName(value) {
  return String(value || '').trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 90);
}

function ticketStaffRoles(settings) {
  return [...new Set((Array.isArray(settings.ticketStaffRoleIds) ? settings.ticketStaffRoleIds : [settings.ticketStaffRoleId]).filter(Boolean))];
}

function describeDiscordLookupError(error, entity) {
  const code = Number(error?.code);
  if (code === 10003) return `${entity} introuvable dans ce serveur.`;
  if (code === 10004) return 'Serveur Discord introuvable ou inaccessible au bot.';
  if (code === 10011) return 'Rôle introuvable dans ce serveur.';
  if (code === 50001) return `Le bot n’a pas accès à ${entity.toLocaleLowerCase('fr')}.`;
  if (code === 50013) return `Le bot n’a pas la permission nécessaire pour accéder à ${entity.toLocaleLowerCase('fr')}.`;
  const detail = String(error?.rawError?.message || error?.message || 'erreur inconnue').slice(0, 180);
  return `Erreur Discord pendant la vérification de ${entity.toLocaleLowerCase('fr')}${code ? ` (code ${code})` : ''} : ${detail}`;
}

function isSnowflake(value) { return typeof value === 'string' && /^\d{17,20}$/.test(value); }

async function saveTicketTranscript(guild, ticket, enabled) {
  if (!enabled) return ticket;
  const channel = await guild.channels.fetch(ticket.channelId).catch(() => null);
  if (!channel?.isTextBased() || !channel.messages) return ticket;
  const batch = await channel.messages.fetch({ limit: 100 }).catch(() => null);
  if (!batch) return ticket;
  const transcript = [...batch.values()].sort((a,b) => a.createdTimestamp-b.createdTimestamp).map(m => ({ author: m.author?.tag || 'Utilisateur inconnu', authorId: m.author?.id, avatar: m.author?.displayAvatarURL({extension:'png',size:64}), createdAt: m.createdAt?.toISOString(), content: m.content || '', attachments: [...m.attachments.values()].map(a => a.url) }));
  return store.updateTicket(ticket.guildId, ticket.channelId, { transcript, transcriptSavedAt: new Date().toISOString() });
}

function channelOverwrites(guild, type, preset, staffRoleId) {
  const everyone = guild.roles.everyone.id;
  const voice = type === ChannelType.GuildVoice;
  const allow = [PermissionFlagsBits.ViewChannel, ...(voice ? [PermissionFlagsBits.Connect, PermissionFlagsBits.Speak] : [PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory])];
  if (preset === 'public') return [{ id: everyone, allow }];
  if (preset === 'readonly') return [{ id: everyone, allow: [PermissionFlagsBits.ViewChannel, ...(voice ? [PermissionFlagsBits.Connect] : [PermissionFlagsBits.ReadMessageHistory])], deny: voice ? [PermissionFlagsBits.Speak] : [PermissionFlagsBits.SendMessages] }];
  if (preset === 'staff' && staffRoleId) return [
    { id: everyone, deny: [PermissionFlagsBits.ViewChannel] },
    { id: staffRoleId, allow },
  ];
  return null;
}

async function discordApi(endpoint, token, options = {}) {
  const response = await fetch(`https://discord.com/api/v10${endpoint}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  if (!response.ok) throw new Error(`Discord API a répondu ${response.status}`);
  return response.status === 204 ? null : response.json();
}

app.get('/auth/discord', (req, res) => {
  const state = crypto.randomBytes(24).toString('hex');
  req.session.oauthState = state;
  const url = new URL('https://discord.com/oauth2/authorize');
  url.search = new URLSearchParams({ client_id: process.env.DISCORD_CLIENT_ID, response_type: 'code', redirect_uri: redirectUri, scope: 'identify guilds', state }).toString();
  res.redirect(url.toString());
});

app.get('/auth/discord/callback', async (req, res) => {
  try {
    if (!req.query.code || !req.query.state || req.query.state !== req.session.oauthState) return res.status(400).send('Connexion Discord invalide. Retourne au tableau de bord et réessaie.');
    delete req.session.oauthState;
    const body = new URLSearchParams({ client_id: process.env.DISCORD_CLIENT_ID, client_secret: process.env.DISCORD_CLIENT_SECRET, grant_type: 'authorization_code', code: String(req.query.code), redirect_uri: redirectUri });
    const tokenResponse = await fetch('https://discord.com/api/v10/oauth2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
    if (!tokenResponse.ok) throw new Error('Échange OAuth2 refusé');
    const token = await tokenResponse.json();
    const [user, guilds] = await Promise.all([discordApi('/users/@me', token.access_token), discordApi('/users/@me/guilds', token.access_token)]);
    req.session.user = { id: user.id, username: user.global_name || user.username, avatar: user.avatar };
    req.session.guilds = guilds.filter(canManageGuild);
    res.redirect('/');
  } catch (error) {
    console.error('Échec connexion Discord:', error.message);
    res.status(502).send('La connexion Discord a échoué. Réessaie dans quelques instants.');
  }
});

app.post('/auth/logout', (req, res) => req.session.destroy(() => { res.clearCookie('ang3l.sid'); res.json({ ok: true }); }));
app.get('/api/public-config', (_req, res) => res.json({ clientId: process.env.DISCORD_CLIENT_ID }));
app.get('/api/me', (req, res) => res.json({ user: req.session.user || null, guilds: req.session.guilds || [] }));

app.get('/api/guilds', requireLogin, (req, res) => {
  const guilds = (req.session.guilds || []).map((guild) => ({ ...guild, botPresent: req.app.locals.discord.guilds.cache.has(guild.id), settings: store.getGuild(guild.id) }));
  res.json({ guilds });
});
app.get('/api/guild/:guildId/command-catalog', requireLogin, requireGuild, (req, res) => {
  const settings = store.getGuild(req.params.guildId);
  const commands = getCommandCatalog(settings.prefix || '!');
  const executable = commands.filter(item => ['prefix','slash','social'].includes(item.type));
  const categories = Object.fromEntries([...new Set(commands.map(item => item.category))].map(category => [category, commands.filter(item => item.category === category).length]));
  res.json({ commands, total: commands.length, executable: executable.length, categories });
});

const architectLimiter = rateLimit({ windowMs: 60_000, limit: 6, standardHeaders: true, legacyHeaders: false, message: { error: 'Trop de demandes Architecte en peu de temps. Réessaie dans une minute.' } });
app.get('/api/guild/:guildId/architect/status', requireLogin, requireGuild, (_req, res) => {
  res.json({ aiEnabled: Boolean(String(process.env.GEMINI_API_KEY || '').trim()), localFallback: true });
});
app.post('/api/guild/:guildId/architect/generate', requireLogin, requireGuild, architectLimiter, async (req, res) => {
  try {
    const brief = validateBrief(req.body?.brief);
    res.json(await generatePlan(brief));
  } catch (error) {
    const status = error instanceof TypeError ? 400 : 502;
    res.status(status).json({ error: status === 400 ? error.message : 'Impossible de générer le plan pour le moment.' });
  }
});
app.post('/api/guild/:guildId/architect/create', requireLogin, requireGuildPermission(PermissionFlagsBits.ManageChannels), architectLimiter, async (req, res) => {
  let categories;
  try { categories = validateSelection(req.body); }
  catch (error) { return res.status(400).json({ error: error.message }); }

  let guild;
  try {
    guild = await req.app.locals.discord.guilds.fetch(req.params.guildId);
    const botMember = guild.members.me || await guild.members.fetchMe();
    if (!botMember.permissions.has(PermissionFlagsBits.ManageChannels)) {
      return res.status(403).json({ error: 'Le bot doit avoir la permission Gérer les salons sur ce serveur.' });
    }
  } catch {
    return res.status(409).json({ error: 'Le bot doit être présent sur ce serveur et pouvoir vérifier ses permissions.' });
  }

  const report = { created: [], errors: [], ignored: [] };
  for (const categoryPlan of categories) {
    let category;
    try {
      category = await guild.channels.create({
        name: categoryPlan.name,
        type: ChannelType.GuildCategory,
        reason: `Architecte Ang3l Manager · demande de ${req.session.user.username}`.slice(0, 512),
      });
      report.created.push({ kind: 'category', name: category.name });
      recordActivity(req, 'Catégorie créée par Architecte', category.name);
    } catch (error) {
      report.errors.push({ kind: 'category', name: categoryPlan.name, reason: String(error.message || 'Erreur Discord').slice(0, 140) });
      categoryPlan.channels.forEach((channel) => report.ignored.push({ kind: channel.type, name: channel.name, reason: 'Catégorie non créée.' }));
      continue;
    }
    for (const item of categoryPlan.channels) {
      try {
        const channel = await guild.channels.create({
          name: item.name,
          type: item.type === 'voice' ? ChannelType.GuildVoice : ChannelType.GuildText,
          parent: category.id,
          reason: `Architecte Ang3l Manager · demande de ${req.session.user.username}`.slice(0, 512),
        });
        report.created.push({ kind: item.type, name: `${category.name}/${channel.name}` });
        recordActivity(req, item.type === 'voice' ? 'Salon vocal créé par Architecte' : 'Salon texte créé par Architecte', `${category.name}/${channel.name}`);
      } catch (error) {
        report.errors.push({ kind: item.type, name: `${category.name}/${item.name}`, reason: String(error.message || 'Erreur Discord').slice(0, 140) });
      }
    }
  }
  res.status(report.errors.length ? 207 : 201).json(report);
});

app.get('/api/guild/:guildId/channels', requireLogin, requireGuild, async (req, res) => {
  try {
    const guild = await req.app.locals.discord.guilds.fetch(req.params.guildId);
    const channels = await guild.channels.fetch();
    const policies = store.getGuild(req.params.guildId).channelPolicies || {};
    res.json({ channels: [...channels.values()].filter((c) => c && !c.isThread()).map((c) => ({ id: c.id, name: c.name, type: c.type, parentId: c.parentId || null, policy: policies[c.id] || 'custom' })).sort((a, b) => a.name.localeCompare(b.name)) });
  } catch { res.status(409).json({ error: 'Le bot doit être présent sur ce serveur.' }); }
});

app.get('/api/guild/:guildId/roles', requireLogin, requireGuild, async (req, res) => {
  try {
    const guild = await req.app.locals.discord.guilds.fetch(req.params.guildId);
    const roles = await guild.roles.fetch();
    res.json({ roles: [...roles.values()].filter((r) => r && !r.managed && r.name !== '@everyone').sort((a, b) => b.position - a.position).map((r) => ({ id: r.id, name: r.name, color: `#${r.color.toString(16).padStart(6, '0')}`, hoist: r.hoist, editable: r.editable, permissions: SAFE_ROLE_PERMISSIONS.filter((key) => r.permissions.has(PermissionFlagsBits[key])) })) });
  } catch { res.status(409).json({ error: 'Le bot doit être présent sur ce serveur.' }); }
});

app.post('/api/guild/:guildId/roles', requireLogin, requireGuildPermission(0x10000000n), async (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 100);
  const color = String(req.body?.color || '#8B5CF6');
  const permissions = resolvePermissions(req.body?.permissions || []);
  if (name.length < 2 || !/^#[0-9a-fA-F]{6}$/.test(color) || !permissions) return res.status(400).json({ error: 'Nom, couleur ou permissions du rôle invalides.' });
  try {
    const guild = await req.app.locals.discord.guilds.fetch(req.params.guildId);
    const role = await guild.roles.create({ name, color, hoist: Boolean(req.body?.hoist), permissions, reason: `Créé depuis Ang3l Manager par ${req.session.user.username}` });
    recordActivity(req, 'Rôle créé', role.name);
    res.status(201).json({ role: { id: role.id, name: role.name, color, hoist: role.hoist, permissions } });
  } catch { res.status(409).json({ error: 'Création du rôle impossible. Vérifie la permission Gérer les rôles du bot.' }); }
});

app.patch('/api/guild/:guildId/roles/:roleId', requireLogin, requireGuildPermission(0x10000000n), async (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 100);
  const color = String(req.body?.color || '');
  const permissions = resolvePermissions(req.body?.permissions || []);
  if (name.length < 2 || !/^#[0-9a-fA-F]{6}$/.test(color) || !permissions) return res.status(400).json({ error: 'Nom, couleur ou permissions du rôle invalides.' });
  try {
    const guild = await req.app.locals.discord.guilds.fetch(req.params.guildId);
    const role = await guild.roles.fetch(req.params.roleId);
    if (!role || !role.editable || role.managed) return res.status(403).json({ error: 'Ce rôle est géré par une intégration ou placé au-dessus du bot.' });
    await role.edit({ name, color, hoist: Boolean(req.body?.hoist), permissions, reason: `Modifié depuis Ang3l Manager par ${req.session.user.username}` });
    recordActivity(req, 'Rôle modifié', role.name);
    res.json({ ok: true });
  } catch { res.status(409).json({ error: 'Modification du rôle impossible. Vérifie la hiérarchie des rôles.' }); }
});

app.delete('/api/guild/:guildId/roles/:roleId', requireLogin, requireGuildPermission(0x10000000n), async (req, res) => {
  try {
    const guild = await req.app.locals.discord.guilds.fetch(req.params.guildId);
    const role = await guild.roles.fetch(req.params.roleId);
    if (!role || !role.editable || role.managed) return res.status(403).json({ error: 'Ce rôle ne peut pas être supprimé.' });
    const roleName = role.name;
    await role.delete(`Supprimé depuis Ang3l Manager par ${req.session.user.username}`);
    recordActivity(req, 'Rôle supprimé', roleName);
    res.status(204).end();
  } catch { res.status(409).json({ error: 'Suppression du rôle impossible.' }); }
});

app.get('/api/guild/:guildId/members', requireLogin, requireGuild, async (req, res) => {
  try {
    const guild = await req.app.locals.discord.guilds.fetch(req.params.guildId);
    const query = String(req.query.q || '').trim();
    const members = query ? await guild.members.search({ query, limit: 25 }) : await guild.members.list({ limit: 100 });
    res.json({ members: [...members.values()].map((m) => ({ id: m.id, name: m.user.globalName || m.user.username, tag: m.user.tag, avatar: m.user.displayAvatarURL(), roles: m.roles.cache.filter((r) => r.id !== guild.id).map((r) => ({ id: r.id, name: r.name })) })) });
  } catch { res.status(409).json({ error: 'Le bot doit avoir accès aux membres. Active l’intention Server Members Intent dans le portail Discord.' }); }
});

app.post('/api/guild/:guildId/members/:memberId/roles', requireLogin, requireGuildPermission(0x10000000n), async (req, res) => {
  const { roleId, action } = req.body || {};
  if (!roleId || !['add', 'remove'].includes(action)) return res.status(400).json({ error: 'Rôle ou action invalide.' });
  try {
    const guild = await req.app.locals.discord.guilds.fetch(req.params.guildId);
    const [member, role] = await Promise.all([guild.members.fetch(req.params.memberId), guild.roles.fetch(roleId)]);
    if (!role?.editable || !member.manageable) return res.status(403).json({ error: 'Le rôle est au-dessus du bot ou ce membre ne peut pas être modifié.' });
    await member.roles[action](role, `Action demandée depuis Ang3l Manager par ${req.session.user.username}`);
    recordActivity(req, action === 'add' ? 'Rôle attribué' : 'Rôle retiré', `${role.name} → ${member.user.tag}`);
    res.json({ ok: true });
  } catch { res.status(409).json({ error: 'Action impossible. Vérifie les permissions et la hiérarchie des rôles du bot.' }); }
});

app.delete('/api/guild/:guildId/members/:memberId/kick', requireLogin, requireGuildPermission(0x2n), async (req, res) => {
  try {
    const guild = await req.app.locals.discord.guilds.fetch(req.params.guildId);
    const member = await guild.members.fetch(req.params.memberId);
    if (!member.kickable) return res.status(403).json({ error: 'Le bot ne peut pas expulser ce membre (hiérarchie ou permissions).' });
    await member.kick(`Expulsé via Ang3l Manager par ${req.session.user.username}`);
    recordActivity(req, 'Membre expulsé', member.user.tag);
    res.status(204).end();
  } catch { res.status(409).json({ error: 'Expulsion impossible. Vérifie les permissions du bot.' }); }
});

app.delete('/api/guild/:guildId/members/:memberId/ban', requireLogin, requireGuildPermission(0x4n), async (req, res) => {
  try {
    const guild = await req.app.locals.discord.guilds.fetch(req.params.guildId);
    const member = await guild.members.fetch(req.params.memberId);
    if (!member.bannable) return res.status(403).json({ error: 'Le bot ne peut pas bannir ce membre (hiérarchie ou permissions).' });
    await member.ban({ reason: `Banni via Ang3l Manager par ${req.session.user.username}` });
    recordActivity(req, 'Membre banni', member.user.tag);
    res.status(204).end();
  } catch { res.status(409).json({ error: 'Bannissement impossible. Vérifie les permissions du bot.' }); }
});

app.post('/api/guild/:guildId/channels/create', requireLogin, requireGuildPermission(0x10n), async (req, res) => {
  const name = cleanChannelName(req.body?.name);
  const preset = req.body?.preset || 'public';
  const typeName = req.body?.type || 'text';
  const typeMap = { category: ChannelType.GuildCategory, text: ChannelType.GuildText, voice: ChannelType.GuildVoice, announcement: ChannelType.GuildAnnouncement };
  const type = typeMap[typeName];
  if (!name || !type || !['public', 'staff', 'readonly'].includes(preset)) return res.status(400).json({ error: 'Nom, type ou accès au salon invalide.' });
  try {
    const guild = await req.app.locals.discord.guilds.fetch(req.params.guildId);
    let parent;
    if (req.body?.parentId && type !== ChannelType.GuildCategory) {
      parent = await guild.channels.fetch(req.body.parentId);
      if (!parent || parent.type !== ChannelType.GuildCategory) return res.status(400).json({ error: 'La catégorie choisie est invalide.' });
    }
    let staffRoleId = req.body?.staffRoleId || store.getGuild(guild.id).ticketStaffRoleId;
    if (preset === 'staff') {
      const staffRole = staffRoleId && await guild.roles.fetch(staffRoleId).catch(() => null);
      if (!staffRole || staffRole.managed) return res.status(400).json({ error: 'Choisis un rôle staff valide.' });
      staffRoleId = staffRole.id;
    }
    const overwrites = channelOverwrites(guild, type, preset, staffRoleId);
    if (!overwrites) return res.status(400).json({ error: 'Le mode staff nécessite un rôle staff.' });
    const channel = await guild.channels.create({ name, type, parent: parent?.id, permissionOverwrites: overwrites, reason: `Créé depuis Ang3l Manager par ${req.session.user.username}` });
    const current = store.getGuild(guild.id);
    store.saveGuild(guild.id, { channelPolicies: { ...(current.channelPolicies || {}), [channel.id]: preset } });
    recordActivity(req, typeName === 'category' ? 'Catégorie créée' : 'Salon créé', channel.name);
    res.status(201).json({ channel: { id: channel.id, name: channel.name, type: channel.type, policy: preset } });
  } catch { res.status(409).json({ error: 'Création impossible. Vérifie la permission Gérer les salons du bot.' }); }
});

app.put('/api/guild/:guildId/channels/:channelId/policy', requireLogin, requireGuildPermission(0x10n), async (req, res) => {
  const preset = req.body?.preset;
  if (!['public', 'staff', 'readonly'].includes(preset)) return res.status(400).json({ error: 'Choisis public, staff ou lecture seule.' });
  try {
    const guild = await req.app.locals.discord.guilds.fetch(req.params.guildId);
    const channel = await guild.channels.fetch(req.params.channelId);
    if (!channel || channel.guildId !== guild.id) return res.status(404).json({ error: 'Salon introuvable.' });
    let staffRoleId = req.body?.staffRoleId || store.getGuild(guild.id).ticketStaffRoleId;
    if (preset === 'staff') {
      const staffRole = staffRoleId && await guild.roles.fetch(staffRoleId).catch(() => null);
      if (!staffRole || staffRole.managed) return res.status(400).json({ error: 'Choisis un rôle staff valide.' });
      staffRoleId = staffRole.id;
    }
    const overwrites = channelOverwrites(guild, channel.type, preset, staffRoleId);
    if (!overwrites) return res.status(400).json({ error: 'Le mode staff nécessite un rôle staff.' });
    await channel.permissionOverwrites.set(overwrites, `Permissions ${preset} réglées via Ang3l Manager par ${req.session.user.username}`);
    const current = store.getGuild(guild.id);
    store.saveGuild(guild.id, { channelPolicies: { ...(current.channelPolicies || {}), [channel.id]: preset } });
    recordActivity(req, 'Accès du salon modifié', `${channel.name} · ${preset}`);
    res.json({ ok: true, policy: preset });
  } catch { res.status(409).json({ error: 'Modification des permissions impossible.' }); }
});

app.post('/api/guild/:guildId/channels', requireLogin, requireGuildPermission(0x10n), async (req, res) => {
  const name = String(req.body?.name || '').trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-').replace(/-+/g, '-').slice(0, 90);
  if (!name) return res.status(400).json({ error: 'Donne un nom de salon valide.' });
  try {
    const guild = await req.app.locals.discord.guilds.fetch(req.params.guildId);
    const channel = await guild.channels.create({ name, type: ChannelType.GuildText, reason: `Créé via Ang3l Manager par ${req.session.user.username}` });
    res.status(201).json({ channel: { id: channel.id, name: channel.name } });
  } catch { res.status(409).json({ error: 'Création impossible. Vérifie que le bot a la permission Gérer les salons.' }); }
});

app.patch('/api/guild/:guildId/channels/:channelId', requireLogin, requireGuildPermission(0x10n), async (req, res) => {
  const name = String(req.body?.name || '').trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-').replace(/-+/g, '-').slice(0, 90);
  if (!name) return res.status(400).json({ error: 'Donne un nom de salon valide.' });
  try {
    const guild = await req.app.locals.discord.guilds.fetch(req.params.guildId);
    const channel = await guild.channels.fetch(req.params.channelId);
    if (!channel || channel.guildId !== guild.id) return res.status(404).json({ error: 'Salon introuvable.' });
    await channel.setName(name, `Renommé via Ang3l Manager par ${req.session.user.username}`);
    recordActivity(req, 'Salon renommé', channel.name);
    res.json({ channel: { id: channel.id, name: channel.name } });
  } catch { res.status(409).json({ error: 'Renommage impossible. Vérifie les permissions du bot.' }); }
});

app.delete('/api/guild/:guildId/channels/:channelId', requireLogin, requireGuildPermission(0x10n), async (req, res) => {
  try {
    const guild = await req.app.locals.discord.guilds.fetch(req.params.guildId);
    const channel = await guild.channels.fetch(req.params.channelId);
    if (!channel || channel.guildId !== guild.id) return res.status(404).json({ error: 'Salon introuvable.' });
    await channel.delete(`Supprimé via Ang3l Manager par ${req.session.user.username}`);
    recordActivity(req, 'Salon supprimé', channel.name);
    res.status(204).end();
  } catch { res.status(409).json({ error: 'Suppression impossible. Vérifie les permissions du bot.' }); }
});

app.put('/api/guild/:guildId/settings', requireLogin, requireGuild, async (req, res) => {
  const allowed = ['welcomeChannelId', 'logChannelId', 'ticketCategoryId', 'suggestionChannelId', 'partnerChannelId', 'welcomeMessage', 'minimumMembers', 'partnerConditions', 'partnerInvite', 'partnerDelayHours', 'partnershipDirectory', 'ticketStaffRoleId', 'moderationEnabled', 'blockedWords', 'antiSpamEnabled', 'antiDiscordLinksEnabled', 'prefix'];
  const patch = {};
  for (const key of allowed) if (Object.hasOwn(req.body, key)) patch[key] = req.body[key];
  if (patch.minimumMembers !== undefined && (!Number.isInteger(Number(patch.minimumMembers)) || Number(patch.minimumMembers) < 0)) return res.status(400).json({ error: 'Le minimum de membres doit être un nombre positif.' });
  if (patch.partnerDelayHours !== undefined && (!Number.isInteger(Number(patch.partnerDelayHours)) || Number(patch.partnerDelayHours) < 0 || Number(patch.partnerDelayHours) > 168)) return res.status(400).json({ error: 'Le délai doit être compris entre 0 et 168 heures.' });
  if (patch.prefix !== undefined && (typeof patch.prefix !== 'string' || !/^[\p{L}\p{N}!?#.$%&*+-]{1,5}$/u.test(patch.prefix))) return res.status(400).json({ error: 'Le préfixe doit contenir de 1 à 5 caractères sans espace.' });
  if (patch.welcomeMessage !== undefined && String(patch.welcomeMessage).length > 1000) return res.status(400).json({ error: 'Le message de bienvenue est limité à 1 000 caractères.' });
  if (patch.partnerConditions !== undefined && String(patch.partnerConditions).length > 2000) return res.status(400).json({ error: 'Les conditions sont limitées à 2 000 caractères.' });
  if (patch.partnerInvite !== undefined && patch.partnerInvite && !/^https:\/\/(discord\.gg\/|discord\.com\/invite\/|www\.discord\.com\/invite\/)[A-Za-z0-9-]+\/?$/.test(String(patch.partnerInvite))) return res.status(400).json({ error: 'Le lien doit être une invitation Discord valide en HTTPS.' });
  if (patch.blockedWords !== undefined && (!Array.isArray(patch.blockedWords) || patch.blockedWords.length > 100 || patch.blockedWords.some((word) => typeof word !== 'string' || word.length > 80))) return res.status(400).json({ error: 'La liste de mots filtrés contient une valeur invalide.' });
  try {
    const guild = await req.app.locals.discord.guilds.fetch(req.params.guildId);
    for (const key of ['welcomeChannelId', 'logChannelId', 'suggestionChannelId', 'partnerChannelId']) if (patch[key]) {
      const channel = await guild.channels.fetch(patch[key]);
      if (!channel || !channel.isTextBased()) return res.status(400).json({ error: 'Choisis un salon texte de ce serveur.' });
    }
    if (patch.ticketCategoryId) {
      const category = await guild.channels.fetch(patch.ticketCategoryId);
      if (!category || category.type !== ChannelType.GuildCategory) return res.status(400).json({ error: 'Choisis une catégorie de ce serveur.' });
    }
    if (patch.ticketStaffRoleId) {
      const role = await guild.roles.fetch(patch.ticketStaffRoleId);
      if (!role || role.managed) return res.status(400).json({ error: 'Choisis un rôle valide de ce serveur.' });
    }
  } catch { return res.status(409).json({ error: 'Le bot doit être présent sur le serveur pour enregistrer ces réglages.' }); }
  const settings = store.saveGuild(req.params.guildId, patch);
  recordActivity(req, 'Configuration modifiée', 'Réglages du serveur');
  res.json({ settings });
});

app.get('/api/guild/:guildId/tickets/config', requireLogin, requireGuild, (req, res) => {
  const settings=store.getGuild(req.params.guildId);
  res.json({ config: { ticketPanelChannelId: settings.ticketPanelChannelId || '', ticketCategoryId: settings.ticketCategoryId || '', ticketStaffRoleIds: ticketStaffRoles(settings), ticketTypes: settings.ticketTypes || ['Support','Partenariat','Signalement','Bug'], ticketMaxOpenPerMember: Number(settings.ticketMaxOpenPerMember || 1), ticketArchiveEnabled: settings.ticketArchiveEnabled !== false, ticketTranscriptEnabled: settings.ticketTranscriptEnabled !== false, ticketPanelColor: settings.ticketPanelColor || '#6C5CE7', ticketPanelTitle: settings.ticketPanelTitle || 'Ouvre un ticket', ticketPanelDescription: settings.ticketPanelDescription || 'Choisis un motif dans le menu pour ouvrir une demande privée.', ticketPanelFooter: settings.ticketPanelFooter || 'Ang3l Manager • Support', ticketPanelThumbnailUrl: settings.ticketPanelThumbnailUrl || '', ticketPanelBannerUrl: settings.ticketPanelBannerUrl || '', ticketPanelInfoFieldsEnabled: settings.ticketPanelInfoFieldsEnabled === true, ticketPanelMessageId: settings.ticketPanelMessageId || '' } });
});

app.put('/api/guild/:guildId/tickets/config', requireLogin, requireGuild, async (req,res) => {
  const body=req.body||{};
  const panelChannelId=String(body.ticketPanelChannelId||'').trim();
  const categoryId=String(body.ticketCategoryId||'').trim();
  const types=Array.isArray(body.ticketTypes)?body.ticketTypes.map(x=>String(x).trim()).filter(Boolean):[];
  const staffRoles=Array.isArray(body.ticketStaffRoleIds)?[...new Set(body.ticketStaffRoleIds.map(x=>String(x).trim()))]:[];
  const max=Number(body.ticketMaxOpenPerMember);
  const panelColor=/^#[0-9a-fA-F]{6}$/.test(String(body.ticketPanelColor||''))?String(body.ticketPanelColor):'#6C5CE7';
  const panelTitle=String(body.ticketPanelTitle||'Ouvre un ticket').trim().slice(0,256);
  const panelDescription=String(body.ticketPanelDescription||'').trim().slice(0,4000);
  const panelFooter=String(body.ticketPanelFooter||'Ang3l Manager • Support').trim().slice(0,2048);
  const validImageUrl=value=>{const text=String(value||'').trim();if(!text)return '';try{const url=new URL(text);return url.protocol==='https:'&&text.length<=500?url.toString():null;}catch{return null;}};
  const panelThumbnail=validImageUrl(body.ticketPanelThumbnailUrl),panelBanner=validImageUrl(body.ticketPanelBannerUrl);
  if(!isSnowflake(panelChannelId))return res.status(400).json({error:'Choisis un salon du panneau valide dans le serveur actif.'});
  if(categoryId&&!isSnowflake(categoryId))return res.status(400).json({error:'L’identifiant de la catégorie est invalide.'});
  if(types.length<1||types.length>10||types.some(x=>x.length>50))return res.status(400).json({error:'Les motifs doivent contenir de 1 à 10 noms de 50 caractères maximum.'});
  if(!Number.isInteger(max)||max<1||max>10)return res.status(400).json({error:'La limite de tickets ouverts doit être comprise entre 1 et 10.'});
  if(!panelTitle||!panelDescription||!panelFooter)return res.status(400).json({error:'Le titre, la description et le texte du footer ne peuvent pas être vides.'});
  if(panelThumbnail===null||panelBanner===null)return res.status(400).json({error:'Les images doivent utiliser une URL HTTPS valide (500 caractères maximum).'});
  if(staffRoles.length>20||staffRoles.some(id=>!isSnowflake(id)))return res.status(400).json({error:'Un des rôles staff sélectionnés a un identifiant invalide.'});

  const client=req.app.locals.discord;
  if(!client?.isReady?.())return res.status(503).json({error:'Le bot Discord n’est pas encore connecté. Réessaie dans quelques secondes.'});
  let guild;
  try{guild=await client.guilds.fetch(req.params.guildId);}catch(error){return res.status(Number(error?.status)===403?403:404).json({error:describeDiscordLookupError(error,'le serveur Discord')});}
  if(!guild||guild.id!==req.params.guildId)return res.status(404).json({error:'Le serveur sélectionné est introuvable ou le bot n’en fait pas partie.'});

  let panelChannel;
  try{panelChannel=await guild.channels.fetch(panelChannelId);}catch(error){return res.status(Number(error?.status)===403?403:404).json({error:describeDiscordLookupError(error,'le salon du panneau')});}
  if(!panelChannel||panelChannel.guildId!==guild.id)return res.status(404).json({error:'Le salon du panneau est introuvable dans le serveur actif.'});
  if(![ChannelType.GuildText,ChannelType.GuildAnnouncement].includes(panelChannel.type))return res.status(400).json({error:'Le salon du panneau doit être un salon texte ou annonces du serveur.'});

  let category=null;
  if(categoryId){
    try{category=await guild.channels.fetch(categoryId);}catch(error){return res.status(Number(error?.status)===403?403:404).json({error:describeDiscordLookupError(error,'la catégorie des tickets')});}
    if(!category||category.guildId!==guild.id)return res.status(404).json({error:'La catégorie sélectionnée est introuvable dans le serveur actif.'});
    if(category.type!==ChannelType.GuildCategory)return res.status(400).json({error:'Le salon sélectionné pour la catégorie n’est pas une catégorie Discord.'});
  }

  const validStaffRoles=[];
  for(const id of staffRoles){
    let role;
    try{role=await guild.roles.fetch(id);}catch(error){return res.status(Number(error?.status)===403?403:404).json({error:describeDiscordLookupError(error,'un rôle staff')});}
    if(!role||role.guild.id!==guild.id||role.id===guild.id||role.name==='@everyone')return res.status(404).json({error:`Le rôle ${id} est introuvable ou ne peut pas être utilisé comme rôle staff.`});
    if(role.managed)return res.status(400).json({error:`Le rôle « ${role.name} » est géré par une intégration et ne peut pas être sélectionné.`});
    validStaffRoles.push(role.id);
  }

  let botMember;
  try{botMember=await guild.members.fetchMe();}catch(error){return res.status(403).json({error:describeDiscordLookupError(error,'le membre bot dans le serveur')});}
  const botPermissions=panelChannel.permissionsFor(botMember);
  const missingPanelPermissions=['ViewChannel','SendMessages','EmbedLinks','ReadMessageHistory'].filter(permission=>!botPermissions?.has(PermissionFlagsBits[permission]));
  if(missingPanelPermissions.length)return res.status(403).json({error:`Le bot doit avoir ces permissions dans le salon du panneau : ${missingPanelPermissions.join(', ')}.`});

  const config={ticketPanelChannelId:panelChannel.id,ticketCategoryId:category?.id||'',ticketStaffRoleId:null,ticketStaffRoleIds:validStaffRoles,ticketTypes:types,ticketMaxOpenPerMember:max,ticketArchiveEnabled:body.ticketArchiveEnabled!==false,ticketTranscriptEnabled:body.ticketTranscriptEnabled!==false,ticketPanelColor:panelColor,ticketPanelTitle:panelTitle,ticketPanelDescription:panelDescription,ticketPanelFooter:panelFooter,ticketPanelThumbnailUrl:panelThumbnail,ticketPanelBannerUrl:panelBanner,ticketPanelInfoFieldsEnabled:body.ticketPanelInfoFieldsEnabled===true};
  try{store.saveGuild(guild.id,config);}catch(error){console.error('Échec sauvegarde de la configuration tickets :',error.message);return res.status(500).json({error:'Les salons et rôles sont valides, mais la sauvegarde locale a échoué. Vérifie le stockage du projet.'});}
  recordActivity(req,'Configuration tickets modifiée',`${types.length} motifs`);
  return res.json({config});
});

app.post('/api/guild/:guildId/tickets/panel', requireLogin, requireGuild, async (req,res)=>{
  const settings=store.getGuild(req.params.guildId);if(!settings.ticketPanelChannelId||!settings.ticketTypes?.length)return res.status(400).json({error:'Configure les tickets avant de publier le panneau.'});
  try {
    const guild=await req.app.locals.discord.guilds.fetch(req.params.guildId);
    const channel=await guild.channels.fetch(settings.ticketPanelChannelId);
    if(!channel?.isTextBased())return res.status(400).json({error:'Salon de panneau inaccessible.'});
    const imageUrl=value=>{try{const raw=String(value||'').trim();if(!raw||raw.length>500)return null;const url=new URL(raw);if(url.protocol!=='https:'||!url.hostname||url.username||url.password)return null;url.hash='';return url.toString();}catch{return null;}};
    const thumbnail=imageUrl(settings.ticketPanelThumbnailUrl),banner=imageUrl(settings.ticketPanelBannerUrl);
    const panelColor=/^#[0-9a-fA-F]{6}$/.test(settings.ticketPanelColor||'')?settings.ticketPanelColor:'#6C5CE7';
    const embed=new EmbedBuilder().setColor(panelColor)
      .setTitle((settings.ticketPanelTitle||'Ouvre un ticket').slice(0,256))
      .setFooter({text:settings.ticketPanelFooter||'Ang3l Manager • Support'}).setTimestamp();
    if(settings.ticketPanelDescription)embed.setDescription(settings.ticketPanelDescription);
    if(thumbnail)embed.setThumbnail(thumbnail);
    if(banner)embed.setImage(banner);
    if(settings.ticketPanelInfoFieldsEnabled===true)embed.addFields(
      {name:'🎟️ Choix du motif',value:'Sélectionne le motif qui correspond à ta demande dans le menu déroulant ci-dessous.',inline:true},
      {name:'⏱️ Disponibilité',value:'Notre équipe te répond dès que possible.\n**Temps moyen :** selon la disponibilité du staff',inline:true},
      {name:'📌 Règles',value:'• Un ticket par demande\n• Décris le problème avec précision\n• Reste courtois avec l’équipe',inline:true},
    );
    const emojis=['🛟','🤝','🚨','🐛','💬','✨','📩','🔧','❓','📌'];
    const menu=new StringSelectMenuBuilder().setCustomId('ticket:open').setPlaceholder('Choisis le sujet pour commencer…').addOptions(settings.ticketTypes.map((label,index)=>({label:label.slice(0,100),value:String(index),description:`Ouvre une demande : ${label}`.slice(0,100),emoji:emojis[index]})));
    const payload={embeds:[embed],components:[new ActionRowBuilder().addComponents(menu)],allowedMentions:{parse:[]}};
    let message=settings.ticketPanelMessageId?await channel.messages.fetch(settings.ticketPanelMessageId).catch(()=>null):null;
    const updated=Boolean(message);
    if(message)await message.edit(payload);else message=await channel.send(payload);
    store.saveGuild(guild.id,{ticketPanelMessageId:message.id});
    recordActivity(req,updated?'Panneau tickets mis à jour':'Panneau tickets publié',channel.name);
    res.status(updated?200:201).json({messageId:message.id,channelId:channel.id,updated});
  }catch(error){console.error('Publication panneau tickets impossible:',error.code||error.message);res.status(409).json({error:describeDiscordLookupError(error,'la publication du panneau')});}
});

app.get('/api/guild/:guildId/tickets', requireLogin, requireGuild, async (req,res)=>{try{const guild=await req.app.locals.discord.guilds.fetch(req.params.guildId);const channels=await guild.channels.fetch();for(const channel of channels.values()){const memberId=channel?.name?.match(/^ticket-(\d{17,20})$/)?.[1];if(memberId&&!store.getTicket(guild.id,channel.id)){let member=await guild.members.fetch(memberId).catch(()=>null);store.saveTicket({guildId:guild.id,channelId:channel.id,channelName:channel.name,memberId,memberName:member?.user.tag||memberId,memberAvatar:member?.displayAvatarURL({extension:'png',size:64}),reason:'Support',status:'open',createdAt:channel.createdAt.toISOString(),updatedAt:new Date().toISOString(),transcript:[]});}}let tickets=store.listTickets(req.params.guildId);const status=String(req.query.status||'all'),q=String(req.query.q||'').toLocaleLowerCase('fr');if(status!=='all')tickets=tickets.filter(t=>t.status===status);if(q)tickets=tickets.filter(t=>`${t.memberName} ${t.memberId} ${t.reason} ${t.channelName}`.toLocaleLowerCase('fr').includes(q));res.json({tickets:tickets.map(({transcript,...ticket})=>ticket)});}catch{return res.status(409).json({error:'Le bot ne peut pas charger les salons de tickets.'});}});
app.get('/api/guild/:guildId/tickets/:channelId/transcript', requireLogin, requireGuild, (req,res)=>{const ticket=store.getTicket(req.params.guildId,req.params.channelId);if(!ticket)return res.status(404).json({error:'Ticket introuvable.'});res.json({ticket,transcript:ticket.transcript||[]});});
app.post('/api/guild/:guildId/tickets/:channelId/:action', requireLogin, requireGuild, async (req,res)=>{
  const {guildId,channelId,action}=req.params;const ticket=store.getTicket(guildId,channelId);if(!ticket)return res.status(404).json({error:'Ticket introuvable dans le registre.'});if(!['claim','close','reopen','archive','delete','reply'].includes(action))return res.status(400).json({error:'Action de ticket inconnue.'});if(['close','archive'].includes(action)&&!['open','claimed'].includes(ticket.status))return res.status(409).json({error:'Ce ticket est déjà fermé.'});if(action==='reopen'&&!['closed','archived'].includes(ticket.status))return res.status(409).json({error:'Seul un ticket fermé ou archivé peut être rouvert.'});
  try{const client=req.app.locals.discord,guild=await client.guilds.fetch(guildId),channel=await guild.channels.fetch(channelId).catch(()=>null);if(!channel&&action!=='delete')return res.status(404).json({error:'Le salon Discord est introuvable.'});let patch={updatedAt:new Date().toISOString()};
    if(action==='claim'){patch={...patch,status:'claimed',claimedBy:req.session.user.id,claimedByName:req.session.user.username};await channel.send({content:`Ce ticket est pris en charge par **${req.session.user.username}**.`,allowedMentions:{parse:[]}});}
    if(action==='reply'){const body=String(req.body?.body||'').trim();if(!body||body.length>2000)return res.status(400).json({error:'La réponse doit faire entre 1 et 2 000 caractères.'});await channel.send({content:`**${req.session.user.username} · équipe**\n${body}`,allowedMentions:{parse:[]}});}
    if(['close','archive'].includes(action)){if(action==='archive'||settingsArchive(store.getGuild(guildId))){const status=action==='archive'?'archived':'closed';let saved=store.updateTicket(guildId,channelId,{...patch,status,closedAt:new Date().toISOString()});saved=await saveTicketTranscript(guild,saved,store.getGuild(guildId).ticketTranscriptEnabled!==false)||saved;await channel.permissionOverwrites.edit(ticket.memberId,{ViewChannel:false,SendMessages:false}).catch(()=>{});const channelName=`ferme-${channel.name}`.slice(0,100);await channel.setName(channelName).catch(()=>{});patch={...patch,status,closedAt:saved.closedAt,channelName,transcript:saved.transcript,transcriptSavedAt:saved.transcriptSavedAt};}else{let saved=store.updateTicket(guildId,channelId,{...patch,status:'closed',closedAt:new Date().toISOString()});saved=await saveTicketTranscript(guild,saved,store.getGuild(guildId).ticketTranscriptEnabled!==false)||saved;await channel.delete('Ticket fermé depuis Ang3l Manager');patch={...patch,status:'closed',closedAt:saved.closedAt,deletedAt:new Date().toISOString(),transcript:saved.transcript,transcriptSavedAt:saved.transcriptSavedAt};}}
    if(action==='reopen'){await channel.permissionOverwrites.edit(ticket.memberId,{ViewChannel:true,SendMessages:true,ReadMessageHistory:true});const channelName=ticket.channelName.replace(/^ferme-/,'');await channel.setName(channelName).catch(()=>{});patch={...patch,status:'open',channelName,closedAt:null,updatedAt:new Date().toISOString()};await channel.send({content:`Ticket rouvert par **${req.session.user.username}**.`,allowedMentions:{parse:[]}});}
    if(action==='delete'){let saved=ticket;if(channel&&store.getGuild(guildId).ticketTranscriptEnabled!==false)saved=await saveTicketTranscript(guild,ticket,true)||ticket;if(channel)await channel.delete('Ticket supprimé depuis Ang3l Manager');patch={...patch,status:'deleted',deletedAt:new Date().toISOString(),transcript:saved.transcript,transcriptSavedAt:saved.transcriptSavedAt};}
    const updated=store.updateTicket(guildId,channelId,patch);recordActivity(req,`Ticket ${action}`,`${ticket.memberName} · ${ticket.reason}`);res.json({ticket:updated});
  }catch{return res.status(409).json({error:'Action impossible. Vérifie les permissions du bot et la hiérarchie des rôles.'});}
});

function settingsArchive(settings){return settings.ticketArchiveEnabled!==false;}

app.get('/api/guild/:guildId/community',requireLogin,requireGuild,async(req,res)=>{const config=store.getGuild(req.params.guildId);res.json({config:{xpEnabled:Boolean(config.xpEnabled),xpRewards:config.xpRewards||[],welcomeChannelId:config.welcomeChannelId||'',leaveChannelId:config.leaveChannelId||'',welcomeMessage:config.welcomeMessage||'Bienvenue {user} sur {server} !',memberCountChannelId:config.memberCountChannelId||'',voiceCountChannelId:config.voiceCountChannelId||'',joinToCreateChannelId:config.joinToCreateChannelId||'',tempVoiceCategoryId:config.tempVoiceCategoryId||'',botStatus:config.botStatus||'',ticketSnippets:config.ticketSnippets||[],keywordReplies:config.keywordReplies||[],keywordChannelIds:config.keywordChannelIds||[],autoRoleIds:config.autoRoleIds||[],customCommands:config.customCommands||[],socialCommandsEnabled:config.socialCommandsEnabled!==false,socialChannelId:config.socialChannelId||'',socialRoleIds:config.socialRoleIds||[]},leaderboard:store.leaderboard(req.params.guildId),warnings:store.listWarnings(req.params.guildId).slice(0,50)});});
app.put('/api/guild/:guildId/community',requireLogin,requireGuild,async(req,res)=>{const body=req.body||{},guild=await req.app.locals.discord.guilds.fetch(req.params.guildId).catch(()=>null);if(!guild)return res.status(404).json({error:'Le bot ne trouve pas le serveur actif.'});const patch={xpEnabled:Boolean(body.xpEnabled),welcomeChannelId:String(body.welcomeChannelId||''),leaveChannelId:String(body.leaveChannelId||''),welcomeMessage:String(body.welcomeMessage||'').slice(0,1000),welcomeColor:/^#[0-9a-fA-F]{6}$/.test(String(body.welcomeColor||''))?String(body.welcomeColor):'#806bff',memberCountChannelId:String(body.memberCountChannelId||''),voiceCountChannelId:String(body.voiceCountChannelId||''),joinToCreateChannelId:String(body.joinToCreateChannelId||''),tempVoiceCategoryId:String(body.tempVoiceCategoryId||''),botStatus:String(body.botStatus||'').trim().slice(0,128),autoRoleIds:Array.isArray(body.autoRoleIds)?body.autoRoleIds.slice(0,10).map(String):[],customCommands:Array.isArray(body.customCommands)?body.customCommands.slice(0,30).map(x=>({trigger:String(x.trigger||'').replace(/^!/, '').toLowerCase().slice(0,32),response:String(x.response||'').slice(0,1800)})).filter(x=>/^[a-z0-9_-]+$/.test(x.trigger)&&x.response):[],socialCommandsEnabled:Boolean(body.socialCommandsEnabled),socialChannelId:String(body.socialChannelId||''),socialRoleIds:Array.isArray(body.socialRoleIds)?body.socialRoleIds.slice(0,20).map(String):[],ticketSnippets:Array.isArray(body.ticketSnippets)?body.ticketSnippets.slice(0,20).map(x=>({label:String(x.label||'').slice(0,50),body:String(x.body||'').slice(0,1000)})).filter(x=>x.label&&x.body):[],keywordReplies:Array.isArray(body.keywordReplies)?body.keywordReplies.slice(0,30).map(x=>({keyword:String(x.keyword||'').trim().toLocaleLowerCase('fr').slice(0,60),response:String(x.response||'').trim().slice(0,500)})).filter(x=>x.keyword&&x.response):[],keywordChannelIds:Array.isArray(body.keywordChannelIds)?body.keywordChannelIds.slice(0,30).map(String):[]};
  const safeAutoRolePermissions=['ViewChannel','SendMessages','EmbedLinks','ReadMessageHistory','AttachFiles','AddReactions','Connect','Speak','UseApplicationCommands'];
  for(const id of patch.autoRoleIds){const role=await guild.roles.fetch(id).catch(()=>null);if(!role||role.managed||!role.editable||role.permissions.toArray().some(permission=>!safeAutoRolePermissions.includes(permission)))return res.status(400).json({error:'Un rôle automatique est invalide ou dispose de permissions de gestion.'});}
  for(const key of ['welcomeChannelId','leaveChannelId'])if(patch[key]){const c=await guild.channels.fetch(patch[key]).catch(()=>null);if(!c||c.guildId!==guild.id||![ChannelType.GuildText,ChannelType.GuildAnnouncement].includes(c.type))return res.status(400).json({error:`Le salon configuré pour ${key==='welcomeChannelId'?'les arrivées':'les départs'} est introuvable ou n’est pas un salon texte.`});}
  for(const key of ['memberCountChannelId','voiceCountChannelId','joinToCreateChannelId'])if(patch[key]){const c=await guild.channels.fetch(patch[key]).catch(()=>null);if(!c||c.guildId!==guild.id||c.type!==ChannelType.GuildVoice)return res.status(400).json({error:`Le salon ${key} doit être un salon vocal de ce serveur.`});}
  if(patch.socialChannelId){const sc=await guild.channels.fetch(patch.socialChannelId).catch(()=>null);if(!sc||sc.guildId!==guild.id||![ChannelType.GuildText,ChannelType.GuildAnnouncement].includes(sc.type))return res.status(400).json({error:'Le salon des commandes sociales est invalide.'});}for(const id of patch.socialRoleIds){const role=await guild.roles.fetch(id).catch(()=>null);if(!role||role.managed)return res.status(400).json({error:'Un rôle autorisé pour les commandes sociales est invalide.'});}
  if(patch.tempVoiceCategoryId){const c=await guild.channels.fetch(patch.tempVoiceCategoryId).catch(()=>null);if(c?.type!==ChannelType.GuildCategory)return res.status(400).json({error:'La catégorie des vocaux temporaires est invalide.'});}
  const rewards=Array.isArray(body.xpRewards)?body.xpRewards.slice(0,20):[];for(const reward of rewards){const level=Number(reward.level),roleId=String(reward.roleId||'');if(!Number.isInteger(level)||level<1||level>1000)return res.status(400).json({error:'Chaque récompense XP doit indiquer un niveau valide.'});const role=await guild.roles.fetch(roleId).catch(()=>null);if(!role||role.managed||!role.editable)return res.status(400).json({error:`Le rôle de récompense ${roleId} est introuvable ou inaccessible au bot.`});const safe=['ViewChannel','SendMessages','EmbedLinks','ReadMessageHistory','Connect','Speak','UseApplicationCommands','AddReactions'];if(role.permissions.toArray().some(permission=>!safe.includes(permission)))return res.status(400).json({error:`Le rôle « ${role.name} » a des permissions sensibles et ne peut pas être une récompense XP.`});}patch.xpRewards=rewards.map(x=>({level:Number(x.level),roleId:String(x.roleId)}));
  store.saveGuild(guild.id,patch);req.app.locals.discord.user?.setPresence({activities:patch.botStatus?[{name:patch.botStatus,type:ActivityType.Playing}]:[],status:'online'});recordActivity(req,'Options communauté modifiées','XP, accueil, salons vocaux et snippets');res.json({config:patch});});
app.get('/api/guild/:guildId/leaderboard',requireLogin,requireGuild,(req,res)=>res.json({leaderboard:store.leaderboard(req.params.guildId)}));
app.get('/api/guild/:guildId/warnings',requireLogin,requireGuild,(req,res)=>res.json({warnings:store.listWarnings(req.params.guildId)}));
app.post('/api/guild/:guildId/warnings',requireLogin,requireGuild,async(req,res)=>{const memberId=String(req.body?.memberId||'').trim(),reason=String(req.body?.reason||'').trim();if(!isSnowflake(memberId)||!reason||reason.length>500)return res.status(400).json({error:'Indique un membre valide et un motif (500 caractères maximum).'});const guild=await req.app.locals.discord.guilds.fetch(req.params.guildId).catch(()=>null),member=guild&&await guild.members.fetch(memberId).catch(()=>null);if(!member)return res.status(404).json({error:'Ce membre est introuvable dans le serveur actif.'});const warning={id:crypto.randomUUID().slice(0,8),guildId:req.params.guildId,memberId,memberName:member.user.tag,reason,moderatorId:req.session.user.id,moderatorName:req.session.user.username,createdAt:new Date().toISOString()};store.addWarning(warning);recordActivity(req,'Avertissement ajouté',`${warning.memberName} · ${reason}`);res.status(201).json({warning});});
app.delete('/api/guild/:guildId/warnings/:warningId',requireLogin,requireGuild,(req,res)=>{const removed=store.removeWarning(req.params.guildId,req.params.warningId);if(!removed)return res.status(404).json({error:'Avertissement introuvable.'});recordActivity(req,'Avertissement retiré',removed.memberName);res.json({warning:removed});});
app.get('/api/guild/:guildId/notes',requireLogin,requireGuild,(req,res)=>res.json({notes:store.listNotes(req.params.guildId,req.query.memberId?String(req.query.memberId):undefined)}));
app.post('/api/guild/:guildId/notes',requireLogin,requireGuild,async(req,res)=>{const memberId=String(req.body?.memberId||''),body=String(req.body?.body||'').trim();if(!isSnowflake(memberId)||!body||body.length>1000)return res.status(400).json({error:'Note invalide : membre et texte (1 000 caractères maximum) requis.'});const guild=await req.app.locals.discord.guilds.fetch(req.params.guildId).catch(()=>null),member=guild&&await guild.members.fetch(memberId).catch(()=>null);if(!member)return res.status(404).json({error:'Ce membre est introuvable dans le serveur actif.'});const note={id:crypto.randomUUID(),guildId:req.params.guildId,memberId,memberName:member.user.tag,authorId:req.session.user.id,authorName:req.session.user.username,body,createdAt:new Date().toISOString()};store.addNote(note);recordActivity(req,'Note staff ajoutée',`Membre ${memberId}`);res.status(201).json({note});});
app.get('/api/guild/:guildId/export',requireLogin,requireGuild,requireGuildPermission(0x20n),(req,res)=>{const guildId=req.params.guildId,data=store.getGuild(guildId),all=store.all();const exportData={guildId,exportedAt:new Date().toISOString(),config:data,leaderboard:store.leaderboard(guildId),warnings:store.listWarnings(guildId),cases:all.cases.filter(x=>x.guildId===guildId),tempBans:all.tempBans.filter(x=>x.guildId===guildId),modNotes:all.modNotes.filter(x=>x.guildId===guildId),notes:store.listNotes(guildId),teamNotes:store.listTeamNotes(guildId).map(({guildId: _guildId,...note})=>note),tasks:store.listTasks(guildId).map(({guildId: _guildId,...task})=>task),tickets:store.listTickets(guildId).map(({transcript,...ticket})=>ticket),giveaways:all.giveaways.filter(x=>x.guildId===guildId),polls:all.polls.filter(x=>x.guildId===guildId),reminders:all.reminders.filter(x=>x.guildId===guildId)};recordActivity(req,'Configuration exportée','Export JSON');res.setHeader('Content-Disposition',`attachment; filename="ang3l-${guildId}-config.json"`);res.type('application/json').send(JSON.stringify(exportData,null,2));});
app.post('/api/guild/:guildId/giveaways',requireLogin,requireGuild,async(req,res)=>{const title=String(req.body?.title||'').trim(),channelId=String(req.body?.channelId||''),hours=Number(req.body?.hours||24);if(!title||title.length>150||!isSnowflake(channelId)||!Number.isInteger(hours)||hours<1||hours>168)return res.status(400).json({error:'Titre, salon valide et durée de 1 à 168 heures requis.'});try{const guild=await req.app.locals.discord.guilds.fetch(req.params.guildId),channel=await guild.channels.fetch(channelId);if(!channel?.isTextBased()||channel.guildId!==guild.id)return res.status(400).json({error:'Salon de concours introuvable.'});const item={id:crypto.randomUUID(),guildId:guild.id,title,channelId,status:'open',entrants:[],endsAt:new Date(Date.now()+hours*3600000).toISOString(),createdAt:new Date().toISOString()};store.addGiveaway(item);const embed=new EmbedBuilder().setColor(0x25c5d9).setTitle(`🎁 ${title}`).setDescription(`Clique ci-dessous pour participer.\nFin : <t:${Math.floor(Date.parse(item.endsAt)/1000)}:R>\nParticipants : **0**`).setFooter({text:'ANG3L · Concours communautaire'}).setTimestamp();const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`giveaway:enter:${item.id}`).setLabel('Participer').setStyle(ButtonStyle.Success));const message=await channel.send({embeds:[embed],components:[row]});store.updateGiveaway(item.id,{messageId:message.id});recordActivity(req,'Concours lancé',title);res.status(201).json({giveaway:item});}catch(error){return res.status(409).json({error:`Impossible de lancer le concours : ${String(error.message||'erreur Discord').slice(0,160)}`});}});
app.post('/api/guild/:guildId/reminders',requireLogin,requireGuild,async(req,res)=>{const channelId=String(req.body?.channelId||''),message=String(req.body?.message||'').trim(),time=Date.parse(req.body?.publishAt);if(!isSnowflake(channelId)||!message||message.length>1800||!Number.isFinite(time)||time<Date.now()+60_000||time>Date.now()+30*86400_000)return res.status(400).json({error:'Salon, texte et date valide entre 1 minute et 30 jours requis.'});const guild=await req.app.locals.discord.guilds.fetch(req.params.guildId);const channel=await guild.channels.fetch(channelId).catch(()=>null);if(!channel?.isTextBased()||channel.guildId!==guild.id)return res.status(400).json({error:'Salon de rappel introuvable.'});const reminder=store.addReminder({id:crypto.randomUUID(),guildId:guild.id,channelId,message,publishAt:new Date(time).toISOString(),createdBy:req.session.user.id,status:'scheduled'});recordActivity(req,'Rappel programmé',new Date(time).toLocaleString('fr-FR'));res.status(201).json({reminder});});

app.get('/api/partners', requireLogin, (req, res) => {
  const guildIds = new Set((req.session.guilds || []).map((g) => g.id));
  const partners = store.listPartners().map((p) => ({ ...p, isMine: guildIds.has(p.guildId) }));
  res.json({ partners });
});

function inviteCodeFrom(value) {
  const raw = String(value || '').trim();
  const match = raw.match(/^(?:https?:\/\/)?(?:www\.)?(?:discord\.gg\/|discord(?:app)?\.com\/invite\/)([A-Za-z0-9-]+)\/?(?:\?.*)?$/i);
  return match?.[1] || null;
}
app.get('/api/guild/:guildId/partner-leads', requireLogin, requireGuild, (req, res) => res.json({ leads: store.listPartnerLeads(req.params.guildId) }));
app.post('/api/guild/:guildId/partner-leads', requireLogin, requireGuild, (req, res) => {
  const invite = String(req.body?.invite || '').trim(), name = String(req.body?.name || '').trim().slice(0, 100);
  const memberCount = Number(req.body?.memberCount);
  const status = req.body?.status || 'contact';
  if (!inviteCodeFrom(invite) || !name || !Number.isInteger(memberCount) || memberCount < 0 || !['contact','ticket_open','pending','rejected'].includes(status)) return res.status(400).json({ error: 'Invitation, nom, estimation de membres ou statut invalide.' });
  const settings=store.getGuild(req.params.guildId);
  const lead = { id: crypto.randomUUID(), guildId: req.params.guildId, invite: invite.startsWith('http') ? invite : `https://${invite}`, name, memberCount, status, notes: String(req.body?.notes || '').slice(0, 2000), adText: `🤝 **Partenariat — ${req.authorizedGuild.name}**\n${settings.partnerConditions || 'Nous proposons un échange de visibilité entre nos communautés.'}\n${settings.partnerInvite || ''}`.trim().slice(0, 1800), requestMessage: `Bonjour à l’équipe de **${name}** !\n\nJe vous contacte au nom de **${req.authorizedGuild.name}** pour vous proposer un partenariat et échanger sur nos conditions.\n\nNotre invitation : ${settings.partnerInvite || 'à ajouter'}\n${settings.partnerConditions || ''}`.slice(0, 1800), createdAt: new Date().toISOString(), createdBy: req.session.user.id };
  store.addPartnerLead(lead); recordActivity(req, 'Prospect ajouté', name); res.status(201).json({ lead });
});
app.patch('/api/guild/:guildId/partner-leads/:leadId', requireLogin, requireGuild, async (req, res) => {
  const lead = store.listPartnerLeads(req.params.guildId).find(item => item.id === req.params.leadId);
  if (!lead) return res.status(404).json({ error: 'Prospect introuvable.' });
  const patch = {};
  if (Object.hasOwn(req.body || {}, 'notes')) patch.notes = String(req.body.notes || '').slice(0, 2000);
  if (Object.hasOwn(req.body || {}, 'name')) patch.name = String(req.body.name || '').trim().slice(0, 100);
  if (Object.hasOwn(req.body || {}, 'memberCount')) { const n=Number(req.body.memberCount); if(!Number.isInteger(n)||n<0)return res.status(400).json({error:'Estimation de membres invalide.'}); patch.memberCount=n; }
  if (Object.hasOwn(req.body || {}, 'status')) {
    const status = req.body.status;
    if (!['contact','ticket_open','pending','validated','rejected'].includes(status)) return res.status(400).json({ error: 'Statut invalide.' });
    if (lead.status === 'conditions_not_met' && status !== 'rejected') return res.status(409).json({ error: 'Ce prospect ne remplit pas les conditions vérifiées.' });
    if (lead.status === 'validated' && status !== 'validated') return res.status(409).json({ error: 'Un partenariat publié ne peut plus revenir à un statut antérieur.' });
    if (status === 'validated' && lead.status !== 'validated') {
      const settings = store.getGuild(req.params.guildId);
      if (!settings.partnerChannelId) return res.status(409).json({ error: 'Configure le salon des annonces partenaires.' });
      try {
        const guild = await req.app.locals.discord.guilds.fetch(req.params.guildId), channel = await guild.channels.fetch(settings.partnerChannelId);
        if (!channel?.isTextBased()) return res.status(409).json({ error: 'Salon partenaire inaccessible.' });
        const text = lead.adText || `Partenariat avec **${lead.name}**\n${lead.invite}`;
        const embed = new EmbedBuilder().setColor(0x7c5cff).setTitle(`Partenaire : ${lead.name}`).setDescription(text).addFields({ name: 'Rejoindre', value: `[${lead.name}](${lead.invite})` }).setTimestamp();
        if (lead.icon) embed.setThumbnail(lead.icon);
        await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
        store.addPartnership({ id: crypto.randomUUID(), guildIds: [guild.id, lead.serverId || guild.id], guildNames: [guild.name, lead.name], status: 'active', createdAt: new Date().toISOString(), publishAt: new Date().toISOString(), publishedAt: new Date().toISOString(), publishedGuildIds: [guild.id], publicationStatus: 'published', prospectId: lead.id });
        recordActivity(req, 'Partenariat publié', lead.name);
      } catch (error) { return res.status(409).json({ error: `Publication impossible : ${String(error.message || '').slice(0, 150)}` }); }
    }
    patch.status = status;
  }
  patch.updatedAt = new Date().toISOString(); res.json({ lead: store.updatePartnerLead(lead.id, patch) });
});
app.delete('/api/guild/:guildId/partner-leads/:leadId', requireLogin, requireGuild, (req, res) => {
  const lead = store.listPartnerLeads(req.params.guildId).find(item => item.id === req.params.leadId);
  if (!lead) return res.status(404).json({ error: 'Prospect introuvable.' });
  store.deletePartnerLead(lead.id); recordActivity(req, 'Prospect supprimé', lead.name); res.status(204).end();
});
app.post('/api/guild/:guildId/partner-leads/check', requireLogin, requireGuild, async (req, res) => {
  const code = inviteCodeFrom(req.body?.invite);
  const minimumMembers = Number(req.body?.minimumMembers);
  if (!code || !Number.isInteger(minimumMembers) || minimumMembers < 0) return res.status(400).json({ error: 'Lien Discord ou minimum de membres invalide.' });
  try {
    const response = await fetch(`https://discord.com/api/v10/invites/${encodeURIComponent(code)}?with_counts=true`, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return res.status(response.status === 404 ? 404 : 502).json({ error: response.status === 404 ? 'Invitation invalide ou expirée.' : `Discord a répondu ${response.status}.` });
    const invite = await response.json();
    const server = invite.guild;
    if (!server?.id) return res.status(422).json({ error: 'Cette invitation ne donne pas accès aux informations du serveur.' });
    const memberCount = Number(invite.approximate_member_count);
    const met = Number.isFinite(memberCount) && memberCount >= minimumMembers;
    const settings = store.getGuild(req.params.guildId);
    const guild = req.authorizedGuild;
    const requestMessage = `Bonjour à l’équipe de **${server.name}** !\n\nJe vous contacte au nom de **${guild.name}** pour vous proposer un partenariat. Votre communauté nous semble pertinente et nous serions ravis d’échanger sur les modalités.\n\nNotre invitation : ${settings.partnerInvite || 'À renseigner dans Configuration'}\nNos conditions : ${settings.partnerConditions || 'Échange de visibilité réciproque.'}`;
    const adText = `🤝 **Partenariat — ${guild.name}**\n${settings.partnerConditions || 'Nous cherchons des communautés actives pour un échange de visibilité.'}\n${settings.partnerInvite || ''}`.trim();
    const lead = { id: crypto.randomUUID(), guildId: req.params.guildId, invite: `https://discord.gg/${code}`, serverId: server.id, name: server.name, icon: server.icon ? `https://cdn.discordapp.com/icons/${server.id}/${server.icon}.png?size=128` : null, memberCount: Number.isFinite(memberCount) ? memberCount : null, minimumMembers, status: met ? 'draft' : 'conditions_not_met', reason: met ? null : `Le serveur compte ${Number.isFinite(memberCount) ? memberCount : 'un nombre inconnu'} membres estimés ; minimum requis : ${minimumMembers}.`, requestMessage, adText, createdAt: new Date().toISOString(), createdBy: req.session.user.id };
    if (met) {
      try { await req.app.locals.discord.users.send(req.session.user.id, `Brouillon de partenariat avec **${server.name}**\n\n**Message de demande**\n${requestMessage}\n\n**Publicité à publier**\n${adText}`); lead.dmSent = true; }
      catch { lead.dmSent = false; }
    }
    store.addPartnerLead(lead);
    recordActivity(req, 'Serveur partenaire vérifié', `${server.name} · ${lead.status}`);
    res.status(201).json({ lead, countType: 'approximate' });
  } catch (error) { res.status(502).json({ error: `Vérification Discord impossible : ${String(error.message || 'erreur réseau').slice(0, 120)}` }); }
});
app.post('/api/guild/:guildId/partner-register', requireLogin, requireGuild, async (req, res) => {
  if (!req.app.locals.discord.guilds.cache.has(req.params.guildId)) return res.status(409).json({ error: 'Ajoute le bot à ce serveur avant de l’inscrire.' });
  const settings = store.saveGuild(req.params.guildId, { partnershipDirectory: Boolean(req.body.enabled) });
  if (settings.partnershipDirectory) store.registerPartner({ guildId: req.params.guildId, name: req.authorizedGuild.name, icon: req.authorizedGuild.icon, invite: settings.partnerInvite || '', conditions: settings.partnerConditions || '', minimumMembers: Number(settings.minimumMembers || 0), status: 'active', createdAt: new Date().toISOString() });
  else store.registerPartner({ guildId: req.params.guildId, name: req.authorizedGuild.name, status: 'inactive' });
  res.json({ settings });
});

app.post('/api/guild/:guildId/partner-requests', requireLogin, requireGuild, (req, res) => {
  const { targetGuildId, proposal, conditions } = req.body || {};
  const target = store.listPartners().find((p) => p.guildId === targetGuildId);
  if (!target) return res.status(404).json({ error: 'Ce serveur ne figure pas dans le répertoire volontaire.' });
  if (targetGuildId === req.params.guildId) return res.status(400).json({ error: 'Tu ne peux pas proposer un partenariat à ton propre serveur.' });
  const memberCount = Number(req.body?.memberCount);
  if (!Number.isInteger(memberCount) || memberCount < Number(target.minimumMembers || 0)) return res.status(400).json({ error: `Le serveur doit déclarer au moins ${Number(target.minimumMembers || 0)} membres pour proposer ce partenariat.` });
  if (String(proposal || '').trim().length < 10 || String(proposal).length > 2000) return res.status(400).json({ error: 'La présentation doit faire entre 10 et 2 000 caractères.' });
  const pending = store.listRequests(targetGuildId).some((r) => r.sourceGuildId === req.params.guildId && r.status === 'pending');
  if (pending) return res.status(409).json({ error: 'Une demande est déjà en attente pour ce serveur.' });
  const request = { id: crypto.randomUUID(), sourceGuildId: req.params.guildId, sourceName: req.authorizedGuild.name, sourceIcon: req.authorizedGuild.icon, targetGuildId, targetName: target.name, targetConditions: target.conditions || '', memberCount, proposal: String(proposal).trim(), proposedConditions: String(conditions || '').slice(0, 2000), status: 'pending', createdAt: new Date().toISOString() };
  store.addRequest(request);
  res.status(201).json({ request });
});

app.get('/api/guild/:guildId/partner-requests', requireLogin, requireGuild, (req, res) => res.json({ requests: store.listRequests(req.params.guildId) }));

app.post('/api/guild/:guildId/partner-requests/:requestId/decision', requireLogin, requireGuild, (req, res) => {
  const request = store.listRequests(req.params.guildId).find((r) => r.id === req.params.requestId && r.targetGuildId === req.params.guildId);
  if (!request || request.status !== 'pending') return res.status(404).json({ error: 'Demande introuvable ou déjà traitée.' });
  const decision = req.body?.decision;
  if (!['accepted', 'rejected'].includes(decision)) return res.status(400).json({ error: 'Choisis acceptée ou refusée.' });
  if (decision === 'accepted' && store.listPartnerships(req.params.guildId).some((p) => p.status === 'active' && p.guildIds.includes(request.sourceGuildId))) return res.status(409).json({ error: 'Un partenariat actif existe déjà avec ce serveur.' });
  let expiresAt = null;
  if (decision === 'accepted') {
    expiresAt = req.body?.expiresAt || null;
    if (expiresAt && (!Number.isFinite(Date.parse(expiresAt)) || Date.parse(expiresAt) <= Date.now())) return res.status(400).json({ error: 'La date d’expiration doit être dans le futur.' });
  }
  const updated = store.updateRequest(request.id, { status: decision, decidedBy: req.session.user.id, decidedAt: new Date().toISOString() });
  if (decision === 'accepted') {
    const now = Date.now();
    const availableTimes = [request.sourceGuildId, request.targetGuildId].map((guildId) => {
      const delayHours = Number(store.getGuild(guildId).partnerDelayHours ?? 24);
      const previous = store.listPartnerships(guildId).map((p) => Date.parse(p.publishedAt || p.publishAt) || 0).filter(Boolean);
      const last = previous.length ? Math.max(...previous) : 0;
      return Math.max(now, last ? last + delayHours * 3600_000 : now);
    });
    const publishAt = new Date(Math.max(...availableTimes)).toISOString();
    store.addPartnership({ id: crypto.randomUUID(), guildIds: [request.sourceGuildId, request.targetGuildId], guildNames: [request.sourceName, request.targetName], status: 'active', createdAt: new Date().toISOString(), expiresAt, publishAt, requestId: request.id });
  }
  recordActivity(req, decision === 'accepted' ? 'Partenariat accepté' : 'Demande refusée', request.sourceName);
  res.json({ request: updated });
});

app.get('/api/guild/:guildId/partnerships', requireLogin, requireGuild, (req, res) => {
  store.expirePartnerships(Date.now());
  res.json({ partnerships: store.listPartnerships(req.params.guildId) });
});
app.post('/api/guild/:guildId/partnerships/:partnershipId/renew', requireLogin, requireGuild, (req, res) => {
  const partnership = store.getPartnership(req.params.partnershipId);
  if (!partnership || !partnership.guildIds.includes(req.params.guildId)) return res.status(404).json({ error: 'Partenariat introuvable.' });
  const expiresAt = Date.parse(req.body?.expiresAt);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return res.status(400).json({ error: 'Choisis une date future.' });
  const updated = store.updatePartnership(partnership.id, { status: 'active', expiresAt: new Date(expiresAt).toISOString(), renewedAt: new Date().toISOString() });
  recordActivity(req, 'Partenariat renouvelé', partnership.guildNames?.find((name, index) => partnership.guildIds[index] !== req.params.guildId) || 'Partenaire');
  res.json({ partnership: updated });
});
app.get('/api/guild/:guildId/partner-messages/:partnershipId', requireLogin, requireGuild, (req, res) => {
  const partnership = store.getPartnership(req.params.partnershipId);
  if (!partnership || !partnership.guildIds.includes(req.params.guildId)) return res.status(404).json({ error: 'Partenariat introuvable.' });
  res.json({ messages: store.listMessages(req.params.partnershipId) });
});

app.post('/api/guild/:guildId/partner-messages/:partnershipId', requireLogin, requireGuild, (req, res) => {
  const body = String(req.body?.body || '').trim();
  if (!body || body.length > 2000) return res.status(400).json({ error: 'Le message doit faire entre 1 et 2 000 caractères.' });
  const partnership = store.getPartnership(req.params.partnershipId);
  if (!partnership || !partnership.guildIds.includes(req.params.guildId) || partnership.status !== 'active') return res.status(404).json({ error: 'Conversation introuvable ou partenariat expiré.' });
  const message = { id: crypto.randomUUID(), partnershipId: req.params.partnershipId, guildId: req.params.guildId, authorId: req.session.user.id, authorName: req.session.user.username, body, createdAt: new Date().toISOString() };
  store.addMessage(message);
  res.status(201).json({ message });
});

app.get('/api/guild/:guildId/stats', requireLogin, requireGuild, async (req, res) => {
  try {
    const guild = await req.app.locals.discord.guilds.fetch(req.params.guildId);
    const [channels, roles] = await Promise.all([guild.channels.fetch(), guild.roles.fetch()]);
    const requests = store.listRequests(req.params.guildId);
    store.expirePartnerships(Date.now());
    const partnerships = store.listPartnerships(req.params.guildId);
    const presencesAvailable = req.app.locals.discord.options.intents.has(GatewayIntentBits.GuildPresences);
    const onlineMembers = presencesAvailable ? [...guild.presences.cache.values()].filter((presence) => presence.status !== 'offline').length : null;
    const ticketChannels = [...channels.values()].filter((channel) => channel?.name?.startsWith('ticket-')).length;
    const tickets = store.listTickets(req.params.guildId);
    const settings = store.getGuild(req.params.guildId);
    const catalog = getCommandCatalog(settings.prefix || '!');
    const activeCommands = catalog.filter((item) => ['prefix', 'slash'].includes(item.type) || (item.type === 'social' && settings.socialCommandsEnabled !== false)).length + (settings.customCommands || []).length;
    const scheduledAnnouncements = store.listAnnouncements(req.params.guildId).filter((item) => item.status === 'scheduled');
    res.json({ botOnline: req.app.locals.discord.isReady(), activeCommands, scheduledAnnouncements: scheduledAnnouncements.length, nextAnnouncements: scheduledAnnouncements.slice(0, 3).map(({ id, title, message, channelId, publishAt }) => ({ id, title, message, channelId, publishAt })), members: guild.memberCount, onlineMembers, presencesAvailable, botGuilds: req.app.locals.discord.guilds.cache.size, channels: channels.size, roles: Math.max(0, roles.size - 1), openTickets: ticketChannels, closedTickets: tickets.filter(t => ['closed','archived'].includes(t.status)).length, botPing: req.app.locals.discord.ws.ping, uptimeSeconds: Math.floor(process.uptime()), pendingPartnerships: requests.filter((r) => r.targetGuildId === req.params.guildId && r.status === 'pending').length, activePartnerships: partnerships.filter((p) => p.status === 'active').length, recentActivity: store.listActivities(req.params.guildId, 8) });
  } catch { res.status(409).json({ error: 'Le bot doit être présent et avoir accès aux membres pour afficher les statistiques.' }); }
});

app.get('/api/guild/:guildId/announcements', requireLogin, requireGuild, (req, res) => res.json({ announcements: store.listAnnouncements(req.params.guildId) }));
app.post('/api/guild/:guildId/announcements', requireLogin, requireGuild, async (req, res) => {
  const { channelId, message, publishAt } = req.body || {};
  const title = String(req.body?.title || '').trim();
  const repeatHours = Number(req.body?.repeatHours || 0);
  const time = Date.parse(publishAt);
  if (!channelId || (!String(message || '').trim() && !title) || title.length > 256 || String(message || '').length > 2000 || !Number.isFinite(time) || time < Date.now() + 60_000 || time > Date.now() + 30 * 86400_000 || ![0,24,168,720].includes(repeatHours)) return res.status(400).json({ error: 'Choisis un salon, un texte, une date valide et une fréquence autorisée.' });
  try {
    const guild = await req.app.locals.discord.guilds.fetch(req.params.guildId);
    const channel = await guild.channels.fetch(channelId);
    if (!channel?.isTextBased()) return res.status(400).json({ error: 'Choisis un salon texte de ce serveur.' });
  } catch { return res.status(400).json({ error: 'Le salon choisi est inaccessible au bot.' }); }
  const announcement = store.addAnnouncement({ id: crypto.randomUUID(), guildId: req.params.guildId, channelId, title, message: String(message || '').trim(), repeatHours, publishAt: new Date(time).toISOString(), createdBy: req.session.user.id, status: 'scheduled', createdAt: new Date().toISOString() });
  recordActivity(req, 'Annonce programmée', `Publication le ${new Date(time).toLocaleString('fr-FR')}`);
  res.status(201).json({ announcement });
});
app.patch('/api/guild/:guildId/announcements/:announcementId', requireLogin, requireGuild, async (req, res) => {
  const existing = store.listAnnouncements(req.params.guildId).find((item) => item.id === req.params.announcementId);
  if (!existing) return res.status(404).json({ error: 'Annonce introuvable.' });
  if (!['scheduled', 'paused', 'missed', 'failed'].includes(existing.status)) return res.status(409).json({ error: 'Cette annonce ne peut plus être modifiée.' });

  const status = req.body?.status || existing.status;
  if (!['scheduled', 'paused'].includes(status)) return res.status(400).json({ error: 'Choisis une annonce programmée ou en pause.' });
  const title = Object.hasOwn(req.body || {}, 'title') ? String(req.body.title || '').trim() : String(existing.title || '');
  const message = Object.hasOwn(req.body || {}, 'message') ? String(req.body.message || '').trim() : String(existing.message || '');
  const channelId = String(req.body?.channelId || existing.channelId || '');
  const repeatHours = Object.hasOwn(req.body || {}, 'repeatHours') ? Number(req.body.repeatHours) : Number(existing.repeatHours || 0);
  const publishAt = req.body?.publishAt || existing.publishAt;
  const time = Date.parse(publishAt);
  if ((!message && !title) || title.length > 256 || message.length > 2000 || ![0, 24, 168, 720].includes(repeatHours)) return res.status(400).json({ error: 'Vérifie le titre, le message et la fréquence.' });
  if (status === 'scheduled' && (!Number.isFinite(time) || time < Date.now() + 60_000 || time > Date.now() + 30 * 86400_000)) return res.status(400).json({ error: 'Choisis une date entre une minute et 30 jours dans le futur.' });

  try {
    const guild = await req.app.locals.discord.guilds.fetch(req.params.guildId);
    const channel = await guild.channels.fetch(channelId);
    if (!channel?.isTextBased() || channel.guildId !== guild.id) return res.status(400).json({ error: 'Choisis un salon texte de ce serveur.' });
  } catch { return res.status(400).json({ error: 'Le salon choisi est inaccessible au bot.' }); }

  const patch = { title, message, channelId, repeatHours, status, error: null };
  if (status === 'scheduled') Object.assign(patch, { publishAt: new Date(time).toISOString(), missedAt: null, failedAt: null });
  const announcement = store.updateAnnouncement(existing.id, patch);
  recordActivity(req, status === 'paused' ? 'Annonce mise en pause' : 'Annonce replanifiée', title || message.slice(0, 80));
  res.json({ announcement });
});
app.delete('/api/guild/:guildId/announcements/:announcementId', requireLogin, requireGuild, (req, res) => {
  const existing = store.listAnnouncements(req.params.guildId).find((item) => item.id === req.params.announcementId);
  if (!existing) return res.status(404).json({ error: 'Annonce introuvable.' });
  if (['published', 'cancelled', 'sending'].includes(existing.status)) return res.status(409).json({ error: existing.status === 'sending' ? 'L’annonce est en cours d’envoi et ne peut pas être annulée maintenant.' : 'Cette annonce est déjà terminée.' });
  const announcement = store.updateAnnouncement(existing.id, { status: 'cancelled', cancelledAt: new Date().toISOString() });
  recordActivity(req, 'Annonce annulée', existing.title || existing.message.slice(0, 80));
  res.json({ announcement });
});

app.post('/api/guild/:guildId/embeds', requireLogin, requireGuild, async (req, res) => {
  const { channelId } = req.body || {};
  const title = String(req.body?.title || '').trim();
  const description = String(req.body?.description || '').trim();
  const color = String(req.body?.color || '#8B5CF6');
  const footer = String(req.body?.footer || '').trim();
  if (!channelId || title.length > 256 || description.length > 4000 || footer.length > 2048 || !/^#[0-9a-fA-F]{6}$/.test(color) || (!title && !description)) return res.status(400).json({ error: 'Vérifie le salon, le texte et la couleur de l’embed.' });
  try {
    const guild = await req.app.locals.discord.guilds.fetch(req.params.guildId);
    const channel = await guild.channels.fetch(channelId);
    if (!channel?.isTextBased() || channel.guildId !== guild.id) return res.status(400).json({ error: 'Choisis un salon texte de ce serveur.' });
    const embed = new EmbedBuilder().setColor(color);
    if (title) embed.setTitle(title);
    if (description) embed.setDescription(description);
    if (footer) embed.setFooter({ text: footer });
    await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
    recordActivity(req, 'Embed publié', channel.name);
    res.status(201).json({ ok: true });
  } catch { res.status(409).json({ error: 'Publication de l’embed impossible.' }); }
});

app.get('/api/guild/:guildId/role-panels', requireLogin, requireGuild, (req, res) => res.json({ panels: store.listRolePanels(req.params.guildId) }));
app.post('/api/guild/:guildId/role-panels', requireLogin, requireGuild, async (req, res) => {
  const { channelId, roleIds } = req.body || {};
  const title = String(req.body?.title || '').trim();
  const description = String(req.body?.description || '').trim();
  if (!channelId || !title || title.length > 256 || description.length > 3500 || !Array.isArray(roleIds) || roleIds.length < 1 || roleIds.length > 5) return res.status(400).json({ error: 'Un panneau doit avoir un salon, un titre et de 1 à 5 rôles.' });
  try {
    const guild = await req.app.locals.discord.guilds.fetch(req.params.guildId);
    const channel = await guild.channels.fetch(channelId);
    if (!channel?.isTextBased() || channel.guildId !== guild.id) return res.status(400).json({ error: 'Choisis un salon texte de ce serveur.' });
    const roles = await Promise.all(roleIds.map((id) => guild.roles.fetch(id)));
    if (roles.some((role) => !role || role.managed || !role.editable || role.permissions.toArray().some((permission) => permission !== 'ViewChannel'))) return res.status(400).json({ error: 'Les panneaux ne peuvent proposer que des rôles standards, sans permissions de gestion.' });
    const panelId = crypto.randomUUID();
    const buttons = roles.map((role) => new ButtonBuilder().setCustomId(`rolepanel:${panelId}:${role.id}`).setLabel(role.name.slice(0, 80)).setStyle(ButtonStyle.Primary));
    const embed = new EmbedBuilder().setColor(0x8b5cf6).setTitle(title).setDescription(description || 'Choisis un rôle avec les boutons ci-dessous.');
    const message = await channel.send({ embeds: [embed], components: [new ActionRowBuilder().addComponents(buttons)], allowedMentions: { parse: [] } });
    const panel = { id: panelId, guildId: guild.id, channelId: channel.id, messageId: message.id, title, description, roles: roles.map((role) => ({ id: role.id, name: role.name })), createdBy: req.session.user.id, createdAt: new Date().toISOString() };
    store.addRolePanel(panel);
    recordActivity(req, 'Panneau de rôles publié', `${title} · ${channel.name}`);
    res.status(201).json({ panel });
  } catch { res.status(409).json({ error: 'Création du panneau impossible. Vérifie les rôles et permissions du bot.' }); }
});

app.get('/api/guild/:guildId/suggestions', requireLogin, requireGuild, (req, res) => res.json({ suggestions: store.listSuggestions(req.params.guildId) }));
app.post('/api/guild/:guildId/suggestions/:suggestionId/decision', requireLogin, requireGuild, async (req, res) => {
  const item = store.listSuggestions(req.params.guildId).find((suggestion) => suggestion.id === req.params.suggestionId);
  const status = req.body?.status;
  if (!item) return res.status(404).json({ error: 'Suggestion introuvable.' });
  if (!['accepted', 'rejected', 'pending'].includes(status)) return res.status(400).json({ error: 'Statut invalide.' });
  const updated = store.updateSuggestion(item.id, { status, reviewedBy: req.session.user.id, reviewedAt: new Date().toISOString() });
  recordActivity(req, 'Suggestion examinée', `${item.authorName} · ${status}`);
  try {
    const guild = await req.app.locals.discord.guilds.fetch(req.params.guildId);
    const channel = await guild.channels.fetch(item.channelId);
    const message = channel?.isTextBased() ? await channel.messages.fetch(item.messageId) : null;
    if (message?.embeds[0]) {
      const embed = EmbedBuilder.from(message.embeds[0]).setTitle(`💡 Suggestion ${status === 'accepted' ? 'acceptée' : status === 'rejected' ? 'refusée' : 'en attente'}`);
      await message.edit({ embeds: [embed] });
    }
  } catch { /* La décision est sauvegardée même si le message Discord a été supprimé. */ }
  res.json({ suggestion: updated });
});

app.post('/api/guild/:guildId/import', requireLogin, requireGuild, (req, res) => {
  const backup = req.body;
  if (!backup || backup.guildId !== req.params.guildId || !backup.config || typeof backup.config !== 'object' || Array.isArray(backup.config)) return res.status(400).json({ error: 'Sauvegarde invalide ou provenant d’un autre serveur.' });
  const allowed = ['welcomeChannelId','logChannelId','ticketCategoryId','suggestionChannelId','partnerChannelId','welcomeMessage','minimumMembers','partnerConditions','partnerInvite','partnerDelayHours','partnershipDirectory','ticketStaffRoleId','moderationEnabled','blockedWords','antiSpamEnabled','antiDiscordLinksEnabled','prefix','xpEnabled','xpRewards','welcomeColor','leaveChannelId','memberCountChannelId','voiceCountChannelId','joinToCreateChannelId','tempVoiceCategoryId','botStatus','ticketSnippets','autoRoleIds','customCommands','socialCommandsEnabled','socialChannelId','socialRoleIds'];
  const config = Object.fromEntries(allowed.filter(key => Object.hasOwn(backup.config, key)).map(key => [key, backup.config[key]]));
  store.saveGuild(req.params.guildId, config);
  recordActivity(req, 'Configuration importée', 'Sauvegarde JSON');
  res.json({ ok: true });
});
app.use('/api', (req, res) => res.status(404).json({ error: 'Route API introuvable.' }));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600 ? error.status : 500;
  if (status >= 500) console.error(`Erreur API ${req.method} ${req.originalUrl}:`, error.stack || error.message);
  if (req.path.startsWith('/api/')) return res.status(status).json({ error: status >= 500 ? 'Erreur serveur. Réessaie dans un instant.' : String(error.message || 'Requête invalide.') });
  return res.status(status).send(status >= 500 ? 'Erreur serveur.' : String(error.message || 'Requête invalide.'));
});
module.exports = { app, start: (client, port) => { app.locals.discord = client; const listenPort = Number(port || process.env.PORT || 3000); return app.listen(listenPort, '0.0.0.0', () => console.log(`Dashboard disponible sur ${process.env.BASE_URL || `http://localhost:${listenPort}`}`)); } };
