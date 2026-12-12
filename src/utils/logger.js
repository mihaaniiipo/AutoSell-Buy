const { EmbedBuilder } = require('discord.js');
async function log(client, title, description, color = 0x5865f2) {
 const id = require('../database/database').getSetting.get('log_channel_id')?.value || process.env.LOG_CHANNEL_ID;
 if (!id) return;
 try {
  const channel = await client.channels.fetch(id);
  if (channel?.isTextBased()) await channel.send({ embeds: [new EmbedBuilder().setColor(color).setTitle(title).setDescription(description).setTimestamp()] });
 } catch (error) { console.error('[LOG CHANNEL]', error); }
}
function error(error, context = '') { console.error(`[${new Date().toISOString()}] ${context}`, error); }
module.exports = { log, error };
