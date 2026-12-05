const { Client, GatewayIntentBits, Events, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionFlagsBits, MessageFlags } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
fs.mkdirSync(path.join(__dirname, '..', 'data'), { recursive: true });
const { config, validateRuntime } = require('./config');
const configError = validateRuntime();
if (configError) {
  console.error(configError);
  process.exit(1);
}
const store = require('./store');
const commands = require('./commands');
const { SOCIAL_COMMANDS, SOCIAL_PHRASES } = require('./social-commands');
const { handlePrefixCommand } = require('./prefix-commands');
const { handleTeamCommand } = require('./team-tools');
const { handleModerationCommand } = require('./moderation');
const { handleExtendedCommand } = require('./extended-commands');
const { handleGamesCommand } = require('./games-commands');
const { handleMusicCommand } = require('./music-commands');
const { handleCommunityCommand, handleCommunityEventInteraction } = require('./community-commands');
const { makeEmbed } = require('./discord-embeds');

const web = require('./web');

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildPresences, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent, GatewayIntentBits.GuildVoiceStates] });
const processStartedAt = Date.now();
const scheduledAnnouncementsInFlight = new Set();
const temporaryBansInFlight = new Set();
let scheduleStartupGuardApplied = false;
async function getSocialGif(category) {
  const categories = { kiss:'kiss', hug:'hug', pat:'pat', slap:'slap', cuddle:'cuddle', poke:'poke', blush:'blush', smile:'smile', wave:'wave' };
  const safeCategory = categories[category] || 'hug';
  const fallbackCategory = ({ kiss:'blowkiss', hug:'cuddle', pat:'hug', slap:'bonk', cuddle:'hug', poke:'smile', blush:'smile', smile:'wave', wave:'smile' })[safeCategory] || 'hug';
  const sources = [
    async () => { const r=await fetch(`https://nekos.best/api/v2/${safeCategory}`,{headers:{'User-Agent':'ANG3L-Manager/1.0 (Discord social reactions)'},signal:AbortSignal.timeout(1300)});if(!r.ok)return null;const j=await r.json();const u=j.results?.[0]?.url;return typeof u==='string'&&/^https:\/\/nekos\.best\/api\/v2\/[a-z]+\/[a-f0-9-]+\.gif$/i.test(u)?u:null; },
    async () => { const r=await fetch(`https://api.waifu.pics/sfw/${safeCategory}`,{headers:{'User-Agent':'ANG3L-Manager/1.0 (Discord social reactions)'},signal:AbortSignal.timeout(1300)});if(!r.ok)return null;const j=await r.json();const u=j.url;return typeof u==='string'&&/^https:\/\/i\.waifu\.pics\/[a-z0-9-]+\.gif$/i.test(u)?u:null; },
    async () => { const r=await fetch(`https://nekos.best/api/v2/${fallbackCategory}`,{headers:{'User-Agent':'ANG3L-Manager/1.0 (Discord social reactions)'},signal:AbortSignal.timeout(1300)});if(!r.ok)return null;const j=await r.json();const u=j.results?.[0]?.url;return typeof u==='string'&&/^https:\/\/nekos\.best\/api\/v2\/[a-z]+\/[a-f0-9-]+\.gif$/i.test(u)?u:null; },
  ];
  for(const source of sources){try{const url=await source();if(url)return url;}catch(error){console.warn(`[social-gif] ${safeCategory} source unavailable: ${error.message}`);}}
  return null;
}
const spamHistory = new Map();
const moderationNoticeAt = new Map();
const xpCooldown = new Map();
const tempVoiceChannels = new Set();
store.all();

async function log(guild, message, color = 0x8f71ed, type = 'server') {
  const settings = store.getGuild(guild.id);
  const keys = { messages:'messageLogChannelId', voice:'voiceLogChannelId', joins:'joinLogChannelId', leaves:'leaveLogChannelId', roles:'roleLogChannelId' };
  const key = keys[type];
  const channelId = key && Object.hasOwn(settings,key) ? settings[key] : settings.logChannelId;
  if (!channelId) return;
  const channel = await guild.channels.fetch(channelId).catch(() => null);
  if (channel?.isTextBased()) await channel.send({ embeds: [new EmbedBuilder().setColor(color).setDescription(message).setTimestamp()] }).catch(() => {});
}
function recordTicketActivity(guildId, action, memberName, reason) { store.addActivity({guildId,action,detail:`${memberName} · ${reason}`,createdAt:new Date().toISOString()}); }

client.once(Events.ClientReady, (ready) => console.log(`Bot connecté : ${ready.user.tag}`));

async function refreshGuildCounters(guild){const cfg=store.getGuild(guild.id);for(const [key,label,count] of [['memberCountChannelId','Membres',guild.memberCount||0],['voiceCountChannelId','En ligne vocal',guild.voiceStates.cache.filter(s=>!s.member?.user.bot&&s.channelId).size]]){if(!cfg[key])continue;const channel=await guild.channels.fetch(cfg[key]).catch(()=>null);if(channel?.type===ChannelType.GuildVoice){const next=`${label} · ${count}`.slice(0,100);if(channel.name!==next)await channel.setName(next).catch(()=>{});}}}
client.once(Events.ClientReady,async ready=>{let statusSet=false;for(const guild of ready.guilds.cache.values()){await refreshGuildCounters(guild);const cfg=store.getGuild(guild.id);if(cfg.botStatus&&!statusSet){ready.user.setActivity(cfg.botStatus);statusSet=true;}if(cfg.tempVoiceCategoryId){for(const channel of guild.channels.cache.values()){if(channel.parentId===cfg.tempVoiceCategoryId&&channel.type===ChannelType.GuildVoice&&channel.name.startsWith('Vocal · ')){tempVoiceChannels.add(channel.id);if(channel.members.size===0){tempVoiceChannels.delete(channel.id);await channel.delete('Nettoyage vocal temporaire après redémarrage').catch(()=>{});}}}}}});

client.on(Events.GuildMemberAdd, async (member) => {
  const settings = store.getGuild(member.guild.id);
  for (const roleId of settings.autoRoleIds || []) { const role = await member.guild.roles.fetch(roleId).catch(() => null); if (role?.editable && role.position < member.guild.members.me.roles.highest.position) await member.roles.add(role, 'Rôle automatique Ang3l Manager').catch(() => {}); }
  if (settings.welcomeChannelId && settings.welcomeMessage) {
    const channel = await member.guild.channels.fetch(settings.welcomeChannelId).catch(() => null);
    const content = settings.welcomeMessage.replaceAll('{user}', `<@${member.id}>`).replaceAll('{server}', member.guild.name).replaceAll('{memberCount}', String(member.guild.memberCount));
    if (channel?.isTextBased()) {const embed=new EmbedBuilder().setColor(Number.parseInt((settings.welcomeColor||'#806bff').slice(1),16)).setTitle('✨ Bienvenue dans la communauté !').setDescription(content).setThumbnail(member.user.displayAvatarURL({extension:'png',size:256})).addFields({name:'Membres',value:String(member.guild.memberCount),inline:true}).setTimestamp();await channel.send({embeds:[embed],allowedMentions:{users:[member.id]}}).catch(()=>{});}
  }
  await refreshGuildCounters(member.guild);
  await log(member.guild, `👋 ${member.user.tag} a rejoint le serveur (${member.guild.memberCount} membres).`, 0x50d5a0, 'joins');
});

