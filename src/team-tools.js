const crypto = require('node:crypto');
const { PermissionFlagsBits } = require('discord.js');
const { makeEmbed } = require('./discord-embeds');

function canManageTeam(member) {
  return Boolean(member?.permissions?.has(PermissionFlagsBits.Administrator) || member?.permissions?.has(PermissionFlagsBits.ManageMessages));
}

function usage(prefix, title, example) {
  return makeEmbed({ tone: 'error', title, description: `Utilisation : \`${example.replaceAll('!', prefix)}\``, footer: 'ANG3L MANAGER · Aide' });
}

function shortId() { return crypto.randomBytes(4).toString('hex'); }

async function handleTeamCommand({ command, args, message, prefix, store }) {
  if (['notes', 'memo'].includes(command)) {
    if (!canManageTeam(message.member)) {
      await message.reply({ embeds: [makeEmbed({ tone: 'moderation', title: 'Accès réservé à l’équipe', description: 'La gestion des notes partagées demande la permission **Gérer les messages**.' })], allowedMentions: { repliedUser: false } });
      return true;
    }
    const action = (args[0] || 'list').toLowerCase();
    if (action === 'add') {
      const body = args.slice(1).join(' ').trim();
      if (!body || body.length > 1000) {
        await message.reply({ embeds: [usage(prefix, 'Note à préciser', `${prefix}notes add Point à retenir`)], allowedMentions: { repliedUser: false } });
        return true;
      }
      const note = { id: shortId(), guildId: message.guildId, body, authorId: message.author.id, authorName: message.author.tag, createdAt: new Date().toISOString() };
      store.addTeamNote(note);
      await message.reply({ embeds: [makeEmbed({ tone: 'success', title: 'Note ajoutée', description: `**Référence :** \`${note.id}\`\n${body}`, footer: 'ANG3L MANAGER · Pense-bête team' })], allowedMentions: { repliedUser: false } });
      return true;
    }
    if (action === 'delete' || action === 'remove') {
      const id = String(args[1] || '').toLowerCase();
      const note = id && store.listTeamNotes(message.guildId).find(item => item.id === id);
      if (!note || !store.deleteTeamNote(message.guildId, id)) {
        await message.reply({ embeds: [makeEmbed({ tone: 'error', title: 'Note introuvable', description: `Consulte \`${prefix}notes list\` puis réessaie avec sa référence.` })], allowedMentions: { repliedUser: false } });
        return true;
      }
      await message.reply({ embeds: [makeEmbed({ tone: 'success', title: 'Note supprimée', description: `La note \`${id}\` a été retirée du pense-bête partagé.` })], allowedMentions: { repliedUser: false } });
      return true;
    }
    if (!['list', 'show'].includes(action)) {
      await message.reply({ embeds: [usage(prefix, 'Action inconnue', `${prefix}notes add|list|delete`)], allowedMentions: { repliedUser: false } });
      return true;
    }
    const notes = store.listTeamNotes(message.guildId).slice(0, 10);
    await message.channel.send({ embeds: [makeEmbed({ tone: 'info', title: 'Pense-bête de la team', description: notes.length ? notes.map(note => `**\`${note.id}\`** · ${note.body.slice(0, 400)}\n<@${note.authorId}> · <t:${Math.floor(Date.parse(note.createdAt) / 1000)}:R>`).join('\n\n').slice(0, 4000) : 'Aucune note pour le moment. Ajoute-en une avec `!notes add ...`.', footer: `ANG3L MANAGER · ${notes.length} note(s) récentes` })], allowedMentions: { parse: [] } });
    return true;
  }

  if (['todo', 'task'].includes(command)) {
    if (!canManageTeam(message.member)) {
      await message.reply({ embeds: [makeEmbed({ tone: 'moderation', title: 'Accès réservé à l’équipe', description: 'La gestion des tâches demande la permission **Gérer les messages**.' })], allowedMentions: { repliedUser: false } });
      return true;
    }
    const action = (args[0] || 'list').toLowerCase();
    if (action === 'add') {
      const title = args.slice(1).join(' ').trim();
      if (!title || title.length > 150) {
        await message.reply({ embeds: [usage(prefix, 'Tâche à préciser', `${prefix}todo add Préparer le planning`)], allowedMentions: { repliedUser: false } });
        return true;
      }
      const task = { id: shortId(), guildId: message.guildId, title, status: 'open', createdBy: message.author.id, createdByName: message.author.tag, createdAt: new Date().toISOString(), completedAt: null, completedBy: null };
      store.addTask(task);
      await message.reply({ embeds: [makeEmbed({ tone: 'success', title: 'Tâche ajoutée', description: `**\`${task.id}\`** · ${title}`, footer: 'ANG3L MANAGER · Suivi team' })], allowedMentions: { repliedUser: false } });
      return true;
    }
    if (['done', 'complete'].includes(action)) {
      const id = String(args[1] || '').toLowerCase(), task = id && store.listTasks(message.guildId).find(item => item.id === id);
      if (!task || task.status === 'done') {
        await message.reply({ embeds: [makeEmbed({ tone: 'error', title: task ? 'Tâche déjà terminée' : 'Tâche introuvable', description: `Consulte \`${prefix}todo list\` pour voir les références.` })], allowedMentions: { repliedUser: false } });
        return true;
      }
      store.updateTask(message.guildId, id, { status: 'done', completedAt: new Date().toISOString(), completedBy: message.author.id });
      await message.reply({ embeds: [makeEmbed({ tone: 'success', title: 'Tâche terminée', description: `**\`${id}\`** · ${task.title}` })], allowedMentions: { repliedUser: false } });
      return true;
    }
    if (['delete', 'remove'].includes(action)) {
      const id = String(args[1] || '').toLowerCase(), removed = id && store.deleteTask(message.guildId, id);
      await message.reply({ embeds: [makeEmbed({ tone: removed ? 'success' : 'error', title: removed ? 'Tâche supprimée' : 'Tâche introuvable', description: removed ? `**\`${id}\`** · ${removed.title}` : `Consulte \`${prefix}todo list\` puis réessaie avec sa référence.` })], allowedMentions: { repliedUser: false } });
      return true;
    }
    if (!['list', 'show'].includes(action)) {
      await message.reply({ embeds: [usage(prefix, 'Action inconnue', `${prefix}todo add|list|done|delete`)], allowedMentions: { repliedUser: false } });
      return true;
    }
    const tasks = store.listTasks(message.guildId).slice(0, 12);
    const open = tasks.filter(task => task.status === 'open').length;
    await message.channel.send({ embeds: [makeEmbed({ tone: 'info', title: 'Tâches de la team', description: tasks.length ? tasks.map(task => `${task.status === 'done' ? '✅' : '◻️'} **\`${task.id}\`** · ${task.title}${task.status === 'done' ? ` · terminée <t:${Math.floor(Date.parse(task.completedAt) / 1000)}:R>` : ''}`).join('\n').slice(0, 4000) : 'Aucune tâche pour le moment. Ajoute-en une avec `!todo add ...`.', footer: `ANG3L MANAGER · ${open} tâche(s) à faire` })], allowedMentions: { parse: [] } });
    return true;
  }

  if (command === 'pick') {
    const mentioned = [...message.mentions.users.values()].filter(user => !user.bot);
    const choices = mentioned.length > 1 ? mentioned.map(user => ({ label: user.tag, id: user.id })) : message.content.slice(prefix.length + 'pick'.length).split('|').map(value => value.trim()).filter(Boolean).map(label => ({ label }));
    if (choices.length < 2 || choices.length > 20 || choices.some(choice => choice.label.length > 200)) {
      await message.reply({ embeds: [usage(prefix, 'Tirage à préciser', `${prefix}pick option A | option B`)], allowedMentions: { repliedUser: false } });
      return true;
    }
    const selected = choices[crypto.randomInt(choices.length)];
    await message.channel.send({ embeds: [makeEmbed({ tone: 'fun', title: '🎯 Tirage au sort', description: `Le choix retenu : **${selected.id ? `<@${selected.id}>` : selected.label}**`, footer: `ANG3L MANAGER · ${choices.length} options` })], allowedMentions: { users: selected.id ? [selected.id] : [] } });
    return true;
  }

  if (command === 'assign') {
    const groups = Number(args[0]);
    const members = [...message.mentions.members.values()].filter(member => !member.user.bot);
    if (!Number.isInteger(groups) || groups < 2 || groups > 10 || members.length < groups || members.length > 40) {
      await message.reply({ embeds: [usage(prefix, 'Répartition à préciser', `${prefix}assign 2 @membre1 @membre2`)], allowedMentions: { repliedUser: false } });
      return true;
    }
    for (let index = members.length - 1; index > 0; index--) {
      const swap = crypto.randomInt(index + 1);
      [members[index], members[swap]] = [members[swap], members[index]];
    }
    const teams = Array.from({ length: groups }, () => []);
    members.forEach((member, index) => teams[index % groups].push(member));
    const fields = teams.map((team, index) => ({ name: `Équipe ${index + 1}`, value: team.map(member => `<@${member.id}>`).join('\n'), inline: true }));
    await message.channel.send({ embeds: [makeEmbed({ tone: 'fun', title: '🧩 Répartition des équipes', fields, footer: `ANG3L MANAGER · ${members.length} membres · ${groups} équipes` })], allowedMentions: { users: members.map(member => member.id) } });
    return true;
  }

  return false;
}

module.exports = { handleTeamCommand, canManageTeam };
