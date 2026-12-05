const crypto = require('node:crypto');
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits, ChannelType } = require('discord.js');
const { makeEmbed } = require('./discord-embeds');

const moderationCommands = [
  ['warn', 'Sanctions', '!warn @membre <motif>', 'Ajoute un avertissement et un cas modération.'],
  ['unwarn', 'Sanctions', '!unwarn <id>', 'Retire un avertissement par son identifiant.'],
  ['warns', 'Sanctions', '!warns @membre', 'Liste les avertissements actifs.'],
  ['clearwarns', 'Sanctions', '!clearwarns @membre', 'Efface les avertissements avec confirmation.'],
  ['timeout', 'Sanctions', '!timeout @membre <durée> [motif]', 'Applique une exclusion temporaire Discord.'],
  ['tempmute', 'Sanctions', '!tempmute @membre <durée> [motif]', 'Alias de timeout Discord.'],
  ['mute', 'Sanctions', '!mute @membre <durée> [motif]', 'Alias de timeout Discord.'],
  ['untimeout', 'Sanctions', '!untimeout @membre [motif]', 'Retire un timeout.'],
  ['unmute', 'Sanctions', '!unmute @membre [motif]', 'Alias de untimeout.'],
  ['kick', 'Sanctions', '!kick @membre [motif]', 'Expulse un membre.'],
  ['ban', 'Sanctions', '!ban @membre [motif]', 'Bannit un membre.'],
  ['massban', 'Sanctions', '!massban @membre… [motif]', 'Bannit jusqu’à 10 membres après validation individuelle et confirmation.'],
  ['tempban', 'Sanctions', '!tempban @membre <durée> [motif]', 'Bannit temporairement puis débannit à échéance.'],
  ['hackban', 'Sanctions', '!hackban <id utilisateur> [motif]', 'Bannit un utilisateur sans présence en ligne.'],
  ['unban', 'Sanctions', '!unban <id utilisateur> [motif]', 'Débannit un utilisateur.'],
  ['softban', 'Sanctions', '!softban @membre [motif]', 'Bannit puis débannit pour retirer ses messages récents.'],
  ['case', 'Sanctions', '!case <id>', 'Consulte un cas modération.'],
  ['cases', 'Sanctions', '!cases [@membre]', 'Consulte les cas récents du serveur ou d’un membre.'],
  ['reason', 'Sanctions', '!reason <id> <motif>', 'Met à jour le motif d’un cas.'],
  ['modstats', 'Sanctions', '!modstats [@staff]', 'Compte les cas enregistrés par la modération.'],
  ['noteadd', 'Sanctions', '!noteadd @membre <note>', 'Ajoute une note interne au dossier membre.'],
  ['notelist', 'Sanctions', '!notelist @membre', 'Consulte les notes internes du membre.'],
  ['noterm', 'Sanctions', '!noterm <id>', 'Supprime une note interne.'],
  ['purge', 'Salons & messages', '!purge <1-100>', 'Nettoie des messages après confirmation.'],
  ['purgeuser', 'Salons & messages', '!purgeuser @membre <1-100>', 'Nettoie les messages récents d’un membre.'],
  ['purgebot', 'Salons & messages', '!purgebot <1-100>', 'Nettoie les messages récents des bots.'],
  ['purgeembeds', 'Salons & messages', '!purgeembeds <1-100>', 'Nettoie les messages contenant un embed.'],
  ['purgelinks', 'Salons & messages', '!purgelinks <1-100>', 'Nettoie les messages contenant un lien.'],
  ['purgefiles', 'Salons & messages', '!purgefiles <1-100>', 'Nettoie les messages avec fichier joint.'],
  ['purgecontains', 'Salons & messages', '!purgecontains <mot> [1-100]', 'Nettoie les messages contenant un texte.'],
  ['purgewords', 'Salons & messages', '!purgewords <mot> [1-100]', 'Alias de purgecontains.'],
  ['purgereactions', 'Salons & messages', '!purgereactions', 'Retire les réactions des messages récents.'],
  ['slowmode', 'Salons & messages', '!slowmode <0-21600>', 'Configure le mode lent du salon.'],
  ['lock', 'Salons & messages', '!lock', 'Empêche les membres d’écrire dans le salon.'],
  ['unlock', 'Salons & messages', '!unlock', 'Rétablit les permissions d’écriture du salon.'],
  ['hide', 'Salons & messages', '!hide', 'Masque le salon aux membres.'],
  ['unhide', 'Salons & messages', '!unhide', 'Rétablit la visibilité du salon.'],
  ['topic', 'Salons & messages', '!topic <texte>', 'Met à jour le sujet du salon.'],
  ['roleadd', 'Rôles & membres', '!roleadd @membre @rôle', 'Attribue un rôle non privilégié.'],
  ['roleremove', 'Rôles & membres', '!roleremove @membre @rôle', 'Retire un rôle non privilégié.'],
  ['roleinfo', 'Rôles & membres', '!roleinfo @rôle', 'Affiche les détails d’un rôle.'],
  ['rolelist', 'Rôles & membres', '!rolelist', 'Liste les rôles du serveur.'],
  ['nick', 'Rôles & membres', '!nick @membre <pseudo>', 'Modifie le pseudo serveur.'],
  ['resetnick', 'Rôles & membres', '!resetnick @membre', 'Réinitialise le pseudo serveur.'],
  ['checkperms', 'Rôles & membres', '!checkperms [@membre]', 'Affiche les permissions effectives.'],
  ['setmodlog', 'Logs & audit', '!setmodlog #salon', 'Configure le salon des journaux de modération.'],
  ['setmsglog', 'Logs & audit', '!setmsglog #salon', 'Configure les journaux des messages modifiés/supprimés.'],
  ['setvoicelog', 'Logs & audit', '!setvoicelog #salon', 'Configure les journaux des changements vocaux.'],
  ['setjoinlog', 'Logs & audit', '!setjoinlog #salon', 'Configure le journal des arrivées.'],
  ['setleavelog', 'Logs & audit', '!setleavelog #salon', 'Configure le journal des départs.'],
  ['setrolelog', 'Logs & audit', '!setrolelog #salon', 'Configure le journal des changements de rôles.'],
  ['setserverlog', 'Logs & audit', '!setserverlog #salon', 'Configure le journal général du serveur.'],
  ['disablelog', 'Logs & audit', '!disablelog', 'Désactive le journal de modération.'],
  ['logstatus', 'Logs & audit', '!logstatus', 'Affiche la configuration du journal.'],
  ['audit', 'Logs & audit', '!audit [nombre]', 'Affiche les cas récents.'],
  ['recentbans', 'Logs & audit', '!recentbans [nombre]', 'Affiche les bannissements récents.'],
  ['banlist', 'Logs & audit', '!banlist', 'Affiche la liste des bannissements.'],
  ['accountage', 'Sécurité', '!accountage @membre', 'Vérifie l’ancienneté du compte.'],
  ['raidmode', 'Sécurité', '!raidmode on|off', 'Active ou désactive le mode raid et le mode lent local.'],
  ['report', 'Outils staff', '!report <description>', 'Transmet un signalement au journal modération.'],
  ['checkuser', 'Outils staff', '!checkuser @membre', 'Résumé du dossier membre.'],
  ['whoismod', 'Outils staff', '!whoismod', 'Liste les membres disposant de permissions de modération.'],
];

