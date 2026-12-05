const crypto = require('node:crypto');
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits } = require('discord.js');
const { makeEmbed } = require('./discord-embeds');
const { GAME_PACK_COMMANDS, getGamePackCatalog, handleGamePackCommand } = require('./game-pack');

const GAME_COMMANDS = [
  ['quiz','Jeux & mini-jeux','Lance un quiz interactif à choix multiples.','!quiz'],
  ['duel','Jeux & mini-jeux','Défie un membre à pierre-feuille-ciseaux.','!duel @membre pierre|feuille|ciseaux'],
  ['coin','Jeux & mini-jeux','Lance une pièce et enregistre la partie.','!coin'],
  ['roulette','Jeux & mini-jeux','Tente ta chance à la roulette sans mise.','!roulette'],
  ['wordchain','Jeux & mini-jeux','Joue au jeu de chaîne de mots du serveur.','!wordchain <mot>'],
  ['wordchainreset','Jeux & mini-jeux','Réinitialise la chaîne de mots (administrateur).','!wordchainreset'],
  ['hangman','Jeux & mini-jeux','Démarre une partie de pendu collaborative.','!hangman'],
  ['hangguess','Jeux & mini-jeux','Propose une lettre ou un mot au pendu.','!hangguess <lettre|mot>'],
  ['gameprofile','Jeux & mini-jeux','Consulte les statistiques de jeu d’un membre.','!gameprofile [@membre]'],
  ['gametop','Jeux & mini-jeux','Classe les scores de jeu du serveur.','!gametop'],
  ['games','Jeux & mini-jeux','Affiche les jeux disponibles et leurs règles.','!games'],
];
const COMMANDS = new Map(GAME_COMMANDS.map(([name,category,description,syntax])=>[name,{name,category,description,syntax}]));
const send = (message,title,description,tone='fun',fields) => message.channel.send({embeds:[makeEmbed({tone,title,description,fields,footer:'ANG3L MANAGER · Jeux'})],allowedMentions:{parse:[]}});
const quizBank = [
  {q:'Quelle planète est la plus proche du Soleil ?',a:'Mercure',o:['Vénus','Mars','Mercure','Jupiter']},
  {q:'Combien de côtés possède un hexagone ?',a:'6',o:['5','6','7','8']},
  {q:'Quel est le symbole chimique de l’eau ?',a:'H₂O',o:['CO₂','O₂','H₂O','NaCl']},
  {q:'Combien font 9 × 7 ?',a:'63',o:['56','63','72','79']},
  {q:'Sur quel continent se trouve le Japon ?',a:'Asie',o:['Europe','Afrique','Asie','Océanie']},
  {q:'Quel animal est un mammifère ?',a:'Dauphin',o:['Truite','Dauphin','Pieuvre','Abeille']},
  {q:'Combien de minutes y a-t-il dans deux heures ?',a:'120',o:['100','110','120','140']},
  {q:'Quel langage structure le contenu d’une page web ?',a:'HTML',o:['HTML','CSS','SQL','Bash']},
];
const moves=['pierre','feuille','ciseaux'];
const pictures={0:'⬜⬜⬜⬜⬜',1:'🟨⬜⬜⬜⬜',2:'🟨⬜⬜⬜⬜\n⬜  ︱  ⬜',3:'🟨⬜⬜⬜⬜\n⬜  ︱  ⬜\n⬜  /',4:'🟨⬜⬜⬜⬜\n⬜  ︱  ⬜\n⬜  / \\',5:'🟨⬜⬜⬜⬜\n⬜  ︱  ⬜\n⬜  / \\\n⬜  /'};

function getGamesCatalog(prefix='!'){return [...COMMANDS.values()].map(row=>({category:row.category,name:`${prefix}${row.name}`,syntax:row.syntax.replaceAll('!',prefix),description:row.description,state:row.name==='wordchainreset'?'Administrateur requis':'Actif',type:'prefix'})).concat(getGamePackCatalog(prefix));}
function hangmanView(game){return `${pictures[game.errors]||pictures[5]}\n\n${[...game.word].map(letter=>game.guesses.includes(letter)?letter:'＿').join(' ')}\nLettres : ${game.guesses.join(', ')||'aucune'} · erreurs ${game.errors}/5`;}

