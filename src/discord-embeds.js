const { EmbedBuilder } = require('discord.js');

const COLORS = Object.freeze({
  info: 0x8b7cff,
  success: 0x55c99a,
  moderation: 0xe7a85b,
  fun: 0x69b8ff,
  social: 0x0b0b0f,
  error: 0xed7184,
});

function makeEmbed({ tone = 'info', title, description, fields, thumbnail, footer = 'ANG3L MANAGER', timestamp = true }) {
  const embed = new EmbedBuilder().setColor(COLORS[tone] || COLORS.info).setFooter({ text: footer });
  if (title) embed.setTitle(String(title).slice(0, 256));
  if (description) embed.setDescription(String(description).slice(0, 4000));
  if (Array.isArray(fields) && fields.length) embed.addFields(fields.slice(0, 25).map((field) => ({
    name: String(field.name || '\u200b').slice(0, 256),
    value: String(field.value || '\u200b').slice(0, 1024),
    inline: Boolean(field.inline),
  })));
  if (thumbnail) embed.setThumbnail(thumbnail);
  if (timestamp) embed.setTimestamp();
  return embed;
}

module.exports = { COLORS, makeEmbed };