client.on(Events.GuildMemberRemove, async member => {const cfg=store.getGuild(member.guild.id);if(cfg.leaveChannelId){const channel=await member.guild.channels.fetch(cfg.leaveChannelId).catch(()=>null);if(channel?.isTextBased())await channel.send({embeds:[new EmbedBuilder().setColor(Number.parseInt((cfg.welcomeColor||'#806bff').slice(1),16)).setTitle('Un membre nous quitte').setDescription(`**${member.user.tag}** a quitté le serveur.`).setThumbnail(member.user.displayAvatarURL({extension:'png',size:128})).setTimestamp()],allowedMentions:{parse:[]}}).catch(()=>{});}await refreshGuildCounters(member.guild);await log(member.guild, `↗ ${member.user.tag} a quitté le serveur.`, 0xf39c5a, 'leaves');});
client.on(Events.GuildMemberUpdate,async(before,after)=>{const added=after.roles.cache.filter(r=>!before.roles.cache.has(r.id)),removed=before.roles.cache.filter(r=>!after.roles.cache.has(r.id));if(added.size||removed.size)await log(after.guild,`Rôles de ${after.user.tag} modifiés. Ajoutés : ${added.map(r=>r.name).join(', ')||'aucun'} · Retirés : ${removed.map(r=>r.name).join(', ')||'aucun'}`,0x8f71ed,'roles');});
client.on(Events.VoiceStateUpdate,async(before,after)=>{const guild=after.guild||before.guild;await refreshGuildCounters(guild);const cfg=store.getGuild(guild.id);if(after.channelId&&after.channelId===cfg.joinToCreateChannelId&&after.member&&!after.member.user.bot){try{const channel=await guild.channels.create({name:`Vocal · ${after.member.displayName}`.slice(0,100),type:ChannelType.GuildVoice,parent:cfg.tempVoiceCategoryId||undefined,permissionOverwrites:[{id:after.member.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.Connect]}]});tempVoiceChannels.add(channel.id);await after.member.voice.setChannel(channel);}catch(error){console.error('Création vocal temporaire:',error.message);}}const departed=before.channel;if(departed&&tempVoiceChannels.has(departed.id)&&departed.members.size===0){tempVoiceChannels.delete(departed.id);await departed.delete('Salon vocal temporaire vide').catch(()=>{});}if(after.member&&!after.member.user.bot&&before.channelId!==after.channelId)await log(guild,`🔊 ${after.member.user.tag} · ${before.channel?.name||'déconnecté'} → ${after.channel?.name||'déconnecté'}`,0x8f71ed,'voice');});
client.on(Events.MessageDelete, (message) => {
  if (!message.guild || message.author?.bot) return;
  log(message.guild, `🗑️ Message supprimé dans <#${message.channelId}> par ${message.author?.tag || 'un membre'} : ${(message.content || '[contenu non disponible]').slice(0, 700)}`, 0xff6b82, 'messages');
});
client.on(Events.MessageUpdate, (before, after) => {
  if (!after.guild || after.author?.bot || before.content === after.content) return;
  log(after.guild, `✏️ Message modifié dans <#${after.channelId}> par ${after.author?.tag} : ${(before.content || '').slice(0, 300)} → ${(after.content || '').slice(0, 300)}`, 0xf0b85b, 'messages');
});

client.on(Events.MessageCreate, async (message) => {
  if (!message.guild || message.author.bot) return;
  const settings = store.getGuild(message.guild.id);
  if(settings.xpEnabled){const key=`${message.guild.id}:${message.author.id}`,now=Date.now();if(now-(xpCooldown.get(key)||0)>60_000){xpCooldown.set(key,now);const prior=store.getXP(message.guild.id,message.author.id);const earned=store.addXP(message.guild.id,message.author.id,message.author.tag,Math.floor(Math.random()*11)+10);if(earned.level>prior.level){await message.channel.send({content:`✨ ${message.author}, tu passes au niveau **${earned.level}** !`,allowedMentions:{users:[message.author.id]}}).catch(()=>{});for(const reward of settings.xpRewards||[]){if(message.member&&Number(reward.level)<=earned.level&&reward.roleId&&!message.member.roles.cache.has(reward.roleId)){const role=await message.guild.roles.fetch(reward.roleId).catch(()=>null);if(role?.editable&&message.member.manageable&&role.position<message.guild.members.me.roles.highest.position)await message.member.roles.add(role,'Récompense de niveau ANG3L').catch(()=>{});}}}}}
  if (!settings.moderationEnabled) return;
  if ((settings.moderationWhitelistUserIds || []).includes(message.author.id) || (settings.moderationWhitelistChannelIds || []).includes(message.channelId)) return;
  const normalized = message.content.toLocaleLowerCase('fr');
  const blacklisted = Array.isArray(settings.moderationBlacklistUserIds) && settings.moderationBlacklistUserIds.includes(message.author.id);
  const blocked = blacklisted || (Array.isArray(settings.blockedWords) && settings.blockedWords.some((word) => word && normalized.includes(String(word).toLocaleLowerCase('fr'))));
  const blockedDiscordInvite = Boolean(settings.antiDiscordLinksEnabled && /https?:\/\/(?:www\.)?(?:discord\.gg|discord(?:app)?\.com\/invite)\/[\w-]+/i.test(message.content));
  const now = Date.now();
  const key = `${message.guild.id}:${message.author.id}`;
  const recent = (spamHistory.get(key) || []).filter((time) => now - time < 8000);
  recent.push(now); spamHistory.set(key, recent);
  const spam = settings.antiSpamEnabled && recent.length >= 6;
  if ((blocked || blockedDiscordInvite || spam) && message.guild.members.me?.permissions.has(PermissionFlagsBits.ManageMessages)) {
    await message.delete().catch(() => {});
    const lastNotice = moderationNoticeAt.get(key) || 0;
    if (now - lastNotice > 15_000) {
      moderationNoticeAt.set(key, now);
      const why = blacklisted ? 'un compte bloqué par le staff' : blocked ? 'un terme filtré' : blockedDiscordInvite ? 'un lien d’invitation Discord' : 'un envoi répété trop rapide';
      const warning = await message.channel.send({ content: `<@${message.author.id}>, ton message a été retiré car il contient ${why}.`, allowedMentions: { users: [message.author.id] } }).catch(() => null);
      if (warning) setTimeout(() => warning.delete().catch(() => {}), 7000);
      await log(message.guild, `🛡️ Message de ${message.author.tag} retiré (${why}) dans <#${message.channelId}>.`, 0xff6b82);
    }
  }
});

