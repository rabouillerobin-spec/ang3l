const { EmbedBuilder } = require('discord.js');

const SAFE_GIF_CATEGORIES = Object.freeze({ smile:'smile', wave:'wave', dance:'dance', cheer:'smile', calm:'hug' });
const isAllowedGif = value => typeof value==='string' && (
  /^https:\/\/i\.waifu\.pics\/[a-z0-9-]+\.gif$/i.test(value) ||
  /^https:\/\/nekos\.best\/api\/v2\/[a-z]+\/[a-f0-9-]+\.gif$/i.test(value)
);

async function findGif(category) {
  const safe=SAFE_GIF_CATEGORIES[category]||'smile';
  const sources=[
    async()=>{const response=await fetch(`https://nekos.best/api/v2/${safe}`,{signal:AbortSignal.timeout(1200),headers:{'User-Agent':'ANG3L-Manager/1.0'}});if(!response.ok)return null;const body=await response.json();const url=body.results?.[0]?.url;return isAllowedGif(url)?url:null;},
    async()=>{const response=await fetch(`https://api.waifu.pics/sfw/${safe}`,{signal:AbortSignal.timeout(1200),headers:{'User-Agent':'ANG3L-Manager/1.0'}});if(!response.ok)return null;const body=await response.json();return isAllowedGif(body.url)?body.url:null;},
  ];
  for(const source of sources){try{const url=await source();if(url)return url;}catch(error){console.warn(`[community-gif] ${safe}: ${error.message}`);}}
  return null;
}

function sendCommunityEmbed(message,embed,gifCategory=null){
  return message.channel.send({embeds:[embed],allowedMentions:{parse:[]}}).then(sent=>{
    if(gifCategory)findGif(gifCategory).then(url=>url?sent.edit({embeds:[EmbedBuilder.from(embed).setImage(url)]}).catch(error=>console.warn(`[community-gif] embed edit: ${error.message}`)):null).catch(error=>console.warn(`[community-gif] optional media skipped: ${error.message}`));
    return sent;
  });
}

module.exports={sendCommunityEmbed,findGif,isAllowedGif};
