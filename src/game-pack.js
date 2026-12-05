const crypto = require('node:crypto');
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { makeEmbed } = require('./discord-embeds');

// Registry data stays separate from execution logic so new games don't add branches to the bot entrypoint.
const rows = [
  ['dice','Lance un dé à six faces.','!dice','roll'],
  ['dicechallenge','Lance plusieurs dés avec une notation NdS.','!dicechallenge <2d6>','roll'],
  ['slots','Lance trois symboles sur une machine à sous sans mise.','!slots','slots'],
  ['lottery','Tire six numéros de loterie distincts.','!lottery','lottery'],
  ['pickone','Choisit une option parmi celles séparées par |.','!pickone <option 1 | option 2>','pick'],
  ['teams','Répartit les membres mentionnés en équipes équilibrées.','!teams <nombre> @membres…','teams'],
  ['randomnumber','Tire un nombre dans l’intervalle choisi.','!randomnumber <min> <max>','random'],
  ['highlow','Joue au plus ou moins contre un tirage de cartes.','!highlow plus|moins','highlow'],
  ['oracle','Pose une question oui/non à l’oracle ANG3L.','!oracle <question>','oracle'],
  ['fortune','Tire une carte de fortune amusante.','!fortune','fortune'],
  ['quizscience','Quiz interactif de sciences.','!quizscience','quiz'],
  ['quizgeography','Quiz interactif de géographie.','!quizgeography','quiz'],
  ['quiznature','Quiz interactif sur la nature.','!quiznature','quiz'],
  ['quizhistory','Quiz interactif d’histoire.','!quizhistory','quiz'],
  ['quiztechnology','Quiz interactif de technologie.','!quiztechnology','quiz'],
  ['quizspace','Quiz interactif sur l’espace.','!quizspace','quiz'],
  ['quizmath','Quiz interactif de mathématiques.','!quizmath','quiz'],
  ['quizlanguage','Quiz interactif de langues.','!quizlanguage','quiz'],
  ['quizcinema','Quiz interactif de cinéma.','!quizcinema','quiz'],
  ['quizsport','Quiz interactif de sport.','!quizsport','quiz'],
  ['enigme','Propose une énigme à résoudre dans le salon.','!enigme','riddle'],
  ['mathquiz','Résous un calcul mental généré aléatoirement.','!mathquiz','math'],
  ['mental','Défi chronométré de calcul mental.','!mental','math'],
  ['multiply','Entraîne-toi aux tables de multiplication.','!multiply','math'],
  ['squares','Retrouve le carré d’un nombre.','!squares','math'],
  ['prime','Détermine si le nombre tiré est premier.','!prime','math'],
  ['sequence','Trouve le prochain nombre d’une suite logique.','!sequence','math'],
  ['logic','Résous un petit problème de logique à choix multiples.','!logic','quiz'],
  ['oddone','Repère l’intrus dans une liste.','!oddone','quiz'],
  ['anagram','Retrouve le mot mélangé avant la fin du chrono.','!anagram','word'],
  ['scramble','Déchiffre un mot dont les lettres sont mélangées.','!scramble','word'],
  ['wordrace','Défi collectif : le premier à trouver le mot marque un point.','!wordrace','wordrace'],
  ['wordduel','Défie un membre sur une anagramme chronométrée.','!wordduel @membre','wordduel'],
  ['numberguess','Devine un nombre secret entre 1 et 100.','!numberguess','numberguess'],
  ['higherlower','Devine si la prochaine carte sera plus haute ou plus basse.','!higherlower plus|moins','highlow'],
  ['blackjack','Joue une manche express de blackjack sans mise.','!blackjack','blackjack'],
  ['dicebattle','Compare ton dé à celui du bot.','!dicebattle','dicebattle'],
  ['craps','Lance deux dés et découvre le résultat du craps simplifié.','!craps','craps'],
  ['wheel','Fais tourner une roue de défis communautaires.','!wheel','wheel'],
  ['rpsarena','Joue à pierre-feuille-ciseaux contre ANG3L.','!rpsarena pierre|feuille|ciseaux','rps'],
  ['reactiontest','Teste tes réflexes avec un bouton au moment aléatoire.','!reactiontest','reaction'],
  ['memory','Mémorise une séquence de couleurs puis reproduis-la.','!memory','memory'],
  ['wordconnect','Trouve un mot commençant par la dernière lettre affichée.','!wordconnect','wordconnect'],
  ['emojiquiz','Devine le titre représenté par des emojis.','!emojiquiz','quiz'],
  ['capitalquiz','Associe un pays à sa capitale.','!capitalquiz','quiz'],
  ['flagquiz','Retrouve le pays à partir de son drapeau emoji.','!flagquiz','quiz'],
  ['codingquiz','Quiz interactif de programmation.','!codingquiz','quiz'],
  ['musicquiz','Quiz interactif de musique.','!musicquiz','quiz'],
  ['animalquiz','Quiz interactif sur les animaux.','!animalquiz','quiz'],
  ['puzzle','Résous une énigme numérique en plusieurs choix.','!puzzle','quiz'],
];