client.on(Events.MessageCreate, async (message) => {
  if (!message.guild || message.author.bot) return;
  const settings = store.getGuild(message.guild.id);
  const socialMatch = message.content.trim().match(/^!([a-z0-9_-]+)(?:\s|$)/i);
  const socialCommand = socialMatch && socialMatch[1].toLowerCase();
  if (socialCommand && Object.hasOwn(SOCIAL_COMMANDS, socialCommand)) {
    console.info(`[social] command received guild=${message.guildId} command=!${socialCommand} author=${message.author.id}`);
    try {
      if (settings.socialCommandsEnabled === false) {
        const disabled = new EmbedBuilder().setColor(0x0B0B0F).setTitle('Commandes sociales désactivées').setDescription('Le module est actuellement désactivé dans ANG3L MANAGER.').setTimestamp();
        await message.reply({ embeds: [disabled], allowedMentions: { repliedUser: false } });
        console.info(`[social] module disabled command=!${socialCommand} guild=${message.guildId}`);
        return;
      }
      const allowedRoles = settings.socialRoleIds || [];
      if (allowedRoles.length && !message.member?.roles.cache.some(role => allowedRoles.includes(role.id))) {
        await message.reply({ content: 'Cette commande est réservée aux rôles configurés.', allowedMentions: { repliedUser: false } });
        console.info(`[social] command denied by role policy command=!${socialCommand} author=${message.author.id}`);
        return;
      }
      const mentionedMember = message.mentions.members.first();
      const mentionedUser = message.mentions.users.first();
      const target = mentionedMember || mentionedUser || message.member;
      const authorName = String(message.member?.displayName || message.author.username || 'Membre').slice(0, 80);
      const targetName = String(mentionedMember?.displayName || mentionedUser?.globalName || mentionedUser?.username || 'la communauté').slice(0, 80);
      const [, defaultCategory] = SOCIAL_COMMANDS[socialCommand];
      const phrasePool = SOCIAL_PHRASES[socialCommand][mentionedUser ? 'target' : 'room'];
      const phrase = phrasePool[Math.floor(Math.random() * phrasePool.length)];
      const body = `${authorName} ${phrase.replaceAll('{target}', targetName)}.`.slice(0, 3500);
      const embed = new EmbedBuilder().setColor(0x0B0B0F).setDescription(body).setAuthor({ name: authorName, iconURL: message.author.displayAvatarURL({ extension: 'png', size: 128 }) }).setFooter({ text: 'ANG3L · Réaction sociale' }).setTimestamp();
      const channel = settings.socialChannelId ? await message.guild.channels.fetch(settings.socialChannelId).catch(error => { console.warn(`[social] configured channel unavailable; replying in source channel: ${error.message}`); return null; }) : null;
      const output = channel?.isTextBased() ? channel : message.channel;
      const sent = await output.send({ embeds: [embed], allowedMentions: { users: [message.author.id, ...(target ? [target.id] : [])] } });
      console.info(`[social] command replied guild=${message.guildId} command=!${socialCommand} channel=${output.id}`);
      getSocialGif(defaultCategory).then(gif => gif ? sent.edit({ embeds: [EmbedBuilder.from(embed).setImage(gif)] }).catch(error => console.warn(`[social] GIF edit failed command=!${socialCommand}: ${error.message}`)) : console.warn(`[social] no GIF available command=!${socialCommand}; text embed kept`)).catch(error => console.error(`[social] GIF fallback error command=!${socialCommand}: ${error.stack || error.message}`));
    } catch (error) {
      console.error(`[social] command failed guild=${message.guildId} command=!${socialCommand}: ${error.stack || error.message}`);
      try {
        const rescueAuthor = String(message.member?.displayName || message.author.username || 'Membre').slice(0, 80);
        const rescue = new EmbedBuilder().setColor(0x0B0B0F).setDescription(`${rescueAuthor}, la réaction n’a pas pu être préparée.`).setFooter({ text: 'ANG3L · Réaction sociale' }).setTimestamp();
        await message.channel.send({ embeds: [rescue], allowedMentions: { parse: [] } });
        console.info(`[social] safe fallback embed sent command=!${socialCommand}`);
      } catch (replyError) {
        console.error(`[social] fallback embed failed command=!${socialCommand}: ${replyError.stack || replyError.message}`);
        try { await message.reply({ content: 'La réaction n’a pas pu être publiée dans ce salon.', allowedMentions: { repliedUser: false } }); }
        catch (finalError) { console.error(`[social] final fallback failed command=!${socialCommand}: ${finalError.stack || finalError.message}`); }
      }
    }
    return;
  }
  const keywordChannelIds=settings.keywordChannelIds||[];
  if((!keywordChannelIds.length||keywordChannelIds.includes(message.channelId))&&Array.isArray(settings.keywordReplies)){const content=message.content.toLocaleLowerCase('fr');const rule=settings.keywordReplies.find(item=>item.keyword&&content.includes(item.keyword));if(rule){await message.channel.send({content:rule.response,allowedMentions:{parse:[]}}).catch(error=>console.warn('[keyword-reply] failed:',error.message));return;}}
  const prefix = String(settings.prefix || '!');
  const custom = (settings.customCommands || []).find(item => message.content.toLowerCase() === `${prefix}${item.trigger}`.toLowerCase());
  if (custom) { await message.channel.send({ content: custom.response, allowedMentions: { parse: [] } }); return; }
  if (!message.content.startsWith(prefix)) return;
  const [rawCommand, ...args] = message.content.slice(prefix.length).trim().split(/\s+/);
  const command = (rawCommand || '').toLowerCase();
  const canModerate = message.member.permissions.has(PermissionFlagsBits.Administrator) || message.member.permissions.has(PermissionFlagsBits.ManageMessages);

  try {
    if (await handlePrefixCommand({ command, args, message, prefix, store, settings, pollComponents })) return;
    if (await handleTeamCommand({ command, args, message, prefix, store })) return;
    if (await handleModerationCommand({ command, args, message, prefix, store })) return;
    if (await handleExtendedCommand({ command, args, message, prefix, store })) return;
    if (await handleCommunityCommand({ command, args, message, prefix, store })) return;
    if (await handleGamesCommand({ command, args, message, prefix, store })) return;
    if (await handleMusicCommand({ command, args, message, prefix, store })) return;
    if (command === 'clear') {
      const amount = Number(args[0]);
      if (!canModerate) return message.reply({ embeds: [makeEmbed({ tone: 'moderation', title: 'Accès réservé à la modération', description: 'Cette commande demande **Gérer les messages**.' })], allowedMentions: { repliedUser: false } });
      if (!Number.isInteger(amount) || amount < 1 || amount > 100) return message.reply({ embeds: [makeEmbed({ tone: 'error', title: 'Quantité invalide', description: `Utilisation : \`${prefix}clear 1-100\` (maximum 100).` })], allowedMentions: { repliedUser: false } });
      if (!message.guild.members.me?.permissionsIn(message.channel).has(PermissionFlagsBits.ManageMessages)) return message.reply({ embeds: [makeEmbed({ tone: 'error', title: 'Permission du bot manquante', description: 'ANG3L MANAGER doit pouvoir gérer les messages dans ce salon.' })], allowedMentions: { repliedUser: false } });
      const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`clear:${message.id}:confirm`).setLabel(`Supprimer ${amount} messages`).setStyle(ButtonStyle.Danger),new ButtonBuilder().setCustomId(`clear:${message.id}:cancel`).setLabel('Annuler').setStyle(ButtonStyle.Secondary));
      const confirmation = await message.channel.send({ embeds: [makeEmbed({ tone: 'moderation', title: 'Confirmer le nettoyage', description: `ANG3L MANAGER supprimera jusqu’à **${amount}** messages récents. Les messages trop anciens sont ignorés par Discord.`, footer: 'Cette confirmation expire dans 20 secondes.' })], components: [row] });
      const collector = confirmation.createMessageComponentCollector({ time: 20_000, filter: interaction => interaction.customId.startsWith(`clear:${message.id}:`) });
      let cleanupRunning = false;
      collector.on('collect', async interaction => {
        if (interaction.user.id !== message.author.id) { await interaction.reply({ content: 'Seule la personne ayant lancé le nettoyage peut confirmer.', ephemeral: true }); return; }
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageMessages) && !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) { await interaction.reply({ content: 'Ta permission de modération a changé ; relance la commande si besoin.', ephemeral: true }); collector.stop('permission-lost'); return; }
        if (!message.guild.members.me?.permissionsIn(message.channel).has(PermissionFlagsBits.ManageMessages)) { await interaction.reply({ content: 'Le bot n’a plus la permission Gérer les messages dans ce salon.', ephemeral: true }); collector.stop('bot-permission-lost'); return; }
        if (interaction.customId.endsWith('cancel')) { await interaction.update({ embeds: [makeEmbed({ tone: 'info', title: 'Nettoyage annulé' })], components: [] }); collector.stop('cancelled'); return; }
        if (cleanupRunning) { await interaction.reply({ content: 'Le nettoyage est déjà en cours.', ephemeral: true }); return; }
        cleanupRunning = true;
        await interaction.deferUpdate();
        try {
          const deleted = await message.channel.bulkDelete(amount, true);
          store.addActivity({ guildId: message.guildId, actorId: message.author.id, actorName: message.author.tag, action: 'Messages effacés', detail: `${deleted.size} dans #${message.channel.name}`, createdAt: new Date().toISOString() });
          await confirmation.edit({ embeds: [makeEmbed({ tone: 'success', title: 'Salon nettoyé', description: `${deleted.size} message(s) supprimé(s).`, footer: 'ANG3L MANAGER · Modération' })], components: [] });
        } catch (error) {
          await confirmation.edit({ embeds: [makeEmbed({ tone: 'error', title: 'Nettoyage impossible', description: 'Vérifie les permissions du bot puis réessaie.' })], components: [] }).catch(() => {});
          console.warn('[clear] bulk delete failed:', error.message);
        }
        collector.stop('completed');
      });
      collector.on('end', (_, reason) => { if (reason === 'time') confirmation.edit({ embeds: [makeEmbed({ tone: 'info', title: 'Confirmation expirée' })], components: [] }).catch(() => {}); });
      return;
    }
    if (command === 'say') {
      if (!canModerate) return message.channel.send('Cette commande est réservée au staff.');
      const text = args.join(' ').trim();
      if (!text || text.length > 1800) return message.channel.send(`Utilisation : \`${prefix}say <texte>\`.`);
      await message.channel.send({ content: text, allowedMentions: { parse: [] } });
      store.addActivity({ guildId: message.guildId, actorId: message.author.id, actorName: message.author.tag, action: 'Message publié', detail: `#${message.channel.name}`, createdAt: new Date().toISOString() });
      return;
    }
    if(command==='warn'){if(!canModerate)return message.reply('Cette commande est réservée à la modération.');const target=message.mentions.members.first(),reason=args.slice(1).join(' ').trim();if(!target||!reason)return message.reply(`Usage : ${prefix}warn @membre motif`);const warning={id:crypto.randomUUID().slice(0,8),guildId:message.guildId,memberId:target.id,memberName:target.user.tag,reason:reason.slice(0,500),moderatorId:message.author.id,moderatorName:message.author.tag,createdAt:new Date().toISOString()};store.addWarning(warning);await message.channel.send(`⚠️ ${target} a reçu un avertissement. Référence : ${warning.id} — ${warning.reason}`);return;}
    if(command==='warns'){if(!canModerate)return message.reply('Cette commande est réservée à la modération.');const target=message.mentions.users.first();if(!target)return message.reply(`Usage : ${prefix}warns @membre`);const rows=store.listWarnings(message.guildId).filter(w=>w.memberId===target.id).slice(0,10);return message.reply({content:rows.length?rows.map(w=>`${w.id} · ${w.reason} · ${new Date(w.createdAt).toLocaleDateString('fr-FR')}`).join('\n'):'Aucun avertissement.',allowedMentions:{parse:[]}});}
    if(command==='unwarn'){if(!canModerate)return message.reply('Cette commande est réservée à la modération.');const removed=store.removeWarning(message.guildId,args[0]);return message.reply(removed?`Avertissement ${removed.id} retiré.`:`Avertissement introuvable. Usage : ${prefix}unwarn ID`);}
    if(command==='lock'||command==='unlock'){if(!canModerate)return message.reply('Cette commande est réservée à la modération.');const everyone=message.guild.roles.everyone;await message.channel.permissionOverwrites.edit(everyone,{SendMessages:command==='unlock'?null:false});return message.reply(command==='lock'?'🔒 Salon verrouillé.':'🔓 Salon déverrouillé.');}
    if(command==='slowmode'){if(!canModerate)return message.reply('Cette commande est réservée à la modération.');const seconds=Number(args[0]);if(!Number.isInteger(seconds)||seconds<0||seconds>21600)return message.reply(`Usage : ${prefix}slowmode 0-21600`);await message.channel.setRateLimitPerUser(seconds);return message.reply(`Mode lent réglé sur ${seconds} seconde(s).`);}
  } catch (error) {
    console.error('Erreur commande préfixée:', error.message);
    await message.reply({ embeds: [makeEmbed({ tone: 'error', title: 'Commande indisponible', description: 'La commande n’a pas pu aboutir. Réessaie dans un instant.', footer: 'ANG3L MANAGER · Aide' })], allowedMentions: { repliedUser: false } }).catch(() => {});
  }
});

