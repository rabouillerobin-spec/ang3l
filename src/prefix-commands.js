const crypto = require('node:crypto');
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { getCommandCatalog } = require('./command-catalog');
const { makeEmbed } = require('./discord-embeds');

const FILTERS = {
  general: ['Général / Santé'], santé: ['Général / Santé'], serveur: ['Général / Santé', 'Gestion serveur'],
  gestion: ['Gestion serveur'], moderation: ['Tickets & Modération'], modération: ['Tickets & Modération'],
  ticket: ['Tickets & Modération'], partenariat: ['Partenariats'], social: ['Social & Fun'], fun: ['Social & Fun'],
};

function parseReminderDuration(value) {
  const match = String(value || '').match(/^(\d{1,5})(s|m|h|d)$/i);
  if (!match) return null;
  const factor = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[match[2].toLowerCase()];
  const milliseconds = Number(match[1]) * factor;
  return milliseconds >= 60_000 && milliseconds <= 30 * 86_400_000 ? milliseconds : null;
}

function helpPages(prefix, requestedCategory, settings = {}) {
  const normalized = String(requestedCategory || '').trim().toLocaleLowerCase('fr');
  const allCommands = getCommandCatalog(prefix);
  const exactCategory = allCommands.find((item) => item.category.toLocaleLowerCase('fr') === normalized)?.category;
  const selected = ['moderation','modération'].includes(normalized) ? [...new Set(allCommands.filter(item=>item.category.startsWith('Modération ·')).map(item=>item.category))] : FILTERS[normalized] || (exactCategory ? [exactCategory] : null);
  const catalogue = allCommands.filter((item) => item.type === 'prefix' || item.type === 'social' || item.type === 'slash' || String(item.syntax).startsWith(prefix));
  for (const item of Array.isArray(settings.customCommands) ? settings.customCommands : []) {
    catalogue.push({ category: 'Social & Fun', syntax: `${prefix}${item.trigger}`, description: String(item.response || '').slice(0, 120) || 'Commande personnalisée.' });
  }
  const searchResults = !selected && normalized ? catalogue.filter((item) => `${item.name} ${item.syntax} ${item.description} ${item.category}`.toLocaleLowerCase('fr').includes(normalized)) : [];
  const commands = selected ? catalogue.filter((item) => selected.includes(item.category)) : normalized ? searchResults : catalogue;
  const groups = new Map();
  for (const item of commands) {
    const list = groups.get(item.category) || [];
    list.push(`**\`${item.syntax}\`** · ${item.description}`);
    groups.set(item.category, list);
  }
  const sections=[];
  for(const [category,lines] of groups){let buffer='',part=1;for(const line of lines){if(buffer&&buffer.length+line.length+1>900){sections.push({name:part===1?category:`${category} · suite`,value:buffer});buffer='';part+=1;}buffer+=`${buffer?'\n':''}${line}`;}if(buffer)sections.push({name:part===1?category:`${category} · suite`,value:buffer});}
  const pages = [];
  for (let offset = 0; offset < sections.length; offset += 3) {
    const embed = makeEmbed({
      tone: 'info', title: 'Commandes ANG3L MANAGER',
      description: selected ? `Catégorie : **${selected.join(' · ')}**` : `Préfixe actuel : \`${prefix}\` · Utilise \`${prefix}help social\`, \`${prefix}help fun\` ou \`${prefix}help moderation\` pour filtrer.`,
      fields: sections.slice(offset, offset + 3),
      footer: `ANG3L MANAGER · Aide${requestedCategory ? ` · ${requestedCategory}` : ''}`,
    });
    pages.push(embed);
  }
  return pages.length ? pages : [makeEmbed({ tone: 'info', title: 'Aucune commande trouvée', description: 'Essaie `social`, `fun`, `gestion` ou `moderation`.' })];
}

async function showHelp(message, prefix, requestedCategory, settings) {
  const pages = helpPages(prefix, requestedCategory, settings);
  const controls = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`help:${message.id}:previous`).setLabel('←').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId(`help:${message.id}:next`).setLabel('→').setStyle(ButtonStyle.Secondary),
  );
  const response = await message.channel.send({ embeds: [pages[0]], components: pages.length > 1 ? [controls] : [] });
  if (pages.length < 2) return;
  let page = 0;
  const collector = response.createMessageComponentCollector({ time: 120_000 });
  collector.on('collect', async (interaction) => {
    if (interaction.user.id !== message.author.id) {
      await interaction.reply({ content: 'Cette navigation appartient à la personne qui a demandé l’aide.', ephemeral: true });
      return;
    }
    page = (page + (interaction.customId.endsWith('next') ? 1 : -1) + pages.length) % pages.length;
    await interaction.update({ embeds: [pages[page]], components: [controls] });
  });
  collector.on('end', () => response.edit({ components: [] }).catch(() => {}));
}