const GAME_PACK_COMMANDS = rows.map(([name, description, syntax, mode]) => ({
  name, category: 'Jeux & mini-jeux', description, syntax, mode,
  state: 'Actif', type: 'prefix',
}));
const COMMANDS = new Map(GAME_PACK_COMMANDS.map(item => [item.name, item]));
const pool = {
  quizscience: [{q:'Quel gaz les plantes absorbent-elles principalement ?',a:'Dioxyde de carbone',o:['Oxygène','Dioxyde de carbone','Hélium','Azote']}],
  quizgeography: [{q:'Quelle est la capitale du Canada ?',a:'Ottawa',o:['Toronto','Ottawa','Montréal','Vancouver']}],
  quiznature: [{q:'Quel est le plus grand animal connu ?',a:'Baleine bleue',o:['Éléphant d’Afrique','Baleine bleue','Requin blanc','Girafe']}],
  quizhistory: [{q:'En quelle année le mur de Berlin est-il tombé ?',a:'1989',o:['1979','1989','1991','2001']}],
  quiztechnology: [{q:'Que signifie HTML ?',a:'HyperText Markup Language',o:['HyperText Markup Language','High Transfer Machine Link','Home Tool Markup Language','Hyperlink Text Mode Language']}],
  quizspace: [{q:'Quelle planète possède les anneaux les plus visibles ?',a:'Saturne',o:['Mars','Vénus','Saturne','Mercure']}],
  quizmath: [{q:'Combien font 12 × 8 ?',a:'96',o:['86','92','96','108']}],
  quizlanguage: [{q:'Quel est le pluriel anglais de “child” ?',a:'children',o:['childs','childes','children','childrens']}],
  quizcinema: [{q:'Quel studio a créé le personnage de Woody dans Toy Story ?',a:'Pixar',o:['Ghibli','Pixar','DreamWorks','Illumination']}],
  quizsport: [{q:'Combien de joueurs une équipe de football aligne-t-elle sur le terrain ?',a:'11',o:['9','10','11','12']}],
  logic: [{q:'Deux pères et deux fils partagent trois pommes, une chacun. Combien sont-ils ?',a:'3',o:['2','3','4','6']}],
  oddone: [{q:'Quel élément n’est pas un mammifère ?',a:'Truite',o:['Dauphin','Chauve-souris','Truite','Chat']}],
  emojiquiz: [{q:'Quel film ces emojis évoquent-ils ? 🦁👑',a:'Le Roi Lion',o:['Madagascar','Le Roi Lion','L’Âge de glace','Bambi']}],
  capitalquiz: [{q:'Quelle est la capitale du Portugal ?',a:'Lisbonne',o:['Porto','Lisbonne','Madrid','Faro']}],
  flagquiz: [{q:'À quel pays correspond le drapeau 🇯🇵 ?',a:'Japon',o:['Chine','Japon','Corée du Sud','Thaïlande']}],
  codingquiz: [{q:'Quel mot-clé JavaScript déclare une variable constante ?',a:'const',o:['let','var','const','static']}],
  musicquiz: [{q:'Combien de notes comporte une gamme diatonique classique ?',a:'7',o:['5','6','7','12']}],
  animalquiz: [{q:'Comment appelle-t-on un groupe de loups ?',a:'Une meute',o:['Un troupeau','Une meute','Un banc','Une volée']}],
  puzzle: [{q:'Je suis un nombre pair entre 10 et 14, différent de 12. Qui suis-je ?',a:'10',o:['10','11','12','14']}],
};
const riddles = [
  {q:'Je grandis quand on m’enlève. Qui suis-je ?',a:'Un trou'},
  {q:'Je peux être cassé sans être touché. Qui suis-je ?',a:'Une promesse'},
  {q:'J’ai des touches mais aucune serrure. Qui suis-je ?',a:'Un clavier'},
];
const words = ['galaxie','harmonie','violette','musique','nuage','comete','pixel','jardin','aventure','papillon'];
const fortunes = ['Une bonne idée mérite un premier petit pas.','Une rencontre sympa pourrait égayer ta journée.','La patience transforme les projets en réussites.','Une pause bien choisie relance la créativité.'];
const symbols = ['🍒','⭐','🍀','💎','🔔','🌙'];
const send = (message,title,description,tone='fun',fields) => message.channel.send({embeds:[makeEmbed({tone,title,description,fields,footer:'ANG3L MANAGER · Jeux'})],allowedMentions:{parse:[]}});
const pick = values => values[crypto.randomInt(values.length)];
const shuffle = values => [...values].sort(() => crypto.randomInt(2) ? 1 : -1);