function configuredTicketRoles(settings) { return [...new Set((Array.isArray(settings.ticketStaffRoleIds)?settings.ticketStaffRoleIds:[settings.ticketStaffRoleId]).filter(Boolean))]; }
function isTicketStaff(member, settings) { return Boolean(member?.permissions?.has(PermissionFlagsBits.Administrator) || configuredTicketRoles(settings).some(id=>member?.roles?.cache?.has(id))); }
async function ticketTranscript(channel) {
  const messages=await channel.messages.fetch({limit:100}).catch(()=>null);if(!messages)return [];
  return [...messages.values()].sort((a,b)=>a.createdTimestamp-b.createdTimestamp).map(message=>({author:message.author?.tag||'Utilisateur',authorId:message.author?.id,avatar:message.author?.displayAvatarURL({extension:'png',size:64}),createdAt:message.createdAt?.toISOString(),content:message.content||'',attachments:[...message.attachments.values()].map(file=>file.url)}));
}
function ticketSurveyRow(channelId){return new ActionRowBuilder().addComponents([1,2,3,4,5].map(value=>new ButtonBuilder().setCustomId(`ticket:rate:${channelId}:${value}`).setLabel(`${value} ⭐`).setStyle(ButtonStyle.Secondary)));}
function pollComponents(pollId,options){const buttons=options.map((option,index)=>new ButtonBuilder().setCustomId(`poll:${pollId}:${index}`).setLabel(option.slice(0,80)).setStyle(ButtonStyle.Secondary));const rows=[];for(let i=0;i<buttons.length;i+=5)rows.push(new ActionRowBuilder().addComponents(buttons.slice(i,i+5)));return rows;}
async function openTicket(interaction, reason='Support') {
  const settings=store.getGuild(interaction.guildId);const roles=configuredTicketRoles(settings);const limit=Number(settings.ticketMaxOpenPerMember||1);const open=store.listTickets(interaction.guildId).filter(t=>t.memberId===interaction.user.id&&['open','claimed'].includes(t.status));
  const legacyOpen=interaction.guild.channels.cache.find(channel=>channel.name===`ticket-${interaction.user.id}`);if(open.length>=limit||legacyOpen)return interaction.reply({content:`Tu as déjà atteint la limite de ${limit} ticket(s) ouvert(s)${legacyOpen?` : ${legacyOpen}`:''}.`,flags:MessageFlags.Ephemeral});
  const category=settings.ticketCategoryId?await interaction.guild.channels.fetch(settings.ticketCategoryId).catch(()=>null):null;if(settings.ticketCategoryId&&category?.type!==ChannelType.GuildCategory)return interaction.reply({content:'La catégorie de tickets configurée est inaccessible. Préviens un administrateur.',flags:MessageFlags.Ephemeral});
  const safeName=String(reason).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9-]/g,'-').replace(/-+/g,'-').slice(0,22)||'support';
  const overwrites=[{id:interaction.guild.roles.everyone.id,deny:[PermissionFlagsBits.ViewChannel]},{id:interaction.user.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory]},{id:client.user.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.ManageChannels]},...roles.map(id=>({id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory]}))];
  const channel=await interaction.guild.channels.create({name:`ticket-${safeName}-${interaction.user.username.toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,12)||interaction.user.id.slice(-6)}`.slice(0,90),type:ChannelType.GuildText,parent:category?.id,permissionOverwrites:overwrites,reason:`Ticket ${reason} ouvert par ${interaction.user.tag}`});
  const ticket={guildId:interaction.guildId,channelId:channel.id,channelName:channel.name,memberId:interaction.user.id,memberName:interaction.user.tag,memberAvatar:interaction.user.displayAvatarURL({extension:'png',size:64}),reason,status:'open',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),claimedBy:null,transcript:[]};store.saveTicket(ticket);
  recordTicketActivity(interaction.guildId,'Ticket ouvert',interaction.user.tag,reason);
  const embed=new EmbedBuilder().setColor(settings.ticketPanelColor||'#6C5CE7').setAuthor({name:'ANG3L • SUPPORT',iconURL:interaction.guild.iconURL()||client.user.displayAvatarURL()}).setTitle(`🎫 ${reason}`).setDescription(`Bonjour <@${interaction.user.id}>, bienvenue dans ton espace de support.\n\nDécris ta demande avec le plus de détails possible : ce que tu essayais de faire, ce qui s’est passé et les étapes déjà tentées. Un membre de l’équipe reviendra vers toi dès que possible.`).addFields({name:'📂 Catégorie',value:reason,inline:true},{name:'🟢 Statut',value:'En attente d’un membre du staff',inline:true},{name:'🔒 Espace privé',value:'Seuls toi et l’équipe autorisée peuvent consulter ce salon.',inline:false}).setFooter({text:'ANG3L MANAGER • Merci de patienter avec courtoisie',iconURL:interaction.guild.iconURL()||undefined}).setTimestamp();
  const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`ticket:claim:${channel.id}`).setLabel('Prendre en charge').setEmoji('🙋').setStyle(ButtonStyle.Primary),new ButtonBuilder().setCustomId(`ticket:close:${channel.id}`).setLabel('Fermer').setEmoji('🔒').setStyle(ButtonStyle.Danger),new ButtonBuilder().setCustomId(`ticket:transcript:${channel.id}`).setLabel('Transcript').setEmoji('🧾').setStyle(ButtonStyle.Secondary));
  await channel.send({content:`<@${interaction.user.id}>${roles.map(id=>` <@&${id}>`).join('')}`,embeds:[embed],components:[row],allowedMentions:{users:[interaction.user.id],roles}});
  await log(interaction.guild,`🎫 Ticket ${reason} ouvert : ${channel} par ${interaction.user.tag}.`);
  return interaction.reply({content:`Ton ticket **${reason}** est prêt : ${channel}.`,flags:MessageFlags.Ephemeral});
}

