const { ChannelType, PermissionFlagsBits } = require('discord.js');
const { db, stats } = require('../database/database');
const { marketEmbed, panelRows } = require('../utils/embeds');
async function refreshPanel(client, channelId = null) {
 channelId = channelId || require('../database/database').getSetting.get('panel_channel_id')?.value || process.env.PANEL_CHANNEL_ID;
 if (!channelId) return null;
 const channel = await client.channels.fetch(channelId);
 if (!channel?.isTextBased()) throw new Error('PANEL_CHANNEL_ID is not a text channel');
 const row = db.prepare("SELECT value FROM settings WHERE key='panel_message_id'").get();
 const pageSize = 5;
 const all = db.prepare("SELECT * FROM listings WHERE status='active' AND quantity>reserved ORDER BY created_at DESC").all();
 const pages = Math.max(1, Math.ceil(all.length / pageSize));
 let page = 0;
 if (row) page = Math.min(Math.max(0, Number(db.prepare("SELECT value FROM settings WHERE key='panel_page'").get()?.value || 0)), pages-1);
 const listings = all.slice(page*pageSize,(page+1)*pageSize);
 const payload = { embeds:[marketEmbed(stats(), listings, page, pages)], components:panelRows(page,pages,listings) };
 let message;
 if (row) { try { message = await channel.messages.fetch(row.value); await message.edit(payload); } catch {} }
 if (!message) { message = await channel.send(payload); db.prepare("INSERT INTO settings(key,value) VALUES('panel_message_id',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(message.id); }
 return message;
}
async function createPrivateThread(channel, name, members = []) {
 if (!channel?.isTextBased() || !channel.threads) throw new Error('Configured thread parent must be a text channel that supports threads');
 const thread = await channel.threads.create({ name: name.slice(0,100), autoArchiveDuration:10080, type:ChannelType.PrivateThread, reason:'Marketplace workflow' });
 for (const id of [...new Set(members)]) { try { await thread.members.add(id); } catch (e) { console.warn('Could not add thread member',id,e.message); } }
 return thread;
}
module.exports = { refreshPanel, createPrivateThread };
