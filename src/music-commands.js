const { PermissionFlagsBits } = require('discord.js');
const { makeEmbed } = require('./discord-embeds');

const SCENES=new Set(['lofi','chill','focus','gaming','ambient','classical']);
const MUSIC_COMMANDS=[
  ['musicadd','Ajoute un titre à la file locale.','!musicadd <titre>'],['musicqueue','Affiche la file musicale du serveur.','!musicqueue'],
  ['musicremove','Retire une piste par sa position.','!musicremove <position>'],['musicclear','Vide la file après contrôle staff.','!musicclear'],
  ['musicshuffle','Mélange la file musicale.','!musicshuffle'],['musicnext','Retire la piste en tête de file.','!musicnext'],
  ['musicstatus','Affiche état, scène et file.','!musicstatus'],['ambience','Choisit l’ambiance de la file.','!ambience lofi|chill|focus|gaming|ambient|classical'],
  ['playlistcreate','Crée une playlist vide.','!playlistcreate <nom>'],['playlistsave','Sauvegarde la file dans une playlist.','!playlistsave <nom>'],
  ['playlistload','Charge une playlist dans la file.','!playlistload <nom>'],['playlistdelete','Supprime une playlist.','!playlistdelete <nom>'],
  ['playlistlist','Liste les playlists du serveur.','!playlistlist'],['musicplay','Vérifie la possibilité de lecture.','!musicplay'],
  ['musicpause','Affiche l’état du contrôle pause.','!musicpause'],['musicstop','Arrête la lecture et conserve la file.','!musicstop'],
];
const REGISTRY=new Map(MUSIC_COMMANDS.map(([name,description,syntax])=>[name,{name,description,syntax}]));
const send=(message,title,description,tone='info')=>message.channel.send({embeds:[makeEmbed({tone,title,description,footer:'ANG3L MANAGER · Musique'})],allowedMentions:{parse:[]}});
function getMusicCatalog(prefix='!'){return MUSIC_COMMANDS.map(([name,description,syntax])=>({category:'Musique & ambiance',name:`${prefix}${name}`,syntax:syntax.replaceAll('!',prefix),description,state:'File JSON · lecture audio optionnelle',type:'prefix'}));}
async function handleMusicCommand({command,args,message,store,prefix='!'}){
  if(!REGISTRY.has(command))return false;
  try{
    const queue=store.getMusicQueue(message.guildId),arg=args.join(' ').trim();
    if(command==='musicadd'){
      if(!arg||arg.length>180||/[\r\n]/.test(arg)){await send(message,'Titre invalide','Entre un titre court, sans saut de ligne (180 caractères maximum).','error');return true;}
      if(queue.tracks.length>=100){await send(message,'File complète','La file est limitée à 100 pistes.','error');return true;}
      const item={id:require('node:crypto').randomUUID().slice(0,8),title:arg,addedBy:message.author.id,createdAt:new Date().toISOString()};store.addMusicTrack(message.guildId,item);await send(message,'Piste ajoutée',`**${arg}** · position **${store.getMusicQueue(message.guildId).tracks.length}**.`,'success');return true;
    }
    if(command==='musicqueue'||command==='musicstatus'){
      const lines=queue.tracks.slice(0,12).map((track,index)=>`**${index+1}.** ${track.title}`).join('\n');
      await send(message,command==='musicqueue'?'File musicale':'État musique',`Ambiance : **${queue.scene||'chill'}**\nLecteur : **non configuré**\n${lines||'La file est vide.'}${queue.tracks.length>12?`\n… et ${queue.tracks.length-12} autre(s).`:''}`);return true;
    }
    if(command==='ambience'){
      const scene=(args[0]||'').toLowerCase();if(!SCENES.has(scene)){await send(message,'Ambiance inconnue',`Choix : ${[...SCENES].join(', ')}.`,'error');return true;}
      store.setMusicScene(message.guildId,scene);await send(message,'Ambiance actualisée',`La file utilise maintenant **${scene}**. La lecture audio nécessite un adaptateur optionnel.`,'success');return true;
    }
    if(command==='musicclear'){
      if(!message.member.permissions.has(PermissionFlagsBits.ManageMessages)){await send(message,'Permission requise','Vider la file partagée demande **Gérer les messages**.','error');return true;}
      store.clearMusicQueue(message.guildId);await send(message,'File vidée','La file locale a été effacée.','success');return true;
    }
    if(command==='musicshuffle'){store.shuffleMusicQueue(message.guildId);await send(message,'File mélangée',`${queue.tracks.length} piste(s) dans la file.`,'success');return true;}
    if(command==='musicremove'||command==='musicnext'){
      const position=command==='musicnext'?1:Number(args[0]);if(command==='musicremove'&&(!Number.isInteger(position)||position<1||position>100)){await send(message,'Position invalide',`Utilisation : ${prefix}musicremove <1-100>`,'error');return true;}
      const track=store.removeMusicTrack(message.guildId,String(position));await send(message,track?'Piste retirée':'File inchangée',track?`**${track.title}** a été retiré.`:'Aucune piste à cette position.');return true;
    }
    if(command==='playlistlist'){
      const rows=store.listMusicPlaylists(message.guildId);await send(message,'Playlists',rows.length?rows.map(row=>`• **${row.name}** · ${row.tracks.length} piste(s)`).join('\n'):'Aucune playlist enregistrée.');return true;
    }
    if(['playlistcreate','playlistsave'].includes(command)){
      const name=arg.slice(0,40).trim();if(!/^[\p{L}\p{N} _-]{2,40}$/u.test(name)){await send(message,'Nom invalide','Choisis un nom de 2 à 40 lettres, chiffres, espaces, tirets ou underscores.','error');return true;}
      if(command==='playlistcreate'&&store.listMusicPlaylists(message.guildId).some(row=>row.name.toLowerCase()===name.toLowerCase())){await send(message,'Playlist existante','Utilise `!playlistsave <nom>` pour remplacer son contenu.','error');return true;}
      if(command==='playlistsave'&&!queue.tracks.length){await send(message,'File vide','Ajoute des titres avant de sauvegarder une playlist.','error');return true;}
      const playlist=store.saveMusicPlaylist(message.guildId,name,command==='playlistcreate'?[]:queue.tracks);await send(message,'Playlist enregistrée',`**${playlist.name}** · ${playlist.tracks.length} piste(s).`,'success');return true;
    }
    if(command==='playlistload'){
      if(!arg){await send(message,'Nom requis',`Utilisation : ${prefix}playlistload <nom>`,'error');return true;}
      const loaded=store.loadMusicPlaylist(message.guildId,arg);await send(message,loaded?'Playlist chargée':'Playlist introuvable',loaded?`${loaded.tracks.length} piste(s) ajoutée(s) à la file.`:'Consulte `!playlistlist`. ',loaded?'success':'error');return true;
    }
    if(command==='playlistdelete'){
      if(!arg){await send(message,'Nom requis',`Utilisation : ${prefix}playlistdelete <nom>`,'error');return true;}
      const deleted=store.deleteMusicPlaylist(message.guildId,arg);await send(message,deleted?'Playlist supprimée':'Playlist introuvable',deleted?`**${deleted.name}** a été supprimée.`:'Consulte `!playlistlist`. ',deleted?'success':'error');return true;
    }
    if(['musicplay','musicpause','musicstop'].includes(command)){
      const inVoice=Boolean(message.member.voice?.channel);const text=!inVoice?'Rejoins d’abord un salon vocal.':'La file est conservée, mais aucun adaptateur de lecture audio n’est installé. ANG3L MANAGER reste en ligne sans binaire audio.';
      await send(message,'Lecture audio indisponible',text,'info');return true;
    }
  }catch(error){console.warn(`[music:${command}]`,error.message);await send(message,'Commande musique indisponible','La file est intacte. Réessaie dans un instant.','error');return true;}
  return true;
}
module.exports={getMusicCatalog,handleMusicCommand,MUSIC_COMMANDS};