client.on(Events.InteractionCreate, async (interaction) => {
  if(await handleCommunityEventInteraction(interaction,store))return;
  if(interaction.isButton()&&interaction.customId.startsWith('poll:')){const [,pollId,indexText]=interaction.customId.split(':');const poll=store.getPoll(pollId);const choice=Number(indexText);if(!poll||poll.guildId!==interaction.guildId||poll.closed||!poll.options[choice])return interaction.reply({content:'Ce sondage est fermé ou indisponible.',flags:MessageFlags.Ephemeral});const updated=store.votePoll(pollId,interaction.user.id,choice);if(!updated)return interaction.reply({content:'Ce sondage est fermé.',flags:MessageFlags.Ephemeral});const counts=poll.options.map((_,i)=>Object.values(updated.votes).filter(v=>v===i).length),total=counts.reduce((a,b)=>a+b,0);const embed=new EmbedBuilder().setColor(Number.parseInt((settings.welcomeColor||'#806bff').slice(1),16)).setTitle(`📊 ${poll.question.slice(0,240)}`).setDescription(poll.options.map((option,i)=>{const percent=total?Math.round(counts[i]/total*100):0;const bar='█'.repeat(Math.round(percent/10))+'░'.repeat(10-Math.round(percent/10));return `**${i+1}.** ${option}\n\`${counts[i]} vote${counts[i]>1?'s':''} · ${percent}%\` ${bar}`;}).join('\n\n')).setFooter({text:`${total} vote(s) · Tu peux modifier ton choix`});const row=new ActionRowBuilder().addComponents(poll.options.map((option,i)=>new ButtonBuilder().setCustomId(`poll:${pollId}:${i}`).setLabel(option.slice(0,65)).setStyle(ButtonStyle.Secondary)));return interaction.update({embeds:[embed],components:pollComponents(pollId,poll.options)});}
  if(interaction.isButton()&&interaction.customId.startsWith('giveaway:enter:')){const giveawayId=interaction.customId.split(':')[2],giveaway=store.getGiveaway(giveawayId);if(!giveaway||giveaway.guildId!==interaction.guildId||giveaway.status!=='open')return interaction.reply({content:'Ce concours est terminé.',flags:MessageFlags.Ephemeral});const entrants=[...new Set([...(giveaway.entrants||[]),interaction.user.id])];store.updateGiveaway(giveawayId,{entrants});return interaction.reply({content:'Ta participation est enregistrée. Bonne chance !',flags:MessageFlags.Ephemeral});}
  if(interaction.isStringSelectMenu()&&interaction.customId==='ticket:open'){
    const settings=store.getGuild(interaction.guildId),types=settings.ticketTypes||['Support','Partenariat','Signalement','Bug'];const index=Number(interaction.values[0]);if(!Number.isInteger(index)||!types[index])return interaction.reply({content:'Motif de ticket invalide.',flags:MessageFlags.Ephemeral});
    try{return await openTicket(interaction,types[index]);}catch(error){console.error('Ouverture ticket impossible:',error.message);return interaction.reply({content:'Impossible de créer ton ticket. Préviens un administrateur.',flags:MessageFlags.Ephemeral}).catch(()=>{});}
  }
  if(interaction.isButton()&&interaction.customId.startsWith('ticket:')){
    const [,action,channelId,ratingValue]=interaction.customId.split(':');const ticket=store.getTicket(interaction.guildId,channelId);const channel=interaction.guild.channels.cache.get(channelId);const settings=store.getGuild(interaction.guildId);if(action==='rate'&&ticket&&ticket.memberId===interaction.user.id){const rating=Number(ratingValue);if(rating<1||rating>5)return interaction.reply({content:'Note invalide.',flags:MessageFlags.Ephemeral});store.updateTicket(interaction.guildId,channelId,{satisfactionRating:rating,ratedAt:new Date().toISOString()});recordTicketActivity(interaction.guildId,'Note de satisfaction',ticket.memberName,`${rating}/5`);return interaction.reply({content:`Merci pour ton avis : ${rating}/5 ⭐`,flags:MessageFlags.Ephemeral});}if(!ticket||!channel)return interaction.reply({content:'Ce ticket ne figure plus dans le registre.',flags:MessageFlags.Ephemeral});
    if(action==='transcript'){if(interaction.user.id!==ticket.memberId&&!isTicketStaff(interaction.member,settings))return interaction.reply({content:'Le transcript est réservé à l’auteur du ticket et à l’équipe support.',flags:MessageFlags.Ephemeral});const messages=await ticketTranscript(channel);const lines=messages.slice(-8).map(item=>`**${String(item.author).replace(/[*_`~|]/g,'').slice(0,80)}** · ${item.createdAt?`<t:${Math.floor(Date.parse(item.createdAt)/1000)}:t>`:''}\n${(item.content||'[message sans texte]').slice(0,350)}`).join('\n\n');const transcriptEmbed=new EmbedBuilder().setColor(settings.ticketPanelColor||'#6C5CE7').setTitle(`🧾 Transcript · ${ticket.reason}`).setDescription((lines||'Aucun message à afficher.').slice(0,4000)).setFooter({text:`${messages.length} message(s) récupéré(s) · ${channel.name}`}).setTimestamp();return interaction.reply({embeds:[transcriptEmbed],flags:MessageFlags.Ephemeral});}
    if(action==='claim'){if(!isTicketStaff(interaction.member,settings))return interaction.reply({content:'Cette action est réservée à l’équipe support.',flags:MessageFlags.Ephemeral});if(!['open','claimed'].includes(ticket.status))return interaction.reply({content:'Ce ticket est déjà fermé.',flags:MessageFlags.Ephemeral});store.updateTicket(interaction.guildId,channelId,{status:'claimed',claimedBy:interaction.user.id,claimedByName:interaction.user.tag,updatedAt:new Date().toISOString()});recordTicketActivity(interaction.guildId,'Ticket pris en charge',ticket.memberName,ticket.reason);await channel.send({content:`Ce ticket est pris en charge par **${interaction.user.tag}**.`,allowedMentions:{parse:[]}});await interaction.reply({content:'Ticket pris en charge.',flags:MessageFlags.Ephemeral});return;}
    if(action==='close'){if(!['open','claimed'].includes(ticket.status))return interaction.reply({content:'Ce ticket est déjà fermé.',flags:MessageFlags.Ephemeral});if(interaction.user.id!==ticket.memberId&&!isTicketStaff(interaction.member,settings))return interaction.reply({content:'Seul l’auteur du ticket ou l’équipe peut le fermer.',flags:MessageFlags.Ephemeral});let transcript=[];if(settings.ticketTranscriptEnabled!==false)transcript=await ticketTranscript(channel);const survey=ticketSurveyRow(channelId);if(settings.ticketArchiveEnabled===false){store.updateTicket(interaction.guildId,channelId,{status:'closed',closedAt:new Date().toISOString(),updatedAt:new Date().toISOString(),transcript,transcriptSavedAt:transcript.length?new Date().toISOString():null});recordTicketActivity(interaction.guildId,'Ticket fermé',ticket.memberName,ticket.reason);await interaction.reply({content:'Ticket fermé. Évalue ton expérience (facultatif) :',components:[survey],flags:MessageFlags.Ephemeral});setTimeout(()=>channel.delete('Ticket fermé').catch(()=>{}),5000);return;}await channel.permissionOverwrites.edit(ticket.memberId,{ViewChannel:false,SendMessages:false}).catch(()=>{});const newName=`ferme-${channel.name}`.slice(0,100);await channel.setName(newName).catch(()=>{});store.updateTicket(interaction.guildId,channelId,{status:'closed',channelName:newName,closedAt:new Date().toISOString(),updatedAt:new Date().toISOString(),transcript,transcriptSavedAt:transcript.length?new Date().toISOString():null});recordTicketActivity(interaction.guildId,'Ticket fermé',ticket.memberName,ticket.reason);await channel.send({content:'Ticket fermé et archivé. Le transcript est conservé dans le dashboard si cette option est activée.',components:[],allowedMentions:{parse:[]}}).catch(()=>{});await interaction.reply({content:'Ticket fermé et archivé. Évalue ton expérience (facultatif) :',components:[survey],flags:MessageFlags.Ephemeral});return;}
  }
  if (interaction.isButton() && interaction.customId.startsWith('rolepanel:')) {
    const [, panelId, roleId] = interaction.customId.split(':');
    const panel = store.getRolePanel(panelId);
    if (!panel || panel.guildId !== interaction.guildId || !panel.roles.some((role) => role.id === roleId)) return interaction.reply({ content: 'Ce panneau de rôles n’est plus disponible.', ephemeral: true });
    try {
      const role = await interaction.guild.roles.fetch(roleId);
      if (!role || role.managed || !role.editable || role.permissions.toArray().some((permission) => permission !== 'ViewChannel')) return interaction.reply({ content: 'Ce rôle ne peut plus être distribué par le panneau.', ephemeral: true });
      const member = await interaction.guild.members.fetch(interaction.user.id);
      if (member.roles.cache.has(roleId)) {
        await member.roles.remove(role, 'Rôle retiré depuis un panneau Ang3l Manager');
        return interaction.reply({ content: `Rôle **${role.name}** retiré.`, ephemeral: true });
      }
      await member.roles.add(role, 'Rôle attribué depuis un panneau Ang3l Manager');
      return interaction.reply({ content: `Rôle **${role.name}** ajouté.`, ephemeral: true });
    } catch { return interaction.reply({ content: 'Je ne peux pas modifier ce rôle. Vérifie la hiérarchie du bot.', ephemeral: true }); }
  }
  if (!interaction.isChatInputCommand()) return;
  try {
    if (interaction.commandName === 'partner') {
      const dashboardUrl = process.env.BASE_URL || `http://localhost:${process.env.PORT || 3000}`;
      return interaction.reply({ content: `Ouvre [Ang3l Manager](${dashboardUrl}) pour consulter le répertoire et gérer les demandes de partenariat.`, ephemeral: true });
    }
    if (interaction.commandName === 'announce') {
      const channel = interaction.options.getChannel('salon');
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) return interaction.reply({ embeds: [makeEmbed({ tone: 'moderation', title: 'Accès réservé à l’administration', description: 'La publication express demande la permission Administrateur.' })], flags: MessageFlags.Ephemeral });
      const botPermissions = channel.permissionsFor(interaction.guild.members.me);
      if (!channel.isTextBased() || !botPermissions?.has(PermissionFlagsBits.SendMessages) || !botPermissions?.has(PermissionFlagsBits.EmbedLinks)) return interaction.reply({ embeds: [makeEmbed({ tone: 'error', title: 'Publication impossible', description: 'Le bot doit pouvoir envoyer des messages et des embeds dans ce salon.' })], flags: MessageFlags.Ephemeral });
      const body = interaction.options.getString('message');
      await channel.send({ embeds: [makeEmbed({ tone: 'info', title: 'Annonce', description: body, footer: `ANG3L MANAGER · ${interaction.guild.name}` })], allowedMentions: { parse: [] } });
      await log(interaction.guild, `📢 Annonce publiée par ${interaction.user.tag} dans <#${channel.id}>.`);
      return interaction.reply({ embeds: [makeEmbed({ tone: 'success', title: 'Annonce publiée', description: `Ton message a été envoyé dans <#${channel.id}>.` })], flags: MessageFlags.Ephemeral });
    }
    if (interaction.commandName === 'suggest') {
      const channelId = store.getGuild(interaction.guildId).suggestionChannelId;
      const channel = channelId && await interaction.guild.channels.fetch(channelId).catch(() => null);
      if (!channel?.isTextBased()) return interaction.reply({ content: 'Le salon des suggestions n’est pas configuré. Demande à un administrateur.', ephemeral: true });
      const suggestionId = crypto.randomUUID();
      const idea = interaction.options.getString('idee');
      const embed = new EmbedBuilder().setColor(0x8f71ed).setTitle('💡 Nouvelle suggestion').setDescription(idea).setFooter({ text: `Suggestion ${suggestionId.slice(0, 8)} · ${interaction.user.tag}` }).setTimestamp();
      const posted = await channel.send({ embeds: [embed] });
      store.addSuggestion({ id: suggestionId, guildId: interaction.guildId, authorId: interaction.user.id, authorName: interaction.user.tag, body: idea, messageId: posted.id, channelId: channel.id, status: 'pending', createdAt: new Date().toISOString() });
      await posted.react('👍'); await posted.react('👎');
      return interaction.reply({ content: `Merci ! Ta suggestion a été transmise à l’équipe. Référence : ${suggestionId.slice(0, 8)}.`, ephemeral: true });
    }
    if (interaction.commandName === 'ticket') {
      const action = interaction.options.getSubcommand();
      if (action === 'ouvrir') {
        return openTicket(interaction, (store.getGuild(interaction.guildId).ticketTypes||['Support'])[0]);
      }
      const settings = store.getGuild(interaction.guildId);
      let ticket=store.getTicket(interaction.guildId,interaction.channelId);const legacyOwner=interaction.channel.name.match(/^ticket-(\d{17,20})$/)?.[1];if(!ticket&&legacyOwner&&(legacyOwner===interaction.user.id||isTicketStaff(interaction.member,settings))){const oldMember=await interaction.guild.members.fetch(legacyOwner).catch(()=>null);ticket={guildId:interaction.guildId,channelId:interaction.channelId,channelName:interaction.channel.name,memberId:legacyOwner,memberName:oldMember?.user.tag||legacyOwner,reason:'Support',status:'open',createdAt:interaction.channel.createdAt.toISOString(),transcript:[]};store.saveTicket(ticket);}const allowed=ticket&&(ticket.memberId===interaction.user.id||isTicketStaff(interaction.member,settings));
      if(!allowed)return interaction.reply({content:'Tu ne peux pas fermer ce ticket.',flags:MessageFlags.Ephemeral});
      if(!['open','claimed'].includes(ticket.status))return interaction.reply({content:'Ce ticket est déjà fermé.',flags:MessageFlags.Ephemeral});
      const transcript=settings.ticketTranscriptEnabled===false?[]:await ticketTranscript(interaction.channel);if(settings.ticketArchiveEnabled===false){store.updateTicket(interaction.guildId,interaction.channelId,{status:'closed',closedAt:new Date().toISOString(),updatedAt:new Date().toISOString(),transcript,transcriptSavedAt:transcript.length?new Date().toISOString():null});await interaction.reply({content:'Ticket fermé. Évalue ta satisfaction (facultatif) :',components:[ticketSurveyRow(interaction.channelId)],flags:MessageFlags.Ephemeral});setTimeout(()=>interaction.channel.delete('Ticket fermé depuis /ticket fermer').catch(()=>{}),5000);return;}
      await interaction.channel.permissionOverwrites.edit(ticket.memberId,{ViewChannel:false,SendMessages:false}).catch(()=>{});const closedName=`ferme-${interaction.channel.name}`.slice(0,100);await interaction.channel.setName(closedName).catch(()=>{});store.updateTicket(interaction.guildId,interaction.channelId,{status:'closed',channelName:closedName,closedAt:new Date().toISOString(),updatedAt:new Date().toISOString(),transcript,transcriptSavedAt:transcript.length?new Date().toISOString():null});recordTicketActivity(interaction.guildId,'Ticket fermé',ticket.memberName,ticket.reason);await interaction.reply({content:'Ticket fermé et archivé. Évalue ta satisfaction (facultatif) :',components:[ticketSurveyRow(interaction.channelId)],flags:MessageFlags.Ephemeral});
    }
  } catch (error) {
    console.error('Erreur commande Discord:', error.message);
    const reply = { content: 'La commande a échoué. Vérifie les permissions du bot et la configuration.', flags: MessageFlags.Ephemeral };
    if (interaction.deferred || interaction.replied) await interaction.followUp(reply).catch(() => {});
    else await interaction.reply(reply).catch(() => {});
  }
});

