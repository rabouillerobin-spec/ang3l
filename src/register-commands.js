const { config, validateRegistration } = require('./config');
const { REST, Routes } = require('discord.js');
const commands = require('./commands');

const configError = validateRegistration();
if (configError) {
  console.error(configError);
  process.exit(1);
}
const rest = new REST({ version: '10' }).setToken(config.discordToken);
rest.put(Routes.applicationGuildCommands(config.discordClientId, config.guildId), { body: commands.map((command) => command.toJSON()) })
  .then(() => console.log('Commandes enregistrées sur le serveur indiqué dans GUILD_ID.'))
  .catch((error) => { console.error('Erreur pendant l’enregistrement des commandes:', error.message); process.exitCode = 1; });