async function askChoices({message,store,title,question,answer,choices,points=2}) {
  const shuffled=shuffle([...new Set(choices)]).slice(0,5);
  const row=new ActionRowBuilder().addComponents(...shuffled.map((choice,index)=>new ButtonBuilder().setCustomId(`gamepack:${message.id}:${index}`).setLabel(String(choice).slice(0,80)).setStyle(ButtonStyle.Secondary)));
  const prompt=await message.channel.send({embeds:[makeEmbed({tone:'fun',title,description:question,footer:'Choisis une réponse · 30 secondes'})],components:[row]});let done=false;
  const collector=prompt.createMessageComponentCollector({time:30_000,filter:i=>i.customId.startsWith(`gamepack:${message.id}:`)});
  collector.on('collect',async interaction=>{if(done)return interaction.reply({content:'Cette manche est terminée.',ephemeral:true});const index=Number(interaction.customId.split(':').at(-1));if(!Number.isInteger(index)||index<0||index>=shuffled.length)return interaction.reply({content:'Choix invalide.',ephemeral:true});if(String(shuffled[index]).toLocaleLowerCase('fr')!==String(answer).toLocaleLowerCase('fr'))return interaction.reply({content:'Pas encore ! Essaie un autre choix.',ephemeral:true});done=true;store.recordGame(message.guildId,interaction.user.id,interaction.user.tag,{win:true,points});await interaction.update({embeds:[makeEmbed({tone:'success',title:'Bonne réponse !',description:`${interaction.user} marque **${points} points**. Réponse : **${answer}**.`})],components:[]});collector.stop('answered');});
  collector.on('end',(_,reason)=>{if(reason==='time'&&!done)prompt.edit({embeds:[makeEmbed({tone:'info',title:'Temps écoulé',description:`Réponse : **${answer}**.`})],components:[]}).catch(()=>{});});
}
function waitForAnswer(channel, predicate, time=30_000) { return channel.awaitMessages({filter:predicate,max:1,time,errors:['time']}).then(collection=>collection.first()); }

