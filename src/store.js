const fs = require('node:fs');
const path = require('node:path');

const dataDir = path.join(__dirname, '..', 'data');
const file = path.join(dataDir, 'manager.json');

function read() {
  fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(file)) fs.writeFileSync(file, JSON.stringify({ guilds: {}, partners: [], requests: [], partnerships: [], messages: [], suggestions: [], announcements: [], activities: [], rolePanels: [], tickets: [], warnings: [], cases: [], tempBans: [], notes: [], modNotes: [], teamNotes: [], tasks: [], giveaways: [], polls: [], reminders: [], partnerLeads: [], communityMoods: [], communityEvents: [], economy: {}, musicQueues: {}, musicPlaylists: {}, gameStats: {}, wordChains: {}, hangmanGames: {}, numberGames: {} }, null, 2));
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { guilds: {}, partners: [], requests: [], partnerships: [], messages: [], suggestions: [], announcements: [], activities: [], rolePanels: [], tickets: [], warnings: [], cases: [], tempBans: [], notes: [], modNotes: [], teamNotes: [], tasks: [], giveaways: [], polls: [], reminders: [], partnerLeads: [], communityMoods: [], communityEvents: [], economy: {}, musicQueues: {}, musicPlaylists: {}, gameStats: {}, wordChains: {}, hangmanGames: {}, numberGames: {}, ...value };
  } catch {
    throw new Error('data/manager.json est illisible. Fais une sauvegarde avant de le réparer.');
  }
}

