const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
let me = null, activeGuild = null, currentTab = 'directory', guildCache = [], botClientId = '', activeConversationId = null;
let communityCache = { ticketSnippets: [] };
const COMMAND_CATALOG = [
  {category:'G\u00e9n\u00e9ral / Sant\u00e9',name:'!help',syntax:'!help',description:'Affiche les commandes texte disponibles.',state:'Actif'},
  {category:'G\u00e9n\u00e9ral / Sant\u00e9',name:'!serverinfo',syntax:'!serverinfo',description:'R\u00e9sume les informations du serveur.',state:'Actif'},
  {category:'G\u00e9n\u00e9ral / Sant\u00e9',name:'!userinfo',syntax:'!userinfo [@membre]',description:'Affiche les informations d\u2019un membre.',state:'Actif'},
  {category:'G\u00e9n\u00e9ral / Sant\u00e9',name:'Sant\u00e9 du bot',syntax:'Dashboard > Accueil & stats',description:'Latence, uptime, serveurs et salons suivis.',state:'Actif',module:true,view:'overview'},
  {category:'Gestion serveur',name:'!clear',syntax:'!clear <1-100>',description:'Supprime jusqu\u2019\u00e0 100 messages r\u00e9cents.',state:'Staff requis'},
  {category:'Gestion serveur',name:'!say',syntax:'!say <texte>',description:'Publie un message sans mentionner tout le monde.',state:'Staff requis'},
  {category:'Gestion serveur',name:'/suggest',syntax:'/suggest idee:<texte>',description:'Transmet une id\u00e9e dans le salon des suggestions configur\u00e9.',state:'config-suggest'},
  {category:'Gestion serveur',name:'/announce',syntax:'/announce salon:<salon> message:<texte>',description:'Publie une annonce imm\u00e9diatement dans un salon.',state:'Administrateur requis'},
  {category:'Gestion serveur',name:'Accueil & d\u00e9parts',syntax:'Dashboard > Communaut\u00e9 > Accueil & d\u00e9parts',description:'Messages d\u2019arriv\u00e9e et de d\u00e9part personnalisables.',state:'config-welcome',module:true,view:'community'},
  {category:'Gestion serveur',name:'R\u00f4les automatiques',syntax:'Dashboard > Communaut\u00e9 > R\u00f4les & compteurs vocaux',description:'Attribue les r\u00f4les choisis aux nouveaux membres.',state:'config-autorole',module:true,view:'community'},
  {category:'Tickets & Mod\u00e9ration',name:'/ticket ouvrir',syntax:'/ticket ouvrir',description:'Ouvre un ticket priv\u00e9 pour demander de l\u2019aide.',state:'config-ticket',module:true,view:'tickets'},
  {category:'Tickets & Mod\u00e9ration',name:'/ticket fermer',syntax:'/ticket fermer',description:'Ferme le ticket courant si tu en es l\u2019auteur ou fais partie du staff.',state:'Ticket ou staff requis',view:'tickets'},
  {category:'Tickets & Mod\u00e9ration',name:'!warn',syntax:'!warn @membre <motif>',description:'Enregistre un avertissement pour un membre.',state:'Staff requis'},
  {category:'Tickets & Mod\u00e9ration',name:'!warns',syntax:'!warns @membre',description:'Consulte les avertissements d\u2019un membre.',state:'Staff requis'},
  {category:'Tickets & Mod\u00e9ration',name:'!unwarn',syntax:'!unwarn <ID>',description:'Retire un avertissement avec sa r\u00e9f\u00e9rence.',state:'Staff requis'},
  {category:'Tickets & Mod\u00e9ration',name:'!lock / !unlock',syntax:'!lock  |  !unlock',description:'Verrouille ou rouvre le salon courant.',state:'Staff requis'},
  {category:'Tickets & Mod\u00e9ration',name:'!slowmode',syntax:'!slowmode <0-21600>',description:'R\u00e8gle le d\u00e9lai entre les messages du salon.',state:'Staff requis'},
  {category:'Tickets & Mod\u00e9ration',name:'Panel & transcripts',syntax:'Dashboard > Tickets',description:'Configure le panneau, les motifs et les transcripts.',state:'config-ticket',module:true,view:'tickets'},
  {category:'Partenariats',name:'/partner',syntax:'/partner',description:'Ouvre le r\u00e9pertoire et les demandes de partenariat.',state:'Actif',module:true,view:'partnerships'},
  {category:'Partenariats',name:'R\u00e9pertoire & demandes',syntax:'Dashboard > Partenariats',description:'G\u00e8re les demandes, le suivi et l\u2019historique.',state:'Actif',module:true,view:'partnerships'},
  {category:'Social & Fun',name:'!kiss',fixedPrefix:true,syntax:'!kiss [@membre]',description:'Envoie un bisou tout doux, avec une variante sans mention.',state:'config-social'},
  {category:'Social & Fun',name:'!hug',fixedPrefix:true,syntax:'!hug [@membre]',description:'Offre un c\u00e2lin chaleureux.',state:'config-social'},
  {category:'Social & Fun',name:'!pat',fixedPrefix:true,syntax:'!pat [@membre]',description:'Une petite attention amicale et tendre.',state:'config-social'},
  {category:'Social & Fun',name:'!cuddle',fixedPrefix:true,syntax:'!cuddle [@membre]',description:'Partage un moment calme et tout douillet.',state:'config-social'},
  {category:'Social & Fun',name:'!poke',fixedPrefix:true,syntax:'!poke [@membre]',description:'Un petit coucou du bout du doigt.',state:'config-social'},
  {category:'Social & Fun',name:'!slap',fixedPrefix:true,syntax:'!slap [@membre]',description:'Un mini tap-tap imaginaire, juste pour rire.',state:'config-social'},
  {category:'Social & Fun',name:'!poll',syntax:'!poll question | choix 1 | choix 2',description:'Cr\u00e9e un sondage avec 2 \u00e0 6 choix.',state:'Actif'},
  {category:'Social & Fun',name:'!8ball / !coinflip',syntax:'!8ball  |  !coinflip',description:'Commandes rapides pour s\u2019amuser.',state:'Actif'},
  {category:'Social & Fun',name:'!avatar / !banner',syntax:'!avatar [@membre]  |  !banner [@membre]',description:'Affiche l\u2019avatar ou la banni\u00e8re d\u2019un membre.',state:'Actif'},
  {category:'Social & Fun',name:'!rank / !leaderboard',syntax:'!rank  |  !leaderboard',description:'Consulte ton niveau ou le classement XP.',state:'config-xp',module:true,view:'community'},
  {category:'Social & Fun',name:'Commandes personnalis\u00e9es',syntax:'!<nom configur\u00e9>',description:'R\u00e9ponses personnalis\u00e9es d\u00e9finies par le staff.',state:'custom-commands',module:true,view:'community'},
];
let commandCatalogContext={community:{},tickets:{}};
function commandState(item,cfg,community,tickets){
  if(item.state==='config-welcome')return cfg.welcomeChannelId||cfg.leaveChannelId?'Salons configur\u00e9s':'Salon requis';
  if(item.state==='config-suggest')return cfg.suggestionChannelId?'Salon configur\u00e9':'Salon requis';
  if(item.state==='config-autorole')return community.autoRoleIds&&community.autoRoleIds.length?'R\u00f4le configur\u00e9':'R\u00f4le requis';
  if(item.state==='config-ticket')return (tickets.ticketPanelChannelId||tickets.ticketCategoryId)?'Panel configur\u00e9':'Configuration requise';
  if(item.state==='config-social')return community.socialCommandsEnabled===false?'Module d\u00e9sactiv\u00e9':community.socialRoleIds&&community.socialRoleIds.length?'R\u00f4le requis':community.socialChannelId?'Salon configur\u00e9':'Actif';
  if(item.state==='config-xp')return community.xpEnabled?'Actif':'Module d\u00e9sactiv\u00e9';
  if(item.state==='custom-commands')return community.customCommands&&community.customCommands.length?String(community.customCommands.length)+' commande(s) active(s)':'Aucune commande configur\u00e9e';
  return item.state;
}
function renderCommandCatalog(){
  const root=$('#command-catalog');if(!root)return;
  const query=($('#command-search')?.value||'').trim().toLocaleLowerCase('fr'),category=$('#command-category')?.value||'all';
  const cfg=activeGuild?.settings||{},community=commandCatalogContext.community||{},tickets=commandCatalogContext.tickets||{},prefix=String(cfg.prefix||'!');
  const custom=(community.customCommands||[]).map(item=>({category:'Social & Fun',name:prefix+item.trigger,displayName:prefix+item.trigger,syntax:prefix+item.trigger,description:item.response,state:'Actif',custom:true}));
  const entries=COMMAND_CATALOG.map(item=>Object.assign({},item,{displayName:item.fixedPrefix?item.name:item.name.startsWith('!')?prefix+item.name.slice(1):item.name,displaySyntax:item.fixedPrefix?item.syntax:item.syntax.replaceAll('!',prefix)})).concat(custom);
  const filtered=entries.filter(item=>(category==='all'||item.category===category)&&(!query||(item.name+' '+item.displayName+' '+item.syntax+' '+item.description+' '+item.category).toLocaleLowerCase('fr').includes(query)));
  const categories=[...new Set(filtered.map(item=>item.category))];
  root.innerHTML=categories.map(cat=>'<section class="command-category"><div class="command-category-heading"><h2>'+esc(cat)+'</h2><span>'+filtered.filter(x=>x.category===cat).length+'</span></div><div class="command-grid">'+filtered.filter(item=>item.category===cat).map(item=>{const state=commandState(item,cfg,community,tickets),needs=/requis|d\u00e9sactiv|aucune|configuration/i.test(state);return '<article class="command-card"><div class="command-card-top"><span class="command-kind">'+(item.module?'Module':item.custom?'Perso':'Commande')+'</span><span class="command-state '+(needs?'needs-attention':'ready')+'">'+esc(state)+'</span></div><h3>'+esc(item.displayName||item.name)+'</h3><code class="command-syntax">'+esc(item.displaySyntax||item.syntax)+'</code><p>'+esc(item.description)+'</p>'+(item.view?'<button type="button" class="catalog-open" data-open-view="'+esc(item.view)+'">Ouvrir le module <span aria-hidden="true">&rarr;</span></button>':'')+'</article>';}).join('')+'</div></section>').join('');
  $('#command-count').textContent=String(filtered.length)+' r\u00e9sultat'+(filtered.length===1?'':'s');$('#command-empty').hidden=filtered.length>0;
  $$('[data-open-view]',root).forEach(button=>button.addEventListener('click',()=>showView(button.dataset.openView)));
}
async function loadCommandCatalog(){
  if(!activeGuild)return;
  const [community,tickets]=await Promise.all([api('/api/guild/'+activeGuild.id+'/community').catch(()=>({config:{}})),api('/api/guild/'+activeGuild.id+'/tickets/config').catch(()=>({config:{}}))]);
  commandCatalogContext={community:community.config||{},tickets:tickets.config||{}};renderCommandCatalog();
}
function initializeCommandCatalog(){
  const select=$('#command-category');if(select&&!select.dataset.ready){for(const category of [...new Set(COMMAND_CATALOG.map(item=>item.category))])select.add(new Option(category,category));select.dataset.ready='true';}
  $('#command-search')?.addEventListener('input',renderCommandCatalog);$('#command-category')?.addEventListener('change',renderCommandCatalog);
}