async function handleGamePackCommand({command,args,message,store,prefix='!'}) {
  const item=COMMANDS.get(command);if(!item)return false;
  const n=(min,max)=>crypto.randomInt(min,max+1);
  try {
    if(item.mode==='quiz') {const q=pick(pool[command]||[{q:'Quelle planète est la plus proche du Soleil ?',a:'Mercure',o:['Vénus','Mars','Mercure','Jupiter']}]);await askChoices({message,store,title:item.name,question:q.q,answer:q.a,choices:q.o});return true;}
    if(item.mode==='roll') {
      if(command==='dice'){const value=n(1,6);store.recordGame(message.guildId,message.author.id,message.author.tag,{win:value>=5,points:value>=5?1:0});await send(message,'Dé à six faces',`🎲 Résultat : **${value}**${value>=5?' · +1 point':''}`);return true;}
      const match=/^(\d{1,2})d(\d{1,3})$/i.exec(args[0]||'');if(!match)return send(message,'Notation invalide','Utilise une notation entre **1d2** et **20d100**. Exemple : `!dicepool 4d8`.','error').then(()=>true);
      const count=Number(match[1]),sides=Number(match[2]);if(count<1||count>20||sides<2||sides>100)return send(message,'Limites dépassées','Le nombre de dés doit être entre 1 et 20, et chaque dé entre 2 et 100 faces.','error').then(()=>true);
      const results=Array.from({length:count},()=>n(1,sides)),total=results.reduce((a,b)=>a+b,0);store.recordGame(message.guildId,message.author.id,message.author.tag,{win:true,points:total>=count*(sides+1)/2?1:0});await send(message,'Lancer de dés',`Résultats : **${results.join(' · ')}**\nTotal : **${total}**`);return true;
    }
    if(item.mode==='slots'){const result=Array.from({length:3},()=>pick(symbols)),win=result.every(x=>x===result[0]);store.recordGame(message.guildId,message.author.id,message.author.tag,{win,points:win?4:0});await send(message,'Machine à symboles',`${result.join('  ')}\n${win?'🎉 Triple identique · +4 points !':'Pas de triple cette fois. Aucun point misé.'}`,win?'success':'fun');return true;}
    if(item.mode==='lottery'){const nums=shuffle(Array.from({length:49},(_,i)=>i+1)).slice(0,6).sort((a,b)=>a-b);await send(message,'Tirage de loterie',`Tes six numéros : **${nums.map(x=>String(x).padStart(2,'0')).join(' · ')}**\nTirage de divertissement, sans mise.`);return true;}
    if(item.mode==='pick'){const choices=args.join(' ').split('|').map(x=>x.trim()).filter(Boolean);if(choices.length<2||choices.length>20||choices.some(x=>x.length>100))return send(message,'Options à préciser','Sépare 2 à 20 choix avec `|`.','error').then(()=>true);await send(message,'Tirage au sort',`🎯 **${pick(choices)}** a été tiré au sort.`);return true;}
    if(item.mode==='teams'){const count=Number(args[0]),members=[...message.mentions.members.values()].filter(m=>!m.user.bot);if(!Number.isInteger(count)||count<2||count>10||members.length<count||members.length>40)return send(message,'Répartition invalide',`Utilisation : ${prefix}teams <2-10 équipes> @membres (au moins une personne par équipe, maximum 40).`,'error').then(()=>true);const shuffled=shuffle(members);const groups=Array.from({length:count},()=>[]);shuffled.forEach((m,i)=>groups[i%count].push(m.displayName));await send(message,'Équipes équilibrées',groups.map((team,i)=>`**Équipe ${i+1}** · ${team.join(', ')}`).join('\n'));return true;}
    if(item.mode==='random'){const min=Number(args[0]),max=Number(args[1]);if(!Number.isSafeInteger(min)||!Number.isSafeInteger(max)||min>=max||max-min>1_000_000_000)return send(message,'Intervalle invalide',`Utilisation : ${prefix}randomnumber <minimum> <maximum> (écart maximum : 1 milliard).`,'error').then(()=>true);await send(message,'Nombre tiré',`🎲 **${n(min,max)}** entre ${min} et ${max}.`);return true;}
    if(item.mode==='oracle'){if(!args.length)return send(message,'Question manquante',`Pose une question : ${prefix}oracle <question>`,'error').then(()=>true);await send(message,'Oracle ANG3L',`« ${args.join(' ').slice(0,300)} »\n\n${pick(['Oui, les signes sont favorables.','Pas aujourd’hui, retente plus tard.','Les chances sont partagées.','La réponse semble clairement positive.','Mieux vaut y réfléchir encore un peu.'])}`);return true;}
    if(item.mode==='fortune'){await send(message,'Carte du jour',`✨ ${pick(fortunes)}`);return true;}
    if(item.mode==='riddle'){const r=pick(riddles);await send(message,'Énigme du salon',`${r.q}\n\nRéponse dans 30 secondes…`);try{const answer=await waitForAnswer(message.channel,m=>!m.author.bot&&m.author.id!==message.author.id&&m.content.trim().toLocaleLowerCase('fr')===r.a.toLocaleLowerCase('fr'));store.recordGame(message.guildId,answer.author.id,answer.author.tag,{win:true,points:3});await send(message,'Énigme résolue',`${answer.author} trouve : **${r.a}** · +3 points.`,'success');}catch{await send(message,'Réponse de l’énigme',`C’était **${r.a}**.`);}return true;}
    if(item.mode==='math'){let question,answer;if(command==='prime'){answer=n(10,40);question=`Le nombre **${answer}** est-il premier ?`;answer=Array.from({length:answer-2},(_,i)=>i+2).every(d=>answer%d!==0)?'Oui':'Non';}else if(command==='squares'){const x=n(3,20);question=`Combien font **${x}²** ?`;answer=String(x*x);}else if(command==='multiply'){const a=n(2,12),b=n(2,12);question=`Combien font **${a} × ${b}** ?`;answer=String(a*b);}else if(command==='sequence'){const a=n(1,12),step=n(2,9);question=`Complète la suite : **${a}, ${a+step}, ${a+2*step}, ?**`;answer=String(a+3*step);}else{const a=n(12,99),b=n(3,49),op=pick(['+','−','×']);question=`Calcul mental : **${a} ${op} ${b}** ?`;answer=String(op==='+'?a+b:op==='−'?a-b:a*b);}const value=Number(answer),choices=[answer,...new Set([String(value+n(1,4)),String(Math.max(0,value-n(1,5))),String(value+n(5,12))])];await askChoices({message,store,title:item.name,question,answer,choices});return true;}
    if(item.mode==='word'){const word=pick(words),scrambled=shuffle([...word]).join('');await send(message,'Anagramme',`Remets ces lettres dans l’ordre : **${scrambled}**\nPremier à répondre · 30 secondes.`);try{const answerMsg=await waitForAnswer(message.channel,m=>m.content.trim().toLocaleLowerCase('fr')===word);store.recordGame(message.guildId,answerMsg.author.id,answerMsg.author.tag,{win:true,points:3});await send(message,'Mot trouvé',`${answerMsg.author} trouve **${word}** · +3 points.`,'success');}catch{await send(message,'Temps écoulé',`Le mot était **${word}**.`);}return true;}
    if(item.mode==='wordrace'){const word=pick(words),first=word[0];await send(message,'Course de mots',`Premier mot français commençant par **${first.toUpperCase()}** (au moins 4 lettres) · 20 secondes !`);try{const answerMsg=await waitForAnswer(message.channel,m=>!m.author.bot&&m.content.trim().toLocaleLowerCase('fr').startsWith(first)&&/^[\p{L}-]{4,30}$/u.test(m.content.trim()),20_000);store.recordGame(message.guildId,answerMsg.author.id,answerMsg.author.tag,{win:true,points:2});await send(message,'Course terminée',`${answerMsg.author} gagne avec **${answerMsg.content.trim()}** · +2 points.`,'success');}catch{await send(message,'Course terminée','Personne n’a répondu à temps.');}return true;}
    if(item.mode==='wordduel'){const target=message.mentions.members.first();if(!target||target.id===message.author.id||target.user.bot)return send(message,'Adversaire requis',`Utilisation : ${prefix}wordduel @membre`,'error').then(()=>true);const word=pick(words),scrambled=shuffle([...word]).join('');await send(message,'Duel d’anagrammes',`${target} contre ${message.author} · premier à résoudre **${scrambled}** gagne. Durée : 30 secondes.`);try{const answerMsg=await waitForAnswer(message.channel,m=>[target.id,message.author.id].includes(m.author.id)&&m.content.trim().toLocaleLowerCase('fr')===word);store.recordGame(message.guildId,answerMsg.author.id,answerMsg.author.tag,{win:true,points:3});store.recordGame(message.guildId,answerMsg.author.id===target.id?message.author.id:target.id,answerMsg.author.id===target.id?message.author.tag:target.user.tag,{win:false,points:0});await send(message,'Duel terminé',`${answerMsg.author} gagne ! Le mot était **${word}**.`,'success');}catch{await send(message,'Duel expiré',`Personne n’a trouvé **${word}**.`);}return true;}
    if(item.mode==='numberguess'){const secret=n(1,100),deadline=Date.now()+45_000;await send(message,'Nombre mystère',`Devine un nombre entre **1 et 100**. Tu as 8 essais et 45 secondes au total.`);const filter=m=>m.author.id===message.author.id&&/^\d{1,3}$/.test(m.content.trim());let won=false;for(let i=0;i<8&&Date.now()<deadline;i++){try{const response=await waitForAnswer(message.channel,filter,Math.max(1,deadline-Date.now())),guess=Number(response.content);if(guess===secret){won=true;store.recordGame(message.guildId,message.author.id,message.author.tag,{win:true,points:4});await send(message,'Bien deviné !',`${message.author} trouve **${secret}** en ${i+1} essai(s) · +4 points.`,'success');break;}await message.channel.send({content:guess<secret?'Plus haut ↑':'Plus bas ↓',allowedMentions:{parse:[]}});}catch{break;}}if(!won)await send(message,'Fin du nombre mystère',`Le nombre était **${secret}**.`);return true;}
    if(item.mode==='highlow'){const guess=args[0]?.toLowerCase();if(!['plus','moins','higher','lower'].includes(guess))return send(message,'Choix requis',`Utilisation : ${prefix}${command} plus|moins`,'error').then(()=>true);const a=n(1,13),b=n(1,13),high=guess==='plus'||guess==='higher',win=high?b>a:b<a;store.recordGame(message.guildId,message.author.id,message.author.tag,{win,points:win?2:0});await send(message,'Plus haut ou plus bas',`Première carte : **${a}** · suivante : **${b}**\n${a===b?'Égalité, manche neutre.':win?'Bien deviné · +2 points.':'Raté, retente ta chance.'}`,a===b?'info':win?'success':'fun');return true;}
    if(item.mode==='blackjack'){const draw=()=>n(1,11),player=draw()+draw(),dealer=draw()+draw(),result=player>21?'perdu':dealer>21?'gagné':player===21&&dealer!==21?'blackjack':player>dealer?'gagné':player===dealer?'égalité':'perdu',win=result==='gagné'||result==='blackjack';store.recordGame(message.guildId,message.author.id,message.author.tag,{win,points:win?3:0});await send(message,'Blackjack express',`Ta main : **${player}** · croupier : **${dealer}**\n${result==='blackjack'?'Blackjack !':result==='gagné'?'Tu remportes la manche.':result==='égalité'?'Égalité.':'Le croupier gagne.'} ${win?'+3 points.':''}`,win?'success':'fun');return true;}
    if(item.mode==='dicebattle'){const a=n(1,20),b=n(1,20),win=a>b;store.recordGame(message.guildId,message.author.id,message.author.tag,{win,points:win?2:0});await send(message,'Duel de dés',`Toi : **${a}** · ANG3L : **${b}**\n${a===b?'Égalité !':win?'Tu remportes le duel · +2 points.':'ANG3L remporte le duel.'}`);return true;}
    if(item.mode==='craps'){const dice=[n(1,6),n(1,6)],sum=dice[0]+dice[1],win=[7,11].includes(sum);store.recordGame(message.guildId,message.author.id,message.author.tag,{win,points:win?2:0});await send(message,'Craps simplifié',`🎲 ${dice.join(' + ')} = **${sum}**\n${win?'Gagné · +2 points.':[2,3,12].includes(sum)?'Perdu sur ce lancer.':'Résultat neutre : relance quand tu veux.'}`);return true;}
    if(item.mode==='wheel'){const prize=pick(['Choisis le prochain jeu du salon','Fais un compliment à un membre volontaire','Partage une anecdote amusante','Défi : écris une phrase sans la lettre E','Victoire chanceuse · +1 point','Passe ton tour avec panache']);const win=prize.includes('Victoire');if(win)store.recordGame(message.guildId,message.author.id,message.author.tag,{win:true,points:1});await send(message,'Roue des défis',`🎡 ${prize}`);return true;}
    if(item.mode==='rps'){const move=args[0]?.toLowerCase(),valid=['pierre','feuille','ciseaux'];if(!valid.includes(move))return send(message,'Choix requis',`Utilisation : ${prefix}rps pierre|feuille|ciseaux`,'error').then(()=>true);const bot=pick(valid),win=(valid.indexOf(move)-valid.indexOf(bot)+3)%3===1,tie=move===bot;store.recordGame(message.guildId,message.author.id,message.author.tag,{win,points:win?2:0});await send(message,'Pierre-feuille-ciseaux',`Toi : **${move}** · ANG3L : **${bot}**\n${tie?'Égalité !':win?'Tu gagnes · +2 points.':'ANG3L gagne cette manche.'}`,win?'success':'fun');return true;}
    if(item.mode==='reaction'){const wait=crypto.randomInt(1500,5500);await send(message,'Test de réflexes','Le bouton apparaît bientôt…');await new Promise(resolve=>setTimeout(resolve,wait));const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`reaction:${message.id}`).setLabel('CLIQUE !').setStyle(ButtonStyle.Success));const prompt=await message.channel.send({embeds:[makeEmbed({tone:'fun',title:'Maintenant !',description:`Premier clic · ${message.author}`})],components:[row]});let done=false;const collector=prompt.createMessageComponentCollector({time:10_000});collector.on('collect',async i=>{if(done)return i.reply({content:'Le test est fini.',ephemeral:true});done=true;const ms=Math.max(0,i.createdTimestamp-prompt.createdTimestamp);store.recordGame(message.guildId,i.user.id,i.user.tag,{win:ms<1500,points:ms<1500?3:1});await i.update({embeds:[makeEmbed({tone:'success',title:'Réflexes mesurés',description:`${i.user} · **${ms} ms** · +${ms<1500?3:1} point(s)`})],components:[]});collector.stop();});collector.on('end',(_,reason)=>{if(reason==='time'&&!done)prompt.edit({components:[]}).catch(()=>{});});return true;}
    if(item.mode==='memory'){const seq=Array.from({length:4},()=>pick(['🔴','🔵','🟢','🟡']));const prompt=await send(message,'Mémoire éclair',`Mémorise : ${seq.join(' ')}\nLa séquence disparaît dans 4 secondes. Réponds avec les couleurs séparées par des espaces.`);await new Promise(resolve=>setTimeout(resolve,4000));await prompt.edit({embeds:[makeEmbed({tone:'fun',title:'Mémoire éclair',description:'Séquence masquée. Écris-la maintenant !'})]}).catch(()=>{});try{const answer=await waitForAnswer(message.channel,m=>m.author.id===message.author.id);const correct=answer.content.replace(/\s+/g,'').includes(seq.join(''));store.recordGame(message.guildId,message.author.id,message.author.tag,{win:correct,points:correct?4:0});await send(message,correct?'Mémoire parfaite !':'Séquence terminée',`${correct?'+4 points.':'La séquence était : '+seq.join(' ')}` ,correct?'success':'fun');}catch{await send(message,'Temps écoulé',`La séquence était : ${seq.join(' ')}`);}return true;}
    if(item.mode==='wordconnect'){const letter=pick('abcdefghijklmnopqrstuvwxyz'.split(''));await send(message,'Connexion de mots',`Trouve un mot français d’au moins 4 lettres qui commence par **${letter.toUpperCase()}**. Premier valide gagne · 20 secondes.`);try{const answer=await waitForAnswer(message.channel,m=>!m.author.bot&&/^[\p{L}-]{4,30}$/u.test(m.content.trim())&&m.content.trim().toLocaleLowerCase('fr').startsWith(letter),20_000);store.recordGame(message.guildId,answer.author.id,answer.author.tag,{win:true,points:2});await send(message,'Mot connecté',`${answer.author} propose **${answer.content.trim()}** · +2 points.`,'success');}catch{await send(message,'Fin du défi','Aucun mot reçu à temps.');}return true;}
  } catch(error) {console.error(`[game-pack:${command}]`,error.stack||error.message);await send(message,'Jeu indisponible','Une erreur est survenue. Réessaie dans un instant.','error').catch(()=>{});return true;}
  return false;
}

module.exports={GAME_PACK_COMMANDS,getGamePackCatalog:(prefix='!')=>GAME_PACK_COMMANDS.map(row=>({...row,name:`${prefix}${row.name}`,syntax:row.syntax.replaceAll('!',prefix)})),handleGamePackCommand};
