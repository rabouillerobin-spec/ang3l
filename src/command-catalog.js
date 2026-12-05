const registeredSlashCommands = require('./commands');
const socialCommands = require('./social-commands').SOCIAL_COMMANDS;
const { getModerationCatalog } = require('./moderation');
const { getExtendedCatalog } = require('./extended-commands');
const { getGamesCatalog } = require('./games-commands');
const { getMusicCatalog } = require('./music-commands');
const { getCommunityCatalog } = require('./community-commands');

const slashBuilders = new Map(registeredSlashCommands.map((builder) => [builder.name, builder.toJSON()]));
const slashMetadata = {
  partner: { category: 'Partenariats', syntax: '/partner', description: 'Ouvre le répertoire et les demandes de partenariat.', state: 'Actif', module: true, view: 'partnerships' },
  suggest: { category: 'Gestion serveur', syntax: '/suggest idée:<texte>', description: 'Transmet une idée au salon des suggestions configuré.', state: 'config-suggest' },
  announce: { category: 'Annonces', syntax: '/announce salon:<salon> message:<texte>', description: 'Publie une annonce express en embed après vérification des permissions.', state: 'Administrateur requis' },
};

const ticketBuilder = slashBuilders.get('ticket');
const ticketSubcommands = new Set((ticketBuilder?.options || []).map((option) => option.name));
if (!ticketSubcommands.has('ouvrir') || !ticketSubcommands.has('fermer')) throw new Error('Catalogue incoherent : sous-commandes /ticket manquantes.');

