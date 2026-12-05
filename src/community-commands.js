const crypto = require('node:crypto');
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { makeEmbed } = require('./discord-embeds');
const { sendCommunityEmbed } = require('./community-media');

const rows=[
  ['mood','!mood [humeur]','Publie ton humeur du jour ou consulte les humeurs récentes.'],
  ['quoteoftheday','!quoteoftheday','Affiche une citation du jour, identique pour toute la communauté.'],
  ['questionoftheday','!questionoftheday','Lance la question du jour pour démarrer une discussion.'],
  ['challenge','!challenge','Affiche le défi express du jour.'],
  ['membercard','!membercard [@membre]','Crée une fiche avec ancienneté, rôles, XP et statistiques de jeux.'],
  ['eventcreate','!eventcreate <date ISO> | <titre>','Planifie un événement avec sa date, son salon et ses inscriptions.'],
  ['eventlist','!eventlist','Liste les événements à venir et leurs compteurs RSVP.'],
  ['eventshow','!eventshow <ID>','Affiche un événement et ses boutons de participation.'],
  ['eventrsvp','!eventrsvp <ID> present|maybe|absent','Enregistre ou modifie ta participation à un événement.'],
  ['eventcancel','!eventcancel <ID>','Annule un événement que tu as créé ou que le staff gère.'],
  ['eventremind','!eventremind <ID> <15m|1h|1d>','Programme un rappel personnel avant un événement.'],
  ['faq','!faq [set|reset <texte>]','Consulte ou configure la FAQ et les règles rapides du serveur.'],
];
const COMMUNITY_COMMANDS=rows.map(([name,syntax,description])=>({name,syntax,description,category:'Vie de la communauté',state:['faq','eventcreate','eventcancel'].includes(name)?'Configuration ou staff requis':'Actif',type:'prefix'}));
const quotes=[
  'Les petites actions répétées finissent par faire une grande différence.',
  'On avance mieux quand on partage ses idées et qu’on s’écoute.',
  'Un bon projet commence souvent par une question simple.',
  'La curiosité est une belle façon de rencontrer le monde.',
  'Prendre le temps d’encourager quelqu’un peut changer sa journée.',
  'Une équipe progresse quand chacun peut apporter sa pierre.',
  'Les erreurs sont des étapes utiles quand on apprend ensemble.',
];
const questions=[
  'Quel petit projet aimerais-tu voir arriver dans le serveur ?',
  'Quelle activité communautaire te ferait participer cette semaine ?',
  'Quel jeu conseillerais-tu à quelqu’un qui découvre le serveur ?',
  'Quelle compétence aimerais-tu apprendre cette année ?',
  'Quel thème donnerais-tu au prochain événement communautaire ?',
  'Quel moment simple t’a fait sourire récemment ?',
  'Si la communauté créait un salon de plus, à quoi servirait-il ?',
];
const challenges=[
  'Partage une recommandation de musique ou de jeu en une phrase.',
  'Remercie un membre qui a aidé la communauté récemment.',
  'Propose une idée d’activité réalisable en moins de 15 minutes.',
  'Décris ton humeur du jour avec trois mots.',
  'Pose une question bienveillante à la communauté.',
  'Fais découvrir un fait amusant sur un sujet que tu aimes.',
  'Écris un objectif réaliste que tu veux accomplir cette semaine.',
];
const moodIcons=[['heureux',['heureux','joyeux','content','happy','bien'],'☀️'],['fatigué',['fatigue','fatigué','crevé','tired'],'🌙'],['motivé',['motivé','motivée','focus','motivated'],'⚡'],['calme',['calme','zen','tranquille'],'🍃'],['stressé',['stress','stressé','stressée','anxieux'],'🌧️']];
const defaultFaq='• Respecte les autres et leurs limites.\n• Évite le spam et utilise les salons adaptés.\n• Ne partage pas tes informations personnelles.\n• Pour les demandes d’aide, ouvre un ticket ou contacte le staff.\n\nUtilise !help pour parcourir les commandes.';
const safeText=(value,max=180)=>String(value||'').replace(/@/g,'@\u200b').replace(/[\r\n]/g,' ').trim().slice(0,max);
const dayIndex=length=>{const day=new Date().toISOString().slice(0,10);let hash=0;for(const char of day)hash=(hash*31+char.charCodeAt(0))>>>0;return hash%length;};
const eventCounts=event=>{const list=event?.attendees&&typeof event.attendees==='object'?event.attendees:{};return{present:Array.isArray(list.present)?list.present.length:0,maybe:Array.isArray(list.maybe)?list.maybe.length:0,absent:Array.isArray(list.absent)?list.absent.length:0};};
function eventEmbed(event){const counts=eventCounts(event),time=Date.parse(event.startsAt),stamp=Number.isFinite(time)?Math.floor(time/1000):0;return makeEmbed({tone:event.status==='cancelled'?'error':'info',title:`📅 ${safeText(event.title,120)}`,description:`${event.status==='cancelled'?'Événement annulé':'Début'} : <t:${stamp}:F> · <t:${stamp}:R>\nSalon : <#${event.channelId}>\n\n**Présent·e :** ${counts.present} · **Peut-être :** ${counts.maybe} · **Absent·e :** ${counts.absent}`,footer:`ANG3L MANAGER · Événement ${event.id}`});}
function eventButtons(eventId){return new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`community-event:${eventId}:present`).setLabel('Je participe').setEmoji('✅').setStyle(ButtonStyle.Success),new ButtonBuilder().setCustomId(`community-event:${eventId}:maybe`).setLabel('Peut-être').setEmoji('🤔').setStyle(ButtonStyle.Secondary),new ButtonBuilder().setCustomId(`community-event:${eventId}:absent`).setLabel('Indisponible').setEmoji('✖️').setStyle(ButtonStyle.Secondary));}
function permission(member,bit){return Boolean(member?.permissions?.has(PermissionFlagsBits.Administrator)||member?.permissions?.has(bit));}
function getCommunityCatalog(prefix='!'){return COMMUNITY_COMMANDS.map(item=>({...item,name:`${prefix}${item.name}`,syntax:item.syntax.replaceAll('!',prefix)}));}

