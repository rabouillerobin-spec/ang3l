const MANAGE_GUILD = 0x20n;
const ADMINISTRATOR = 0x8n;

function canManageGuild(guild) {
  try {
    const permissions = BigInt(guild.permissions || '0');
    return (permissions & ADMINISTRATOR) === ADMINISTRATOR || (permissions & MANAGE_GUILD) === MANAGE_GUILD;
  } catch {
    return false;
  }
}

function hasPermission(guild, permission) {
  try {
    const permissions = BigInt(guild.permissions || '0');
    return (permissions & ADMINISTRATOR) === ADMINISTRATOR || (permissions & BigInt(permission)) === BigInt(permission);
  } catch { return false; }
}

module.exports = { canManageGuild, hasPermission };