async function publishScheduled() {
  if (!scheduleStartupGuardApplied) {
    const skipped = store.skipOverdueAnnouncements(processStartedAt);
    const skippedReminders = store.skipOverdueReminders(processStartedAt);
    scheduleStartupGuardApplied = true;
    if (skipped || skippedReminders) console.warn(`[schedule] ${skipped} annonce(s) et ${skippedReminders} rappel(s) échus ou invalides suspendus au démarrage; vérifie-les dans le dashboard.`);
  }
  for (const item of store.dueAnnouncements(Date.now())) {
    if (scheduledAnnouncementsInFlight.has(item.id)) continue;
    scheduledAnnouncementsInFlight.add(item.id);
    store.updateAnnouncement(item.id, { status: 'sending', sendStartedAt: new Date().toISOString() });
    try {
      const guild = await client.guilds.fetch(item.guildId);
      const channel = await guild.channels.fetch(item.channelId);
      if (!channel?.isTextBased()) throw new Error('Salon introuvable');
      const scheduledEmbed = item.title ? new EmbedBuilder().setColor(0x7c5cff).setTitle(item.title).setTimestamp() : null;
      if (scheduledEmbed && item.message) scheduledEmbed.setDescription(item.message);
      await channel.send({ ...(scheduledEmbed ? { embeds: [scheduledEmbed] } : { content: item.message }), allowedMentions: { parse: [] } });
      const publishedAt = new Date().toISOString();
      if (Number(item.repeatHours) > 0) store.updateAnnouncement(item.id, { status: 'scheduled', publishedAt, publishAt: new Date(Date.now() + Number(item.repeatHours) * 3600_000).toISOString() });
      else store.updateAnnouncement(item.id, { status: 'published', publishedAt });
      await log(guild, `📅 Annonce programmée publiée dans <#${channel.id}>.`);
    } catch (error) {
      store.updateAnnouncement(item.id, { status: 'failed', error: error.message, failedAt: new Date().toISOString() });
      console.error(`Annonce programmée ${item.id} non publiée :`, error.message);
    } finally {
      scheduledAnnouncementsInFlight.delete(item.id);
    }
  }
}