async function handleCommunityCommand({command,args,message,prefix='!',store}){
  if(!COMMUNITY_COMMANDS.some(item=>item.name===command))return false;
  try{
    if(command==='mood'){
      const value=args.join(' ').trim();if(value){if(value.length<2||value.length>80){await message.channel.send({embeds:[makeEmbed({tone:'error',title:'Humeur à préciser',description:`Choisis entre 2 et 80 caractères. Exemple : \`${prefix}mood motivé et curieux\`.`})],allowedMentions:{parse:[]}});return true;}const mood={guildId:message.guildId,userId:message.author.id,username:safeText(message.member?.displayName||message.author.username,80),mood:safeText(value,80),updatedAt:new Date().toISOString()};store.recordCommunityMood(mood);const icon=moodIcons.find(([,tokens])=>tokens.some(token=>mood.mood.toLocaleLowerCase('fr').includes(token)))?.[2]||'💬';const embed=makeEmbed({tone:'social',title:`${icon} Humeur partagée`,description:`**${mood.username}** se sent : ${mood.mood}`,footer:'ANG3L MANAGER · Humeur du jour'});await sendCommunityEmbed(message,embed,'smile');return true;}
      const today=new Date().toISOString().slice(0,10),entries=store.listCommunityMoods(message.guildId,12).filter(item=>String(item.updatedAt||'').startsWith(today));const description=entries.length?entries.map(item=>`• **${safeText(item.username,80)}** · ${safeText(item.mood,80)}`).join('\n'):`Aucune humeur partagée aujourd’hui. Lance \`${prefix}mood <ton humeur>\` pour commencer.`;await message.channel.send({embeds:[makeEmbed({tone:'social',title:'☀️ Humeurs du jour',description,footer:`${entries.length} partage(s) · ANG3L MANAGER`})],allowedMentions:{parse:[]}});return true;
    }
    if(command==='quoteoftheday'||command==='questionoftheday'||command==='challenge'){
      const index=dayIndex(quotes.length),entry=command==='quoteoftheday'?quotes[index]:command==='questionoftheday'?questions[index%questions.length]:challenges[index%challenges.length],labels={quoteoftheday:['✨ Citation du jour','smile'],questionoftheday:['💬 Question du jour','wave'],challenge:['🎯 Défi express','dance']},[title,gif]=labels[command];await sendCommunityEmbed(message,makeEmbed({tone:'fun',title,description:entry,footer:`ANG3L MANAGER · ${new Date().toLocaleDateString('fr-FR')}`}),gif);return true;
    }
    if(command==='membercard'){
      const target=message.mentions.members.first()||message.member;if(!target){await message.channel.send({embeds:[makeEmbed({tone:'error',title:'Membre introuvable',description:'Mentionne un membre présent sur ce serveur.'})]});return true;}const xp=store.getXP(message.guildId,target.id)||{},games=store.getGameStats(message.guildId,target.id)||{},roles=target.roles.cache.filter(role=>role.id!==message.guildId).sort((a,b)=>b.position-a.position).map(role=>role.toString());const account=Math.floor(target.user.createdTimestamp/1000),joined=Number.isFinite(target.joinedTimestamp)?Math.floor(target.joinedTimestamp/1000):null;await message.channel.send({embeds:[makeEmbed({tone:'info',title:`👤 Carte membre · ${safeText(target.displayName,100)}`,thumbnail:target.user.displayAvatarURL({extension:'png',size:256}),fields:[{name:'Compte Discord',value:`Créé <t:${account}:D> · <t:${account}:R>`,inline:true},{name:'Sur le serveur',value:joined?`Depuis <t:${joined}:D> · <t:${joined}:R>`:'Date indisponible',inline:true},{name:'Progression',value:`Niveau **${Number(xp.level)||0}** · ${Number(xp.xp)||0} XP`,inline:true},{name:'Jeux',value:`${Number(games.games)||0} partie(s) · ${Number(games.wins)||0} victoire(s) · ${Number(games.points)||0} point(s)`,inline:true},{name:`Rôles · ${roles.length}`,value:roles.length?roles.slice(0,12).join(' ').slice(0,1024):'Aucun rôle attribué.'}],footer:`ANG3L MANAGER · ID ${target.id}`})],allowedMentions:{parse:[]}});return true;
    }
    if(command==='faq'){
      const action=(args[0]||'show').toLowerCase();if(action==='set'){if(!permission(message.member,PermissionFlagsBits.ManageGuild)){await message.channel.send({embeds:[makeEmbed({tone:'error',title:'Permission requise',description:'Configurer la FAQ demande **Gérer le serveur**.'})]});return true;}const text=args.slice(1).join(' ').trim();if(text.length<20||text.length>1800){await message.channel.send({embeds:[makeEmbed({tone:'error',title:'FAQ invalide',description:`Le texte doit contenir 20 à 1800 caractères. Utilise \`${prefix}faq set <texte>\`.`})]});return true;}store.saveGuild(message.guildId,{faqText:text});await message.channel.send({embeds:[makeEmbed({tone:'success',title:'FAQ mise à jour',description:'Le texte personnalisé est enregistré pour ce serveur.'})]});return true;}if(action==='reset'){if(!permission(message.member,PermissionFlagsBits.ManageGuild)){await message.channel.send({embeds:[makeEmbed({tone:'error',title:'Permission requise',description:'Réinitialiser la FAQ demande **Gérer le serveur**.'})]});return true;}store.saveGuild(message.guildId,{faqText:''});await message.channel.send({embeds:[makeEmbed({tone:'success',title:'FAQ réinitialisée',description:'Les règles rapides par défaut sont de nouveau affichées.'})]});return true;}if(!['show','list'].includes(action)){await message.channel.send({embeds:[makeEmbed({tone:'error',title:'Action inconnue',description:`Utilisation : \`${prefix}faq\`, \`${prefix}faq set <texte>\` ou \`${prefix}faq reset\`.`})]});return true;}await message.channel.send({embeds:[makeEmbed({tone:'info',title:'📖 FAQ & règles rapides',description:String(store.getGuild(message.guildId).faqText||defaultFaq).slice(0,4000),footer:'ANG3L MANAGER · Reste respectueux et protège tes informations personnelles'})],allowedMentions:{parse:[]}});return true;
    }
    if(command==='eventcreate'){
      if(!permission(message.member,PermissionFlagsBits.ManageEvents)){await message.channel.send({embeds:[makeEmbed({tone:'error',title:'Permission requise',description:'Créer un événement demande **Gérer les événements**.'})]});return true;}const raw=message.content.slice(prefix.length+command.length).trim(),split=raw.indexOf('|'),dateText=(split<0?'':raw.slice(0,split)).trim(),title=(split<0?'':raw.slice(split+1)).trim(),timestamp=Date.parse(dateText);if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})$/.test(dateText)||!Number.isFinite(timestamp)||timestamp<Date.now()+60_000||timestamp>Date.now()+180*86400_000||title.length<3||title.length>120){await message.channel.send({embeds:[makeEmbed({tone:'error',title:'Événement à préciser',description:`Utilisation : \`${prefix}eventcreate 2026-09-10T18:30+02:00 | Soirée jeux\`\nDate ISO avec fuseau requis · de 1 minute à 180 jours à l’avance · titre de 3 à 120 caractères.`})]});return true;}const event={id:crypto.randomBytes(4).toString('hex').toUpperCase(),guildId:message.guildId,channelId:message.channelId,title:safeText(title,120),startsAt:new Date(timestamp).toISOString(),createdBy:message.author.id,createdAt:new Date().toISOString(),status:'scheduled'};store.addCommunityEvent(event);store.addActivity({guildId:message.guildId,actorId:message.author.id,actorName:message.author.tag,action:'Événement communautaire créé',detail:`${event.title} · ${event.startsAt}`,createdAt:event.createdAt});const published=await message.channel.send({embeds:[eventEmbed(event)],components:[eventButtons(event.id)],allowedMentions:{parse:[]}});store.updateCommunityEvent(message.guildId,event.id,{messageId:published.id});return true;
    }
    if(command==='eventlist'){
      const events=store.listCommunityEvents(message.guildId).slice(0,10);
      const description=events.length?events.map(event=>{
        const counts=eventCounts(event),time=Date.parse(event.startsAt);
        if(!Number.isFinite(time))return null;
        const stamp=Math.floor(time/1000);
        return `**${safeText(event.title,120)}** \u00b7 \`${event.id}\`\n<t:${stamp}:F> \u00b7 <t:${stamp}:R>\nPr\u00e9sent\u00b7e : **${counts.present}** \u00b7 Peut-\u00eatre : **${counts.maybe}** \u00b7 Absent\u00b7e : **${counts.absent}**\nD\u00e9tails : \`${prefix}eventshow ${event.id}\``;
      }).filter(Boolean).join('\n\n'):'Aucun \u00e9v\u00e9nement \u00e0 venir. Le staff peut en cr\u00e9er un avec \`'+prefix+'eventcreate <date ISO> | <titre>`';
      await message.channel.send({embeds:[makeEmbed({tone:'info',title:'\u{1F5D3}\u{FE0F} \u00c9v\u00e9nements \u00e0 venir',description:description.slice(0,4000),footer:`${events.length} \u00e9v\u00e9nement(s) \u00b7 ANG3L MANAGER`})],allowedMentions:{parse:[]}});return true;
    }
    if(command==='eventshow'){
      const id=String(args[0]||'').toUpperCase(),event=store.getCommunityEvent(message.guildId,id);if(!event||event.status!=='scheduled'){await message.channel.send({embeds:[makeEmbed({tone:'error',title:'Événement introuvable',description:`Vérifie l’identifiant avec \`${prefix}eventlist\`.`})]});return true;}await message.channel.send({embeds:[eventEmbed(event)],components:[eventButtons(event.id)],allowedMentions:{parse:[]}});return true;
    }
    if(command==='eventrsvp'){
      const id=String(args[0]||'').toUpperCase(),choice=String(args[1]||'').toLowerCase(),valid={present:'present',maybe:'maybe',absent:'absent',oui:'present',peutetre:'maybe',non:'absent'}[choice],event=store.getCommunityEvent(message.guildId,id);if(!event||event.status!=='scheduled'||Date.parse(event.startsAt)<=Date.now()||!valid){await message.channel.send({embeds:[makeEmbed({tone:'error',title:'Réponse RSVP invalide',description:`Utilisation : \`${prefix}eventrsvp <ID> present|maybe|absent\`.`})]});return true;}store.rsvpCommunityEvent(message.guildId,id,message.author.id,valid);await message.channel.send({embeds:[makeEmbed({tone:'success',title:'Participation enregistrée',description:`Ta réponse pour **${safeText(event.title,120)}** : **${valid==='present'?'présent·e':valid==='maybe'?'peut-être':'absent·e'}**.`})],allowedMentions:{parse:[]}});return true;
    }
    if(command==='eventcancel'){
      const id=String(args[0]||'').toUpperCase(),event=store.getCommunityEvent(message.guildId,id);if(!event||event.status!=='scheduled'){await message.channel.send({embeds:[makeEmbed({tone:'error',title:'Événement introuvable',description:`Consulte \`${prefix}eventlist\` puis réessaie avec son ID.`})]});return true;}if(event.createdBy!==message.author.id&&!permission(message.member,PermissionFlagsBits.ManageEvents)){await message.channel.send({embeds:[makeEmbed({tone:'error',title:'Accès réservé',description:'Seul·e le créateur ou le staff avec **Gérer les événements** peut annuler cet événement.'})]});return true;}const cancelled=store.cancelCommunityEvent(message.guildId,id);if(cancelled?.messageId){const channel=await message.guild.channels.fetch(cancelled.channelId).catch(()=>null);const original=channel?.isTextBased()?await channel.messages.fetch(cancelled.messageId).catch(()=>null):null;if(original)await original.edit({embeds:[eventEmbed(cancelled)],components:[]}).catch(()=>{});}await message.channel.send({embeds:[makeEmbed({tone:'success',title:'\u00c9v\u00e9nement annul\u00e9',description:`**${safeText(event.title,120)}** \u00b7 les boutons d\u2019inscription ne sont plus actifs.`})]});return true;
    }
    if(command==='eventremind'){
      const id=String(args[0]||'').toUpperCase(),event=store.getCommunityEvent(message.guildId,id),duration=/^(\d{1,3})(m|h|d)$/i.exec(args[1]||'');if(!event||event.status!=='scheduled'||!duration){await message.channel.send({embeds:[makeEmbed({tone:'error',title:'Rappel à préciser',description:`Utilisation : \`${prefix}eventremind <ID> <15m|1h|1d>\`.`})]});return true;}const offset=Number(duration[1])*({m:60_000,h:3_600_000,d:86_400_000}[duration[2].toLowerCase()]),publishAt=Date.parse(event.startsAt)-offset;if(!Number.isFinite(offset)||offset<60_000||offset>7*86400_000||publishAt<Date.now()+60_000){await message.channel.send({embeds:[makeEmbed({tone:'error',title:'Délai de rappel impossible',description:'Le rappel doit arriver au moins une minute à l’avance et au maximum sept jours avant l’événement.'})]});return true;}const reminder={id:crypto.randomUUID(),guildId:message.guildId,channelId:event.channelId,userId:message.author.id,message:`Dans ${duration[1]}${duration[2]}, l’événement « ${safeText(event.title,100)} » commence.`,publishAt:new Date(publishAt).toISOString(),createdBy:message.author.id,status:'scheduled',sourceEventId:event.id};store.addReminder(reminder);await message.channel.send({embeds:[makeEmbed({tone:'success',title:'Rappel personnel programmé',description:`Tu recevras un rappel <t:${Math.floor(publishAt/1000)}:R> dans <#${event.channelId}>.`})]});return true;
    }
  }catch(error){console.error(`[community:${command}]`,error.stack||error.message);await message.channel.send({embeds:[makeEmbed({tone:'error',title:'Commande communautaire indisponible',description:'Une erreur est survenue. Réessaie dans un instant.'})],allowedMentions:{parse:[]}}).catch(()=>{});return true;}
  return false;
}

