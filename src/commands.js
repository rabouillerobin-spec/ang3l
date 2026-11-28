const { SlashCommandBuilder, ChannelType, PermissionFlagsBits } = require('discord.js');

module.exports = [
  new SlashCommandBuilder().setName('partner').setDescription('Ouvrir le tableau des partenariats Ang3l'),
  new SlashCommandBuilder().setName('ticket').setDescription('Ouvrir ou fermer un ticket').addSubcommand((s) => s.setName('ouvrir').setDescription('Créer un ticket privé')).addSubcommand((s) => s.setName('fermer').setDescription('Fermer ce ticket')),
  new SlashCommandBuilder().setName('suggest').setDescription('Proposer une idée au serveur').addStringOption((o) => o.setName('idee').setDescription('Ta suggestion').setMinLength(10).setMaxLength(1500).setRequired(true)),
  new SlashCommandBuilder().setName('announce').setDescription('Publier une annonce immédiatement (administrateurs)').setDefaultMemberPermissions(PermissionFlagsBits.Administrator).addChannelOption((o) => o.setName('salon').setDescription('Salon de publication').addChannelTypes(ChannelType.GuildText).setRequired(true)).addStringOption((o) => o.setName('message').setDescription('Texte de l’annonce').setMaxLength(2000).setRequired(true)),
];