async function publishCommunitySchedules(){
  for(const reminder of store.dueReminders(Date.now())){try{store.updateReminder(reminder.id,{status:'sending',sendStartedAt:new Date().toISOString()});const guild=await client.guilds.fetch(reminder.guildId),channel=await guild.channels.fetch(reminder.channelId);if(!channel?.isTextBased())throw new Error('Salon introuvable');const targetId=/^\d{17,20}$/.test(String(reminder.userId||''))?reminder.userId:null;await channel.send({embeds:[makeEmbed({tone:'info',title:'⏰ Rappel ANG3L',description:`${targetId?`<@${targetId}> · `:''}${reminder.message}`,footer:'ANG3L MANAGER · Rappel'})],allowedMentions:{users:targetId?[targetId]:[]}});store.updateReminder(reminder.id,{status:'published',publishedAt:new Date().toISOString()});}catch(error){store.updateReminder(reminder.id,{status:'failed',error:String(error.message).slice(0,200)});}}
  for(const giveaway of store.all().giveaways.filter(g=>g.status==='open'&&Date.parse(g.endsAt)<=Date.now())){try{const guild=await client.guilds.fetch(giveaway.guildId),channel=await guild.channels.fetch(giveaway.channelId),message=channel?.messages?await channel.messages.fetch(giveaway.messageId):null;const entrants=giveaway.entrants||[],winner=entrants.length?entrants[Math.floor(Math.random()*entrants.length)]:null;store.updateGiveaway(giveaway.id,{status:'ended',winnerId:winner||null,endedAt:new Date().toISOString()});if(message){const embed=new EmbedBuilder().setColor(0x25c5d9).setTitle(`🎁 ${giveaway.title}`).setDescription(winner?`Gagnant : <@${winner}>\nParticipants : **${entrants.length}**`:`Concours terminé sans participant.`).setTimestamp();await message.edit({embeds:[embed],components:[]});if(winner)await channel.send({content:`🎉 Félicitations <@${winner}> ! Tu remportes **${giveaway.title}**.`,allowedMentions:{users:[winner]}});}}catch(error){store.updateGiveaway(giveaway.id,{status:'failed',error:String(error.message).slice(0,200)});}}
}