moderationCommands.push(
  ['rolecreate','Rôles & membres','!rolecreate <nom>','Crée un rôle sans permissions privilégiées.'],
  ['roledelete','Rôles & membres','!roledelete @rôle','Supprime un rôle après validation de la hiérarchie.'],
  ['rolecolor','Rôles & membres','!rolecolor @rôle #RRGGBB','Change la couleur d’un rôle.'],
  ['rolename','Rôles & membres','!rolename @rôle <nom>','Renomme un rôle.'],
  ['rolehoist','Rôles & membres','!rolehoist @rôle on|off','Affiche un rôle séparément dans la liste des membres.'],
  ['rolementionable','Rôles & membres','!rolementionable @rôle on|off','Autorise ou interdit la mention du rôle.'],
  ['memberperms','Rôles & membres','!memberperms [@membre]','Alias de checkperms.'],
  ['automod','Sécurité','!automod on|off','Active ou désactive les filtres automatiques du serveur.'],
  ['antispam','Sécurité','!antispam on|off','Active ou désactive la détection de spam.'],
  ['antilink','Sécurité','!antilink on|off','Active ou désactive le filtre des invitations Discord.'],
  ['blockedword','Sécurité','!blockedword add|remove|list <mot>','Gère les termes filtrés par l’automodération.'],
  ['whitelist','Sécurité','!whitelist user|channel add|remove <mention>','Exempte un membre ou salon des filtres automatiques.'],
  ['purgeattachments','Salons & messages','!purgeattachments <1-100>','Alias de purgefiles.'],
  ['purgementions','Salons & messages','!purgementions <1-100>','Nettoie les messages contenant une mention.'],
  ['purgeimages','Salons & messages','!purgeimages <1-100>','Nettoie les messages avec image intégrée ou jointe.'],
  ['casequery','Historique & dossiers','!casequery <texte>','Recherche dans les références, motifs, membres et modérateurs des cas récents.'],
  ['memberhistory','Historique & dossiers','!memberhistory @membre','Résumé chronologique des avertissements et cas d’un membre.'],
  ['threadlock','Threads','!threadlock','Ferme un fil aux nouveaux messages.'],
  ['threadunlock','Threads','!threadunlock','Rouvre un fil verrouillé.'],
  ['threadarchive','Threads','!threadarchive','Archive le fil courant.'],
  ['threadunarchive','Threads','!threadunarchive','Désarchive le fil courant.'],
  ['threadslowmode','Threads','!threadslowmode <0-21600>','Configure le mode lent du fil courant.'],
  ['channelname','Salons & catégories','!channelname #salon <nom>','Renomme un salon après contrôle des permissions.'],
  ['channelduplicate','Salons & catégories','!channelduplicate #salon [nom]','Duplique un salon avec sa configuration Discord.'],
  ['channelmove','Salons & catégories','!channelmove #salon #catégorie','Déplace un salon dans une catégorie.'],
  ['channelinspect','Salons & catégories','!channelinspect [#salon]','Affiche les détails du salon sélectionné.'],
  ['categorycreate','Salons & catégories','!categorycreate <nom>','Crée une catégorie de salons.'],
  ['categoryrename','Salons & catégories','!categoryrename #catégorie <nom>','Renomme une catégorie.'],
  ['categoryaudit','Salons & catégories','!categoryaudit [#catégorie]','Affiche les détails et les salons enfants d’une catégorie.'],
  ['rolepermissionaudit','Rôles & permissions','!rolepermissionaudit @rôle','Audite les permissions et les membres d’un rôle.'],
  ['rolememberlist','Rôles & permissions','!rolememberlist @rôle','Liste les membres possédant un rôle.'],
  ['roleperms','Rôles & permissions','!roleperms @rôle','Inspecte les permissions Discord d’un rôle.'],
  ['filtertest','Sécurité','!filtertest <texte>','Teste un texte contre les filtres actuellement configurés.'],
  ['blacklist','Sécurité','!blacklist add|remove|list [@membre]','Gère les membres dont les messages sont retirés par l’automodération.'],
  ['raidstatus','Sécurité','!raidstatus','Affiche les salons actuellement placés en mode raid.'],
);

const aliases = new Map([
  ['purgewords', 'purgecontains'], ['purgeattachments','purgefiles'], ['memberperms','checkperms'], ['mute', 'timeout'], ['tempmute', 'timeout'], ['unmute', 'untimeout'],
]);
const commandSet = new Set(moderationCommands.map(([name]) => name));
const canManage = member => Boolean(member?.permissions?.has(PermissionFlagsBits.Administrator) || member?.permissions?.has(PermissionFlagsBits.ManageMessages));
const isStaff = member => Boolean(member && [PermissionFlagsBits.Administrator,PermissionFlagsBits.ManageMessages,PermissionFlagsBits.KickMembers,PermissionFlagsBits.BanMembers,PermissionFlagsBits.ModerateMembers,PermissionFlagsBits.ManageChannels,PermissionFlagsBits.ManageThreads,PermissionFlagsBits.ManageRoles,PermissionFlagsBits.ManageGuild].some(permission=>member.permissions.has(permission)));
const canActOn = (actor, target) => Boolean(target && target.id !== actor.id && target.id !== target.guild.ownerId && target.roles.highest.comparePositionTo(actor.roles.highest) < 0);
const durationMs = input => {
  const match = /^(\d{1,4})(s|m|h|d)$/i.exec(String(input || ''));
  if (!match) return null;
  const value = Number(match[1]) * ({ s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[match[2].toLowerCase()]);
  return value >= 60_000 && value <= 28 * 86_400_000 ? value : null;
};
const cleanReason = (value, fallback = 'Aucun motif fourni') => String(value || fallback).replace(/[\r\n]/g, ' ').trim().slice(0, 500) || fallback;
const targetMember = message => message.mentions.members.first() || null;
const roleTarget = message => message.mentions.roles.first() || null;

async function reply(message, tone, title, description, fields) {
  return message.channel.send({ embeds: [makeEmbed({ tone, title, description, fields })], allowedMentions: { parse: [] } });
}

async function writeCase({ message, store, action, targetId, targetName, reason, duration }) {
  const item = { id: crypto.randomUUID().slice(0, 8).toUpperCase(), guildId: message.guildId, action, targetId: targetId || null, targetName: targetName || 'Utilisateur', moderatorId: message.author.id, moderatorName: message.author.tag, reason: cleanReason(reason), duration: duration || null, createdAt: new Date().toISOString() };
  store.addModCase(item);
  store.addActivity({ guildId: message.guildId, actorId: message.author.id, actorName: message.author.tag, action: `Modération · ${action}`, detail: `${item.targetName} · ${item.reason} · Cas ${item.id}`, createdAt: item.createdAt });
  const logChannelId = store.getGuild(message.guildId).modLogChannelId;
  if (logChannelId) {
    const channel = await message.guild.channels.fetch(logChannelId).catch(() => null);
    if (channel?.isTextBased() && channel.permissionsFor(message.guild.members.me)?.has(PermissionFlagsBits.SendMessages)) {
      await channel.send({ embeds: [makeEmbed({ tone: 'moderation', title: `Cas ${item.id} · ${action}`, fields: [{ name: 'Membre', value: `${item.targetName}${item.targetId ? ` (${item.targetId})` : ''}` }, { name: 'Modérateur', value: item.moderatorName }, { name: 'Motif', value: item.reason }], footer: 'Journal de modération · ANG3L MANAGER' })], allowedMentions: { parse: [] } }).catch(() => {});
    }
  }
  return item;
}

async function confirmPurge(message, store, prefix, amount, predicate, label) {
  if (!canManage(message.member)) return reply(message, 'error', 'Permission requise', 'Cette action demande **Gérer les messages**.');
  if (!message.guild.members.me?.permissionsIn(message.channel).has(PermissionFlagsBits.ManageMessages)) return reply(message, 'error', 'Permission du bot manquante', 'Le bot doit avoir **Gérer les messages** dans ce salon.');
  if (!Number.isInteger(amount) || amount < 1 || amount > 100) return reply(message, 'error', 'Quantité invalide', `Choisis une quantité entre 1 et 100. Exemple : \`${prefix}purge 20\`.`);
  const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`modpurge:${message.id}:yes`).setLabel(`Supprimer jusqu’à ${amount}`).setStyle(ButtonStyle.Danger), new ButtonBuilder().setCustomId(`modpurge:${message.id}:no`).setLabel('Annuler').setStyle(ButtonStyle.Secondary));
  const prompt = await message.channel.send({ embeds: [makeEmbed({ tone: 'moderation', title: 'Confirmer le nettoyage', description: `${label} · maximum **${amount}** messages. Cette action expire dans 20 secondes.` })], components: [row] });
  const collector = prompt.createMessageComponentCollector({ time: 20_000, filter: interaction => interaction.customId.startsWith(`modpurge:${message.id}:`) });
  let running = false;
  collector.on('collect', async interaction => {
    if (interaction.user.id !== message.author.id) return interaction.reply({ content: 'Seule la personne ayant lancé la commande peut confirmer.', flags: 64 });
    if (!canManage(interaction.member)) return interaction.reply({ content: 'Ta permission a changé ; relance la commande si besoin.', flags: 64 });
    if (interaction.customId.endsWith(':no')) { await interaction.update({ embeds: [makeEmbed({ tone: 'info', title: 'Nettoyage annulé' })], components: [] }); return collector.stop('cancelled'); }
    if (running) return interaction.reply({ content: 'Le nettoyage est déjà en cours.', flags: 64 });
    running = true;
    await interaction.deferUpdate();
    try {
      const recent = await message.channel.messages.fetch({ limit: 100 });
      const selected = [...recent.values()].filter(item => item.id !== prompt.id && item.id !== message.id && predicate(item)).slice(0, amount);
      const deleted = selected.length ? await message.channel.bulkDelete(selected, true) : [];
      store.addActivity({ guildId: message.guildId, actorId: message.author.id, actorName: message.author.tag, action: 'Messages nettoyés', detail: `${deleted.size || 0} dans #${message.channel.name} · ${label}`, createdAt: new Date().toISOString() });
      await prompt.edit({ embeds: [makeEmbed({ tone: 'success', title: 'Nettoyage terminé', description: `${deleted.size || 0} message(s) supprimé(s).` })], components: [] });
    } catch (error) {
      console.warn('[moderation:purge]', error.message);
      await prompt.edit({ embeds: [makeEmbed({ tone: 'error', title: 'Nettoyage impossible', description: 'Vérifie les permissions du bot et réessaie.' })], components: [] }).catch(() => {});
    }
    collector.stop('done');
  });
  collector.on('end', (_, reason) => { if (reason === 'time') prompt.edit({ embeds: [makeEmbed({ tone: 'info', title: 'Confirmation expirée' })], components: [] }).catch(() => {}); });
}

