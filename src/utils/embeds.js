const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const C = { blue: 0x5865f2, green: 0x57f287, red: 0xed4245, gold: 0xfee75c, gray: 0x2b2d31 };
const fmt = n => Number(n).toLocaleString('en-US', { maximumFractionDigits: 3 });
function marketEmbed(stats, listings, page = 0, pages = 1) {
 const e = new EmbedBuilder().setColor(C.blue).setTitle('🍩 Donut SMP Marketplace')
  .setDescription('Browse approved seller stock and place an order securely through a private thread.')
  .addFields(
   { name: '💰 Available Balance', value: `**${fmt(stats.balance)}B**`, inline: true },
   { name: '👥 Active Sellers', value: `**${stats.sellers}**`, inline: true },
   { name: '📦 Active Listings', value: `**${stats.listings}**`, inline: true },
   { name: '📉 Lowest Price', value: stats.lowest == null ? '—' : `**$${fmt(stats.lowest)}/B**`, inline: true },
   { name: '✅ Completed Orders', value: `**${stats.completed}**`, inline: true },
   { name: '📄 Page', value: `**${page + 1}/${pages}**`, inline: true }
  ).setFooter({ text: 'Prices and stock are seller-provided. Verify trade details before proceeding.' }).setTimestamp();
 if (!listings.length) e.addFields({ name: 'No listings yet', value: 'Approved listings will appear here.' });
 for (const l of listings) e.addFields({ name: `🍩 ${l.item_name} • ${l.id}`, value: `**Seller:** <@${l.seller_id}>\n**Minecraft IGN:** ${l.minecraft_ign}\n**Available:** ${fmt(l.quantity-l.reserved)}B\n**Price:** $${fmt(l.price)}/B\n**Minimum:** ${fmt(l.min_quantity)}B\n**Status:** Available`, inline: false });
 return e;
}
function panelRows(page, pages, listings = []) {
 const row1 = new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId('market:sell').setLabel('SELL').setEmoji('📤').setStyle(ButtonStyle.Success),
  new ButtonBuilder().setCustomId('market:orders').setLabel('ORDERS').setEmoji('🧾').setStyle(ButtonStyle.Primary),
  new ButtonBuilder().setCustomId('market:profile').setLabel('MY PROFILE').setEmoji('👤').setStyle(ButtonStyle.Secondary),
  new ButtonBuilder().setCustomId('market:settings').setLabel('SETTINGS').setEmoji('⚙️').setStyle(ButtonStyle.Secondary),
  new ButtonBuilder().setCustomId('market:refresh').setLabel('REFRESH').setEmoji('🔄').setStyle(ButtonStyle.Secondary)
 );
 const row2 = new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId(`market:page:${Math.max(0,page-1)}`).setLabel('Previous').setStyle(ButtonStyle.Secondary).setDisabled(page<=0),
  new ButtonBuilder().setCustomId(`market:page:${Math.min(pages-1,page+1)}`).setLabel('Next').setStyle(ButtonStyle.Secondary).setDisabled(page>=pages-1)
 );
 const rows = [row1];
 if (listings.length) {
  const menu = new (require('discord.js').StringSelectMenuBuilder)().setCustomId('market:choose').setPlaceholder('Select a listing to buy').addOptions(listings.map(l => ({ label: `${l.item_name} • $${fmt(l.price)}/B`, description: `${fmt(l.quantity-l.reserved)}B available • seller ${l.seller_id}`.slice(0,100), value: l.id })));
  rows.push(new ActionRowBuilder().addComponents(menu));
 }
 rows.push(row2); return rows;
}
function listingEmbed(l) { return new EmbedBuilder().setColor(C.gold).setTitle(`Listing review • ${l.id}`).addFields(
  {name:'Seller',value:`<@${l.seller_id}> (${l.seller_id})`}, {name:'Minecraft IGN',value:l.minecraft_ign,inline:true},
  {name:'Item / Balance',value:l.item_name,inline:true}, {name:'Stock',value:`${fmt(l.quantity)}B`,inline:true},
  {name:'Price',value:`$${fmt(l.price)}/B`,inline:true}, {name:'Minimum',value:`${fmt(l.min_quantity)}B`,inline:true},
  {name:'Status',value:l.status,inline:true}, {name:'Listing ID',value:l.id,inline:true}, {name:'Submitted',value:l.created_at,inline:true}
 ).setImage(l.proof_url).setTimestamp(); }
function reviewRows(id) { return [new ActionRowBuilder().addComponents(
 new ButtonBuilder().setCustomId(`review:approve:${id}`).setLabel('APPROVE').setStyle(ButtonStyle.Success),
 new ButtonBuilder().setCustomId(`review:reject:${id}`).setLabel('REJECT').setStyle(ButtonStyle.Danger),
 new ButtonBuilder().setCustomId(`review:edit:${id}`).setLabel('EDIT LISTING').setStyle(ButtonStyle.Primary),
 new ButtonBuilder().setCustomId(`review:proof:${id}`).setLabel('REQUEST MORE PROOF').setStyle(ButtonStyle.Secondary),
 new ButtonBuilder().setCustomId(`review:close:${id}`).setLabel('CLOSE THREAD').setStyle(ButtonStyle.Secondary)
 )]; }
function orderEmbed(o) { return new EmbedBuilder().setColor(C.blue).setTitle(`Marketplace order • ${o.id}`).addFields(
  {name:'Buyer',value:`<@${o.buyer_id}> (${o.buyer_ign})`,inline:true}, {name:'Seller',value:`<@${o.seller_id}>`,inline:true},
  {name:'Listing',value:o.listing_id,inline:true}, {name:'Quantity',value:`${fmt(o.quantity)}B`,inline:true},
  {name:'Price per B',value:`$${fmt(o.unit_price)}`,inline:true}, {name:'Total',value:`$${fmt(o.total)}`,inline:true},
  {name:'Status',value:o.status,inline:true}
 ).setFooter({text:'Do not treat screenshots as proof of payment.'}).setTimestamp(); }
function orderRows(id, status) { return [new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId(`order:accept:${id}`).setLabel('ACCEPT ORDER').setStyle(ButtonStyle.Success).setDisabled(status!=='Pending'),
  new ButtonBuilder().setCustomId(`order:progress:${id}`).setLabel('MARK IN PROGRESS').setStyle(ButtonStyle.Primary).setDisabled(!['Accepted'].includes(status)),
  new ButtonBuilder().setCustomId(`order:complete:${id}`).setLabel('MARK COMPLETED').setStyle(ButtonStyle.Success).setDisabled(!['In Progress','Accepted'].includes(status)),
  new ButtonBuilder().setCustomId(`order:cancel:${id}`).setLabel('CANCEL ORDER').setStyle(ButtonStyle.Danger).setDisabled(['Completed','Cancelled'].includes(status)),
  new ButtonBuilder().setCustomId(`order:dispute:${id}`).setLabel('REPORT ISSUE').setStyle(ButtonStyle.Secondary).setDisabled(['Completed','Cancelled'].includes(status))
 ),new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`order:close:${id}`).setLabel('CLOSE THREAD').setStyle(ButtonStyle.Secondary))]; }
module.exports = { C, fmt, marketEmbed, panelRows, listingEmbed, reviewRows, orderEmbed, orderRows };