async function releaseExpiredTemporaryBans(){
  for(const entry of store.dueTempBans(Date.now())){
    if(temporaryBansInFlight.has(entry.id))continue;
    temporaryBansInFlight.add(entry.id);
    try{
      const guild=await client.guilds.fetch(entry.guildId);
      await guild.members.unban(entry.userId,`Fin du bannissement temporaire · cas ${entry.caseId}`);
      store.updateTempBan(entry.id,{status:'completed',completedAt:new Date().toISOString()});
      store.addActivity({guildId:entry.guildId,action:'Bannissement temporaire terminé',detail:`Utilisateur ${entry.userId} · cas ${entry.caseId}`,createdAt:new Date().toISOString()});
    }catch(error){
      store.updateTempBan(entry.id,{lastAttemptAt:new Date().toISOString(),lastError:String(error.message).slice(0,200)});
      console.warn(`[tempban] Débannissement différé ${entry.id}: ${error.message}`);
    }finally{temporaryBansInFlight.delete(entry.id);}
  }
}

async function publishDuePartnerships() {
  for (const partnership of store.duePartnerships(Date.now())) {
    const publishedGuildIds = new Set(partnership.publishedGuildIds || []);
    const names = partnership.guildNames;
    for (let index = 0; index < partnership.guildIds.length; index += 1) {
      const guildId = partnership.guildIds[index];
      if (publishedGuildIds.has(guildId)) continue;
      const otherGuildId = partnership.guildIds[index === 0 ? 1 : 0];
      try {
        const guild = await client.guilds.fetch(guildId);
        const settings = store.getGuild(guildId);
        if (!settings.partnerChannelId) continue;
        const channel = await guild.channels.fetch(settings.partnerChannelId);
        if (!channel?.isTextBased()) continue;
        const other = store.listPartners().find((p) => p.guildId === otherGuildId);
        const embed = new EmbedBuilder().setColor(0x8f71ed).setTitle('🤝 Nouveau partenariat').setDescription(`**${names[index]}** et **${names[index === 0 ? 1 : 0]}** ont accepté un partenariat.`).setFooter({ text: 'Partenariat accepté par les équipes des deux serveurs' }).setTimestamp();
        if (other?.invite) embed.addFields({ name: `Rejoindre ${other.name}`, value: `[Invitation Discord](${other.invite})` });
        await channel.send({ embeds: [embed] });
        publishedGuildIds.add(guildId);
        store.updatePartnership(partnership.id, { publishedGuildIds: [...publishedGuildIds] });
        await log(guild, `🤝 Partenariat publié dans <#${channel.id}>.`);
      } catch (error) {
        console.error(`Publication du partenariat ${partnership.id} impossible sur ${guildId}:`, error.message);
      }
    }
    if (publishedGuildIds.size === partnership.guildIds.length) store.updatePartnership(partnership.id, { publishedAt: new Date().toISOString(), publicationStatus: 'published', nextPublishAttemptAt: null });
    else store.updatePartnership(partnership.id, { nextPublishAttemptAt: new Date(Date.now() + 5 * 60_000).toISOString() });
  }
}

client.login(config.discordToken).then(() => {
  web.start(client, config.port);
  setInterval(() => { publishScheduled(); publishDuePartnerships(); publishCommunitySchedules(); releaseExpiredTemporaryBans(); store.expirePartnerships(Date.now()); }, 30_000);
  publishScheduled(); publishDuePartnerships(); publishCommunitySchedules();
}).catch((error) => { console.error('Connexion Discord impossible:', error.message); process.exit(1); });