async function confirmReactionClear(message, store) {
  if (!message.guild.members.me?.permissionsIn(message.channel).has(PermissionFlagsBits.ManageMessages)) return reply(message,'error','Permission du bot manquante','Le bot doit avoir **Gérer les messages** dans ce salon.');
  const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`modreact:${message.id}:yes`).setLabel('Retirer les réactions').setStyle(ButtonStyle.Danger),new ButtonBuilder().setCustomId(`modreact:${message.id}:no`).setLabel('Annuler').setStyle(ButtonStyle.Secondary));
  const prompt=await message.channel.send({embeds:[makeEmbed({tone:'moderation',title:'Confirmer le retrait',description:'Retirer les réactions des 30 derniers messages ? Confirmation valable 20 secondes.'})],components:[row]});
  const collector=prompt.createMessageComponentCollector({time:20_000,filter:i=>i.customId.startsWith(`modreact:${message.id}:`)});let running=false;
  collector.on('collect',async interaction=>{if(interaction.user.id!==message.author.id)return interaction.reply({content:'Seule la personne ayant lancé la commande peut confirmer.',flags:64});if(!canManage(interaction.member))return interaction.reply({content:'Permission modération requise.',flags:64});if(interaction.customId.endsWith(':no')){await interaction.update({embeds:[makeEmbed({tone:'info',title:'Action annulée'})],components:[]});return collector.stop();}if(running)return interaction.reply({content:'Action déjà en cours.',flags:64});running=true;await interaction.deferUpdate();try{const recent=await message.channel.messages.fetch({limit:30});let changed=0;for(const item of recent.values()){if(item.reactions.cache.size){await item.reactions.removeAll();changed++;}}await writeCase({message,store,action:'purgereactions',targetName:`#${message.channel.name}`,reason:`${changed} message(s)`});await prompt.edit({embeds:[makeEmbed({tone:'success',title:'Réactions retirées',description:`${changed} message(s) modifié(s).`})],components:[]});}catch(error){console.warn('[moderation:purgereactions]',error.message);await prompt.edit({embeds:[makeEmbed({tone:'error',title:'Action impossible',description:'Vérifie les permissions du bot puis réessaie.'})],components:[]}).catch(()=>{});}collector.stop('done');});
  collector.on('end',(_,reason)=>{if(reason==='time')prompt.edit({embeds:[makeEmbed({tone:'info',title:'Confirmation expirée'})],components:[]}).catch(()=>{});});
}

async function confirmMassBan(message, members, store, reason) {
  const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`modmassban:${message.id}:yes`).setLabel(`Confirmer (${members.length})`).setStyle(ButtonStyle.Danger),new ButtonBuilder().setCustomId(`modmassban:${message.id}:no`).setLabel('Annuler').setStyle(ButtonStyle.Secondary));
  const prompt=await message.channel.send({embeds:[makeEmbed({tone:'moderation',title:'Confirmer le bannissement multiple',description:`**${members.map(member=>member.user.tag).join(', ')}**\nMotif : ${reason}\n\nMaximum 10 membres · la hiérarchie sera revérifiée juste avant chaque bannissement.`})],components:[row]});
  const collector=prompt.createMessageComponentCollector({time:30_000,filter:i=>i.customId.startsWith(`modmassban:${message.id}:`)});let running=false;
  collector.on('collect',async interaction=>{if(interaction.user.id!==message.author.id)return interaction.reply({content:'Seule la personne ayant lancé la commande peut confirmer.',flags:64});if(!interaction.memberPermissions?.has(PermissionFlagsBits.BanMembers)&&!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator))return interaction.reply({content:'Permission Bannir des membres requise.',flags:64});if(interaction.customId.endsWith(':no')){await interaction.update({embeds:[makeEmbed({tone:'info',title:'Bannissement annulé'})],components:[]});return collector.stop();}if(running)return interaction.reply({content:'Le traitement est déjà en cours.',flags:64});running=true;await interaction.deferUpdate();let success=0;const failures=[];for(const initial of members){try{if(!message.guild.members.me?.permissions.has(PermissionFlagsBits.BanMembers)||!interaction.memberPermissions?.has(PermissionFlagsBits.BanMembers))throw new Error('permission de bannissement modifiée');const current=await message.guild.members.fetch(initial.id).catch(()=>null);if(!current||!current.bannable||!canActOn(interaction.member,current))throw new Error('membre absent ou hiérarchie modifiée');await message.guild.members.ban(current.id,{reason,deleteMessageSeconds:0});await writeCase({message,store,action:'massban',targetId:current.id,targetName:current.user.tag,reason});success++;}catch(error){failures.push(`${initial.user.tag} · ${error.message}`);}}await prompt.edit({embeds:[makeEmbed({tone:failures.length?'moderation':'success',title:'Bannissement multiple terminé',description:`**${success}** réussi(s) sur **${members.length}**.${failures.length?`\n\nÉchecs :\n${failures.slice(0,10).join('\n')}`:''}`})],components:[]});collector.stop('done');});
  collector.on('end',(_,reason)=>{if(reason==='time')prompt.edit({embeds:[makeEmbed({tone:'info',title:'Confirmation expirée'})],components:[]}).catch(()=>{});});
}

