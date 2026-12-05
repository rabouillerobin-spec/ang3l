const SOCIAL_COMMANDS = {
  kiss: ['embrasse', 'kiss'],
  hug: ['offre un c\u00e2lin \u00e0', 'hug'],
  pat: ['fait une petite tape affectueuse \u00e0', 'pat'],
  slap: ['fait un mini tap-tap amical \u00e0', 'slap'],
  cuddle: ['se blottit tout doucement contre', 'cuddle'],
  poke: ['fait un petit coucou du bout du doigt \u00e0', 'poke'],
  cheer: ['encourage', 'hug'],
  dance: ['partage une danse amusante avec', 'wave'],
  laugh: ['partage un grand sourire avec', 'smile'],
  wink: ['adresse un clin d’œil amical à', 'blush'],
  highfive: ['tape dans la main de', 'pat'],
};

const SOCIAL_PHRASES = {
  kiss: { target: ['offre un bisou tout doux sur la joue de {target} \u{1F337}', 'd\u00e9pose un petit bisou porte-bonheur pour {target} \u{2728}', 'envoie \u00e0 {target} un bisou plein de tendresse \u{1F48C}'], room: ['d\u00e9pose un bisou tout doux pour la communaut\u00e9 \u{1F337}', 'envoie un petit bisou porte-bonheur \u00e0 tout le monde \u{2728}', 'partage une pluie de bisous tout doux avec le salon \u{1F48C}'] },
  hug: { target: ['entoure {target} d\u2019un grand c\u00e2lin r\u00e9confortant \u{1F9F8}', 'offre \u00e0 {target} un c\u00e2lin bien chaleureux \u{1F90D}', 'serre {target} tout doucement dans ses bras \u{1F319}'], room: ['offre un grand c\u00e2lin r\u00e9confortant \u00e0 la communaut\u00e9 \u{1F9F8}', 'envoie un c\u00e2lin tout chaud \u00e0 tout le salon \u{1F90D}', 'partage un petit moment douceur avec tout le monde \u{1F319}'] },
  pat: { target: ['d\u00e9pose une petite tape toute douce sur la t\u00eate de {target} \u{2601}', 'offre \u00e0 {target} une petite attention pleine de douceur \u{1F33C}', 'fait une caresse amicale \u00e0 {target} \u{2728}'], room: ['offre une petite dose de douceur \u00e0 tout le salon \u{2601}', 'envoie une attention toute douce \u00e0 la communaut\u00e9 \u{1F33C}', 's\u00e8me quelques petites tapes amicales autour de soi \u{2728}'] },
  slap: { target: ['fait \u00e0 {target} un mini tap-tap amical, tout l\u00e9ger \u{1F604}', 'taquine {target} avec une petite tape sans m\u00e9chancet\u00e9 \u{1F648}', 'fait semblant de donner \u00e0 {target} une tape toute douce, juste pour rire \u{1F31F}'], room: ['lance un mini tap-tap amical dans le salon \u{1F604}', 'taquine gentiment la communaut\u00e9 avec une petite tape toute l\u00e9g\u00e8re \u{1F648}', 'fait un petit geste rigolo pour faire sourire tout le monde \u{1F31F}'] },
  cuddle: { target: ['se blottit tout doucement contre {target} pour un moment cosy \u{1F9F8}', 'partage avec {target} un instant calme et tout douillet \u{2601}', 'invite {target} dans un petit cocon de douceur \u{1F319}'], room: ['installe un petit cocon douillet pour tout le salon \u{1F9F8}', 'partage un instant cosy avec la communaut\u00e9 \u{2601}', 'envoie une couverture toute douce \u00e0 tout le monde \u{1F319}'] },
  poke: { target: ['fait un petit coucou du bout du doigt \u00e0 {target} \u{1F449}', 'tapote doucement l\u2019\u00e9paule de {target} pour lui dire bonjour \u{1F60A}', 'fait un tout petit poke amical \u00e0 {target} \u{2728}'], room: ['fait un petit coucou du bout du doigt \u00e0 tout le salon \u{1F449}', 'tapote gentiment \u00e0 la porte de la communaut\u00e9 pour dire bonjour \u{1F60A}', 'envoie un mini poke amical \u00e0 tout le monde \u{2728}'] },
  cheer: { target: ['encourage {target} avec un message plein d\u2019\u00e9nergie \u{1F4AA}', 'applaudit les efforts de {target} \u{1F31F}'], room: ['encourage toute la communaut\u00e9 \u{1F4AA}', 'applaudit les efforts du salon \u{1F31F}'] },
  dance: { target: ['invite {target} \u00e0 une petite danse imaginaire \u{1F483}', 'partage un pas de danse avec {target} \u{1F3B6}'], room: ['lance une petite danse imaginaire dans le salon \u{1F483}', 'partage un pas de danse avec la communaut\u00e9 \u{1F3B6}'] },
  laugh: { target: ['partage un fou rire amical avec {target} \u{1F602}', 'essaie de faire sourire {target} \u{1F604}'], room: ['partage un fou rire avec la communaut\u00e9 \u{1F602}', 'essaie de faire sourire tout le salon \u{1F604}'] },
  wink: { target: ['adresse un clin d’œil amical \u00e0 {target} \u{1F609}', 'envoie \u00e0 {target} un petit signe complice \u{2728}'], room: ['adresse un clin d’œil \u00e0 la communaut\u00e9 \u{1F609}', 'envoie un signe complice \u00e0 tout le salon \u{2728}'] },
  highfive: { target: ['tape dans la main de {target} \u{1F44B}', 'offre un high-five amical \u00e0 {target} \u{1F64C}'], room: ['lance un high-five amical \u00e0 la communaut\u00e9 \u{1F44B}', 'invite tout le salon \u00e0 taper dans la main \u{1F64C}'] },
};

const EXTRA_PHRASES = {
  kiss: ['envoie \u00e0 {target} un bisou porte-bonheur qui fait sourire \u{1F970}', 'fait voler un petit bisou tout l\u00e9ger vers {target} \u{1F380}'],
  hug: ['offre \u00e0 {target} un c\u00e2lin moelleux comme un nuage \u{2601}', 'garde {target} bien au chaud dans un c\u00e2lin tout doux \u{1F917}'],
  pat: ['tapote gentiment la t\u00eate de {target} avec beaucoup de douceur \u{1F979}', 'f\u00e9licite {target} avec une petite caresse amicale \u{1F33B}'],
  slap: ['fait un tout petit tap-tap imaginaire \u00e0 {target}, juste pour plaisanter \u{1F9F8}', 'remplace la tape par un mini high-five tout doux avec {target} \u{1F44B}'],
  cuddle: ['partage avec {target} un c\u00e2lin calme sous une couverture imaginaire \u{1F9E3}', 'se blottit pr\u00e8s de {target} dans un petit nuage tout cosy \u{1F4AD}'],
  poke: ['fait un minuscule poke tout doux \u00e0 {target} pour attirer son attention avec tendresse \u{1F9F8}', 'salue {target} d\u2019un petit tapotement amical \u{1F44B}'],
};
for (const [command, phrases] of Object.entries(EXTRA_PHRASES)) SOCIAL_PHRASES[command].target.push(...phrases);

module.exports = { SOCIAL_COMMANDS, SOCIAL_PHRASES };