async function handleCommunityEventInteraction(interaction,store){
  if(!interaction.isButton?.()||!interaction.customId.startsWith('community-event:'))return false;
  try{const [,id,status]=interaction.customId.split(':');const event=interaction.guildId&&store.getCommunityEvent(interaction.guildId,id);if(!event||event.status!=='scheduled'||Date.parse(event.startsAt)<=Date.now())return interaction.reply({content:'Cet événement est terminé, annulé ou introuvable.',flags:MessageFlags.Ephemeral}).then(()=>true);const updated=store.rsvpCommunityEvent(interaction.guildId,id,interaction.user.id,status);if(!updated)return interaction.reply({content:'Impossible d’enregistrer cette réponse.',flags:MessageFlags.Ephemeral}).then(()=>true);await interaction.reply({content:`Réponse enregistrée : ${status==='present'?'tu participes':status==='maybe'?'peut-être':'tu ne seras pas disponible'}.`,flags:MessageFlags.Ephemeral});await interaction.message.edit({embeds:[eventEmbed(updated)],components:[eventButtons(id)],allowedMentions:{parse:[]}}).catch(error=>console.warn(`[community:event-rsvp] message refresh: ${error.message}`));return true;}catch(error){console.error('[community:event-rsvp]',error.stack||error.message);if(!interaction.replied&&!interaction.deferred)await interaction.reply({content:'La réponse n’a pas pu être enregistrée.',flags:MessageFlags.Ephemeral}).catch(()=>{});return true;}
}

module.exports={COMMUNITY_COMMANDS,getCommunityCatalog,handleCommunityCommand,handleCommunityEventInteraction,eventEmbed,eventButtons};
