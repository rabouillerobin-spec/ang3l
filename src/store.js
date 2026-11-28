const fs = require('node:fs');
const path = require('node:path');

const dataDir = path.join(__dirname, '..', 'data');
const file = path.join(dataDir, 'manager.json');

function read() {
  fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(file)) fs.writeFileSync(file, JSON.stringify({ guilds: {}, partners: [], requests: [], partnerships: [], messages: [], suggestions: [], announcements: [], activities: [], rolePanels: [], tickets: [], warnings: [], notes: [], giveaways: [], polls: [], reminders: [], partnerLeads: [] }, null, 2));
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { guilds: {}, partners: [], requests: [], partnerships: [], messages: [], suggestions: [], announcements: [], activities: [], rolePanels: [], tickets: [], warnings: [], notes: [], giveaways: [], polls: [], reminders: [], partnerLeads: [], ...value };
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
  listActivities: (guildId, limit = 12) => read().activities.filter((a) => a.guildId === guildId).slice(0, limit),
  addActivity: (activity) => update((data) => { data.activities.unshift(activity); data.activities = data.activities.slice(0, 1000); return activity; }),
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
  addNote: note => update(data=>{data.notes.unshift(note);return note;}),
  listNotes: (guildId,memberId) => read().notes.filter(n=>n.guildId===guildId&&(!memberId||n.memberId===memberId)),
  addGiveaway: item => update(data=>{data.giveaways.unshift(item);return item;}),
  getGiveaway: id => read().giveaways.find(g=>g.id===id),
  updateGiveaway: (id,patch) => update(data=>{const g=data.giveaways.find(x=>x.id===id);if(!g)return null;Object.assign(g,patch);return g;}),
  addPoll: item => update(data=>{data.polls.unshift(item);return item;}),
  getPoll: id => read().polls.find(p=>p.id===id),
  votePoll: (id,userId,choice) => update(data=>{const p=data.polls.find(x=>x.id===id);if(!p||p.closed)return null;p.votes=p.votes||{};p.votes[userId]=choice;return p;}),
  addReminder: item => update(data=>{data.reminders.push(item);return item;}),
  listPartnerLeads: guildId => read().partnerLeads.filter(x=>x.guildId===guildId),
  addPartnerLead: item => update(data=>{data.partnerLeads.unshift(item);return item;}),
  updatePartnerLead: (id,patch) => update(data=>{const x=data.partnerLeads.find(row=>row.id===id);if(!x)return null;Object.assign(x,patch);return x;}),
  deletePartnerLead: id => update(data=>{const index=data.partnerLeads.findIndex(row=>row.id===id);return index<0?null:data.partnerLeads.splice(index,1)[0];}),
  dueReminders: now => read().reminders.filter(r=>r.status==='scheduled'&&Date.parse(r.publishAt)<=now),
  updateReminder: (id,patch) => update(data=>{const r=data.reminders.find(x=>x.id===id);if(!r)return null;Object.assign(r,patch);return r;}),
};