async function handleModerationCommand({ command, args, message, prefix, store }) {
  if (!commandSet.has(command)) return false;
  const action = aliases.get(command) || command;
  const actor = message.member;
  if (!actor || !message.guild) return true;
  if (action === 'report') {
    const text = args.join(' ').trim();
    if (text.length < 8 || text.length > 1000) { await reply(message, 'error', 'Signalement incomplet', `Utilisation : \`${prefix}report <description de 8 à 1000 caractères>\`.`); return true; }
    const item = await writeCase({ message, store, action: 'signalement', targetId: message.author.id, targetName: message.author.tag, reason: text });
    await reply(message, 'success', 'Signalement transmis', `Référence **${item.id}** · l’équipe pourra le retrouver dans les cas modération.`); return true;
  }
  if (!isStaff(actor)) { await reply(message, 'error', 'Permission requise', 'Cette commande est réservée au staff disposant d’une permission de modération Discord.'); return true; }
  try {
    if(action==='casequery'){
      const query=args.join(' ').trim().toLocaleLowerCase('fr');if(query.length<2||query.length>100){await reply(message,'error','Recherche invalide',`Utilisation : \`${prefix}casequery <2-100 caractères>\`.`);return true;}
      const rows=store.listModCases(message.guildId).filter(item=>[item.id,item.action,item.targetId,item.targetName,item.moderatorName,item.reason].some(value=>String(value||'').toLocaleLowerCase('fr').includes(query))).slice(0,12);
      await reply(message,'info','Résultats de recherche',rows.length?rows.map(item=>`• **${item.id}** · ${item.action} · ${item.targetName} · ${String(item.reason||'').slice(0,100)}`).join('\n'):'Aucun cas correspondant dans les 500 dossiers récents.');return true;
    }
    if(action==='memberhistory'){
      const target=targetMember(message);if(!target){await reply(message,'error','Membre requis',`Utilisation : \`${prefix}memberhistory @membre\`.`);return true;}
      const all=store.listModCases(message.guildId,target.id),rows=all.slice(0,10),warns=store.listWarnings(message.guildId).filter(item=>item.memberId===target.id);
      await reply(message,'info',`Historique · ${target.user.tag}`,`Avertissements actifs : **${warns.length}**\nCas enregistrés : **${all.length}**\n\n${rows.length?rows.map(item=>{const at=Date.parse(item.createdAt||'');return `• **${item.id}** · ${item.action} · <t:${Number.isFinite(at)?Math.floor(at/1000):0}:R> · ${String(item.reason||'').slice(0,100)}`;}).join('\n'):'Aucun cas enregistré.'}`);return true;
    }
    if(['threadlock','threadunlock','threadarchive','threadunarchive','threadslowmode'].includes(action)){
      const thread=message.channel;if(!thread.isThread?.()){await reply(message,'error','Fil requis','Utilise cette commande directement dans un fil Discord.');return true;}
      if(!actor.permissions.has(PermissionFlagsBits.ManageThreads)||!message.guild.members.me?.permissionsIn(thread).has(PermissionFlagsBits.ManageThreads)){await reply(message,'error','Permission requise','Toi et le bot devez pouvoir gérer les fils.');return true;}
      if(action==='threadslowmode'){const seconds=Number(args[0]);if(!Number.isInteger(seconds)||seconds<0||seconds>21600){await reply(message,'error','Durée invalide',`Utilisation : \`${prefix}threadslowmode <0-21600>\`.`);return true;}await thread.setRateLimitPerUser(seconds,`Réglé par ${message.author.tag}`);await writeCase({message,store,action,targetName:thread.name,reason:`Mode lent ${seconds}s`});await reply(message,'success','Mode lent du fil actualisé',`${seconds} seconde(s) entre les messages.`);return true;}
      const archived=action==='threadarchive'||action==='threadlock',locked=action==='threadlock'||action==='threadunlock';await thread.setArchived(archived,`Action ${action} par ${message.author.tag}`);if(locked)await thread.setLocked(action==='threadlock',`Action ${action} par ${message.author.tag}`);await writeCase({message,store,action,targetName:thread.name,reason:'Modification du fil'});await reply(message,'success','Fil actualisé',`Action **${action}** appliquée.`);return true;
    }
    if(['channelname','channelduplicate','channelmove','categorycreate','categoryrename'].includes(action)){
      const canUser=actor.permissions.has(PermissionFlagsBits.ManageChannels),canBot=message.guild.members.me?.permissions.has(PermissionFlagsBits.ManageChannels);if(!canUser||!canBot){await reply(message,'error','Permission requise','Toi et le bot devez avoir **Gérer les salons**.');return true;}
      const mentioned=[...message.mentions.channels.values()];
      if(action==='categorycreate'){const name=args.join(' ').trim();if(name.length<2||name.length>100){await reply(message,'error','Nom invalide',`Utilisation : \`${prefix}categorycreate <nom de 2 à 100 caractères>\`.`);return true;}const category=await message.guild.channels.create({name,type:ChannelType.GuildCategory,reason:`Créée par ${message.author.tag}`});await writeCase({message,store,action,targetName:category.name,reason:'Catégorie créée'});await reply(message,'success','Catégorie créée',`${category.name} · ${category.id}`);return true;}
      if(action==='categoryrename'){const category=mentioned.find(ch=>ch.type===ChannelType.GuildCategory),name=args.slice(1).join(' ').trim();if(!category||name.length<2||name.length>100){await reply(message,'error','Arguments invalides',`Utilisation : \`${prefix}categoryrename #catégorie <nouveau nom>\`.`);return true;}await category.setName(name,`Renommée par ${message.author.tag}`);await writeCase({message,store,action,targetName:name,reason:`Catégorie ${category.id}`});await reply(message,'success','Catégorie renommée',name);return true;}
      const channel=mentioned[0];if(!channel){await reply(message,'error','Salon requis',`Mentionne le salon à modifier : \`${prefix}${action} #salon …\`.`);return true;}
      if(action==='channelname'){const name=args.slice(1).join(' ').trim();if(name.length<2||name.length>100){await reply(message,'error','Nom invalide','Le nom doit contenir 2 à 100 caractères.');return true;}await channel.setName(name,`Renommé par ${message.author.tag}`);await writeCase({message,store,action,targetName:name,reason:`Salon ${channel.id}`});await reply(message,'success','Salon renommé',`#${name}`);return true;}
      if(action==='channelduplicate'){const name=args.slice(1).join(' ').trim();if(name&& (name.length<2||name.length>100)){await reply(message,'error','Nom invalide','Le nom doit contenir 2 à 100 caractères.');return true;}const clone=await channel.clone({name:name||undefined,reason:`Dupliqué par ${message.author.tag}`});await writeCase({message,store,action,targetName:clone.name,reason:`Copie de ${channel.id}`});await reply(message,'success','Salon dupliqué',`${clone} · les permissions du salon source sont conservées.`);return true;}
      const category=mentioned.find(ch=>ch.type===ChannelType.GuildCategory);if(!category){await reply(message,'error','Catégorie requise',`Utilisation : \`${prefix}channelmove #salon #catégorie\`.`);return true;}await channel.setParent(category,{lockPermissions:false,reason:`Déplacé par ${message.author.tag}`});await writeCase({message,store,action,targetName:channel.name,reason:`Catégorie ${category.name}`});await reply(message,'success','Salon déplacé',`${channel} → **${category.name}**.`);return true;
    }
    if(action==='channelinspect'||action==='categoryaudit'){
      const channel=message.mentions.channels.first()||message.channel,category=action==='categoryaudit'?(channel.type===ChannelType.GuildCategory?channel:channel.parent):null,target=action==='categoryaudit'?category:channel;if(!target){await reply(message,'error','Catégorie introuvable','Mentionne une catégorie ou lance la commande depuis un salon catégorisé.');return true;}
      const childCount=target.type===ChannelType.GuildCategory?message.guild.channels.cache.filter(ch=>ch.parentId===target.id).size:null;await reply(message,'info',`${action==='categoryaudit'?'Catégorie':'Salon'} · ${target.name}`,`ID : \`${target.id}\`\nType : **${ChannelType[target.type]||target.type}**\n${target.parent?'Catégorie : '+target.parent.name+'\n':''}${target.topic?`Sujet : ${target.topic.slice(0,500)}\n`:''}${childCount!==null?`Salons enfants : **${childCount}**\n`:''}NSFW : **${target.nsfw?'oui':'non'}**`);return true;
    }
    if(['rolepermissionaudit','rolememberlist','roleperms'].includes(action)){
      const role=roleTarget(message);if(!role){await reply(message,'error','Rôle requis',`Utilisation : \`${prefix}${action} @rôle\`.`);return true;}const perms=role.permissions.toArray(),members=[...role.members.values()];
      if(action==='rolememberlist'){await reply(message,'info',`Membres · ${role.name}`,members.length?members.slice(0,30).map(m=>`• ${m.user.tag}`).join('\n')+(members.length>30?`\n… et ${members.length-30} autre(s)`:''):'Aucun membre en cache avec ce rôle.');return true;}
      const dangerous=perms.filter(p=>['Administrator','ManageGuild','ManageRoles','ManageChannels','BanMembers','KickMembers','ManageWebhooks','ManageMessages'].includes(p));await reply(message,dangerous.length?'moderation':'info',`Audit · ${role.name}`,`Membres en cache : **${members.length}**\nPermissions : ${perms.length?perms.map(p=>`\`${p}\``).join(', '):'aucune'}\nPermissions sensibles : ${dangerous.length?dangerous.map(p=>`**${p}**`).join(', '):'aucune détectée'}\nPosition : **${role.position}** · Géré par intégration : **${role.managed?'oui':'non'}**`);return true;
    }
    if(action==='filtertest'){
      const text=args.join(' ').trim();if(!text||text.length>500){await reply(message,'error','Texte invalide',`Utilisation : \`${prefix}filtertest <1-500 caractères>\`.`);return true;}const cfg=store.getGuild(message.guildId),normalized=text.toLocaleLowerCase('fr'),hits=(Array.isArray(cfg.blockedWords)?cfg.blockedWords:[]).filter(word=>word&&normalized.includes(String(word).toLocaleLowerCase('fr'))),invite=Boolean(cfg.antiDiscordLinksEnabled&&/https?:\/\/(?:www\.)?(?:discord\.gg|discord(?:app)?\.com\/invite)\/[\w-]+/i.test(text));await reply(message,hits.length||invite?'moderation':'success','Résultat des filtres',`Termes bloqués : ${hits.length?hits.map(x=>'`'+x+'`').join(', '):'aucun'}\nInvitation Discord : **${invite?'détectée':'non détectée'}**\nAnti-spam : **${cfg.antiSpamEnabled?'actif (dépend du rythme)':'désactivé'}**`);return true;
    }
    if(action==='blacklist'){
      if(!actor.permissions.has(PermissionFlagsBits.ManageGuild)){await reply(message,'error','Permission requise','La liste de blocage demande **Gérer le serveur**.');return true;}const [op]=args.map(x=>x.toLowerCase()),target=message.mentions.users.first();let ids=Array.isArray(store.getGuild(message.guildId).moderationBlacklistUserIds)?store.getGuild(message.guildId).moderationBlacklistUserIds:[];if(op==='list'){await reply(message,'info','Liste de blocage',ids.length?ids.map(id=>`• <@${id}> · \`${id}\``).join('\n'):'Aucun membre bloqué.');return true;}if(!['add','remove'].includes(op)||!target||target.bot){await reply(message,'error','Arguments invalides',`Utilisation : \`${prefix}blacklist add|remove @membre\` ou \`${prefix}blacklist list\`.`);return true;}ids=op==='add'?[...new Set([...ids,target.id])].slice(-200):ids.filter(id=>id!==target.id);store.saveGuild(message.guildId,{moderationBlacklistUserIds:ids});await writeCase({message,store,action,targetName:target.tag,reason:`${op} · liste de blocage`});await reply(message,'success','Liste de blocage actualisée',`${target.tag} ${op==='add'?'ajouté à':'retiré de'} la liste.`);return true;
    }
    if(action==='raidstatus'){const cfg=store.getGuild(message.guildId),ids=Object.keys(cfg.raidModeChannels||{});await reply(message,cfg.raidMode?'moderation':'info','État du mode raid',cfg.raidMode&&ids.length?ids.map(id=>`• <#${id}> · mode lent ${cfg.raidModeChannels[id]}s`).join('\n'):'Aucun salon en mode raid.');return true;}
    if(action==='massban'){
      if(!actor.permissions.has(PermissionFlagsBits.BanMembers)||!message.guild.members.me?.permissions.has(PermissionFlagsBits.BanMembers)){await reply(message,'error','Permission requise','L’utilisateur et le bot doivent avoir **Bannir des membres**.');return true;}
      const members=[...new Map(message.mentions.members.map(member=>[member.id,member])).values()];const reason=cleanReason(args.filter(value=>!/^<@!?\d+>$/.test(value)).join(' '),'Bannissement multiple');
      if(members.length<1||members.length>10){await reply(message,'error','Liste invalide',`Mentionne de 1 à 10 membres. Utilisation : \`${prefix}massban @membre1 @membre2 [motif]\`.`);return true;}
      const invalid=members.filter(member=>!canActOn(actor,member)||!member.bannable);if(invalid.length){await reply(message,'error','Hiérarchie invalide',`Le bot ou toi ne pouvez pas bannir : ${invalid.map(member=>member.user.tag).join(', ')}.`);return true;}
      await confirmMassBan(message,members,store,reason);return true;
    }
    if (['purge','purgeuser','purgebot','purgeembeds','purgelinks','purgefiles','purgecontains','purgementions','purgeimages','purgereactions'].includes(action)) {
      let amount = Number(args[0]); let predicate = () => true; let label = 'Messages récents';
      if (action === 'purgeuser') { const target = targetMember(message); amount = Number(args[1]); if (!target) { await reply(message,'error','Membre requis',`Utilisation : \`${prefix}purgeuser @membre <1-100>\`.`); return true; } predicate = item => item.author.id === target.id; label = `Messages de ${target.user.tag}`; }
      if (action === 'purgebot') { predicate = item => item.author.bot; label = 'Messages des bots'; }
      if (action === 'purgeembeds') { predicate = item => item.embeds.length > 0; label = 'Messages avec embeds'; }
      if (action === 'purgelinks') { predicate = item => /https?:\/\//i.test(item.content); label = 'Messages avec liens'; }
      if (action === 'purgefiles') { predicate = item => item.attachments.size > 0; label = 'Messages avec pièces jointes'; }
      if (action === 'purgementions') { predicate = item => item.mentions.users.size>0||item.mentions.roles.size>0; label = 'Messages avec mentions'; }
      if (action === 'purgeimages') { predicate = item => item.attachments.some(file=>file.contentType?.startsWith('image/'))||item.embeds.some(embed=>Boolean(embed.image||embed.thumbnail)); label = 'Messages avec images'; }
      if (action === 'purgecontains') { const needle = args[0]; amount = args[1] ? Number(args[1]) : 100; if (!needle || needle.length > 100) { await reply(message,'error','Motif requis',`Utilisation : \`${prefix}purgecontains <texte> [1-100]\`.`); return true; } predicate = item => item.content.toLocaleLowerCase().includes(needle.toLocaleLowerCase()); label = `Messages contenant « ${needle} »`; }
      if (action === 'purgereactions') { await confirmReactionClear(message,store); return true; }
      await confirmPurge(message, store, prefix, amount, predicate, label); return true;
    }

    if (['warn','timeout','untimeout','kick','ban','tempban','hackban','unban','softban'].includes(action)) {
      if (action === 'unban' || action === 'hackban') {
        if (!actor.permissions.has(PermissionFlagsBits.BanMembers)) { await reply(message,'error','Permission requise','Cette action demande **Bannir des membres**.'); return true; }
        if (!message.guild.members.me?.permissions.has(PermissionFlagsBits.BanMembers)) { await reply(message,'error','Permission du bot manquante','Le bot doit avoir **Bannir des membres**.'); return true; }
        const id = args[0]; if (!/^\d{17,20}$/.test(id || '')) { await reply(message,'error','Identifiant invalide',`Utilisation : \`${prefix}${action} <ID utilisateur> [motif]\`.`); return true; }
        const reason = cleanReason(args.slice(1).join(' '));
        if (action === 'unban') { await message.guild.members.unban(id, reason); const item = await writeCase({ message, store, action, targetId: id, targetName: id, reason }); await reply(message,'success','Débannissement effectué',`Cas **${item.id}** · utilisateur \`${id}\`.`); }
        else { await message.guild.members.ban(id, { reason }); const item = await writeCase({ message, store, action: 'ban', targetId: id, targetName: id, reason }); await reply(message,'success','Bannissement effectué',`Cas **${item.id}** · utilisateur \`${id}\`.`); }
        return true;
      }
      const target = targetMember(message); if (!target) { await reply(message,'error','Membre requis',`Utilisation : \`${prefix}${action} @membre [motif]\`.`); return true; }
      if (!canActOn(actor, target)) { await reply(message,'error','Hiérarchie de rôles','Tu ne peux agir que sur un membre placé sous ton rôle le plus élevé (et hors propriétaire).'); return true; }
      const reasonOffset = ['timeout','tempban'].includes(action) ? 3 : 1;
      let duration = null; let reason;
      if (['timeout','tempban'].includes(action)) { duration = durationMs(args[1]); if (!duration) { await reply(message,'error','Durée invalide',`Utilisation : \`${prefix}${action} @membre <1m-28d> [motif]\`.`); return true; } reason = args.slice(reasonOffset).join(' '); }
      else reason = args.slice(1).join(' ');
      reason = cleanReason(reason);
      const required = action === 'kick' ? PermissionFlagsBits.KickMembers : ['ban','tempban','softban'].includes(action) ? PermissionFlagsBits.BanMembers : ['timeout','untimeout'].includes(action) ? PermissionFlagsBits.ModerateMembers : PermissionFlagsBits.ManageMessages;
      if (!actor.permissions.has(required) || !message.guild.members.me?.permissions.has(required)) { await reply(message,'error','Permission manquante',`L’action demande la permission Discord **${String(required)}** pour toi et le bot.`); return true; }
      if (action === 'warn') {
        const warning = { id: crypto.randomUUID().slice(0,8).toUpperCase(), guildId: message.guildId, memberId: target.id, memberName: target.user.tag, reason, moderatorId: message.author.id, moderatorName: message.author.tag, createdAt: new Date().toISOString() };
        store.addWarning(warning); const item = await writeCase({ message, store, action, targetId: target.id, targetName: target.user.tag, reason });
        await reply(message,'moderation','Avertissement enregistré',`${target} · ${reason}`,[{name:'Référence',value:item.id,inline:true}]); return true;
      }
      if (!target.moderatable && ['timeout','untimeout'].includes(action)) { await reply(message,'error','Action impossible','Le bot ne peut pas modérer ce membre : vérifie la hiérarchie et ses permissions.'); return true; }
      if (action === 'timeout') await target.timeout(duration, reason);
      if (action === 'untimeout') await target.timeout(null, reason);
      if (action === 'kick') { if (!target.kickable) { await reply(message,'error','Action impossible','Le bot ne peut pas expulser ce membre (hiérarchie ou permissions).'); return true; } await target.kick(reason); }
      let tempBanRecord=null;
      if (action === 'ban' || action === 'tempban' || action === 'softban') { if (!target.bannable) { await reply(message,'error','Action impossible','Le bot ne peut pas bannir ce membre (hiérarchie ou permissions).'); return true; } if(action==='tempban'){tempBanRecord={id:crypto.randomUUID(),guildId:message.guildId,userId:target.id,caseId:null,expiresAt:new Date(Date.now()+duration).toISOString(),status:'scheduled',createdAt:new Date().toISOString()};store.addTempBan(tempBanRecord);}try{await target.ban({ reason, deleteMessageSeconds: action === 'softban' ? 86_400 : 0 });}catch(error){if(tempBanRecord)store.updateTempBan(tempBanRecord.id,{status:'cancelled',cancelledAt:new Date().toISOString(),lastError:String(error.message).slice(0,200)});throw error;}if (action === 'softban') await message.guild.members.unban(target.id, 'Fin du softban Ang3l Manager'); }
      const item = await writeCase({ message, store, action, targetId: target.id, targetName: target.user.tag, reason, duration: duration ? `${Math.round(duration/60_000)}m` : null });
      if(tempBanRecord)store.updateTempBan(tempBanRecord.id,{caseId:item.id});
      await reply(message,'success',`${action} effectué`,`${target.user.tag} · ${reason}`,[{name:'Cas',value:item.id,inline:true}]); return true;
    }

    if (['warns','clearwarns','unwarn'].includes(action)) {
      if(action!=='warns'&&!actor.permissions.has(PermissionFlagsBits.ManageMessages)&&!actor.permissions.has(PermissionFlagsBits.Administrator)){await reply(message,'error','Permission requise','Modifier les avertissements demande **Gérer les messages**.');return true;}
      if (action === 'unwarn') { const removed=store.removeWarning(message.guildId,args[0]); if(!removed){await reply(message,'error','Avertissement introuvable',`Utilisation : \`${prefix}unwarn <ID>\`.`);return true;} await writeCase({message,store,action,targetId:removed.memberId,targetName:removed.memberName,reason:`Avertissement ${removed.id} retiré`}); await reply(message,'success','Avertissement retiré',`Référence **${removed.id}** supprimée.`); return true; }
      const target=targetMember(message);if(!target){await reply(message,'error','Membre requis',`Utilisation : \`${prefix}${action} @membre\`.`);return true;}
      if(action==='warns'){const warnings=store.listWarnings(message.guildId).filter(row=>row.memberId===target.id).slice(0,10);const cases=store.listModCases(message.guildId,target.id).slice(0,5);await reply(message,'info',`Dossier · ${target.user.tag}`,warnings.length?warnings.map(row=>`• **${row.id}** · ${row.reason}`).join('\n'):'Aucun avertissement actif.',cases.length?[{name:'Cas récents',value:cases.map(row=>`**${row.id}** · ${row.action}`).join('\n')}]:[]);return true;}
      const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`clearwarn:${message.id}:yes`).setLabel('Effacer les avertissements').setStyle(ButtonStyle.Danger),new ButtonBuilder().setCustomId(`clearwarn:${message.id}:no`).setLabel('Annuler').setStyle(ButtonStyle.Secondary));const prompt=await message.channel.send({embeds:[makeEmbed({tone:'moderation',title:'Confirmer la suppression',description:`Effacer les avertissements actifs de **${target.user.tag}** ?`})],components:[row]});const collector=prompt.createMessageComponentCollector({time:20_000,filter:i=>i.customId.startsWith(`clearwarn:${message.id}:`)});collector.on('collect',async i=>{if(i.user.id!==message.author.id)return i.reply({content:'Seule la personne ayant lancé la commande peut confirmer.',flags:64});if(!canManage(i.member))return i.reply({content:'Permission modération requise.',flags:64});if(i.customId.endsWith(':no')){await i.update({embeds:[makeEmbed({tone:'info',title:'Annulé'})],components:[]});return collector.stop();}const removed=store.clearWarnings(message.guildId,target.id);await writeCase({message,store,action:'clearwarns',targetId:target.id,targetName:target.user.tag,reason:`${removed.length} avertissement(s) effacé(s)`});await i.update({embeds:[makeEmbed({tone:'success',title:'Dossier mis à jour',description:`${removed.length} avertissement(s) effacé(s). Les cas d’audit restent conservés.`})],components:[]});collector.stop();});return true;
    }

    if (['case','cases','audit','reason','modstats'].includes(action)) {
      if(action==='case'){const row=store.getModCase(message.guildId,args[0]);await reply(message,row?'info':'error',row?`Cas ${row.id}`:'Cas introuvable',row?`**${row.action}** · ${row.targetName}\n${row.reason}\nModérateur : ${row.moderatorName} · <t:${Math.floor(Date.parse(row.createdAt)/1000)}:R>`:'Vérifie la référence du cas.');return true;}
      if(action==='reason'){const row=store.getModCase(message.guildId,args[0]),reason=args.slice(1).join(' ').trim();if(!row||reason.length<3||reason.length>500){await reply(message,'error','Arguments invalides',`Utilisation : \`${prefix}reason <ID> <nouveau motif>\`.`);return true;}store.updateModCase(message.guildId,row.id,{reason,updatedAt:new Date().toISOString(),updatedBy:message.author.id});await reply(message,'success','Motif actualisé',`Cas **${row.id}** mis à jour.`);return true;}
      const target=targetMember(message);const rows=store.listModCases(message.guildId,target?.id).slice(0,10);if(action==='modstats'){const user=message.mentions.users.first();const count=store.listModCases(message.guildId).filter(row=>!user||row.moderatorId===user.id).length;await reply(message,'info','Activité modération',`${user?`**${user.tag}** : `:''}**${count}** cas enregistrés.`);return true;}await reply(message,'info',target?`Cas · ${target.user.tag}`:'Audit récent',rows.length?rows.map(row=>`**${row.id}** · ${row.action} · ${row.targetName} · <t:${Math.floor(Date.parse(row.createdAt)/1000)}:R>`).join('\n'):'Aucun cas enregistré.');return true;
    }

    if (['noteadd','notelist','noterm'].includes(action)) {
      if(action!=='notelist'&&!actor.permissions.has(PermissionFlagsBits.ManageMessages)&&!actor.permissions.has(PermissionFlagsBits.Administrator)){await reply(message,'error','Permission requise','Modifier les notes staff demande **Gérer les messages**.');return true;}
      if(action==='noteadd'){const target=targetMember(message),text=args.slice(1).join(' ').trim();if(!target||text.length<3||text.length>500){await reply(message,'error','Arguments invalides',`Utilisation : \`${prefix}noteadd @membre <note de 3 à 500 caractères>\`.`);return true;}const note={id:crypto.randomUUID().slice(0,8).toUpperCase(),guildId:message.guildId,memberId:target.id,memberName:target.user.tag,text,moderatorId:message.author.id,moderatorName:message.author.tag,createdAt:new Date().toISOString()};store.addModNote(note);await writeCase({message,store,action,targetId:target.id,targetName:target.user.tag,reason:'Note interne ajoutée'});await reply(message,'success','Note enregistrée',`Référence **${note.id}** · visible uniquement via les commandes staff.`);return true;}
      if(action==='noterm'){const note=store.deleteModNote(message.guildId,args[0]);await reply(message,note?'success':'error',note?'Note supprimée':'Note introuvable',note?`Référence **${note.id}** supprimée.`:`Utilisation : \`${prefix}noterm <ID>\`.`);return true;}
      const target=targetMember(message);if(!target){await reply(message,'error','Membre requis',`Utilisation : \`${prefix}notelist @membre\`.`);return true;}const notes=store.listModNotes(message.guildId,target.id).slice(0,10);await reply(message,'info',`Notes internes · ${target.user.tag}`,notes.length?notes.map(note=>`**${note.id}** · ${note.text} — ${note.moderatorName}`).join('\n'):'Aucune note interne.');return true;
    }

    if (action === 'slowmode') { const seconds=Number(args[0]);if(!Number.isInteger(seconds)||seconds<0||seconds>21600){await reply(message,'error','Durée invalide',`Utilisation : \`${prefix}slowmode <0-21600>\`.`);return true;}if(!actor.permissions.has(PermissionFlagsBits.ManageChannels)||!message.guild.members.me?.permissionsIn(message.channel).has(PermissionFlagsBits.ManageChannels)){await reply(message,'error','Permission manquante','L’utilisateur et le bot doivent avoir **Gérer les salons**.');return true;}await message.channel.setRateLimitPerUser(seconds,`Réglé par ${message.author.tag}`);await writeCase({message,store,action,targetName:`#${message.channel.name}`,reason:`Mode lent : ${seconds}s`});await reply(message,'success','Mode lent actualisé',`${seconds} seconde(s) entre les messages.`);return true; }
    if (['lock','unlock','hide','unhide'].includes(action)) { if(!actor.permissions.has(PermissionFlagsBits.ManageChannels)||!message.guild.members.me?.permissionsIn(message.channel).has(PermissionFlagsBits.ManageChannels)){await reply(message,'error','Permission manquante','L’utilisateur et le bot doivent avoir **Gérer les salons**.');return true;}const everyone=message.guild.roles.everyone;const update={};if(action==='lock')update.SendMessages=false;if(action==='unlock')update.SendMessages=null;if(action==='hide')update.ViewChannel=false;if(action==='unhide')update.ViewChannel=null;await message.channel.permissionOverwrites.edit(everyone,update,`Action ${action} par ${message.author.tag}`);await writeCase({message,store,action,targetName:`#${message.channel.name}`,reason:'Modification des permissions du salon'});await reply(message,'success','Salon actualisé',`Action **${action}** appliquée dans ${message.channel}.`);return true; }
    if(action==='topic'){if(!actor.permissions.has(PermissionFlagsBits.ManageChannels)||!message.guild.members.me?.permissionsIn(message.channel).has(PermissionFlagsBits.ManageChannels)){await reply(message,'error','Permission manquante','L’utilisateur et le bot doivent avoir **Gérer les salons**.');return true;}const text=args.join(' ').trim();if(text.length>1024){await reply(message,'error','Sujet trop long','Le sujet doit faire 1024 caractères maximum.');return true;}await message.channel.setTopic(text||null);await writeCase({message,store,action,targetName:`#${message.channel.name}`,reason:'Sujet du salon actualisé'});await reply(message,'success','Sujet actualisé',text||'Sujet supprimé.');return true;}

    if(['roleadd','roleremove','nick','resetnick'].includes(action)){const target=targetMember(message);if(!target){await reply(message,'error','Membre requis',`Utilisation : \`${prefix}${action} @membre${action.startsWith('role')?' @rôle':''}\`.`);return true;}if(!canActOn(actor,target)){await reply(message,'error','Hiérarchie de rôles','La cible doit être sous ton rôle le plus élevé.');return true;}if(action.startsWith('role')){const role=roleTarget(message);if(!role){await reply(message,'error','Rôle requis','Mentionne le rôle à modifier.');return true;}if(role.managed||role.id===message.guild.id||role.position>=message.guild.members.me.roles.highest.position||role.position>=actor.roles.highest.position){await reply(message,'error','Rôle protégé','Ce rôle est géré ou dépasse la hiérarchie autorisée.');return true;}if(!actor.permissions.has(PermissionFlagsBits.ManageRoles)||!message.guild.members.me.permissions.has(PermissionFlagsBits.ManageRoles)){await reply(message,'error','Permission manquante','L’utilisateur et le bot doivent avoir **Gérer les rôles**.');return true;}if(action==='roleadd')await target.roles.add(role,`Attribué par ${message.author.tag}`);else await target.roles.remove(role,`Retiré par ${message.author.tag}`);await writeCase({message,store,action,targetId:target.id,targetName:target.user.tag,reason:`${role.name} (${role.id})`});await reply(message,'success','Rôle actualisé',`${role} · ${target}.`);return true;}if(!actor.permissions.has(PermissionFlagsBits.ManageNicknames)||!message.guild.members.me.permissions.has(PermissionFlagsBits.ManageNicknames)){await reply(message,'error','Permission manquante','L’utilisateur et le bot doivent avoir **Gérer les pseudos**.');return true;}const nickname=action==='resetnick'?null:args.slice(1).join(' ').trim();if(action==='nick'&&(!nickname||nickname.length>32)){await reply(message,'error','Pseudo invalide',`Utilisation : \`${prefix}nick @membre <pseudo de 1 à 32 caractères>\`.`);return true;}await target.setNickname(nickname,`Modifié par ${message.author.tag}`);await writeCase({message,store,action,targetId:target.id,targetName:target.user.tag,reason:nickname||'Pseudo réinitialisé'});await reply(message,'success','Pseudo actualisé',`${target.user.tag} · ${nickname||'pseudo réinitialisé'}.`);return true;}
    if(action==='roleinfo'||action==='rolelist'){if(action==='rolelist'){const roles=[...message.guild.roles.cache.values()].filter(role=>role.id!==message.guild.id).sort((a,b)=>b.position-a.position).slice(0,40);await reply(message,'info','Rôles du serveur',roles.length?roles.map(role=>`• ${role} · ${role.members.size} membre(s)`).join('\n'):'Aucun rôle.');return true;}const role=roleTarget(message)||message.guild.roles.cache.find(item=>item.name.toLowerCase()===args.join(' ').toLowerCase());if(!role){await reply(message,'error','Rôle introuvable','Mentionne un rôle ou indique son nom exact.');return true;}await reply(message,'info',`Rôle · ${role.name}`,`ID : \`${role.id}\` · Position : **${role.position}** · Membres : **${role.members.size}**\nMentionnable : **${role.mentionable?'oui':'non'}** · Géré : **${role.managed?'oui':'non'}**`);return true;}

    if(['rolecreate','roledelete','rolecolor','rolename','rolehoist','rolementionable'].includes(action)){
      if(!actor.permissions.has(PermissionFlagsBits.ManageRoles)||!message.guild.members.me?.permissions.has(PermissionFlagsBits.ManageRoles)){await reply(message,'error','Permission requise','L’utilisateur et le bot doivent avoir **Gérer les rôles**.');return true;}
      if(action==='rolecreate'){const name=args.join(' ').trim();if(name.length<2||name.length>100){await reply(message,'error','Nom invalide',`Utilisation : \`${prefix}rolecreate <nom de rôle>\`.`);return true;}const role=await message.guild.roles.create({name,permissions:[],reason:`Créé par ${message.author.tag}`});await writeCase({message,store,action,targetName:role.name,reason:`Rôle ${role.id} créé`});await reply(message,'success','Rôle créé',`${role} · sans permissions privilégiées.`);return true;}
      const role=roleTarget(message);if(!role||role.id===message.guild.id||role.managed||role.position>=message.guild.members.me.roles.highest.position||role.position>=actor.roles.highest.position){await reply(message,'error','Rôle invalide','Mentionne un rôle non géré placé sous ta hiérarchie et celle du bot.');return true;}
      if(action==='roledelete'){
        const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`modrole:${message.id}:yes`).setLabel('Supprimer ce rôle').setStyle(ButtonStyle.Danger),new ButtonBuilder().setCustomId(`modrole:${message.id}:no`).setLabel('Annuler').setStyle(ButtonStyle.Secondary));const prompt=await message.channel.send({embeds:[makeEmbed({tone:'moderation',title:'Confirmer la suppression',description:`Supprimer définitivement **${role.name}** ? Ses attributions seront retirées.`})],components:[row]});const collector=prompt.createMessageComponentCollector({time:20_000,filter:i=>i.customId.startsWith(`modrole:${message.id}:`)});collector.on('collect',async i=>{if(i.user.id!==message.author.id)return i.reply({content:'Seule la personne ayant lancé la commande peut confirmer.',flags:64});if(!i.memberPermissions?.has(PermissionFlagsBits.ManageRoles))return i.reply({content:'Permission Gérer les rôles requise.',flags:64});if(i.customId.endsWith(':no')){await i.update({embeds:[makeEmbed({tone:'info',title:'Suppression annulée'})],components:[]});return collector.stop();}await i.deferUpdate();try{if(!message.guild.members.me?.permissions.has(PermissionFlagsBits.ManageRoles)||role.position>=message.guild.members.me.roles.highest.position||role.position>=i.member.roles.highest.position||role.managed)throw new Error('Permission ou hiérarchie modifiée');await role.delete(`Supprimé par ${message.author.tag}`);await writeCase({message,store,action,targetName:role.name,reason:`Rôle ${role.id} supprimé`});await prompt.edit({embeds:[makeEmbed({tone:'success',title:'Rôle supprimé',description:role.name})],components:[]});}catch(error){await prompt.edit({embeds:[makeEmbed({tone:'error',title:'Suppression impossible',description:'Vérifie la hiérarchie et réessaie.'})],components:[]}).catch(()=>{});}collector.stop('done');});return true;
      }
      let patch={};if(action==='rolecolor'){const color=args[1];if(!/^#[\da-f]{6}$/i.test(color||'')){await reply(message,'error','Couleur invalide',`Utilisation : \`${prefix}rolecolor @rôle #8B7CFF\`.`);return true;}patch.color=Number.parseInt(color.slice(1),16);}else if(action==='rolename'){const name=args.slice(1).join(' ').trim();if(!name||name.length>100){await reply(message,'error','Nom invalide','Le nom doit faire de 1 à 100 caractères.');return true;}patch.name=name;}else{const state=args[1]?.toLowerCase();if(!['on','off'].includes(state)){await reply(message,'error','Valeur invalide',`Utilisation : \`${prefix}${action} @rôle on|off\`.`);return true;}patch[action==='rolehoist'?'hoist':'mentionable']=state==='on';}await role.edit(patch,`Modifié par ${message.author.tag}`);await writeCase({message,store,action,targetName:role.name,reason:JSON.stringify(patch)});await reply(message,'success','Rôle actualisé',`**${role.name}** · ${action}.`);return true;
    }

    if(['automod','antispam','antilink','blockedword','whitelist'].includes(action)){
      if(!actor.permissions.has(PermissionFlagsBits.ManageGuild)){await reply(message,'error','Permission requise','Ces réglages demandent **Gérer le serveur**.');return true;}
      const settings=store.getGuild(message.guildId);
      if(['automod','antispam','antilink'].includes(action)){const state=args[0]?.toLowerCase();if(!['on','off'].includes(state)){await reply(message,'error','Valeur invalide',`Utilisation : \`${prefix}${action} on|off\`.`);return true;}const patch=action==='automod'?{moderationEnabled:state==='on'}:action==='antispam'?{antiSpamEnabled:state==='on'}:{antiDiscordLinksEnabled:state==='on'};store.saveGuild(message.guildId,patch);await writeCase({message,store,action,targetName:'Réglage serveur',reason:state});await reply(message,'success','Protection actualisée',`**${action}** : ${state==='on'?'activée':'désactivée'}.`);return true;}
      if(action==='blockedword'){const op=args[0]?.toLowerCase(),word=args.slice(1).join(' ').trim().toLocaleLowerCase('fr');let words=Array.isArray(settings.blockedWords)?settings.blockedWords:[];if(op==='list'){await reply(message,'info','Termes filtrés',words.length?words.map(item=>`• ${item}`).join('\n'):'Aucun terme configuré.');return true;}if(!['add','remove'].includes(op)||!word||word.length>80){await reply(message,'error','Arguments invalides',`Utilisation : \`${prefix}blockedword add|remove|list <mot>\`.`);return true;}if(op==='add'){if(!words.includes(word))words=[...words,word].slice(-50);}else words=words.filter(item=>item!==word);store.saveGuild(message.guildId,{blockedWords:words});await writeCase({message,store,action,targetName:'Termes filtrés',reason:`${op} · ${word}`});await reply(message,'success','Filtre actualisé',`Terme **${word}** ${op==='add'?'ajouté':'retiré'}.`);return true;}
      const [kind,op]=args.map(value=>value.toLowerCase());const mention=kind==='user'?message.mentions.users.first():kind==='channel'?message.mentions.channels.first():null;const key=kind==='user'?'moderationWhitelistUserIds':kind==='channel'?'moderationWhitelistChannelIds':null;if(!key||!['add','remove'].includes(op)||!mention){await reply(message,'error','Arguments invalides',`Utilisation : \`${prefix}whitelist user|channel add|remove <mention>\`.`);return true;}let ids=Array.isArray(settings[key])?settings[key]:[];if(op==='add')ids=[...new Set([...ids,mention.id])].slice(-100);else ids=ids.filter(id=>id!==mention.id);store.saveGuild(message.guildId,{[key]:ids});await writeCase({message,store,action,targetName:kind,reason:`${op} · ${mention.id}`});await reply(message,'success','Liste blanche actualisée',`${mention} ${op==='add'?'ajouté(e)':'retiré(e)'}.`);return true;
    }

    if(action==='checkperms'){const target=targetMember(message)||actor;await reply(message,'info',`Permissions · ${target.user.tag}`,target.permissions.toArray().map(value=>`• ${value}`).join('\n').slice(0,3500)||'Aucune permission spéciale.');return true;}
    if(action==='accountage'){const target=targetMember(message);if(!target){await reply(message,'error','Membre requis',`Utilisation : \`${prefix}accountage @membre\`.`);return true;}const days=Math.floor((Date.now()-target.user.createdTimestamp)/86_400_000);await reply(message,days<7?'moderation':'info','Ancienneté du compte',`${target.user.tag} · compte créé <t:${Math.floor(target.user.createdTimestamp/1000)}:R> · **${days} jours**.`);return true;}
    if(action==='checkuser'){const target=targetMember(message);if(!target){await reply(message,'error','Membre requis',`Utilisation : \`${prefix}checkuser @membre\`.`);return true;}const warnings=store.listWarnings(message.guildId).filter(row=>row.memberId===target.id).length,cases=store.listModCases(message.guildId,target.id).length,notes=store.listModNotes(message.guildId,target.id).length;await reply(message,'info',`Dossier · ${target.user.tag}`,`Avertissements actifs : **${warnings}**\nCas modération : **${cases}**\nNotes internes : **${notes}**\nCompte créé <t:${Math.floor(target.user.createdTimestamp/1000)}:R> · membre depuis <t:${Math.floor(target.joinedTimestamp/1000)}:R>.`);return true;}
    if(action==='whoismod'){const members=message.guild.members.cache.filter(member=>member.permissions.has(PermissionFlagsBits.Administrator)||member.permissions.has(PermissionFlagsBits.ManageMessages)||member.permissions.has(PermissionFlagsBits.ModerateMembers)).first(20);await reply(message,'info','Équipe de modération',members.length?members.map(member=>`• ${member.user.tag}`).join('\n'):'Aucun membre en cache avec ces permissions.');return true;}
    if(['setmodlog','setmsglog','setvoicelog','setjoinlog','setleavelog','setrolelog','setserverlog'].includes(action)){if(!actor.permissions.has(PermissionFlagsBits.ManageGuild)){await reply(message,'error','Permission requise','Cette configuration demande **Gérer le serveur**.');return true;}const channel=message.mentions.channels.first();const perms=channel?.permissionsFor(message.guild.members.me);if(!channel?.isTextBased()||!perms?.has(PermissionFlagsBits.SendMessages)||!perms?.has(PermissionFlagsBits.EmbedLinks)){await reply(message,'error','Salon invalide','Mentionne un salon où le bot peut envoyer des messages et des embeds.');return true;}const key={setmodlog:'modLogChannelId',setmsglog:'messageLogChannelId',setvoicelog:'voiceLogChannelId',setjoinlog:'joinLogChannelId',setleavelog:'leaveLogChannelId',setrolelog:'roleLogChannelId',setserverlog:'logChannelId'}[action];store.saveGuild(message.guildId,{[key]:channel.id});await reply(message,'success','Journal configuré',`**${action}** → ${channel}.`);return true;}
    if(action==='disablelog'){if(!actor.permissions.has(PermissionFlagsBits.ManageGuild)){await reply(message,'error','Permission requise','Cette configuration demande **Gérer le serveur**.');return true;}const type=args[0]?.toLowerCase();const keys={mod:'modLogChannelId',messages:'messageLogChannelId',voice:'voiceLogChannelId',joins:'joinLogChannelId',leaves:'leaveLogChannelId',roles:'roleLogChannelId',server:'logChannelId'};if(!keys[type]){await reply(message,'error','Journal requis',`Utilisation : \`${prefix}disablelog mod|messages|voice|joins|leaves|roles|server\`.`);return true;}store.saveGuild(message.guildId,{[keys[type]]:''});await reply(message,'success','Journal désactivé',`Journal **${type}** désactivé.`);return true;}
    if(action==='logstatus'){const cfg=store.getGuild(message.guildId),rows=[['Modération',cfg.modLogChannelId],['Messages',cfg.messageLogChannelId],['Vocal',cfg.voiceLogChannelId],['Arrivées',cfg.joinLogChannelId],['Départs',cfg.leaveLogChannelId],['Rôles',cfg.roleLogChannelId],['Général',cfg.logChannelId]];await reply(message,'info','Journaux configurés',rows.map(([name,id])=>`**${name}** : ${id?`<#${id}>`:'désactivé'}`).join('\n'));return true;}
    if(action==='banlist'||action==='recentbans'){if(!actor.permissions.has(PermissionFlagsBits.BanMembers)||!message.guild.members.me?.permissions.has(PermissionFlagsBits.BanMembers)){await reply(message,'error','Permission requise','L’utilisateur et le bot doivent avoir **Bannir des membres**.');return true;}const bans=await message.guild.bans.fetch({limit:action==='banlist'?100:Math.min(Math.max(Number(args[0])||10,1),20)});await reply(message,'info','Bannissements',bans.size?[...bans.values()].slice(0,20).map(ban=>`• ${ban.user.tag} · ${ban.user.id}${ban.reason?` · ${ban.reason.slice(0,80)}`:''}`).join('\n'):'Aucun bannissement.');return true;}
    if(action==='raidmode'){if(!actor.permissions.has(PermissionFlagsBits.ManageGuild)||!actor.permissions.has(PermissionFlagsBits.ManageChannels)){await reply(message,'error','Permission requise','Le mode raid demande **Gérer le serveur** et **Gérer les salons**.');return true;}const mode=args[0]?.toLowerCase();if(!['on','off'].includes(mode)){await reply(message,'error','Mode invalide',`Utilisation : \`${prefix}raidmode on|off\`.`);return true;}if(!message.guild.members.me?.permissionsIn(message.channel).has(PermissionFlagsBits.ManageChannels)){await reply(message,'error','Permission du bot manquante','Le bot doit pouvoir modifier le mode lent.');return true;}const settings=store.getGuild(message.guildId),channelId=message.channelId,previous={...(settings.raidModeChannels||{})};let seconds;if(mode==='on'){if(!Object.hasOwn(previous,channelId))previous[channelId]=message.channel.rateLimitPerUser;seconds=10;}else{if(!Object.hasOwn(previous,channelId)){await reply(message,'info','Mode raid inactif','Aucun mode raid local à rétablir dans ce salon.');return true;}seconds=previous[channelId];delete previous[channelId];}await message.channel.setRateLimitPerUser(seconds,`Mode raid ${mode} par ${message.author.tag}`);store.saveGuild(message.guildId,{raidModeChannels:previous,raidMode:Object.keys(previous).length>0});await writeCase({message,store,action,targetName:`#${message.channel.name}`,reason:`Mode raid ${mode} · mode lent ${seconds}s`});await reply(message,'success',`Mode raid ${mode==='on'?'activé':'désactivé'}`,`Mode lent ${mode==='on'?'réglé à 10 secondes':`rétabli à ${seconds} seconde(s)`}.`);return true;}
  } catch (error) {
    console.error(`[moderation:${action}]`, error.message);
    await reply(message,'error','Action impossible','Discord a refusé cette action ou la cible a changé. Vérifie les permissions et la hiérarchie du bot.');
  }
  return true;
}

function getModerationCatalog(prefix = '!') {
  return moderationCommands.map(([name,category,syntax,description])=>({category:`Modération · ${category}`,name:`${prefix}${name}`,syntax:syntax.replaceAll('!',prefix),description,state:'Staff requis',type:'prefix'}));
}

module.exports = { handleModerationCommand, getModerationCatalog, moderationCommands, durationMs };