async function handlePrefixCommand({ command, args, message, prefix, store, settings, pollComponents }) {
  if (command === 'help') { await showHelp(message, prefix, args.join(' '), settings); return true; }
  if (command === 'userinfo' || command === 'member') {
    const user = message.mentions.users.first() || message.author;
    const member = await message.guild.members.fetch(user.id).catch(() => null);
    const roleList = member?.roles.cache.filter((role) => role.id !== message.guildId).map((role) => role.toString()).join(', ');
    const userProfile = await user.fetch().catch(() => user);
    await message.channel.send({ embeds: [makeEmbed({ tone: 'info', title: `Membre · ${user.tag}`, thumbnail: user.displayAvatarURL({ extension: 'png', size: 256 }), fields: [
      { name: 'Compte créé', value: `<t:${Math.floor(user.createdTimestamp / 1000)}:D>`, inline: true },
      { name: 'Ancienneté du compte', value: `<t:${Math.floor(user.createdTimestamp / 1000)}:R>`, inline: true },
      { name: 'Arrivée sur le serveur', value: member?.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:D>` : 'Non disponible', inline: true },
      { name: 'Rôles', value: (roleList || 'Aucun').slice(0, 1024) },
      { name: 'Bannière', value: userProfile.bannerURL({ extension: 'png', size: 1024 }) ? `[Ouvrir la bannière](${userProfile.bannerURL({ extension: 'png', size: 1024 })})` : 'Aucune bannière personnalisée', inline: true },
    ], footer: 'ANG3L MANAGER · Fiche membre' })], allowedMentions: { parse: [] } });
    return true;
  }
  if (command === 'serverinfo') {
    const owner = await message.guild.fetchOwner().catch(() => null);
    await message.channel.send({ embeds: [makeEmbed({ tone: 'info', title: message.guild.name, thumbnail: message.guild.iconURL({ size: 256 }), fields: [
      { name: 'Membres', value: String(message.guild.memberCount), inline: true },
      { name: 'Salons', value: String(message.guild.channels.cache.size), inline: true },
      { name: 'Rôles', value: String(Math.max(0, message.guild.roles.cache.size - 1)), inline: true },
      { name: 'Boosts', value: `${message.guild.premiumSubscriptionCount || 0} · niveau ${message.guild.premiumTier}`, inline: true },
      { name: 'Créé le', value: `<t:${Math.floor(message.guild.createdTimestamp / 1000)}:D>`, inline: true },
      { name: 'Propriétaire', value: owner ? owner.user.tag : 'Non disponible', inline: true },
      { name: 'ANG3L MANAGER', value: message.client.isReady() ? 'En ligne' : 'Connexion en cours', inline: true },
    ], footer: 'ANG3L MANAGER · Infos serveur' })] });
    return true;
  }
  if (command === 'rank') {
    const row = store.getXP(message.guildId, message.author.id);
    await message.reply({ embeds: [makeEmbed({ tone: 'success', title: '🏅 Ta progression', description: `**${message.author.tag}**\nNiveau **${row.level || 0}** · **${row.xp || 0} XP**`, thumbnail: message.author.displayAvatarURL({ extension: 'png', size: 128 }), footer: 'ANG3L MANAGER · Niveaux' })], allowedMentions: { repliedUser: false } });
    return true;
  }
  if (command === 'leaderboard') {
    const rows = store.leaderboard(message.guildId);
    await message.channel.send({ embeds: [makeEmbed({ tone: 'success', title: '🏆 Classement ANG3L', description: rows.length ? rows.map((row, index) => `**${index + 1}.** ${row.username} — niv. ${row.level || 0} · ${row.xp} XP`).join('\n') : 'Pas encore de points XP.', footer: 'ANG3L MANAGER · Niveaux' })] });
    return true;
  }
  if (command === 'poll') {
    const parts = message.content.slice(prefix.length + 'poll'.length).trim().split('|').map((part) => part.trim()).filter(Boolean);
    const question = parts.shift();
    if (!question || parts.length < 2 || parts.length > 6 || parts.some((option) => option.length > 120)) {
      await message.channel.send({ embeds: [makeEmbed({ tone: 'error', title: 'Sondage non créé', description: `Utilisation : \`${prefix}poll question | choix 1 | choix 2\` (2 à 6 choix).` })] });
      return true;
    }
    const id = crypto.randomUUID();
    store.addPoll({ id, guildId: message.guildId, channelId: message.channelId, createdBy: message.author.id, question, options: parts, votes: {}, createdAt: new Date().toISOString(), closed: false });
    const lines = parts.map((option, index) => `**${index + 1}.** ${option}\n0 vote · ░░░░░░░░░░`).join('\n\n');
    const pollEmbed = makeEmbed({ tone: 'info', title: `📊 ${question.slice(0, 240)}`, description: lines, footer: `ANG3L MANAGER · ${id.slice(0,8)} · Sondage par ${message.author.tag} · Clique pour voter` });
    await message.channel.send({ embeds: [pollEmbed], components: pollComponents(id, parts) });
    return true;
  }
  if (command === '8ball') {
    const answers = ['Oui, sans hésiter.', 'C’est très probable.', 'Les signes sont positifs.', 'Réessaie plus tard.', 'Je ne peux pas le prédire.', 'Mieux vaut ne pas compter dessus.', 'Les signes sont mitigés.'];
    await message.reply({ embeds: [makeEmbed({ tone: 'fun', title: '🎱 La boule ANG3L répond', description: args.length ? answers[Math.floor(Math.random() * answers.length)] : 'Pose une question et laisse le hasard décider.' })], allowedMentions: { repliedUser: false } });
    return true;
  }
  if (command === 'coinflip') {
    await message.reply({ embeds: [makeEmbed({ tone: 'fun', title: '🪙 Pile ou face ?', description: Math.random() < 0.5 ? 'Pile !' : 'Face !' })], allowedMentions: { repliedUser: false } });
    return true;
  }
  if (command === 'roll') {
    const sides = args[0] ? Number(args[0]) : 6;
    if (!Number.isInteger(sides) || sides < 2 || sides > 1000) {
      await message.reply({ embeds: [makeEmbed({ tone: 'error', title: 'Dé invalide', description: `Utilisation : \`${prefix}roll [2-1000]\`.` })], allowedMentions: { repliedUser: false } });
      return true;
    }
    await message.reply({ embeds: [makeEmbed({ tone: 'fun', title: `🎲 Dé à ${sides} faces`, description: `Résultat : **${crypto.randomInt(1, sides + 1)}**` })], allowedMentions: { repliedUser: false } });
    return true;
  }
  if (command === 'choose') {
    const choices = message.content.slice(prefix.length + 'choose'.length).split('|').map((choice) => choice.trim()).filter(Boolean);
    if (choices.length < 2 || choices.length > 20 || choices.some((choice) => choice.length > 200)) {
      await message.reply({ embeds: [makeEmbed({ tone: 'error', title: 'Choix à préciser', description: `Utilisation : \`${prefix}choose thé | café | chocolat\` (2 à 20 choix).` })], allowedMentions: { repliedUser: false } });
      return true;
    }
    await message.channel.send({ embeds: [makeEmbed({ tone: 'fun', title: '✨ Le choix ANG3L', description: `Parmi **${choices.length}** options :\n\n**${choices[crypto.randomInt(0, choices.length)]}**` })] });
    return true;
  }
  if (command === 'remind') {
    const delay = parseReminderDuration(args[0]);
    const raw = message.content.slice(prefix.length + 'remind'.length).trim();
    const remaining = raw.replace(/^\S+\s*/, '');
    const target = message.mentions.users.first();
    const text = (target ? remaining.replace(new RegExp(`<@!?${target.id}>`), '') : remaining).trim();
    if (!delay || !text || text.length > 1800) {
      await message.reply({ embeds: [makeEmbed({ tone: 'error', title: 'Rappel à préciser', description: `Utilisation : \`${prefix}remind 15m [@membre] message\` (de 1 minute à 30 jours). Sans mention, le rappel est publié pour l’équipe.` })], allowedMentions: { repliedUser: false } });
      return true;
    }
    const publishAt = new Date(Date.now() + delay).toISOString();
    store.addReminder({ id: crypto.randomUUID(), guildId: message.guildId, channelId: message.channelId, userId: target?.id || null, message: text, publishAt, createdBy: message.author.id, status: 'scheduled', createdAt: new Date().toISOString() });
    await message.reply({ embeds: [makeEmbed({ tone: 'success', title: '⏰ Rappel programmé', description: `${target ? `Rappel personnel pour **${target.tag}**` : 'Rappel pour l’équipe'} · publication <t:${Math.floor(Date.parse(publishAt) / 1000)}:R>.` })], allowedMentions: { repliedUser: false } });
    return true;
  }
  if (command === 'avatar' || command === 'banner') {
    const user = message.mentions.users.first() || message.author;
    const fetched = command === 'banner' ? await user.fetch() : user;
    const url = command === 'banner' ? fetched.bannerURL({ extension: 'png', size: 1024 }) : user.displayAvatarURL({ extension: 'png', size: 1024 });
    if (!url) {
      await message.reply({ embeds: [makeEmbed({ tone: 'info', title: 'Bannière indisponible', description: 'Ce compte n’a pas de bannière personnalisée.' })], allowedMentions: { repliedUser: false } });
      return true;
    }
    await message.channel.send({ embeds: [makeEmbed({ tone: 'info', title: command === 'avatar' ? `Avatar · ${user.tag}` : `Bannière · ${user.tag}`, thumbnail: command === 'avatar' ? url : undefined, description: command === 'banner' ? `[Ouvrir l’image](${url})` : undefined })] });
    return true;
  }
  return false;
}

module.exports = { handlePrefixCommand, parseReminderDuration, helpPages };