function write(data) {
  fs.mkdirSync(dataDir, { recursive: true });
  const temp = `${file}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(temp, file);
}

function update(fn) {
  const data = read();
  const result = fn(data);
  write(data);
  return result;
}

function safeQueue(value) {
  const queue = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const tracks = Array.isArray(queue.tracks) ? queue.tracks.filter(track => track && typeof track === 'object' && typeof track.title === 'string').slice(0, 100) : [];
  return { ...queue, tracks, status: typeof queue.status === 'string' ? queue.status : 'idle', scene: typeof queue.scene === 'string' ? queue.scene : 'chill' };
}
function ensureQueue(data, guildId) {
  data.musicQueues = data.musicQueues && typeof data.musicQueues === 'object' && !Array.isArray(data.musicQueues) ? data.musicQueues : {};
  const queue = safeQueue(data.musicQueues[guildId]);
  data.musicQueues[guildId] = queue;
  return queue;
}
function safePlaylists(value) {
  return Array.isArray(value) ? value.filter(item => item && typeof item.name === 'string' && Array.isArray(item.tracks)).slice(0, 50).map(item => ({ ...item, tracks: item.tracks.filter(track => track && typeof track.title === 'string').slice(0, 100) })) : [];
}

module.exports = {
  all: read,
  getGuild: (id) => read().guilds[id] || {},
  saveGuild: (id, settings) => update((data) => { data.guilds[id] = { ...(data.guilds[id] || {}), ...settings }; return data.guilds[id]; }),
  listPartners: () => read().partners.filter((p) => p.status === 'active'),
  registerPartner: (partner) => update((data) => { const existing = data.partners.find((p) => p.guildId === partner.guildId); if (existing) { Object.assign(existing, partner); return existing; } data.partners.push(partner); return partner; }),
  getPartnership: (id) => read().partnerships.find((p) => p.id === id),
  listPartnerships: (guildId) => read().partnerships.filter((p) => p.guildIds.includes(guildId)),
  duePartnerships: (now) => read().partnerships.filter((p) => !p.prospectId && p.status === 'active' && (p.publishedGuildIds || []).length < p.guildIds.length && Number.isFinite(Date.parse(p.publishAt)) && Date.parse(p.publishAt) <= now && (!p.nextPublishAttemptAt || Date.parse(p.nextPublishAttemptAt) <= now)),
  addPartnership: (item) => update((data) => { data.partnerships.unshift(item); return item; }),
  expirePartnerships: (now) => update((data) => { for (const item of data.partnerships) if (item.status === 'active' && item.expiresAt && Date.parse(item.expiresAt) <= now) item.status = 'expired'; }),
  updatePartnership: (id, patch) => update((data) => { const row = data.partnerships.find((p) => p.id === id); if (!row) return null; Object.assign(row, patch); return row; }),
  listRequests: (guildId) => read().requests.filter((r) => r.targetGuildId === guildId || r.sourceGuildId === guildId),
  addRequest: (request) => update((data) => { data.requests.unshift(request); return request; }),
  updateRequest: (id, patch) => update((data) => { const row = data.requests.find((r) => r.id === id); if (!row) return null; Object.assign(row, patch); return row; }),
  addPartner: (partner) => update((data) => { data.partners.unshift(partner); return partner; }),
  listMessages: (partnershipId) => read().messages.filter((m) => m.partnershipId === partnershipId),
  addMessage: (message) => update((data) => { data.messages.push(message); return message; }),
  listSuggestions: (guildId) => read().suggestions.filter((s) => s.guildId === guildId),
  addSuggestion: (item) => update((data) => { data.suggestions.unshift(item); return item; }),
  updateSuggestion: (id, patch) => update((data) => { const row = data.suggestions.find((s) => s.id === id); if (!row) return null; Object.assign(row, patch); return row; }),
  addAnnouncement: (item) => update((data) => { data.announcements.push(item); return item; }),
  dueAnnouncements: (now) => read().announcements.filter((a) => a.status === 'scheduled' && new Date(a.publishAt).getTime() <= now),
  updateAnnouncement: (id, patch) => update((data) => { const row = data.announcements.find((a) => a.id === id); if (!row) return null; Object.assign(row, patch); return row; }),
  listAnnouncements: (guildId) => read().announcements.filter((a) => a.guildId === guildId).sort((a, b) => (Date.parse(a.publishAt) || 0) - (Date.parse(b.publishAt) || 0)),
  skipOverdueAnnouncements: (startedAt) => update((data) => {
    let skipped = 0;
    for (const row of data.announcements) {
      if (row.status === 'sending') {
        row.status = 'failed';
        row.failedAt = new Date(startedAt).toISOString();
        row.error = 'Redémarrage pendant un envoi ; vérifie le salon Discord avant de replanifier.';
        skipped += 1;
        continue;
      }
      if (row.status !== 'scheduled') continue;
      const scheduledAt = Date.parse(row.publishAt);
      if (Number.isFinite(scheduledAt) && scheduledAt <= startedAt) {
        row.status = 'missed';
        row.missedAt = new Date(startedAt).toISOString();
        row.error = 'Échéance passée au démarrage ; publication suspendue pour éviter un envoi tardif.';
        skipped += 1;
      } else if (!Number.isFinite(scheduledAt)) {
        row.status = 'failed';
        row.error = 'Date de publication invalide.';
        skipped += 1;
      }
    }
    return skipped;
  }),
  skipOverdueReminders: (startedAt) => update((data) => {
    let skipped = 0;
    for (const reminder of data.reminders) {
      if (reminder.status === 'sending') {
        reminder.status = 'failed';
        reminder.failedAt = new Date(startedAt).toISOString();
        reminder.error = 'Redémarrage pendant un envoi ; vérifie le salon avant de reprogrammer.';
        skipped += 1;
        continue;
      }
      if (reminder.status !== 'scheduled') continue;
      const publishAt = Date.parse(reminder.publishAt);
      if (!Number.isFinite(publishAt) || publishAt <= startedAt) {
        reminder.status = Number.isFinite(publishAt) ? 'missed' : 'failed';
        reminder.missedAt = Number.isFinite(publishAt) ? new Date(startedAt).toISOString() : null;
        reminder.error = Number.isFinite(publishAt) ? 'Rappel arrivé à échéance pendant l’arrêt du bot.' : 'Date de rappel invalide.';
        skipped += 1;
      }
    }
    return skipped;
  }),
  listActivities: (guildId, limit = 12) => read().activities.filter((a) => a.guildId === guildId).slice(0, limit),
  addActivity: (activity) => update((data) => { data.activities.unshift(activity); data.activities = data.activities.slice(0, 1000); return activity; }),
  recordCommunityMood: (entry) => update(data => { data.communityMoods=Array.isArray(data.communityMoods)?data.communityMoods:[];const old=data.communityMoods.find(row=>row.guildId===entry.guildId&&row.userId===entry.userId);if(old)Object.assign(old,entry);else data.communityMoods.unshift(entry);const own=data.communityMoods.filter(row=>row.guildId===entry.guildId).sort((a,b)=>Date.parse(b.updatedAt)-Date.parse(a.updatedAt));const keep=new Set(own.slice(0,500).map(row=>row.userId));data.communityMoods=data.communityMoods.filter(row=>row.guildId!==entry.guildId||keep.has(row.userId));return old||entry; }),
  listCommunityMoods: (guildId,limit=12) => { const entries=read().communityMoods;return (Array.isArray(entries)?entries:[]).filter(row=>row&&row.guildId===guildId&&typeof row.userId==='string'&&typeof row.mood==='string').sort((a,b)=>Date.parse(b.updatedAt||0)-Date.parse(a.updatedAt||0)).slice(0,Math.max(1,Math.min(50,Number(limit)||12))); },
  addCommunityEvent: (item) => update(data => { data.communityEvents=Array.isArray(data.communityEvents)?data.communityEvents:[];data.communityEvents.unshift({...item,attendees:{present:[],maybe:[],absent:[]}});const own=data.communityEvents.filter(row=>row.guildId===item.guildId);const keep=new Set(own.slice(0,200).map(row=>row.id));data.communityEvents=data.communityEvents.filter(row=>row.guildId!==item.guildId||keep.has(row.id));return data.communityEvents.find(row=>row.id===item.id); }),
  getCommunityEvent: (guildId,id) => (Array.isArray(read().communityEvents)?read().communityEvents:[]).find(row=>row&&row.guildId===guildId&&row.id===id)||null,
  updateCommunityEvent: (guildId,id,patch) => update(data=>{data.communityEvents=Array.isArray(data.communityEvents)?data.communityEvents:[];const item=data.communityEvents.find(row=>row&&row.guildId===guildId&&row.id===id);if(!item)return null;Object.assign(item,patch);return item;}),
  listCommunityEvents: (guildId,{includePast=false}={}) => (Array.isArray(read().communityEvents)?read().communityEvents:[]).filter(row=>row&&row.guildId===guildId&&row.status==='scheduled'&&Number.isFinite(Date.parse(row.startsAt))&&(includePast||Date.parse(row.startsAt)>=Date.now())).sort((a,b)=>Date.parse(a.startsAt)-Date.parse(b.startsAt)).slice(0,100),
  rsvpCommunityEvent: (guildId,id,userId,status) => update(data=>{data.communityEvents=Array.isArray(data.communityEvents)?data.communityEvents:[];const item=data.communityEvents.find(row=>row&&row.guildId===guildId&&row.id===id&&row.status==='scheduled');if(!item||!['present','maybe','absent'].includes(status))return null;const attendees=item.attendees&&typeof item.attendees==='object'&&!Array.isArray(item.attendees)?item.attendees:{};for(const key of ['present','maybe','absent'])attendees[key]=Array.isArray(attendees[key])?attendees[key].filter(value=>value!==userId):[];attendees[status]=[...new Set([...attendees[status],userId])];item.attendees=attendees;return item;}),
  cancelCommunityEvent: (guildId,id) => update(data=>{data.communityEvents=Array.isArray(data.communityEvents)?data.communityEvents:[];const item=data.communityEvents.find(row=>row&&row.guildId===guildId&&row.id===id&&row.status==='scheduled');if(!item)return null;item.status='cancelled';item.cancelledAt=new Date().toISOString();data.reminders=Array.isArray(data.reminders)?data.reminders:[];for(const reminder of data.reminders)if(reminder.sourceEventId===id&&reminder.status==='scheduled'){reminder.status='cancelled';reminder.cancelledAt=item.cancelledAt;}return item;}),
  listRolePanels: (guildId) => read().rolePanels.filter((p) => p.guildId === guildId),
  getRolePanel: (id) => read().rolePanels.find((p) => p.id === id),
  addRolePanel: (panel) => update((data) => { data.rolePanels.unshift(panel); return panel; }),
  listTickets: (guildId) => read().tickets.filter((ticket) => ticket.guildId === guildId).sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt)),
  getTicket: (guildId, channelId) => read().tickets.find((ticket) => ticket.guildId === guildId && ticket.channelId === channelId),
  saveTicket: (ticket) => update((data) => { const index = data.tickets.findIndex((item) => item.guildId === ticket.guildId && item.channelId === ticket.channelId); if (index < 0) data.tickets.unshift(ticket); else data.tickets[index] = { ...data.tickets[index], ...ticket }; return index < 0 ? ticket : data.tickets[index]; }),
  updateTicket: (guildId, channelId, patch) => update((data) => { const ticket = data.tickets.find((item) => item.guildId === guildId && item.channelId === channelId); if (!ticket) return null; Object.assign(ticket, patch); return ticket; }),
  addXP: (guildId,userId,username,amount=5) => update(data => { const guild=data.guilds[guildId]||(data.guilds[guildId]={});guild.xp=guild.xp||{};const row=guild.xp[userId]||(guild.xp[userId]={xp:0,username});row.username=username;row.xp+=amount;row.level=Math.floor(Math.sqrt(row.xp/100));return row; }),
  getXP: (guildId,userId) => read().guilds[guildId]?.xp?.[userId]||{xp:0,level:0},
  leaderboard: guildId => Object.entries(read().guilds[guildId]?.xp||{}).map(([userId,row])=>({userId,...row})).sort((a,b)=>b.xp-a.xp).slice(0,20),
  addWarning: warning => update(data=>{data.warnings.unshift(warning);return warning;}),
  listWarnings: guildId => read().warnings.filter(w=>w.guildId===guildId),
  removeWarning: (guildId,id) => update(data=>{const i=data.warnings.findIndex(w=>w.guildId===guildId&&w.id===id);return i<0?null:data.warnings.splice(i,1)[0];}),
  clearWarnings: (guildId,memberId) => update(data=>{const removed=data.warnings.filter(w=>w.guildId===guildId&&w.memberId===memberId);data.warnings=data.warnings.filter(w=>w.guildId!==guildId||w.memberId!==memberId);return removed;}),
  addModCase: item => update(data=>{data.cases.unshift(item);const guildCases=data.cases.filter(row=>row.guildId===item.guildId);for(const old of guildCases.slice(500))data.cases=data.cases.filter(row=>row.id!==old.id);return item;}),
  getModCase: (guildId,id) => read().cases.find(row=>row.guildId===guildId&&row.id===String(id).toUpperCase()),
  listModCases: (guildId,memberId) => read().cases.filter(row=>row.guildId===guildId&&(!memberId||row.targetId===memberId)),
  updateModCase: (guildId,id,patch) => update(data=>{const row=data.cases.find(item=>item.guildId===guildId&&item.id===String(id).toUpperCase());if(!row)return null;Object.assign(row,patch);return row;}),
  addTempBan: item => update(data=>{data.tempBans.unshift(item);return item;}),
  dueTempBans: now => read().tempBans.filter(item=>item.status==='scheduled'&&Date.parse(item.expiresAt)<=now&&(!item.lastAttemptAt||now-Date.parse(item.lastAttemptAt)>=60_000)),
  updateTempBan: (id,patch) => update(data=>{const row=data.tempBans.find(item=>item.id===id);if(!row)return null;Object.assign(row,patch);return row;}),
  addModNote: note => update(data=>{data.modNotes.unshift(note);const guildNotes=data.modNotes.filter(row=>row.guildId===note.guildId);for(const old of guildNotes.slice(500))data.modNotes=data.modNotes.filter(row=>row.id!==old.id);return note;}),
  listModNotes: (guildId,memberId) => read().modNotes.filter(row=>row.guildId===guildId&&row.memberId===memberId),
  deleteModNote: (guildId,id) => update(data=>{const index=data.modNotes.findIndex(row=>row.guildId===guildId&&row.id===id);return index<0?null:data.modNotes.splice(index,1)[0];}),
  addNote: note => update(data=>{data.notes.unshift(note);return note;}),
  listNotes: (guildId,memberId) => read().notes.filter(n=>n.guildId===guildId&&(!memberId||n.memberId===memberId)),
  addTeamNote: note => update(data=>{data.teamNotes.unshift(note);const excess=new Set(data.teamNotes.filter(item=>item.guildId===note.guildId).slice(100).map(item=>item.id));data.teamNotes=data.teamNotes.filter(item=>!excess.has(item.id));return note;}),
  listTeamNotes: guildId => read().teamNotes.filter(note=>note.guildId===guildId).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)),
  deleteTeamNote: (guildId,id) => update(data=>{const index=data.teamNotes.findIndex(note=>note.guildId===guildId&&note.id===id);return index<0?null:data.teamNotes.splice(index,1)[0];}),
  addTask: task => update(data=>{data.tasks.unshift(task);const guildTasks=data.tasks.filter(item=>item.guildId===task.guildId);for(const old of guildTasks.slice(200))data.tasks=data.tasks.filter(item=>item.id!==old.id);return task;}),
  listTasks: (guildId,status) => read().tasks.filter(task=>task.guildId===guildId&&(!status||task.status===status)).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)),
  updateTask: (guildId,id,patch) => update(data=>{const task=data.tasks.find(item=>item.guildId===guildId&&item.id===id);if(!task)return null;Object.assign(task,patch);return task;}),
  deleteTask: (guildId,id) => update(data=>{const index=data.tasks.findIndex(task=>task.guildId===guildId&&task.id===id);return index<0?null:data.tasks.splice(index,1)[0];}),
  addGiveaway: item => update(data=>{data.giveaways.unshift(item);return item;}),
  getGiveaway: id => read().giveaways.find(g=>g.id===id),
  updateGiveaway: (id,patch) => update(data=>{const g=data.giveaways.find(x=>x.id===id);if(!g)return null;Object.assign(g,patch);return g;}),
  addPoll: item => update(data=>{data.polls.unshift(item);return item;}),
  getPoll: id => read().polls.find(p=>p.id===id),
  listPolls: guildId => read().polls.filter(p=>p.guildId===guildId),
  votePoll: (id,userId,choice) => update(data=>{const p=data.polls.find(x=>x.id===id);if(!p||p.closed)return null;p.votes=p.votes||{};p.votes[userId]=choice;return p;}),
  closePoll: (guildId,idPrefix) => update(data=>{const matches=data.polls.filter(item=>item.guildId===guildId&&item.id.startsWith(idPrefix));if(matches.length!==1||matches[0].closed)return null;const poll=matches[0];poll.closed=true;poll.closedAt=new Date().toISOString();return poll;}),
  addReminder: item => update(data=>{data.reminders.push(item);return item;}),
  listReminders: guildId => read().reminders.filter(item=>item.guildId===guildId).sort((a,b)=>Date.parse(a.publishAt)-Date.parse(b.publishAt)),
  cancelReminder: (guildId,id,userId) => update(data=>{const matches=data.reminders.filter(item=>item.guildId===guildId&&item.id.startsWith(id)&&item.createdBy===userId&&item.status==='scheduled');if(matches.length!==1)return null;const row=matches[0];row.status='cancelled';row.cancelledAt=new Date().toISOString();return row;}),
  listPartnerLeads: guildId => read().partnerLeads.filter(x=>x.guildId===guildId),
  addPartnerLead: item => update(data=>{data.partnerLeads.unshift(item);return item;}),
  updatePartnerLead: (id,patch) => update(data=>{const x=data.partnerLeads.find(row=>row.id===id);if(!x)return null;Object.assign(x,patch);return x;}),
  deletePartnerLead: id => update(data=>{const index=data.partnerLeads.findIndex(row=>row.id===id);return index<0?null:data.partnerLeads.splice(index,1)[0];}),
  dueReminders: now => read().reminders.filter(r=>r.status==='scheduled'&&Date.parse(r.publishAt)<=now),
  updateReminder: (id,patch) => update(data=>{const r=data.reminders.find(x=>x.id===id);if(!r)return null;Object.assign(r,patch);return r;}),
  getWallet: (guildId,userId) => {const row=read().economy?.[guildId]?.[userId];return row&&typeof row==='object'&&!Array.isArray(row)?{balance:Math.max(0,Number(row.balance)||0),bank:Math.max(0,Number(row.bank)||0),inventory:Array.isArray(row.inventory)?row.inventory.filter(x=>typeof x==='string'):[],cooldowns:row.cooldowns&&typeof row.cooldowns==='object'&&!Array.isArray(row.cooldowns)?row.cooldowns:{}}:{balance:0,bank:0,inventory:[],cooldowns:{}};},
  updateWallet: (guildId,userId,fn) => update(data => { data.economy=data.economy&&typeof data.economy==='object'&&!Array.isArray(data.economy)?data.economy:{};data.economy[guildId]=data.economy[guildId]&&typeof data.economy[guildId]==='object'&&!Array.isArray(data.economy[guildId])?data.economy[guildId]:{};const prior=data.economy[guildId][userId],wallet=prior&&typeof prior==='object'&&!Array.isArray(prior)?prior:{balance:0,bank:0,inventory:[],cooldowns:{}};wallet.balance=Math.max(0,Number(wallet.balance)||0);wallet.bank=Math.max(0,Number(wallet.bank)||0);wallet.inventory=Array.isArray(wallet.inventory)?wallet.inventory.filter(x=>typeof x==='string'):[];wallet.cooldowns=wallet.cooldowns&&typeof wallet.cooldowns==='object'&&!Array.isArray(wallet.cooldowns)?wallet.cooldowns:{};fn(wallet);data.economy[guildId][userId]=wallet;return wallet; }),
  economyLeaderboard: guildId => Object.entries(read().economy?.[guildId]||{}).filter(([,wallet])=>wallet&&typeof wallet==='object').map(([userId,wallet])=>({userId,total:Math.max(0,Number(wallet.balance)||0)+Math.max(0,Number(wallet.bank)||0)})).sort((a,b)=>b.total-a.total).slice(0,20),
  getMusicQueue: guildId => safeQueue(read().musicQueues?.[guildId]),
  addMusicTrack: (guildId,track) => update(data=>{const queue=ensureQueue(data,guildId);if(queue.tracks.length<100&&track&&typeof track.title==='string')queue.tracks.push(track);return queue;}),
  removeMusicTrack: (guildId,index) => update(data=>{const queue=ensureQueue(data,guildId);if(!queue.tracks.length)return null;const n=Number(index);const position=Number.isInteger(n)&&n>0?n-1:0;return queue.tracks.splice(position,1)[0]||null;}),
  clearMusicQueue: guildId => update(data=>{const queue=ensureQueue(data,guildId);queue.tracks=[];queue.status='idle';return queue;}),
  setMusicScene: (guildId,scene) => update(data=>{const queue=ensureQueue(data,guildId);queue.scene=scene;return queue;}),
  shuffleMusicQueue: guildId => update(data=>{const tracks=ensureQueue(data,guildId).tracks;for(let i=tracks.length-1;i>0;i--){const j=require('node:crypto').randomInt(i+1);[tracks[i],tracks[j]]=[tracks[j],tracks[i]];}return tracks;}),
  listMusicPlaylists: guildId => safePlaylists(read().musicPlaylists?.[guildId]),
  saveMusicPlaylist: (guildId,name,tracks) => update(data=>{data.musicPlaylists=data.musicPlaylists&&typeof data.musicPlaylists==='object'&&!Array.isArray(data.musicPlaylists)?data.musicPlaylists:{};const list=safePlaylists(data.musicPlaylists[guildId]);const row={name,tracks:(Array.isArray(tracks)?tracks:[]).filter(track=>track&&typeof track.title==='string').slice(0,100),updatedAt:new Date().toISOString()};const i=list.findIndex(x=>x.name.toLowerCase()===name.toLowerCase());if(i<0)list.unshift(row);else list[i]=row;data.musicPlaylists[guildId]=list.slice(0,50);return row;}),
  deleteMusicPlaylist: (guildId,name) => update(data=>{data.musicPlaylists=data.musicPlaylists&&typeof data.musicPlaylists==='object'&&!Array.isArray(data.musicPlaylists)?data.musicPlaylists:{};const list=safePlaylists(data.musicPlaylists[guildId]);const i=list.findIndex(x=>x.name.toLowerCase()===String(name).toLowerCase());if(i<0)return null;const deleted=list.splice(i,1)[0];data.musicPlaylists[guildId]=list;return deleted;}),
  loadMusicPlaylist: (guildId,name) => update(data=>{data.musicPlaylists=data.musicPlaylists&&typeof data.musicPlaylists==='object'&&!Array.isArray(data.musicPlaylists)?data.musicPlaylists:{};const playlist=safePlaylists(data.musicPlaylists[guildId]).find(x=>x.name.toLowerCase()===String(name).toLowerCase());if(!playlist)return null;const queue=ensureQueue(data,guildId);queue.tracks=playlist.tracks.slice(0,100);return queue;}),
  recordGame: (guildId,userId,username,{win=false,points=0}={}) => update(data=>{data.gameStats=data.gameStats&&typeof data.gameStats==='object'&&!Array.isArray(data.gameStats)?data.gameStats:{};data.gameStats[guildId]=data.gameStats[guildId]&&typeof data.gameStats[guildId]==='object'&&!Array.isArray(data.gameStats[guildId])?data.gameStats[guildId]:{};const prior=data.gameStats[guildId][userId],row=prior&&typeof prior==='object'?prior:{username,games:0,wins:0,points:0,streak:0};row.username=username;row.games=(Number(row.games)||0)+1;row.wins=(Number(row.wins)||0)+(win?1:0);row.points=(Number(row.points)||0)+Math.max(0,Number(points)||0);row.streak=win?(Number(row.streak)||0)+1:0;data.gameStats[guildId][userId]=row;return row;}),
  getGameStats: (guildId,userId) => {const row=read().gameStats?.[guildId]?.[userId];return row&&typeof row==='object'?{games:Number(row.games)||0,wins:Number(row.wins)||0,points:Number(row.points)||0,streak:Number(row.streak)||0}:{games:0,wins:0,points:0,streak:0};},
  gameLeaderboard: guildId => Object.entries(read().gameStats?.[guildId]||{}).filter(([,row])=>row&&typeof row==='object').map(([userId,row])=>({userId,...row,points:Number(row.points)||0,wins:Number(row.wins)||0})).sort((a,b)=>b.points-a.points).slice(0,20),
  getWordChain: guildId => {const row=read().wordChains?.[guildId];return row&&typeof row==='object'?{...row,lastWord:typeof row.lastWord==='string'?row.lastWord:'',used:Array.isArray(row.used)?row.used.filter(x=>typeof x==='string'):[],score:Number(row.score)||0,lastAt:row.lastAt||null}:{lastWord:'',used:[],score:0,lastAt:null};},
  playWordChain: (guildId,userId,word) => update(data=>{data.wordChains=data.wordChains&&typeof data.wordChains==='object'&&!Array.isArray(data.wordChains)?data.wordChains:{};let game=data.wordChains[guildId];game=game&&typeof game==='object'?{...game,lastWord:typeof game.lastWord==='string'?game.lastWord:'',used:Array.isArray(game.used)?game.used.filter(x=>typeof x==='string'):[],score:Number(game.score)||0}:{lastWord:'',used:[],score:0,lastAt:null};if(game.lastAt&&(!Number.isFinite(Date.parse(game.lastAt))||Date.now()-Date.parse(game.lastAt)>600000))game={lastWord:'',used:[],score:0,lastAt:null};const normalized=word.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('fr');const previous=game.lastWord;const valid=/^[\p{L}]{2,30}$/u.test(word)&&(!previous||normalized.startsWith(previous.slice(-1)))&&!game.used.includes(normalized);if(valid){game.lastWord=normalized;game.used=[...game.used,normalized].slice(-30);game.score+=1;game.lastUserId=userId;game.lastAt=new Date().toISOString();data.wordChains[guildId]=game;}return {valid,game};}),
  resetWordChain: guildId => update(data=>{data.wordChains=data.wordChains&&typeof data.wordChains==='object'&&!Array.isArray(data.wordChains)?data.wordChains:{};delete data.wordChains[guildId];}),
  getHangman: (guildId,channelId) => {const game=read().hangmanGames?.[guildId]?.[channelId];return game&&typeof game.word==='string'&&Array.isArray(game.guesses)&&Number.isInteger(game.errors)?{...game,guesses:game.guesses.filter(x=>typeof x==='string'),errors:Math.max(0,Math.min(5,game.errors))}:null;},
  saveHangman: (guildId,channelId,game) => update(data=>{data.hangmanGames=data.hangmanGames&&typeof data.hangmanGames==='object'&&!Array.isArray(data.hangmanGames)?data.hangmanGames:{};data.hangmanGames[guildId]=data.hangmanGames[guildId]&&typeof data.hangmanGames[guildId]==='object'&&!Array.isArray(data.hangmanGames[guildId])?data.hangmanGames[guildId]:{};data.hangmanGames[guildId][channelId]=game;return game;}),
  clearHangman: (guildId,channelId) => update(data=>{const game=data.hangmanGames?.[guildId]?.[channelId];if(game)delete data.hangmanGames[guildId][channelId];return game||null;}),
  startNumberGame: (guildId,userId,number) => update(data=>{data.numberGames=data.numberGames&&typeof data.numberGames==='object'&&!Array.isArray(data.numberGames)?data.numberGames:{};data.numberGames[guildId]=data.numberGames[guildId]&&typeof data.numberGames[guildId]==='object'&&!Array.isArray(data.numberGames[guildId])?data.numberGames[guildId]:{};data.numberGames[guildId][userId]={number,attempts:0,startedAt:new Date().toISOString()};return data.numberGames[guildId][userId];}),
  guessNumber: (guildId,userId,guess) => update(data=>{const game=data.numberGames?.[guildId]?.[userId];if(!game||!Number.isInteger(game.number)||game.number<1||game.number>10)return null;game.attempts=(Number(game.attempts)||0)+1;if(guess===game.number){delete data.numberGames[guildId][userId];return {result:'correct',attempts:game.attempts};}if(game.attempts>=7){delete data.numberGames[guildId][userId];return {result:'finished',answer:game.number,attempts:game.attempts};}return {result:guess<game.number?'higher':'lower',attempts:game.attempts};}),
  getNumberGame: (guildId,userId) => {const game=read().numberGames?.[guildId]?.[userId];return game&&Number.isInteger(game.number)&&game.number>=1&&game.number<=10&&Number.isInteger(game.attempts)?game:null;},
};