const api = async (url, options = {}) => {
  const response = await fetch(url, { credentials: 'same-origin', ...options, headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.headers || {}) } });
  const raw = await response.text();
  let data = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch { /* Une réponse non JSON est décrite plus bas avec son statut HTTP. */ }
  if (!response.ok) {
    const detail = typeof data.error === 'string' ? data.error.trim().slice(0, 180) : '';
    throw new Error(detail || (response.status >= 500 ? 'Le serveur a rencontré une erreur. Réessaie dans un instant.' : `La demande a échoué (${response.status}).`));
  }
  return data;
};
const esc = (value = '') => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function notice(message, error = false) {
  const root = $('#toasts') || $('#notices');
  const box = document.createElement('div'); box.className = `notice toast${error ? ' error' : ''}`; box.textContent = message;
  root.append(box); setTimeout(() => box.remove(), 5000);
}
function ensureDashboardExtras() {
  const grid = $('.stat-grid');
  for (const [id, title, sub] of [['stat-online','En ligne','membres connectés'],['stat-roles','Rôles','rôles configurés'],['stat-tickets','Tickets ouverts','salons de support'],['stat-ping','Latence','bot Discord'],['stat-uptime','Uptime','bot Discord'],['stat-closed-tickets','Tickets fermés','historique']]) {
    if (!document.getElementById(id)) { const card=document.createElement('article'); card.className='stat-card glass-extra'; card.innerHTML=`<div class="stat-top">${title} <span>✦</span></div><strong id="${id}">—</strong><small>${sub}</small>`; grid.append(card); }
  }
  if (!$('#activity-panel')) { const section=document.createElement('article'); section.id='activity-panel'; section.className='panel activity-panel'; section.innerHTML='<div class="eyebrow">JOURNAL RÉCENT</div><h2>Dernières actions</h2><div id="activity-list" class="activity-list"><p class="muted">Aucune action récente.</p></div>'; $('#view-overview').append(section); }
}
function showView(name) {
  $$('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${name}`));
  $('#crumb').textContent = ({ overview: 'Vue generale', settings: 'Configuration', partnerships: 'Partenariats', tickets: 'Tickets', community: 'Outils', commands: 'Commandes & modules' })[name] || name;
  if (name === 'partnerships') loadPartnerships();
  if (name === 'members') loadMembers();
  if (name === 'channels') loadManagedChannels();
  if (name === 'tickets') loadTicketWorkspace();
  if (name === 'community') loadCommunityWorkspace();
  if (name === 'suggestions') loadSuggestions();
  if (name === 'commands') loadCommandCatalog();
}
async function boot() {
  try {
    const [data, publicConfig] = await Promise.all([api('/api/me'), api('/api/public-config')]);
    me = data.user; botClientId = publicConfig.clientId;
    if (!me) { $('#empty-state').hidden = false; return; }
    $('#empty-state').hidden = true; $('#user-name').textContent = me.username; $('#hello-name').textContent = me.username.split(' ')[0];
    $('#login').hidden = true; $('#logout').hidden = false;
    guildCache = (await api('/api/guilds')).guilds;
    const select = $('#guild-select'); select.replaceChildren(new Option('Choisir un serveur...', ''));
    for (const guild of guildCache) select.add(new Option(`${guild.botPresent ? '●' : '○'}  ${guild.name}`, guild.id));
    if (!guildCache.length) { $('#empty-state').hidden = false; $('#empty-state').innerHTML = '<div class="glow-icon">✦</div><p>Aucun serveur gere n\'a ete trouve. Actualise ta connexion Discord.</p><a class="button primary" href="/auth/discord">Actualiser la connexion</a>'; return; }
    select.value = (guildCache.find((g) => g.botPresent) || guildCache[0]).id;
    await selectGuild(select.value);
  } catch (error) { notice(error.message, true); }
}
async function selectGuild(id) {
  activeGuild = guildCache.find((g) => g.id === id); if (!activeGuild) return;
  const hasBot = activeGuild.botPresent;
  $('#workspace').hidden = !hasBot; $('#need-bot').hidden = hasBot;
  if (!hasBot) { $('#invite-bot').href = `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(botClientId)}&scope=bot%20applications.commands&permissions=268528662`; return; }
  $('#server-name').textContent = activeGuild.name;
  await Promise.all([loadStats(), loadSettings()]);
}
async function loadStats() {
  try {
    ensureDashboardExtras();
    const s = await api(`/api/guild/${activeGuild.id}/stats`);
    $('#stat-members').textContent = s.members.toLocaleString('fr-FR'); $('#stat-channels').textContent = s.channels.toLocaleString('fr-FR');
    $('#stat-partners').textContent = s.activePartnerships.toLocaleString('fr-FR'); $('#stat-pending').textContent = s.pendingPartnerships.toLocaleString('fr-FR');
    $('#stat-online').textContent = s.presencesAvailable ? Number(s.onlineMembers || 0).toLocaleString('fr-FR') : '—';
    $('#stat-online').parentElement.querySelector('small').textContent = s.presencesAvailable ? 'membres connectés' : 'active l’intention Presence dans le portail Discord';
    $('#stat-roles').textContent = Number(s.roles || 0).toLocaleString('fr-FR'); $('#stat-tickets').textContent = Number(s.openTickets || 0).toLocaleString('fr-FR');
    $('#stat-ping').textContent = `${Math.max(0, Number(s.botPing || 0))} ms`; $('#stat-closed-tickets').textContent = Number(s.closedTickets || 0).toLocaleString('fr-FR');
    if ($('#health-ping')) { $('#health-ping').textContent = `${Math.max(0, Number(s.botPing || 0))} ms`; $('#health-uptime').textContent = $('#stat-uptime').textContent; $('#health-guilds').textContent = String(s.botGuilds ?? '—'); $('#health-channels').textContent = String(s.channels ?? '—'); }
    const uptime=Number(s.uptimeSeconds||0); $('#stat-uptime').textContent=`${Math.floor(uptime/86400)}j ${Math.floor(uptime%86400/3600)}h`;
    const actions=s.recentActivity||[]; $('#activity-list').innerHTML=actions.length?actions.slice(0,10).map(a=>`<div class="activity-item"><span class="online-dot"></span><div><b>${esc(a.action||'Action')}</b><small>${esc(a.detail||'')} · ${a.createdAt?new Date(a.createdAt).toLocaleString('fr-FR'):''}</small></div></div>`).join(''):'<p class="muted">Aucune action récente.</p>';
  } catch (error) { $('#stat-members').textContent = '—'; notice(error.message, true); }
}
async function loadSettings() {
  try {
    const [channelData, roleData] = await Promise.all([api(`/api/guild/${activeGuild.id}/channels`), api(`/api/guild/${activeGuild.id}/roles`)]);
    const channels = channelData.channels, form = $('#settings-form');
    $$('[data-channels]').forEach((select) => { const saved = activeGuild.settings?.[select.name] || ''; select.replaceChildren(new Option('Desactive', '')); for (const c of channels) select.add(new Option(`${c.type === 4 ? '⌂' : '#'} ${c.name}`, c.id)); select.value = saved; });
    $$('[data-announcement-channels]').forEach((select) => { select.replaceChildren(new Option('Choisir...', '')); for (const c of channels.filter((x) => x.type !== 4)) select.add(new Option(`# ${c.name}`, c.id)); });
    $$('[data-roles]').forEach((select) => { const saved = activeGuild.settings?.[select.name] || ''; select.replaceChildren(new Option('Aucun', '')); for (const r of roleData.roles) select.add(new Option(`@ ${r.name}`, r.id)); select.value = saved; });
    for (const key of ['welcomeMessage', 'minimumMembers', 'partnerConditions', 'partnerInvite', 'partnerDelayHours']) form.elements[key].value = activeGuild.settings?.[key] ?? (key === 'minimumMembers' ? 0 : key === 'partnerDelayHours' ? 24 : '');
    for (const key of ['partnershipDirectory', 'moderationEnabled', 'antiSpamEnabled']) form.elements[key].checked = Boolean(activeGuild.settings?.[key]);
    form.elements.blockedWordsText.value = (activeGuild.settings?.blockedWords || []).join(', ');
    ensureExtraSettings(channels, roleData.roles);
    form.elements.prefix.value = activeGuild.settings?.prefix || '!';
    form.elements.antiDiscordLinksEnabled.checked = Boolean(activeGuild.settings?.antiDiscordLinksEnabled);
    loadAnnouncements();
  } catch (error) { notice(error.message, true); }
}
async function loadTicketWorkspace(){
  if(!activeGuild)return;
  const form=$('#ticket-config-form');
  try {
    const [channelsData,rolesData]=await Promise.all([
      api(`/api/guild/${activeGuild.id}/channels`).catch(error=>{throw new Error(`Chargement des salons : ${error.message}`);}),
      api(`/api/guild/${activeGuild.id}/roles`).catch(error=>{throw new Error(`Chargement des rôles : ${error.message}`);}),
    ]);
    const channels=channelsData.channels||[],roles=rolesData.roles||[];
    for(const [name,items,placeholder] of [['ticketPanelChannelId',channels.filter(x=>[0,5].includes(x.type)),'Choisir un salon texte…'],['ticketCategoryId',channels.filter(x=>x.type===4),'Aucune catégorie']]){
      const select=form.elements[name];select.replaceChildren(new Option(placeholder,''));items.forEach(x=>select.add(new Option(name==='ticketPanelChannelId'?`# ${x.name}`:x.name,x.id)));
    }
    const staff=form.elements.ticketStaffRoleIds;staff.replaceChildren(...roles.map(r=>new Option(r.name,r.id)));
    const cfg=await api(`/api/guild/${activeGuild.id}/tickets/config`).catch(error=>{throw new Error(`Chargement de la configuration des tickets : ${error.message}`);});
    const c=cfg.config||{};
    form.elements.ticketPanelChannelId.value=c.ticketPanelChannelId||'';form.elements.ticketCategoryId.value=c.ticketCategoryId||'';
    [...staff.options].forEach(o=>o.selected=(c.ticketStaffRoleIds||[]).includes(o.value));form.elements.ticketTypesText.value=(Array.isArray(c.ticketTypes)?c.ticketTypes:['Support','Partenariat','Signalement','Bug']).join('\n');form.elements.ticketMaxOpenPerMember.value=c.ticketMaxOpenPerMember||1;form.elements.ticketArchiveEnabled.checked=c.ticketArchiveEnabled!==false;form.elements.ticketTranscriptEnabled.checked=c.ticketTranscriptEnabled!==false;form.elements.ticketPanelColor.value=c.ticketPanelColor||'#6C5CE7';form.elements.ticketPanelTitle.value=c.ticketPanelTitle||'Ouvre un ticket';form.elements.ticketPanelDescription.value=c.ticketPanelDescription||'Choisis un motif dans le menu pour ouvrir une demande privée.';form.elements.ticketPanelFooter.value=c.ticketPanelFooter||'Ang3l Manager • Support';form.elements.ticketPanelThumbnailUrl.value=c.ticketPanelThumbnailUrl||'';form.elements.ticketPanelBannerUrl.value=c.ticketPanelBannerUrl||'';form.elements.ticketPanelInfoFieldsEnabled.checked=c.ticketPanelInfoFieldsEnabled===true;$('#confirm-ticket-panel').textContent=c.ticketPanelMessageId?'Mettre à jour le panneau':'Publier ce panneau';renderTicketPanelPreview();
    const communityData=await api(`/api/guild/${activeGuild.id}/community`).catch(()=>({config:communityCache}));communityCache=communityData.config||communityCache;
    await loadTickets();
  } catch(error) { notice(error.message,true); }
}
function ticketConfigPayload(f){return{ticketPanelChannelId:f.elements.ticketPanelChannelId.value,ticketCategoryId:f.elements.ticketCategoryId.value,ticketStaffRoleIds:[...f.elements.ticketStaffRoleIds.selectedOptions].map(o=>o.value),ticketTypes:f.elements.ticketTypesText.value.split('\n').map(x=>x.trim()).filter(Boolean),ticketMaxOpenPerMember:Number(f.elements.ticketMaxOpenPerMember.value),ticketArchiveEnabled:f.elements.ticketArchiveEnabled.checked,ticketTranscriptEnabled:f.elements.ticketTranscriptEnabled.checked,ticketPanelColor:f.elements.ticketPanelColor.value,ticketPanelTitle:f.elements.ticketPanelTitle.value,ticketPanelDescription:f.elements.ticketPanelDescription.value,ticketPanelFooter:f.elements.ticketPanelFooter.value,ticketPanelThumbnailUrl:f.elements.ticketPanelThumbnailUrl.value,ticketPanelBannerUrl:f.elements.ticketPanelBannerUrl.value,ticketPanelInfoFieldsEnabled:f.elements.ticketPanelInfoFieldsEnabled.checked};}
async function saveTicketConfig(){const f=$('#ticket-config-form');return api(`/api/guild/${activeGuild.id}/tickets/config`,{method:'PUT',body:JSON.stringify(ticketConfigPayload(f))});}
$('#ticket-config-form').addEventListener('submit',async e=>{e.preventDefault();try{await saveTicketConfig();notice('Configuration des tickets enregistrée.');}catch(error){notice(error.message,true);}});
function renderTicketPanelPreview(){
  const f=$('#ticket-config-form');
  const color=/^#[0-9a-fA-F]{6}$/.test(f.elements.ticketPanelColor.value)?f.elements.ticketPanelColor.value:'#6C5CE7';
  const title=f.elements.ticketPanelTitle.value.trim()||'Ouvre un ticket';
  const description=f.elements.ticketPanelDescription.value;
  const footer=f.elements.ticketPanelFooter.value.trim();
  const safeImage=value=>{try{const url=new URL(value);return url.protocol==='https:'?url.href:'';}catch{return'';}};
  const thumbnail=safeImage(f.elements.ticketPanelThumbnailUrl.value),banner=safeImage(f.elements.ticketPanelBannerUrl.value);
  const fields=f.elements.ticketPanelInfoFieldsEnabled.checked;
  const info=fields?`<div class="discord-info-grid"><div class="discord-embed-field"><b>🎟️ Choix du motif</b><span>Sélectionne le motif qui correspond à ta demande dans le menu déroulant ci-dessous.</span></div><div class="discord-embed-field"><b>⏱️ Disponibilité</b><span>Notre équipe te répond dès que possible.<br><b>Temps moyen :</b> selon la disponibilité du staff</span></div><div class="discord-embed-field"><b>📌 Règles</b><span>• Un ticket par demande<br>• Décris le problème avec précision<br>• Reste courtois avec l’équipe</span></div></div>`:'';
  const markup=`<article class="discord-ticket-embed" style="--embed-accent:${color};border-left-color:${color}"><div class="discord-embed-main"><div class="discord-embed-copy"><h2>${esc(title)}</h2>${description?`<p>${esc(description).replace(/\n/g,'<br>')}</p>`:''}</div>${thumbnail?`<img class="discord-embed-thumb" src="${esc(thumbnail)}" alt="Thumbnail du panneau">`:''}</div>${info}${footer?`<small class="discord-embed-footer">${esc(footer)}</small>`:''}${banner?`<img class="discord-embed-banner" src="${esc(banner)}" alt="Bannière du panneau">`:''}<div class="discord-select-preview"><span>Choisis un motif…</span><b>⌄</b></div></article>`;
  $('#ticket-live-preview').innerHTML=markup;
  $('#ticket-panel-preview-content').innerHTML=markup;
}
$('#ticket-config-form').addEventListener('input',renderTicketPanelPreview);$('#ticket-config-form').addEventListener('change',renderTicketPanelPreview);
$('#preview-ticket-panel').addEventListener('click',()=>{renderTicketPanelPreview();$('#ticket-panel-preview').showModal();});$('#publish-ticket-panel').addEventListener('click',()=>{renderTicketPanelPreview();$('#ticket-panel-preview').showModal();});$('#close-ticket-preview').addEventListener('click',()=>$('#ticket-panel-preview').close());
$('#confirm-ticket-panel').addEventListener('click',async()=>{const button=$('#confirm-ticket-panel');button.disabled=true;try{await saveTicketConfig();const result=await api(`/api/guild/${activeGuild.id}/tickets/panel`,{method:'POST',body:'{}'});$('#ticket-panel-preview').close();button.textContent='Mettre à jour le panneau';notice(result.updated?'Panneau de tickets mis à jour sur Discord.':'Panneau de tickets publié sur Discord.');}catch(error){notice(error.message,true);}finally{button.disabled=false;}});
$('#ticket-status-filter').addEventListener('change',loadTickets);$('#ticket-search').addEventListener('input',()=>{clearTimeout(window.ticketSearchTimer);window.ticketSearchTimer=setTimeout(loadTickets,250);});$('#ticket-refresh').addEventListener('click',loadTickets);$('#close-ticket-transcript').addEventListener('click',()=>{$('#ticket-transcript-panel').hidden=true;});
async function loadTickets(){if(!activeGuild)return;const root=$('#ticket-list');try{const params=new URLSearchParams({status:$('#ticket-status-filter').value,q:$('#ticket-search').value});const {tickets}=await api(`/api/guild/${activeGuild.id}/tickets?${params}`);root.innerHTML=tickets.length?tickets.map(t=>`<article class="panel ticket-card status-${esc(t.status)}" data-ticket-status="${esc(t.status)}"><div class="ticket-avatar">${t.memberAvatar?`<img src="${esc(t.memberAvatar)}" alt="">`:'<span>☺</span>'}</div><div class="ticket-card-info"><div class="ticket-meta-line"><span class="ticket-status-badge">${ticketStatusLabel(t.status)}</span><span class="ticket-reason">${esc(t.reason)}</span></div><h2>${esc(t.memberName||t.memberId)}</h2><small class="muted"># ${esc(t.channelName)} · ${new Date(t.createdAt).toLocaleString('fr-FR')}${t.claimedByName?` · Pris en charge par ${esc(t.claimedByName)}`:''}</small></div><div class="request-actions">${['open','claimed'].includes(t.status)?`<button class="button small primary" data-ticket-action="claim" data-id="${esc(t.channelId)}">Prendre</button><button class="button small secondary" data-ticket-action="reply" data-id="${esc(t.channelId)}">Répondre</button><button class="button small danger" data-ticket-action="close" data-id="${esc(t.channelId)}">Fermer</button>`:''}${['closed','archived'].includes(t.status)?`<button class="button small secondary" data-ticket-action="reopen" data-id="${esc(t.channelId)}">Rouvrir</button>${t.status==='closed'?`<button class="button small secondary" data-ticket-action="archive" data-id="${esc(t.channelId)}">Archiver</button>`:''}`:''}<button class="button small secondary" data-ticket-transcript="${esc(t.channelId)}">Transcript</button><button class="button small danger" data-ticket-action="delete" data-id="${esc(t.channelId)}">Supprimer</button></div></article>`).join(''):'<div class="empty-list muted">Aucun ticket correspondant.</div>';
    tickets.forEach(t=>{if(t.satisfactionRating){const trigger=root.querySelector("[data-ticket-transcript=\""+t.channelId+"\"]");if(trigger)trigger.insertAdjacentHTML("afterend","<span class=\"ticket-rating\">Avis : "+Number(t.satisfactionRating)+"/5 ⭐</span>");}});
    $$('[data-ticket-action]',root).forEach(b=>b.addEventListener('click',async()=>{const action=b.dataset.ticketAction;let body={};if(action==='reply'){const text=promptTicketReply();if(!text)return;body.body=text;}if(['close','delete','archive'].includes(action)&&!confirm(action==='delete'?'Supprimer définitivement le salon du ticket ?':'Confirmer cette action sur le ticket ?'))return;try{await api(`/api/guild/${activeGuild.id}/tickets/${b.dataset.id}/${action}`,{method:'POST',body:JSON.stringify(body)});notice('Ticket mis à jour.');loadTickets();}catch(error){notice(error.message,true);}}));
    $$('[data-ticket-transcript]',root).forEach(b=>b.addEventListener('click',async()=>{try{const {ticket,transcript}=await api(`/api/guild/${activeGuild.id}/tickets/${b.dataset.ticketTranscript}/transcript`);$('#ticket-transcript-panel').hidden=false;$('#ticket-transcript-content').innerHTML=transcript.length?transcript.map(m=>`<div class="transcript-message"><img class="transcript-avatar" src="${esc(m.avatar||'')}" alt=""><b>${esc(m.author)}</b><small>${m.createdAt?new Date(m.createdAt).toLocaleString('fr-FR'):''}</small><p>${esc(m.content||'(message sans texte)')}</p>${(m.attachments||[]).map(url=>`<a href="${esc(url)}" target="_blank" rel="noopener">Pièce jointe</a>`).join(' ')}</div>`).join(''):`<p class="muted">Aucun transcript conservé. ${ticket.status!=='closed'?'Il sera créé lors de la fermeture si l’option est activée.':''}</p>`;$('#ticket-transcript-panel').scrollIntoView({behavior:'smooth',block:'start'});}catch(error){notice(error.message,true);}}));
  }catch(error){root.innerHTML=`<div class="notice error">${esc(error.message)}</div>`;notice(error.message,true);}}
function ensureExtraSettings(channels, roles) {
  const form=$('#settings-form');
  if (!form.elements.prefix) { const box=document.createElement('div'); box.className='extra-settings form-panel panel'; box.innerHTML='<h2>Préfixe et protection</h2><label>Préfixe des commandes texte<input name="prefix" maxlength="5" value="!" placeholder="!"></label><label class="switch-row"><span><b>Bloquer les invitations Discord</b><small>Supprime les liens discord.gg dans ce serveur.</small></span><input type="checkbox" name="antiDiscordLinksEnabled"></label>';form.append(box); }
  let builders=$('#publish-tools');
  if(!builders){builders=document.createElement('div');builders.id='publish-tools';builders.className='settings-layout publish-tools';builders.innerHTML='<article class="panel form-panel"><h2>Créateur d’embed</h2><form id="embed-form" class="form-grid"><label>Salon<select name="channelId" required></select></label><label>Titre<input name="title" maxlength="256" required></label><label class="full-width">Description<textarea name="description" maxlength="4000" rows="4"></textarea></label><label>Couleur<input name="color" type="color" value="#8b5cf6"></label><label>Pied de page<input name="footer" maxlength="150"></label><div id="embed-preview" class="embed-preview full-width">Aperçu de l’embed</div><button class="button primary">Publier</button></form></article><article class="panel form-panel"><h2>Panneau de rôles par boutons</h2><form id="role-panel-form" class="form-grid"><label>Salon<select name="channelId" required></select></label><label>Titre<input name="title" maxlength="256" required></label><label class="full-width">Description<textarea name="description" maxlength="1000"></textarea></label><label class="full-width">Rôles (jusqu’à 5)<select name="roleIds" multiple size="5"></select></label><div id="panel-preview" class="embed-preview full-width">Sélectionne des rôles pour prévisualiser les boutons.</div><button class="button primary">Publier le panneau</button></form></article>';form.after(builders);
    const ef=$('#embed-form'),rf=$('#role-panel-form');
    ef.addEventListener('input',()=>$('#embed-preview').innerHTML=`<b>${esc(ef.elements.title.value||'Titre de l’embed')}</b><p>${esc(ef.elements.description.value||'La description apparaîtra ici.')}</p><small>${esc(ef.elements.footer.value)}</small>`);
    rf.elements.roleIds.addEventListener('change',()=>$('#panel-preview').innerHTML=[...rf.elements.roleIds.selectedOptions].map(o=>`<span class="button secondary small">${esc(o.text)}</span>`).join(' ')||'Sélectionne des rôles pour prévisualiser les boutons.');
    ef.addEventListener('submit',async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(ef));try{await api(`/api/guild/${activeGuild.id}/embeds`,{method:'POST',body:JSON.stringify(p)});notice('Embed publié.');}catch(err){notice(err.message,true);}});
    rf.addEventListener('submit',async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(rf));p.roleIds=[...rf.elements.roleIds.selectedOptions].map(o=>o.value);try{await api(`/api/guild/${activeGuild.id}/role-panels`,{method:'POST',body:JSON.stringify(p)});notice('Panneau de rôles publié.');}catch(err){notice(err.message,true);}});
  }
  for(const f of [$('#embed-form'),$('#role-panel-form')]){const select=f.elements.channelId;select.replaceChildren(new Option('Choisir un salon…',''));channels.filter(c=>[0,5].includes(c.type)).forEach(c=>select.add(new Option(`# ${c.name}`,c.id)));}
  const rs=$('#role-panel-form').elements.roleIds;rs.replaceChildren(...roles.filter(r=>r.editable).map(r=>new Option(r.name,r.id)));
}
function ticketStatusLabel(status){return ({open:'Ouvert',claimed:'Pris en charge',closed:'Fermé',archived:'Archivé',deleted:'Supprimé'})[status]||status;}
function promptTicketReply(){const snippets=communityCache.ticketSnippets||[];const promptText=snippets.length?'Réponses rapides disponibles :\n'+snippets.map((s,i)=>`${i+1}. ${s.label}`).join('\n')+'\n\nTape un numéro ou écris ta réponse :':'Écris ta réponse dans le ticket :';const value=prompt(promptText);if(value===null)return null;const index=Number(value);return Number.isInteger(index)&&index>0&&snippets[index-1]?snippets[index-1].body:value;}
function communityFormSnapshot(){const root=$('#community-form');if(!root)return '[]';const fields=Array.from(root.querySelectorAll('input[name],select[name],textarea[name]')).filter(el=>!el.closest('#warning-form'));return JSON.stringify(fields.map(el=>el.type==='checkbox'?el.checked:el.type==='select-multiple'?Array.from(el.selectedOptions||[]).map(o=>o.value):el.value));}
function markCommunityClean(){const root=$('#community-form'),button=$('#community-save');if(!root||!button)return;root.dataset.snapshot=communityFormSnapshot();button.disabled=true;}
$('#community-form')?.addEventListener('input',()=>{const root=$('#community-form'),button=$('#community-save');if(root&&button)button.disabled=communityFormSnapshot()===root.dataset.snapshot;});$('#community-form')?.addEventListener('change',()=>{const root=$('#community-form'),button=$('#community-save');if(root&&button)button.disabled=communityFormSnapshot()===root.dataset.snapshot;});
async function loadCommunityWorkspace(){if(!activeGuild)return;try{const [community,channelsData,rolesData]=await Promise.all([api(`/api/guild/${activeGuild.id}/community`),api(`/api/guild/${activeGuild.id}/channels`),api(`/api/guild/${activeGuild.id}/roles`)]);const c=community.config||{},channels=channelsData.channels||[],roles=rolesData.roles||[];communityCache=c;const root=$('#community-form');for(const name of ['welcomeChannelId','leaveChannelId']){const select=root.querySelector(`[name="${name}"]`);select.replaceChildren(new Option('Désactivé',''),...channels.filter(x=>[0,5].includes(x.type)).map(x=>new Option(`# ${x.name}`,x.id)));select.value=c[name]||'';}const socialChannel=root.querySelector('[name="socialChannelId"]');socialChannel.replaceChildren(new Option('Même salon que la commande',''),...channels.filter(x=>[0,5].includes(x.type)).map(x=>new Option(`# ${x.name}`,x.id)));socialChannel.value=c.socialChannelId||'';root.querySelector('[name="socialCommandsEnabled"]').checked=c.socialCommandsEnabled!==false;const socialRoles=root.querySelector('[name="socialRoleIds"]');socialRoles.replaceChildren(...roles.map(x=>new Option(x.name,x.id)));[...socialRoles.options].forEach(o=>o.selected=(c.socialRoleIds||[]).includes(o.value));const ar=root.querySelector('[name="autoRoleIds"]');ar.replaceChildren(...roles.map(x=>new Option(x.name,x.id)));[...ar.options].forEach(o=>o.selected=(c.autoRoleIds||[]).includes(o.value));root.querySelector('[name="customCommandsText"]').value=(c.customCommands||[]).map(x=>`${x.trigger}|${x.response}`).join('\n');root.querySelector('[name="keywordRepliesText"]').value=(c.keywordReplies||[]).map(x=>`${x.keyword}|${x.response}`).join('\n');const keywordChannels=root.querySelector('[name="keywordChannelIds"]');keywordChannels.replaceChildren(...channels.filter(x=>[0,5].includes(x.type)).map(x=>new Option(`# ${x.name}`,x.id)));[...keywordChannels.options].forEach(o=>o.selected=(c.keywordChannelIds||[]).includes(o.value));for(const name of ['memberCountChannelId','voiceCountChannelId','joinToCreateChannelId']){const select=root.querySelector(`[name="${name}"]`);select.replaceChildren(new Option('Désactivé',''),...channels.filter(x=>x.type===2).map(x=>new Option(`◖ ${x.name}`,x.id)));select.value=c[name]||'';}const cat=root.querySelector('[name="tempVoiceCategoryId"]');cat.replaceChildren(new Option('Sans catégorie',''),...channels.filter(x=>x.type===4).map(x=>new Option(x.name,x.id)));cat.value=c.tempVoiceCategoryId||'';root.querySelector('[name="xpEnabled"]').checked=c.xpEnabled;root.querySelector('[name="welcomeMessage"]').value=c.welcomeMessage||'';root.querySelector('[name="welcomeColor"]').value=c.welcomeColor||'#806bff';root.querySelector('[name="botStatus"]').value=c.botStatus||'';root.querySelector('[name="xpRewardsText"]').value=(c.xpRewards||[]).map(x=>`${x.level}|${x.roleId}`).join('\n');root.querySelector('[name="ticketSnippetsText"]').value=(c.ticketSnippets||[]).map(x=>`${x.label}|${x.body}`).join('\n');$$('[data-community-text-channel]').forEach(s=>{s.replaceChildren(new Option('Choisir…',''),...channels.filter(x=>[0,5].includes(x.type)).map(x=>new Option(`# ${x.name}`,x.id)));});$('#community-leaderboard').innerHTML=(community.leaderboard||[]).map((x,i)=>`<div class="ranking-row"><b>${i+1}</b><span>${esc(x.username||x.userId)}</span><small>Niv. ${x.level||0} · ${x.xp} XP</small></div>`).join('')||'<p class="muted">Active les niveaux XP pour commencer le classement.</p>';renderWarnings(community.warnings||[]);$('#export-config').href=`/api/guild/${activeGuild.id}/export`;markCommunityClean();await loadStaffNotes();}catch(error){notice(error.message,true);}}
function renderWarnings(warnings){$('#warning-list').innerHTML=warnings.length?warnings.slice(0,20).map(w=>`<div class="moderation-row"><span><b>${esc(w.memberName||w.memberId)}</b><small>${esc(w.reason)} · ${new Date(w.createdAt).toLocaleDateString('fr-FR')}</small></span><button class="button small danger" data-unwarn="${esc(w.id)}">Retirer</button></div>`).join(''):'<p class="muted">Aucun avertissement enregistré.</p>';$$('[data-unwarn]').forEach(b=>b.addEventListener('click',async()=>{try{await api(`/api/guild/${activeGuild.id}/warnings/${b.dataset.unwarn}`,{method:'DELETE'});notice('Avertissement retiré.');loadCommunityWorkspace();}catch(e){notice(e.message,true);}}));}
async function loadStaffNotes(){const memberId=$('#staff-note-form').elements.memberId.value.trim();if(!memberId){$('#staff-note-list').innerHTML='<p class="muted">Saisis un ID de membre pour consulter ses notes.</p>';return;}try{const {notes}=await api(`/api/guild/${activeGuild.id}/notes?memberId=${encodeURIComponent(memberId)}`);$('#staff-note-list').innerHTML=notes.map(n=>`<div class="moderation-row"><span>${esc(n.body)}<small>${esc(n.authorName)} · ${new Date(n.createdAt).toLocaleString('fr-FR')}</small></span></div>`).join('')||'<p class="muted">Aucune note pour ce membre.</p>';}catch(e){notice(e.message,true);}}
$('#community-save').addEventListener('click',async()=>{const root=$('#community-form'),rewards=root.querySelector('[name="xpRewardsText"]').value.split('\n').map(x=>x.trim()).filter(Boolean).map(row=>{const [level,roleId]=row.split('|');return{level:Number(level),roleId:String(roleId||'').trim()};});const snippets=root.querySelector('[name="ticketSnippetsText"]').value.split('\n').map(row=>{const i=row.indexOf('|');return i<0?null:{label:row.slice(0,i).trim(),body:row.slice(i+1).trim()};}).filter(x=>x?.label&&x.body);const payload={xpEnabled:root.querySelector('[name="xpEnabled"]').checked,xpRewards:rewards,welcomeChannelId:root.querySelector('[name="welcomeChannelId"]').value,leaveChannelId:root.querySelector('[name="leaveChannelId"]').value,welcomeMessage:root.querySelector('[name="welcomeMessage"]').value,welcomeColor:root.querySelector('[name="welcomeColor"]').value,memberCountChannelId:root.querySelector('[name="memberCountChannelId"]').value,voiceCountChannelId:root.querySelector('[name="voiceCountChannelId"]').value,joinToCreateChannelId:root.querySelector('[name="joinToCreateChannelId"]').value,tempVoiceCategoryId:root.querySelector('[name="tempVoiceCategoryId"]').value,botStatus:root.querySelector('[name="botStatus"]').value,socialCommandsEnabled:root.querySelector('[name="socialCommandsEnabled"]').checked,socialChannelId:root.querySelector('[name="socialChannelId"]').value,socialRoleIds:[...root.querySelector('[name="socialRoleIds"]').selectedOptions].map(o=>o.value),autoRoleIds:[...root.querySelector('[name="autoRoleIds"]').selectedOptions].map(o=>o.value),customCommands:root.querySelector('[name="customCommandsText"]').value.split('\n').map(row=>{const i=row.indexOf('|');return i<0?null:{trigger:row.slice(0,i).trim(),response:row.slice(i+1).trim()};}).filter(x=>x?.trigger&&x.response),keywordReplies:root.querySelector('[name="keywordRepliesText"]').value.split('\n').map(row=>{const i=row.indexOf('|');return i<0?null:{keyword:row.slice(0,i).trim(),response:row.slice(i+1).trim()};}).filter(x=>x?.keyword&&x.response),keywordChannelIds:[...root.querySelector('[name="keywordChannelIds"]').selectedOptions].map(o=>o.value),ticketSnippets:snippets};try{await api(`/api/guild/${activeGuild.id}/community`,{method:'PUT',body:JSON.stringify(payload)});communityCache={...communityCache,...payload};markCommunityClean();notice('Outils de communauté enregistrés.');}catch(e){notice(e.message,true);}});
$('#warning-form').addEventListener('submit',async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(e.currentTarget));try{await api(`/api/guild/${activeGuild.id}/warnings`,{method:'POST',body:JSON.stringify(p)});e.currentTarget.reset();notice('Avertissement ajouté.');loadCommunityWorkspace();}catch(err){notice(err.message,true);}});
$('#staff-note-form').elements.memberId.addEventListener('change',loadStaffNotes);$('#staff-note-form').addEventListener('submit',async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(e.currentTarget));try{await api(`/api/guild/${activeGuild.id}/notes`,{method:'POST',body:JSON.stringify(p)});e.currentTarget.elements.body.value='';notice('Note interne enregistrée.');loadStaffNotes();}catch(err){notice(err.message,true);}});
$('#giveaway-form').addEventListener('submit',async e=>{e.preventDefault();try{await api(`/api/guild/${activeGuild.id}/giveaways`,{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.currentTarget)))});e.currentTarget.reset();notice('Concours publié.');}catch(err){notice(err.message,true);}});
$('#reminder-form').addEventListener('submit',async e=>{e.preventDefault();const p=Object.fromEntries(new FormData(e.currentTarget));p.publishAt=new Date(p.publishAt).toISOString();try{await api(`/api/guild/${activeGuild.id}/reminders`,{method:'POST',body:JSON.stringify(p)});e.currentTarget.reset();notice('Rappel programmé.');}catch(err){notice(err.message,true);}});
$('#guild-select').addEventListener('change', (e) => selectGuild(e.target.value));
$$('.nav-item').forEach((b) => b.addEventListener('click', () => showView(b.dataset.view)));
$('#global-search').addEventListener('keydown',e=>{if(e.key==='Enter'){const q=e.currentTarget.value.toLocaleLowerCase('fr').trim();if(!q)return;const choices=[['tickets','tickets'],['ticket','tickets'],['communauté','community'],['xp','community'],['membres','members'],['rôles','members'],['salons','channels'],['partenariats','partnerships'],['suggestions','suggestions'],['configuration','settings'],['accueil','overview']];const hit=choices.find(([word])=>word.includes(q)||q.includes(word));if(hit){showView(hit[1]);e.currentTarget.value='';}}});document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('#global-search').focus();$('#global-search').select();}});
$$('.go-settings').forEach((b) => b.addEventListener('click', () => showView('settings')));
$$('.go-partners').forEach((b) => b.addEventListener('click', () => showView('partnerships')));
$('#login').addEventListener('click', () => { location.href = '/auth/discord'; });
initializeCommandCatalog();
$('#health-refresh')?.addEventListener('click',async()=>{const b=$('#health-refresh');b.disabled=true;b.textContent='Verification...';try{await loadStats();notice('Diagnostic actualise.');}finally{b.disabled=false;b.textContent='Tester & actualiser';}});
$('#logout').addEventListener('click', async () => { await api('/auth/logout', { method: 'POST' }); location.reload(); });
$('#settings-form').addEventListener('submit', async (e) => {
  e.preventDefault(); const f = e.currentTarget, payload = Object.fromEntries(new FormData(f));
  payload.minimumMembers = Number(payload.minimumMembers || 0);
  for (const k of ['partnershipDirectory', 'moderationEnabled', 'antiSpamEnabled','antiDiscordLinksEnabled']) payload[k] = f.elements[k].checked;
  payload.prefix = f.elements.prefix.value.trim() || '!';
  payload.blockedWords = f.elements.blockedWordsText.value.split(',').map((x) => x.trim()).filter(Boolean); delete payload.blockedWordsText;
  try { const result = await api(`/api/guild/${activeGuild.id}/settings`, { method: 'PUT', body: JSON.stringify(payload) }); activeGuild.settings = result.settings; await api(`/api/guild/${activeGuild.id}/partner-register`, { method: 'POST', body: JSON.stringify({ enabled: payload.partnershipDirectory }) }); notice('Configuration enregistree.'); }
  catch (error) { notice(error.message, true); }
});
$$('.tab').forEach((b) => b.addEventListener('click', () => { currentTab = b.dataset.tab; $$('.tab').forEach((t) => t.classList.toggle('active', t === b)); loadPartnerships(); }));
async function loadPartnerships() {
  if (!activeGuild) return;
  const root = $('#partnership-content'); root.innerHTML = '<div class="empty-list muted">Chargement...</div>';
  try {
    if (currentTab === 'prospecting') {
      const { leads } = await api(`/api/guild/${activeGuild.id}/partner-leads`); window.currentPartnerLeads = leads;
      root.innerHTML = `<article class="panel prospect-form"><h2>Vérifier une invitation</h2><form id="partner-check-form" class="form-grid"><label class="full-width">Invitation Discord<input name="invite" required placeholder="discord.gg/…"></label><label>Minimum de membres<input name="minimumMembers" type="number" min="0" step="1" value="0" required></label><button class="button primary" type="submit">Vérifier</button></form><small class="hint">Discord fournit un nombre approximatif de membres.</small></article><article class="panel prospect-form"><h2>Ajouter un prospect</h2><form id="partner-add-form" class="form-grid"><label>Invitation<input name="invite" required placeholder="discord.gg/…"></label><label>Nom du serveur<input name="name" required maxlength="100"></label><label>Membres estimés<input name="memberCount" type="number" min="0" required></label><label>Statut<select name="status"><option value="contact">À contacter</option><option value="ticket_open">Ticket ouvert</option><option value="pending">En attente</option><option value="rejected">Refusé</option></select></label><label class="full-width">Notes<textarea name="notes" rows=2 maxlength="2000"></textarea></label><button class="button primary">Ajouter</button></form></article><div class="lead-list">${leads.length ? leads.map(l => `<article class="panel lead-card" data-prospect="${esc(l.id)}"><div class="lead-title">${l.icon ? `<img src="${esc(l.icon)}" alt="">` : ''}<div><h2>${esc(l.name)}</h2><small>${Number(l.memberCount ?? 0).toLocaleString('fr-FR')} membres estimés · ${new Date(l.createdAt).toLocaleDateString('fr-FR')}</small></div></div><p class="${l.status === 'conditions_not_met' ? 'lead-fail' : 'muted'}">${l.status === 'conditions_not_met' ? `Conditions non remplies · ${esc(l.reason)}` : l.status === 'validated' ? 'Validé et publié' : ['ticket_open','in_progress'].includes(l.status) ? 'Ticket ouvert / En cours' : l.status === 'pending' ? 'En attente' : l.status === 'rejected' ? 'Refus\u00e9' : l.status === 'contact' ? '\u00c0 contacter' : 'Conditions remplies'}${l.dmSent === false ? ' · MP non envoyé, consultez les brouillons ci-dessous.' : ''}</p>${l.status !== 'conditions_not_met' ? `<div class="draft-grid"><label>Demande<textarea readonly rows="5">${esc(l.requestMessage)}</textarea></label><label>Publicité<textarea readonly rows="5">${esc(l.adText)}</textarea></label></div><div class="request-actions"><button class="button small secondary" data-copy="${esc(l.id)}">Copier demande + pub</button>${l.status !== 'validated' ? `<button class="button small primary" data-validate="${esc(l.id)}">Valider et publier</button>` : ''}</div>` : ''}</article>`).join('') : '<div class="empty-list muted">Aucun serveur vérifié.</div>'}</div>`;
      $('#partner-check-form').addEventListener('submit', async e => { e.preventDefault(); const f=e.currentTarget; const payload=Object.fromEntries(new FormData(f)); payload.minimumMembers=Number(payload.minimumMembers); const button=f.querySelector('button'); button.disabled=true; button.textContent='Vérification…'; try { await api(`/api/guild/${activeGuild.id}/partner-leads/check`,{method:'POST',body:JSON.stringify(payload)}); notice('Invitation vérifiée.'); loadPartnerships(); } catch(err) { notice(err.message,true); button.disabled=false; button.textContent='Vérifier'; } });
      $('#partner-add-form').addEventListener('submit',async e=>{e.preventDefault();const f=e.currentTarget,p=Object.fromEntries(new FormData(f));p.memberCount=Number(p.memberCount);try{await api(`/api/guild/${activeGuild.id}/partner-leads`,{method:'POST',body:JSON.stringify(p)});notice('Prospect ajouté.');loadPartnerships();}catch(err){notice(err.message,true);}});
      $$('[data-lead-status]',root).forEach(b=>b.addEventListener('click',async()=>{try{await api(`/api/guild/${activeGuild.id}/partner-leads/${b.dataset.id}/status`,{method:'POST',body:JSON.stringify({status:b.dataset.leadStatus})});notice(b.dataset.leadStatus==='validated'?'Partenariat publié.':'Demande mise en cours.');loadPartnerships();loadStats();}catch(err){notice(err.message,true);}}));
      return;
    }
    if (currentTab === 'directory') {
      const { partners } = await api('/api/partners');
      root.innerHTML = `<div class="directory-grid">${partners.length ? partners.map((p) => `<article class="partner-card"><h3>${esc(p.name || 'Serveur partenaire')}</h3><p>${esc(p.conditions || 'Communaute volontairement inscrite au repertoire.')}</p><div class="partner-meta">${p.minimumMembers ? `Minimum demande : ${p.minimumMembers} membres` : 'Profil partenaire'}</div>${p.invite ? `<a class="button secondary small" href="${esc(p.invite)}" target="_blank" rel="noopener">Rejoindre ↗</a>` : ''}${p.guildId === activeGuild.id ? '<span class="status-tag">Ton serveur</span>' : `<button class="button secondary small" data-propose="${esc(p.guildId)}">Proposer un partenariat →</button>`}</article>`).join('') : '<div class="empty-list muted">Repertoire vide. Inscris ton serveur dans Configuration.</div>'}</div>`;
      $$('[data-propose]', root).forEach((b) => b.addEventListener('click', () => { $('#proposal-form').elements.targetGuildId.value = b.dataset.propose; $('#proposal-dialog').showModal(); }));
      return;
    }
    const { requests } = await api(`/api/guild/${activeGuild.id}/partner-requests`);
    const pending = requests.filter((r) => r.targetGuildId === activeGuild.id && r.status === 'pending');
    $('#request-count').textContent = pending.length || ''; $('#tab-pending').textContent = pending.length;
    if (currentTab === 'requests') {
      root.innerHTML = pending.length ? pending.map((r) => `<article class="panel request-card"><div><div class="eyebrow">DEMANDE RECUE</div><h2>${esc(r.sourceName)} → ${esc(r.targetName)}</h2><p>${esc(r.proposal)}</p>${r.proposedConditions ? `<p><b>Conditions proposees :</b> ${esc(r.proposedConditions)}</p>` : ''}<small class="muted">Membres declares : ${Number(r.memberCount || 0).toLocaleString('fr-FR')} · ${new Date(r.createdAt).toLocaleString('fr-FR')}</small></div><div class="request-actions"><button class="button small primary" data-decision="accepted" data-id="${r.id}">Accepter</button><button class="button small danger" data-decision="rejected" data-id="${r.id}">Refuser</button></div></article>`).join('') : '<div class="empty-list muted">Aucune demande en attente.</div>';
      $$('[data-decision]', root).forEach((b) => b.addEventListener('click', async () => { const expiresAt = new Date(Date.now() + 30 * 86400000).toISOString(); try { await api(`/api/guild/${activeGuild.id}/partner-requests/${b.dataset.id}/decision`, { method: 'POST', body: JSON.stringify({ decision: b.dataset.decision, expiresAt: b.dataset.decision === 'accepted' ? expiresAt : null }) }); notice(b.dataset.decision === 'accepted' ? 'Partenariat accepte pour 30 jours.' : 'Demande refusee.'); loadPartnerships(); loadStats(); } catch (error) { notice(error.message, true); } }));
      return;
    }
    const { partnerships } = await api(`/api/guild/${activeGuild.id}/partnerships`);
    const history = requests.filter((r) => r.status !== 'pending').map((r) => `<article class="panel request-card"><div><div class="eyebrow">DEMANDE ${esc(r.status.toUpperCase())}</div><h2>${esc(r.sourceName)} → ${esc(r.targetName)}</h2><p>${esc(r.proposal)}</p></div><span class="status-tag">${esc(r.status)}</span></article>`);
    const relationships = partnerships.map((p) => { const ix = p.guildIds.indexOf(activeGuild.id), other = p.guildNames[ix === 0 ? 1 : 0]; return `<article class="panel request-card"><div><div class="eyebrow">PARTENARIAT ${esc(p.status.toUpperCase())}</div><h2>${esc(other || 'Serveur partenaire')}</h2><p>${p.expiresAt ? `Expire le ${new Date(p.expiresAt).toLocaleDateString('fr-FR')}` : 'Sans expiration'} · Annonce prévue : ${new Date(p.publishAt).toLocaleString('fr-FR')}</p></div><div class="request-actions"><button class="button small secondary" data-chat="${p.id}" data-title="${esc(other || 'Partenaire')}">Conversation</button><button class="button small" data-renew="${p.id}">Renouveler 30 jours</button></div></article>`; });
    root.innerHTML = [...relationships, ...history].join('') || '<div class="empty-list muted">Aucun historique pour le moment.</div>';
    $$('[data-chat]', root).forEach((b) => b.addEventListener('click', () => openConversation(b.dataset.chat, b.dataset.title)));
    $$('[data-renew]', root).forEach((b) => b.addEventListener('click', async () => { try { await api(`/api/guild/${activeGuild.id}/partnerships/${b.dataset.renew}/renew`, { method: 'POST', body: JSON.stringify({ expiresAt: new Date(Date.now() + 30 * 86400000).toISOString() }) }); notice('Partenariat renouvele pour 30 jours.'); loadPartnerships(); } catch (error) { notice(error.message, true); } }));
  } catch (error) { root.innerHTML = `<div class="notice error">${esc(error.message)}</div>`; }
}
$('#proposal-form').addEventListener('submit', async (e) => {
  e.preventDefault(); const f = e.currentTarget, payload = Object.fromEntries(new FormData(f)); payload.memberCount = Number(payload.memberCount);
  try { await api(`/api/guild/${activeGuild.id}/partner-requests`, { method: 'POST', body: JSON.stringify(payload) }); $('#proposal-dialog').close(); f.reset(); notice('Proposition envoyee.'); currentTab = 'requests'; $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === currentTab)); loadPartnerships(); }
  catch (error) { notice(error.message, true); }
});
async function loadAnnouncements() {
  if (!activeGuild) return;
  try { const { announcements } = await api(`/api/guild/${activeGuild.id}/announcements`); const rows = announcements.filter((a) => a.status === 'scheduled'); $('#announcement-list').innerHTML = rows.length ? `<div class="eyebrow">ANNONCES PROGRAMMEES</div>${rows.map((a) => `<p class="muted">${new Date(a.publishAt).toLocaleString('fr-FR')} · ${esc(a.title ? `${a.title} - ${a.message}` : a.message).slice(0, 100)}</p>`).join('')}` : '<p class="muted">Aucune annonce programmee.</p>'; } catch (error) { notice(error.message, true); }
}
$('#announcement-form').addEventListener('submit', async (e) => { e.preventDefault(); const f = e.currentTarget, payload = Object.fromEntries(new FormData(f)); payload.publishAt = new Date(payload.publishAt).toISOString(); payload.repeatHours=Number(payload.repeatHours||0); try { await api(`/api/guild/${activeGuild.id}/announcements`, { method: 'POST', body: JSON.stringify(payload) }); f.reset(); notice('Annonce programmee.'); loadAnnouncements(); } catch (error) { notice(error.message, true); } });
$('#member-search').addEventListener('submit', async (e) => { e.preventDefault(); loadMembers(e.currentTarget.elements.q.value); });
async function loadMembers(query = '') {
  if (!activeGuild) return;
  const root = $('#members-list'); root.innerHTML = '<div class="empty-list muted">Chargement...</div>';
  try {
    const [{ members }, { roles }] = await Promise.all([api(`/api/guild/${activeGuild.id}/members?q=${encodeURIComponent(query)}`), api(`/api/guild/${activeGuild.id}/roles`)]);
    renderRoleManager(roles);
    root.innerHTML = members.length ? members.map((m) => `<article class="panel member-row"><div class="member-ident"><img src="${esc(m.avatar)}" alt=""><div><b>${esc(m.name)}</b><small>${esc(m.tag)}</small></div></div><select data-member-role="${m.id}">${roles.map((r) => `<option value="${r.id}">${esc(r.name)}</option>`).join('')}</select><div class="request-actions"><button class="button small secondary" data-role-action="add" data-member="${m.id}">Ajouter rôle</button><button class="button small danger" data-role-action="remove" data-member="${m.id}">Retirer</button><button class="button small danger" data-member-action="kick" data-member="${m.id}">Expulser</button><button class="button small danger" data-member-action="ban" data-member="${m.id}">Bannir</button></div></article>`).join('') : '<div class="empty-list muted">Aucun membre trouvé.</div>';
    $$('[data-role-action]', root).forEach((b) => b.addEventListener('click', async () => { const roleId = $(`[data-member-role="${b.dataset.member}"]`, root).value; try { await api(`/api/guild/${activeGuild.id}/members/${b.dataset.member}/roles`, { method: 'POST', body: JSON.stringify({ roleId, action: b.dataset.roleAction }) }); notice('Rôle mis à jour.'); } catch (error) { notice(error.message, true); } }));
    $$('[data-member-action]', root).forEach((b) => b.addEventListener('click', async () => { const action = b.dataset.memberAction; if (!confirm(`Confirmer ${action === 'ban' ? 'le bannissement' : "l'expulsion"} de ce membre ?`)) return; try { await api(`/api/guild/${activeGuild.id}/members/${b.dataset.memberId || b.dataset.member}/${action}`, { method: 'DELETE' }); notice('Action de modération effectuée.'); loadMembers(query); } catch (error) { notice(error.message, true); } }));
  } catch (error) { root.innerHTML = `<div class="notice error">${esc(error.message)}</div>`; }
}
function renderRoleManager(roles) {
  let root=$('#role-manager');if(!root){root=document.createElement('section');root.id='role-manager';root.className='panel role-manager';$('#member-search').after(root);}
  const perms=['ViewChannel','SendMessages','EmbedLinks','ReadMessageHistory','Connect','Speak','ManageMessages','KickMembers','BanMembers','ModerateMembers'];
  root.innerHTML=`<h2>Gestion des rôles</h2><form id="role-create-form" class="form-grid"><label>Nom<input name="name" maxlength="100" minlength="2" required></label><label>Couleur<input name="color" type="color" value="#8b5cf6"></label><label class="switch-row"><span>Afficher séparément</span><input type="checkbox" name="hoist"></label><fieldset class="permission-grid full-width"><legend>Permissions (aucune permission Administrateur)</legend>${perms.map(p=>`<label><input type="checkbox" name="permissions" value="${p}"> ${p}</label>`).join('')}</fieldset><button class="button primary">Créer le rôle</button></form><div class="role-list">${roles.filter(r=>r.editable).map(r=>`<form class="role-edit panel" data-role-id="${r.id}"><input name="name" value="${esc(r.name)}" maxlength="100" required><input name="color" type="color" value="${/^#[0-9a-f]{6}$/i.test(r.color)?r.color:'#8b5cf6'}"><label><input name="hoist" type="checkbox" ${r.hoist?'checked':''}> Séparé</label><details class="role-permissions"><summary>Permissions</summary><div class="permission-grid">${perms.map(p=>`<label><input type="checkbox" name="permissions" value="${p}" ${r.permissions.includes(p)?'checked':''}> ${p}</label>`).join('')}</div></details><button class="button small secondary">Enregistrer</button><button type="button" class="button small danger" data-delete-role="${r.id}">Supprimer</button></form>`).join('')}</div>`;
  $('#role-create-form').addEventListener('submit',async e=>{e.preventDefault();const f=e.currentTarget,p=Object.fromEntries(new FormData(f));p.hoist=f.elements.hoist.checked;p.permissions=[...f.querySelectorAll('[name="permissions"]:checked')].map(x=>x.value);try{await api(`/api/guild/${activeGuild.id}/roles`,{method:'POST',body:JSON.stringify(p)});notice('Rôle créé.');loadMembers();}catch(err){notice(err.message,true);}});
  $$('.role-edit',root).forEach(f=>f.addEventListener('submit',async e=>{e.preventDefault();try{await api(`/api/guild/${activeGuild.id}/roles/${f.dataset.roleId}`,{method:'PATCH',body:JSON.stringify({name:f.elements.name.value,color:f.elements.color.value,hoist:f.elements.hoist.checked,permissions:[...f.querySelectorAll('[name="permissions"]:checked')].map(x=>x.value)})});notice('Rôle modifié.');loadMembers();}catch(err){notice(err.message,true);}}));
  $$('[data-delete-role]',root).forEach(b=>b.addEventListener('click',async()=>{if(!confirm('Supprimer ce rôle ? Les membres le perdront.'))return;try{await api(`/api/guild/${activeGuild.id}/roles/${b.dataset.deleteRole}`,{method:'DELETE'});notice('Rôle supprimé.');loadMembers();}catch(err){notice(err.message,true);}}));
}
function setupChannelForm(channels, roles) {
  const form=$('#channel-create');
  if(!form.elements.type){form.classList.add('channel-create-form');form.insertAdjacentHTML('afterbegin','<select name="type"><option value="text">Salon texte</option><option value="category">Catégorie</option><option value="voice">Salon vocal</option><option value="announcement">Salon d’annonces</option></select><select name="parentId"><option value="">Sans catégorie</option></select><select name="preset"><option value="public">Public</option><option value="staff">Staff uniquement</option><option value="readonly">Lecture seule</option></select><select name="staffRoleId"><option value="">Rôle du staff</option></select>');form.addEventListener('submit',async e=>{e.preventDefault();const f=e.currentTarget;if(f.elements.preset.value==='staff'&&!f.elements.staffRoleId.value){notice('Choisis le rôle staff pour appliquer cette règle.',true);return;}try{await api(`/api/guild/${activeGuild.id}/channels/create`,{method:'POST',body:JSON.stringify({name:f.elements.name.value,type:f.elements.type.value,parentId:f.elements.parentId.value||null,preset:f.elements.preset.value,staffRoleId:f.elements.staffRoleId.value||null})});f.reset();notice('Salon ou catégorie créé.');loadManagedChannels();loadSettings();}catch(err){notice(err.message,true);}});}
  const parent=form.elements.parentId;parent.replaceChildren(new Option('Sans catégorie',''));channels.filter(c=>c.type===4).forEach(c=>parent.add(new Option(c.name,c.id)));
  const staff=form.elements.staffRoleId;staff.replaceChildren(new Option('Rôle du staff',''));roles.forEach(r=>staff.add(new Option(r.name,r.id)));
}
async function loadManagedChannels() {
  if (!activeGuild) return;
  const root = $('#channel-list');
  try {
    const { channels } = await api(`/api/guild/${activeGuild.id}/channels`);
    const {roles}=await api(`/api/guild/${activeGuild.id}/roles`);setupChannelForm(channels,roles);
    root.innerHTML = channels.map((c) => `<form class="panel channel-row" data-channel="${c.id}"><span>${c.type===4?'▱':c.type===2?'◖':'#'} </span><input name="name" value="${esc(c.name)}" maxlength="90"><select name="policy"><option value="custom" ${c.policy==='custom'?'selected':''}>Actuelles</option><option value="public" ${c.policy==='public'?'selected':''}>Public</option><option value="staff" ${c.policy==='staff'?'selected':''}>Staff</option><option value="readonly" ${c.policy==='readonly'?'selected':''}>Lecture seule</option></select><button class="button small secondary">Enregistrer</button><button type="button" class="button small danger" data-delete-channel="${c.id}">Supprimer</button></form>`).join('') || '<div class="empty-list muted">Aucun salon visible.</div>';
    $$('.channel-row', root).forEach((f) => f.addEventListener('submit', async (e) => { e.preventDefault(); try { if(f.elements.name.value!==channels.find(c=>c.id===f.dataset.channel)?.name) await api(`/api/guild/${activeGuild.id}/channels/${f.dataset.channel}`, { method: 'PATCH', body: JSON.stringify({ name: f.elements.name.value }) }); if(f.elements.policy.value!=='custom') await api(`/api/guild/${activeGuild.id}/channels/${f.dataset.channel}/policy`,{method:'PUT',body:JSON.stringify({preset:f.elements.policy.value})}); notice('Salon mis à jour.'); loadManagedChannels(); loadSettings(); } catch (error) { notice(error.message, true); } }));
    $$('[data-delete-channel]', root).forEach((b) => b.addEventListener('click', async () => { if (!confirm('Supprimer ce salon Discord ? Cette action ne peut pas être annulée.')) return; try { await api(`/api/guild/${activeGuild.id}/channels/${b.dataset.deleteChannel}`, { method: 'DELETE' }); notice('Salon supprimé.'); loadManagedChannels(); loadSettings(); } catch (error) { notice(error.message, true); } }));
  } catch (error) { root.innerHTML = `<div class="notice error">${esc(error.message)}</div>`; }
}
async function loadSuggestions() {
  if (!activeGuild) return;
  const root = $('#suggestion-list'); root.innerHTML = '<div class="empty-list muted">Chargement...</div>';
  try {
    const { suggestions } = await api(`/api/guild/${activeGuild.id}/suggestions`);
    root.innerHTML = suggestions.length ? suggestions.map((s) => `<article class="panel request-card"><div><div class="eyebrow">SUGGESTION ${esc(s.status.toUpperCase())}</div><h2>${esc(s.authorName)}</h2><p>${esc(s.body)}</p><small class="muted">${new Date(s.createdAt).toLocaleString('fr-FR')}</small></div><div class="request-actions"><button class="button small primary" data-suggestion-status="accepted" data-id="${s.id}">Retenir</button><button class="button small danger" data-suggestion-status="rejected" data-id="${s.id}">Refuser</button></div></article>`).join('') : '<div class="empty-list muted">Aucune suggestion reçue. Les membres peuvent utiliser /suggest.</div>';
    $$('[data-suggestion-status]', root).forEach((b) => b.addEventListener('click', async () => { try { await api(`/api/guild/${activeGuild.id}/suggestions/${b.dataset.id}/decision`, { method: 'POST', body: JSON.stringify({ status: b.dataset.suggestionStatus }) }); notice('Statut de suggestion mis à jour.'); loadSuggestions(); } catch (error) { notice(error.message, true); } }));
  } catch (error) { root.innerHTML = `<div class="notice error">${esc(error.message)}</div>`; }
}
async function openConversation(id, title) { activeConversationId = id; $('#conversation-title').textContent = title; $('#conversation-dialog').showModal(); await refreshConversation(); }
async function refreshConversation() {
  const { messages } = await api(`/api/guild/${activeGuild.id}/partner-messages/${activeConversationId}`);
  $('#conversation-messages').innerHTML = messages.map((m) => `<div class="conversation-bubble ${m.guildId === activeGuild.id ? 'mine' : ''}"><small>${esc(m.authorName)} · ${new Date(m.createdAt).toLocaleString('fr-FR')}</small>${esc(m.body)}</div>`).join('') || '<span class="muted">Aucun message. Lance la conversation.</span>';
  $('#conversation-messages').scrollTop = $('#conversation-messages').scrollHeight;
}
$('#conversation-form').addEventListener('submit', async (e) => { e.preventDefault(); const f = e.currentTarget; try { await api(`/api/guild/${activeGuild.id}/partner-messages/${activeConversationId}`, { method: 'POST', body: JSON.stringify({ body: f.elements.body.value }) }); f.reset(); refreshConversation(); } catch (error) { notice(error.message, true); } });
$$('[data-close-conversation]').forEach((b) => b.addEventListener('click', () => $('#conversation-dialog').close()));
$('#login').addEventListener('click', () => { location.href = '/auth/discord'; });
async function refreshNotifications() {
  if (!activeGuild) return;
  try {
    const { requests } = await api(`/api/guild/${activeGuild.id}/partner-requests`);
    const count = requests.filter((r) => r.targetGuildId === activeGuild.id && r.status === 'pending').length;
    $('#request-count').textContent = count || ''; $('#tab-pending').textContent = count;
    if ($('#view-partnerships').classList.contains('active') && currentTab === 'requests') loadPartnerships();
  } catch { /* Le badge sera actualisé à la prochaine vérification. */ }
}
setInterval(refreshNotifications, 30_000);
setInterval(() => { if(activeGuild) loadStats(); }, 30_000);
setInterval(() => { if ($('#conversation-dialog').open && activeConversationId) refreshConversation().catch(() => {}); }, 10_000);
boot();
function installEmbedTemplates() {
  const form = $('#embed-form'); if (!form || form.dataset.templatesReady) return;
  form.dataset.templatesReady = 'true';
  const bar = document.createElement('div'); bar.className = 'template-tools full-width';
  const select = document.createElement('select'); select.setAttribute('aria-label', 'Modèle enregistré');
  const save = document.createElement('button'); save.type = 'button'; save.className = 'button secondary'; save.textContent = 'Enregistrer le modèle';
  bar.append(select, save); form.prepend(bar);
  const key = 'ang3l.embed-templates';
  const loadTemplates = () => { const rows = JSON.parse(localStorage.getItem(key) || '[]'); select.replaceChildren(new Option('Modèles enregistrés', '')); rows.forEach((row, index) => select.add(new Option(row.name, String(index)))); };
  loadTemplates();
  save.addEventListener('click', () => { const name = prompt('Nom du modèle'); if (!name?.trim()) return; const rows = JSON.parse(localStorage.getItem(key) || '[]'); rows.push({ name: name.trim().slice(0, 60), title: form.elements.title.value, description: form.elements.description.value, color: form.elements.color.value, footer: form.elements.footer.value }); localStorage.setItem(key, JSON.stringify(rows.slice(-20))); loadTemplates(); notice('Modèle enregistré.'); });
  select.addEventListener('change', () => { if (!select.value) return; const row = JSON.parse(localStorage.getItem(key) || '[]')[Number(select.value)]; if (!row) return; for (const name of ['title','description','color','footer']) form.elements[name].value = row[name] || ''; form.elements.description.dispatchEvent(new Event('input', { bubbles: true })); });
}
new MutationObserver(installEmbedTemplates).observe(document.body, { childList: true, subtree: true });
const exportLink = $('#export-config');
if (exportLink) {
  const importInput = document.createElement('input'); importInput.type = 'file'; importInput.accept = 'application/json,.json'; importInput.hidden = true; exportLink.after(importInput);
  const importButton = document.createElement('button'); importButton.type = 'button'; importButton.className = 'button secondary'; importButton.textContent = 'Importer une sauvegarde'; exportLink.after(importButton);
  importButton.addEventListener('click', () => importInput.click());
  importInput.addEventListener('change', async () => { const file = importInput.files?.[0]; if (!file || !activeGuild) return; try { const backup = JSON.parse(await file.text()); await api(`/api/guild/${activeGuild.id}/import`, { method: 'POST', body: JSON.stringify(backup) }); notice('Configuration restaurée.'); await loadCommunityWorkspace(); await loadSettings(); } catch (error) { notice(error.message || 'Fichier JSON invalide.', true); } finally { importInput.value = ''; } });
}
const prospectRoot = $('#partnership-content');
function decorateProspects() {
  $$('.lead-card', prospectRoot).forEach(card => {
    if (card.querySelector('.lead-management')) return;
    const id = card.dataset.prospect || card.querySelector('[data-id]')?.dataset.id || card.querySelector('[data-copy]')?.dataset.copy;
    if (!id) return;
    const controls = document.createElement('div'); controls.className = 'lead-management';
    controls.innerHTML = `<label>Statut<select data-status><option value="contact">À contacter</option><option value="ticket_open">Ticket ouvert</option><option value="pending">En attente</option><option value="validated">Validé</option><option value="rejected">Refusé</option></select></label><label>Notes<textarea data-notes rows="2"></textarea></label><div class="request-actions"><button type="button" class="button small secondary" data-save>Enregistrer</button><button type="button" class="button small danger" data-remove>Supprimer</button></div>`;
    card.append(controls);
    const lead = (window.currentPartnerLeads || []).find(item => item.id === id);
    if (lead) { controls.querySelector('[data-status]').value = lead.status === 'draft' ? 'contact' : lead.status === 'in_progress' ? 'ticket_open' : lead.status; controls.querySelector('[data-notes]').value = lead.notes || ''; }
    controls.querySelector('[data-save]').addEventListener('click', async () => { try { await api(`/api/guild/${activeGuild.id}/partner-leads/${id}`, { method:'PATCH', body:JSON.stringify({ status:controls.querySelector('[data-status]').value, notes:controls.querySelector('[data-notes]').value }) }); notice(controls.querySelector('[data-status]').value==='validated'?'Partenariat publié.':'Prospect mis à jour.'); loadPartnerships(); loadStats(); } catch(error) { notice(error.message,true); } });
    controls.querySelector('[data-remove]').addEventListener('click', async () => { if(!confirm('Supprimer ce prospect ?'))return; try { await api(`/api/guild/${activeGuild.id}/partner-leads/${id}`,{method:'DELETE'});notice('Prospect supprimé.');loadPartnerships(); } catch(error) { notice(error.message,true); } });
  });
}
new MutationObserver(decorateProspects).observe(prospectRoot, { childList:true, subtree:true });
document.addEventListener('click', async event => { const button=event.target.closest('[data-validate]'); if(!button)return; event.preventDefault();button.disabled=true;try{await api(`/api/guild/${activeGuild.id}/partner-leads/${button.dataset.validate}`,{method:'PATCH',body:JSON.stringify({status:'validated'})});notice('Partenariat publi\u00e9.');loadPartnerships();loadStats();}catch(error){notice(error.message,true);button.disabled=false;} }, true);
document.addEventListener('click', async event => { const button=event.target.closest('[data-copy]'); if(!button)return; const lead=(window.currentPartnerLeads||[]).find(item=>item.id===button.dataset.copy); if(!lead)return; event.preventDefault();event.stopImmediatePropagation();try{await navigator.clipboard.writeText(`${lead.requestMessage||''}\n\n${lead.adText||''}`.trim());notice('Demande et publicité copiées.');}catch{notice('Copie impossible dans ce navigateur.',true);} }, true);