async function handleGamesCommand({command,args,message,store,prefix='!'}){
  if (GAME_PACK_COMMANDS.some(item=>item.name===command)) return handleGamePackCommand({command,args,message,store,prefix});
  if(!COMMANDS.has(command))return false;
  const member=message.member,target=message.mentions.members.first();
  try{
    if(command==='games') {await send(message,'Jeux disponibles','`!quiz` quiz rapide · `!duel @membre pierre` duel · `!coin` pile/face · `!roulette` chance sans mise · `!wordchain <mot>` chaîne du serveur · `!hangman` puis `!hangguess <lettre>` · `!gameprofile` et `!gametop` scores.');return true;}
    if(command==='quiz'){
      const item=quizBank[crypto.randomInt(quizBank.length)],row=new ActionRowBuilder().addComponents(...item.o.map((option,index)=>new ButtonBuilder().setCustomId(`gamequiz:${message.id}:${index}`).setLabel(option).setStyle(ButtonStyle.Secondary)));
      const prompt=await message.channel.send({embeds:[makeEmbed({tone:'fun',title:'Quiz éclair',description:item.q,footer:'Premier bon choix · 25 secondes'})],components:[row]});let done=false;
      const collector=prompt.createMessageComponentCollector({time:25_000,filter:i=>i.customId.startsWith(`gamequiz:${message.id}:`)});
      collector.on('collect',async interaction=>{if(done)return interaction.reply({content:'Cette question est déjà terminée.',ephemeral:true});const selected=item.o[Number(interaction.customId.split(':').at(-1))];if(selected!==item.a)return interaction.reply({content:'Ce n’est pas la bonne réponse. Réessaie !',ephemeral:true});done=true;store.recordGame(message.guildId,interaction.user.id,interaction.user.tag,{win:true,points:3});await interaction.update({embeds:[makeEmbed({tone:'success',title:'Bonne réponse !',description:`${interaction.user} marque **3 points**. Réponse : **${item.a}**.`,footer:'ANG3L MANAGER · Quiz'})],components:[]});collector.stop('answered');});
      collector.on('end',(_,reason)=>{if(reason==='time'&&!done)prompt.edit({embeds:[makeEmbed({tone:'info',title:'Temps écoulé',description:`La réponse était **${item.a}**.`})],components:[]}).catch(()=>{});});return true;
    }
    if(command==='duel'){
      const userMove=args.at(-1)?.toLowerCase(),challenged=target;
      if(!challenged||challenged.id===message.author.id||challenged.user.bot||!moves.includes(userMove)){await send(message,'Duel à préciser',`Utilisation : ${prefix}duel @membre pierre|feuille|ciseaux`,'error');return true;}
      const row=new ActionRowBuilder().addComponents(...moves.map((move,index)=>new ButtonBuilder().setCustomId(`gameduel:${message.id}:${index}`).setLabel(move).setStyle(ButtonStyle.Primary)));
      const prompt=await message.channel.send({embeds:[makeEmbed({tone:'fun',title:'Défi pierre-feuille-ciseaux',description:`${message.author} a choisi son geste. ${challenged}, clique pour jouer.`,footer:'Réponse valable 30 secondes'})],components:[row],allowedMentions:{users:[challenged.id]}});let settled=false;
      const collector=prompt.createMessageComponentCollector({time:30_000,filter:i=>i.customId.startsWith(`gameduel:${message.id}:`)});
      collector.on('collect',async interaction=>{if(interaction.user.id!==challenged.id)return interaction.reply({content:'Seule la personne défiée peut jouer ce tour.',ephemeral:true});if(settled)return interaction.reply({content:'Ce duel est terminé.',ephemeral:true});settled=true;const theirMove=moves[Number(interaction.customId.split(':').at(-1))],result=userMove===theirMove?'tie':(moves.indexOf(userMove)-moves.indexOf(theirMove)+3)%3===1?'challenger':'target';store.recordGame(message.guildId,message.author.id,message.author.tag,{win:result==='challenger',points:result==='challenger'?2:0});store.recordGame(message.guildId,challenged.id,challenged.user.tag,{win:result==='target',points:result==='target'?2:0});const text=result==='tie'?'Égalité !':result==='challenger'?`${message.author} remporte le duel et marque 2 points.`:`${challenged} remporte le duel et marque 2 points.`;await interaction.update({embeds:[makeEmbed({tone:result==='tie'?'info':'success',title:'Duel terminé',description:`${message.author} : **${userMove}**\n${challenged} : **${theirMove}**\n\n${text}`})],components:[]});collector.stop('played');});
      collector.on('end',(_,reason)=>{if(reason==='time'&&!settled)prompt.edit({embeds:[makeEmbed({tone:'info',title:'Duel expiré',description:'La personne défiée n’a pas répondu.'})],components:[]}).catch(()=>{});});return true;
    }
    if(command==='coin'||command==='roulette') {const roll=crypto.randomInt(command==='coin'?2:5),win=roll===0;const outcome=command==='coin'?(roll?'Face':'Pile'):win?'La bille tombe sur le vert !':'La bille s’arrête sur le rouge.';store.recordGame(message.guildId,message.author.id,message.author.tag,{win,points:win?1:0});await send(message,command==='coin'?'Pile ou face':'Roulette sans mise',`${outcome}${win?' · +1 point au classement.':''}`);return true;}
    if(command==='gameprofile') {const user=message.mentions.users.first()||message.author,stats=store.getGameStats(message.guildId,user.id);await send(message,`Statistiques · ${user.username}`,`Parties : **${stats.games}**\nVictoires : **${stats.wins}**\nPoints : **${stats.points}**\nSérie actuelle : **${stats.streak}**`);return true;}
    if(command==='gametop') {const rows=store.gameLeaderboard(message.guildId);await send(message,'Classement des jeux',rows.length?rows.map((row,index)=>`**${index+1}.** <@${row.userId}> · ${row.points} pts · ${row.wins} victoire(s)`).join('\n'):'Pas encore de score.');return true;}
    if(command==='wordchainreset') {if(!member.permissions.has(PermissionFlagsBits.Administrator)){await send(message,'Permission requise','Cette réinitialisation demande **Administrateur**.','error');return true;}store.resetWordChain(message.guildId);await send(message,'Chaîne réinitialisée','La prochaine personne peut commencer avec n’importe quel mot.','success');return true;}
    if(command==='wordchain') {const word=args.join('').trim(),result=store.playWordChain(message.guildId,message.author.id,word);if(!result.valid){const expected=result.game.lastWord?`Le prochain mot doit commencer par **${result.game.lastWord.slice(-1).toUpperCase()}**.`:'Indique un seul mot de 2 à 30 lettres.';await send(message,'Mot refusé',`${expected} Un mot déjà joué ne peut pas être réutilisé.`,'error');return true;}store.recordGame(message.guildId,message.author.id,message.author.tag,{win:true,points:1});await send(message,'Chaîne de mots',`**${word}** est accepté. Prochaine lettre : **${word.slice(-1).toUpperCase()}** · série du serveur : **${result.game.score}**`,'success');return true;}
    if(command==='hangman') {const existing=store.getHangman(message.guildId,message.channelId);if(existing){await send(message,'Une partie est déjà en cours',`Progression :\n${hangmanView(existing)}\nUtilise ${prefix}hangguess <lettre|mot>.`);return true;}const words=['violette','discord','galaxie','musique','harmonie','pixel','nuage','comete'];const word=words[crypto.randomInt(words.length)];store.saveHangman(message.guildId,message.channelId,{word,guesses:[],errors:0,startedBy:message.author.id,startedAt:new Date().toISOString()});await send(message,'Pendu · nouvelle partie',`${hangmanView({word,guesses:[],errors:0})}\n\nUtilise ${prefix}hangguess <lettre|mot>.`);return true;}
    if(command==='hangguess') {const game=store.getHangman(message.guildId,message.channelId),guess=args.join('').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();if(!game){await send(message,'Aucune partie','Commence avec `!hangman`.','error');return true;}if(!/^[a-z]{1,20}$/.test(guess)){await send(message,'Proposition invalide','Entre une lettre ou un mot (1 à 20 lettres).','error');return true;}if(guess.length===1){if(game.guesses.includes(guess)){await send(message,'Lettre déjà proposée',hangmanView(game));return true;}game.guesses.push(guess);if(!game.word.includes(guess))game.errors+=1;}else if(guess!==game.word)game.errors+=1;const won=[...game.word].every(letter=>game.guesses.includes(letter))||guess===game.word,failed=game.errors>=5;if(won||failed){store.clearHangman(message.guildId,message.channelId);if(won)store.recordGame(message.guildId,message.author.id,message.author.tag,{win:true,points:3});await send(message,won?'Mot trouvé !':'Partie terminée',`${hangmanView(game)}\n\n${won?`${message.author} marque 3 points.`:`Le mot était **${game.word}**.`}` ,won?'success':'moderation');return true;}store.saveHangman(message.guildId,message.channelId,game);await send(message,'Pendu',hangmanView(game));return true;}
  }catch(error){console.error(`[games:${command}]`,error.message);await send(message,'Jeu indisponible','Une erreur est survenue. Réessaie dans un instant.','error');return true;}
  return false;
}
module.exports={getGamesCatalog,handleGamesCommand,GAME_COMMANDS:[...GAME_COMMANDS,...GAME_PACK_COMMANDS]};