const commandRows = [
  ...Object.entries(slashMetadata).map(([name, meta]) => {
    if (!slashBuilders.has(name)) throw new Error(`Catalogue incoherent : /${name} n'est pas enregistre.`);
    return { name: `/${name}`, type: 'slash', ...meta };
  }),
  { category: 'Tickets & Mod\u00e9ration', name: '/ticket ouvrir', syntax: '/ticket ouvrir', description: 'Ouvre un ticket prive pour demander de l’aide.', state: 'config-ticket', type: 'slash', module: true, view: 'tickets' },
  { category: 'Tickets & Modération', name: '/ticket fermer', syntax: '/ticket fermer', description: 'Ferme le ticket courant pour son auteur ou le staff.', state: 'Ticket ou staff requis', type: 'slash', view: 'tickets' },
  { category: 'G\u00e9n\u00e9ral / Sant\u00e9', name: '!help', syntax: '!help', description: 'Affiche les commandes texte disponibles.', state: 'Actif', type: 'prefix' },
  { category: 'G\u00e9n\u00e9ral / Sant\u00e9', name: '!remind', syntax: '!remind 15m <message>', description: 'Programme un rappel dans le salon courant.', state: 'Actif', type: 'prefix' },
  { category: 'G\u00e9n\u00e9ral / Sant\u00e9', name: '!member', syntax: '!member [@membre]', description: 'Affiche la fiche complète, les rôles et l’ancienneté d’un membre.', state: 'Actif', type: 'prefix' },
  { category: 'Général / Santé', name: '!serverinfo', syntax: '!serverinfo', description: 'Résume les informations du serveur.', state: 'Actif', type: 'prefix' },
  { category: 'Général / Santé', name: '!userinfo / !member', syntax: '!userinfo [@membre]  |  !member [@membre]', description: 'Affiche l’arrivée, l’ancienneté, les rôles, l’avatar et la bannière du membre.', state: 'Actif', type: 'prefix' },
  { category: 'Général / Santé', name: 'Santé du bot', syntax: 'Dashboard > Accueil & stats', description: 'Latence, uptime, serveurs et salons suivis.', state: 'Actif', type: 'module', module: true, view: 'overview' },
  { category: 'Gestion serveur', name: '!clear', syntax: '!clear <1-100>', description: 'Nettoie un salon après confirmation de la modération.', state: 'Staff requis', type: 'prefix' },
  { category: 'Gestion serveur', name: '!say', syntax: '!say <texte>', description: 'Publie un message sans mentionner tout le monde.', state: 'Staff requis', type: 'prefix' },
  { category: 'Gestion serveur', name: '!notes / !memo', syntax: '!notes add|list|delete <ID>', description: 'Gère le pense-bête partagé de l’équipe.', state: 'Staff requis', type: 'prefix' },
  { category: 'Gestion serveur', name: '!todo / !task', syntax: '!todo add|list|done|delete <ID>', description: 'Suit les tâches de l’équipe et leur avancement.', state: 'Staff requis', type: 'prefix' },
  { category: 'Social & Fun', name: '!pick', syntax: '!pick choix 1 | choix 2', description: 'Tire une option ou un membre au hasard.', state: 'Actif', type: 'prefix' },
  { category: 'Social & Fun', name: '!assign', syntax: '!assign <2-10 équipes> @membres…', description: 'Répartit équitablement les membres en équipes aléatoires.', state: 'Actif', type: 'prefix' },
  { category: 'Annonces', name: 'Annonces programmées', syntax: 'Dashboard > Configuration > Programmer une annonce', description: 'Planifie, prévisualise, met en pause ou reprogramme une publication.', state: 'Actif', type: 'module', module: true, view: 'settings' },
  { category: 'Gestion serveur', name: 'Accueil & départs', syntax: 'Dashboard > Communauté > Accueil & départs', description: 'Configure les messages d’arrivée et de départ.', state: 'config-welcome', type: 'module', module: true, view: 'community' },
  { category: 'Gestion serveur', name: 'Rôles automatiques', syntax: 'Dashboard > Communauté > Rôles & compteurs vocaux', description: 'Attribue les rôles choisis aux nouveaux membres.', state: 'config-autorole', type: 'module', module: true, view: 'community' },
  { category: 'Tickets & Modération', name: 'Panel & transcripts', syntax: 'Dashboard > Tickets', description: 'Configure le panneau, les motifs et les transcripts.', state: 'config-ticket', type: 'module', module: true, view: 'tickets' },
  { category: 'Tickets & Modération', name: '!warn', syntax: '!warn @membre <motif>', description: 'Enregistre un avertissement pour un membre.', state: 'Staff requis', type: 'prefix' },
  { category: 'Tickets & Modération', name: '!warns', syntax: '!warns @membre', description: 'Consulte les avertissements d’un membre.', state: 'Staff requis', type: 'prefix' },
  { category: 'Tickets & Modération', name: '!unwarn', syntax: '!unwarn <ID>', description: 'Retire un avertissement avec sa référence.', state: 'Staff requis', type: 'prefix' },
  { category: 'Tickets & Modération', name: '!lock / !unlock', syntax: '!lock  |  !unlock', description: 'Verrouille ou rouvre le salon courant.', state: 'Staff requis', type: 'prefix' },
  { category: 'Tickets & Modération', name: '!slowmode', syntax: '!slowmode <0-21600>', description: 'Règle le délai entre les messages du salon.', state: 'Staff requis', type: 'prefix' },
  ...Object.keys(socialCommands).map((name) => ({
    category: 'Social & Fun', name: `!${name}`, syntax: `!${name} [@membre]`,
    description: ({ kiss: 'Envoie un bisou tout doux.', hug: 'Offre un calin chaleureux.', pat: 'Une petite attention amicale.', slap: 'Un mini tap-tap imaginaire, juste pour rire.', cuddle: 'Partage un moment calme et douillet.', poke: 'Un petit coucou du bout du doigt.', cheer:'Encourage la communauté avec un GIF SFW.', dance:'Partage une danse amusante avec un GIF SFW.', laugh:'Partage un sourire avec un GIF SFW.', wink:'Adresse un clin d’œil amical avec un GIF SFW.', highfive:'Propose un high-five amical avec un GIF SFW.' })[name],
    state: 'config-social', type: 'social', fixedPrefix: true,
  })),
  { category: 'Social & Fun', name: '!poll', syntax: '!poll question | choix 1 | choix 2', description: 'Cree un sondage avec 2 a 6 choix.', state: 'Actif', type: 'prefix' },
  { category: 'Social & Fun', name: '!8ball / !coinflip', syntax: '!8ball  |  !coinflip', description: 'Deux commandes rapides pour s’amuser.', state: 'Actif', type: 'prefix' },
  { category: 'Social & Fun', name: '!roll', syntax: '!roll [2-1000]', description: 'Lance un dé à six faces ou au nombre choisi.', state: 'Actif', type: 'prefix' },
  { category: 'Social & Fun', name: '!choose', syntax: '!choose option 1 | option 2', description: 'Tire une option au hasard parmi plusieurs choix.', state: 'Actif', type: 'prefix' },
  { category: 'Social & Fun', name: '!avatar / !banner', syntax: '!avatar [@membre]  |  !banner [@membre]', description: 'Affiche l’avatar ou la banniere d’un membre.', state: 'Actif', type: 'prefix' },
  { category: 'Social & Fun', name: '!rank / !leaderboard', syntax: '!rank  |  !leaderboard', description: 'Consulte ton niveau ou le classement XP.', state: 'config-xp', type: 'module', module: true, view: 'community' },
  { category: 'Partenariats', name: 'Repertoire & demandes', syntax: 'Dashboard > Partenariats', description: 'Gere les demandes, le suivi et l’historique.', state: 'Actif', type: 'module', module: true, view: 'partnerships' },
  { category: 'Social & Fun', name: 'Commandes personnalisees', syntax: '!<nom configure>', description: 'Reponses personnalisees definies par le staff.', state: 'custom-commands', type: 'module', module: true, view: 'community' },
];

function getCommandCatalog(prefix = '!') {
  const safePrefix = /^[\p{L}\p{N}!?#.$%&*+-]{1,5}$/u.test(String(prefix)) ? String(prefix) : '!';
  const moderationDuplicates = new Set(['!warn','!warns','!unwarn','!lock / !unlock','!slowmode']);
  const catalog = [...commandRows.filter(row=>!moderationDuplicates.has(row.name)), ...getModerationCatalog(safePrefix), ...getExtendedCatalog(safePrefix), ...getGamesCatalog(safePrefix), ...getMusicCatalog(safePrefix), ...getCommunityCatalog(safePrefix)].map((row) => {
    if (row.type !== 'prefix' || row.fixedPrefix) return { ...row };
    return { ...row, name: row.name.replaceAll('!', safePrefix), syntax: row.syntax.replaceAll('!', safePrefix) };
  });
  const seen = new Set();
  for (const row of catalog) {
    const key = String(row.name).toLocaleLowerCase('fr');
    if (seen.has(key)) throw new Error(`Commande dupliquée dans le catalogue ANG3L : ${row.name}`);
    seen.add(key);
  }
  return catalog;
}

module.exports = { getCommandCatalog };
