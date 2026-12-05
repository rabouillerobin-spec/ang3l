const test = require('node:test');
const assert = require('node:assert/strict');
const { getCommandCatalog } = require('../src/command-catalog');
const { helpPages, parseReminderDuration, handlePrefixCommand } = require('../src/prefix-commands');
const { handleTeamCommand } = require('../src/team-tools');
const { moderationCommands, durationMs, handleModerationCommand } = require('../src/moderation');

test('catalogue aligned with the bot commands and excludes retired names', () => {
  const rows = getCommandCatalog('?');
  for (const command of ['?roll', '?choose', '?remind', '?poll', '?help']) assert.ok(rows.some((row) => row.name === command), command);
  for (const command of ['!kiss', '!hug', '!pat', '!cuddle', '!poke', '!slap']) assert.ok(rows.some((row) => row.name === command), command);
  assert.equal(rows.some((row) => /!lilia|!naia/i.test(row.name)), false);
  assert.equal(new Set(rows.map(row=>row.name)).size,rows.length);
  assert.ok(new Set(rows.map((row) => row.category)).size >= 12);
  for (const command of ['?timeout','?kick','?softban','?purgeuser','?roleadd','?setmodlog','?raidmode']) assert.ok(rows.some(row=>row.name===command), command);
});

test('moderation catalogue is unique and temporary durations stay within Discord limits',()=>{
  const names=moderationCommands.map(([name])=>name);
  assert.equal(new Set(names).size,names.length);
  assert.ok(names.length>=65);
  assert.equal(durationMs('15m'),900_000);
  assert.equal(durationMs('28d'),28*86_400_000);
  for(const value of ['0m','29d','2w','forever',''])assert.equal(durationMs(value),null,value);
});

test('sensitive moderation commands reject members without moderation permissions',async()=>{
  let sent;
  const message={guild:{},guildId:'guild-test',member:{permissions:{has:()=>false}},author:{id:'user-test',tag:'test'},channel:{send:async payload=>(sent=payload)}};
  assert.equal(await handleModerationCommand({command:'ban',args:[],message,prefix:'!',store:{}}),true);
  assert.match(sent.embeds[0].data.title,/Permission requise/);
});

test('help groups commands and filters to a requested category', () => {
  assert.ok(helpPages('!', '').length > 1);
  const pages = helpPages('!', 'social');
  assert.ok(pages.length >= 1);
  assert.ok(pages.every(page=>page.toJSON().fields.every(field=>field.name.startsWith('Social & Fun'))));
  assert.equal(helpPages('!', 'tickets & modération').length, 1);
  assert.ok(helpPages('!', 'roll')[0].toJSON().fields.some(field => field.value.includes('!roll')));
  assert.ok(helpPages('!', 'memo')[0].toJSON().fields.some(field => field.value.includes('!notes')));
});

test('prefix help handler receives guild settings and responds with paginated embeds', async () => {
  let payload;
  const message = { id: 'help-test', author: { id: 'member' }, channel: { send: async value => { payload = value; return { createMessageComponentCollector: () => ({ on() {} }) }; } } };
  const handled = await handlePrefixCommand({ command: 'help', args: [], message, prefix: '!', store: {}, settings: { customCommands: [{ trigger: 'brief', response: 'Aide rapide' }] } });
  assert.equal(handled, true);
  assert.ok(payload.embeds[0].toJSON().fields.length > 0);
  assert.ok(helpPages('!', '', { customCommands: [{ trigger: 'brief', response: 'Aide rapide' }] }).flatMap(page=>page.toJSON().fields).some(field=>field.value.includes('!brief')));
});

test('reminder durations are bounded and parsed with explicit units', () => {
  assert.equal(parseReminderDuration('15m'), 15 * 60_000);
  assert.equal(parseReminderDuration('2h'), 2 * 3_600_000);
  assert.equal(parseReminderDuration('20s'), null);
  assert.equal(parseReminderDuration('31d'), null);
  assert.equal(parseReminderDuration('later'), null);
});

test('choose returns one of the supplied choices in a branded embed', async () => {
  let payload;
  const message = {
    content: '!choose thé | café | chocolat',
    channel: { send: async (value) => { payload = value; } },
  };
  const handled = await handlePrefixCommand({ command: 'choose', args: [], message, prefix: '!', store: {}, settings: {} });
  assert.equal(handled, true);
  const embed = payload.embeds[0].toJSON();
  assert.equal(embed.footer.text, 'ANG3L MANAGER');
  assert.match(embed.description, /thé|café|chocolat/);
});

test('remind persists a due time and confirms it with a relative timestamp', async () => {
  let saved;
  let reply;
  const message = {
    guildId: 'guild', channelId: 'channel', author: { id: 'member' },content:'!remind 2m prendre une pause',mentions:{users:{first:()=>null}},
    reply: async (value) => { reply = value; },
  };
  const handled = await handlePrefixCommand({
    command: 'remind', args: ['2m', 'prendre', 'une', 'pause'], message, prefix: '!', settings: {},
    store: { addReminder: (item) => { saved = item; } },
  });
  assert.equal(handled, true);
  assert.equal(saved.guildId, 'guild');
  assert.equal(saved.channelId, 'channel');
  assert.equal(saved.message, 'prendre une pause');
  assert.equal(saved.status, 'scheduled');
  assert.ok(Date.parse(saved.publishAt) > Date.now());
  assert.match(reply.embeds[0].toJSON().description, /<t:\d+:R>/);
});

test('team notes and tasks persist through their command handlers', async () => {
  const notes=[];const tasks=[];const sent=[];
  const store={addTeamNote:item=>notes.unshift(item),listTeamNotes:()=>notes,deleteTeamNote:(guild,id)=>{const index=notes.findIndex(item=>item.guildId===guild&&item.id===id);return index<0?null:notes.splice(index,1)[0];},addTask:item=>tasks.unshift(item),listTasks:()=>tasks,updateTask:(guild,id,patch)=>{const task=tasks.find(item=>item.guildId===guild&&item.id===id);if(task)Object.assign(task,patch);return task;},deleteTask:(guild,id)=>{const index=tasks.findIndex(item=>item.guildId===guild&&item.id===id);return index<0?null:tasks.splice(index,1)[0];}};
  const message={guildId:'guild',author:{id:'staff',tag:'Staff#0001'},member:{permissions:{has:()=>true}},channel:{send:async payload=>sent.push(payload)},reply:async payload=>sent.push(payload)};
  assert.equal(await handleTeamCommand({command:'notes',args:['add','Review','the','schedule'],message,prefix:'!',store}),true);
  assert.equal(notes.length,1);assert.equal(notes[0].body,'Review the schedule');
  const noteId=notes[0].id;
  assert.equal(await handleTeamCommand({command:'todo',args:['add','Prepare','the','event'],message,prefix:'!',store}),true);
  assert.equal(tasks.length,1);assert.equal(tasks[0].status,'open');
  assert.equal(await handleTeamCommand({command:'todo',args:['done',tasks[0].id],message,prefix:'!',store}),true);
  assert.equal(tasks[0].status,'done');
  assert.equal(await handleTeamCommand({command:'memo',args:['delete',noteId],message,prefix:'!',store}),true);
  assert.equal(notes.length,0);assert.ok(sent.every(payload=>payload.embeds?.length));
});
