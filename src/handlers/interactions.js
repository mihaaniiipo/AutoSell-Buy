const { ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder, EmbedBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, PermissionFlagsBits } = require('discord.js');
const { db, ensureProfile, stats, listingById, orderById, record } = require('../database/database');
const { isAdmin } = require('../utils/permissions');
const { refreshPanel } = require('../systems/marketplace');
const { submitListing, approveListing, rejectListing } = require('../systems/listings');
const { reserve, createOrderThread, changeOrder } = require('../systems/orders');
const { listingEmbed, reviewRows, orderEmbed, orderRows, fmt } = require('../utils/embeds');
const { log, error } = require('../utils/logger');
const input=(id,label,style=TextInputStyle.Short,required=true,placeholder='')=>new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setRequired(required).setMaxLength(style===TextInputStyle.Paragraph?1000:400).setPlaceholder(placeholder));
function sellModal(){return new ModalBuilder().setCustomId('modal:sell').setTitle('Submit a marketplace listing').addComponents(
 input('item','Item / balance name'),input('quantity','Available quantity (Billions)'),input('price','Price per Billion (USD)'),input('minimum','Minimum selling quantity (Billions)'),input('ignproof','Minecraft IGN, then proof image URL on next line',TextInputStyle.Paragraph,true,'YourIGN\nhttps://cdn.discordapp.com/...png'))}
function buyModal(id){return new ModalBuilder().setCustomId(`modal:buy:${id}`).setTitle('Confirm marketplace order').addComponents(input('ign','Your Minecraft IGN'),input('quantity','Quantity required (Billions)'),input('confirm','Type BUY to confirm'))}
async function ephemeral(i,content){if(i.deferred||i.replied)return i.followUp({content,ephemeral:true});return i.reply({content,ephemeral:true});}
async function handleButton(i,client){
 const [group,action,id]=i.customId.split(':');
 if(group==='market'){
  if(action==='sell') return i.showModal(sellModal());
  if(action==='refresh'||action==='page'){
   if(action==='page') db.prepare("INSERT INTO settings(key,value) VALUES('panel_page',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(id);
   await i.deferUpdate(); await refreshPanel(client); return;
  }
  if(action==='orders') {const rows=db.prepare('SELECT * FROM orders WHERE buyer_id=? OR seller_id=? ORDER BY created_at DESC LIMIT 10').all(i.user.id,i.user.id);return ephemeral(i,rows.length?rows.map(o=>`**${o.id}** • ${o.status} • ${o.quantity}B • ${o.total.toFixed(2)} USD`).join('\n'):'You have no marketplace orders.');}
  if(action==='profile'||action==='settings'){
   ensureProfile.run(i.user.id);const p=db.prepare('SELECT * FROM profiles WHERE user_id=?').get(i.user.id);
   const listings=db.prepare('SELECT COUNT(*) n,COALESCE(SUM(quantity-reserved),0) stock FROM listings WHERE seller_id=? AND status=\'active\'').get(i.user.id);
   const sales=db.prepare("SELECT COUNT(*) n FROM orders WHERE seller_id=? AND status='Completed'").get(i.user.id).n;
   const pending=db.prepare("SELECT COUNT(*) n FROM orders WHERE (seller_id=? OR buyer_id=?) AND status NOT IN ('Completed','Cancelled')").get(i.user.id,i.user.id).n;
   const e=new EmbedBuilder().setColor(0x5865f2).setTitle(action==='profile'?'Your marketplace profile':'Marketplace settings').addFields(
    {name:'Discord',value:`${i.user.tag}\n${i.user.id}`},{name:'Minecraft IGN',value:p.minecraft_ign||'Not set',inline:true},
    {name:'Active listings',value:String(listings.n),inline:true},{name:'Available stock',value:`${fmt(listings.stock)}B`,inline:true},
    {name:'Completed sales',value:String(sales),inline:true},{name:'Pending orders',value:String(pending),inline:true},
    {name:'Notifications',value:p.notifications?'Enabled':'Disabled',inline:true},{name:'Seller status',value:p.blacklisted?'Restricted':'Active',inline:true},{name:'Account created',value:p.created_at,inline:true});
   const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('profile:ign').setLabel('CHANGE MINECRAFT IGN').setStyle(ButtonStyle.Primary),new ButtonBuilder().setCustomId('profile:notify').setLabel(p.notifications?'DISABLE NOTIFICATIONS':'ENABLE NOTIFICATIONS').setStyle(ButtonStyle.Secondary));
   return i.reply({embeds:[e],components:[row],ephemeral:true});
  }
 }
 if(group==='market'&&action==='choose'){const selected=i.values[0];const l=listingById(selected);if(!l||l.status!=='active')return ephemeral(i,'That listing is no longer available.');return i.showModal(buyModal(selected));}
 if(group==='profile'){
  ensureProfile.run(i.user.id);
  if(action==='ign')return i.showModal(new ModalBuilder().setCustomId('modal:ign').setTitle('Update Minecraft IGN').addComponents(input('ign','Minecraft IGN')));
  if(action==='notify'){db.prepare('UPDATE profiles SET notifications=1-notifications WHERE user_id=?').run(i.user.id);return ephemeral(i,'Notification preference updated. Reopen your profile to view it.');}
 }
 if(group==='listing'&&action==='buy'){
  const l=listingById(id);if(!l||l.status!=='active')return ephemeral(i,'This listing is no longer available.');
  return i.showModal(buyModal(id));
 }
 if(group==='review'){
  if(!isAdmin(i.member))return ephemeral(i,'Only authorized administrators can review listings.');
  const l=listingById(id);if(!l)return ephemeral(i,'Listing not found.');
  if(action==='approve'){await i.deferReply({ephemeral:true});await approveListing(client,id,i.user.id);await i.editReply('Listing approved and published.');return;}
  if(action==='reject')return i.showModal(new ModalBuilder().setCustomId(`modal:reject:${id}`).setTitle('Reject listing').addComponents(input('reason','Reason for rejection',TextInputStyle.Paragraph)));
  if(action==='edit')return i.showModal(new ModalBuilder().setCustomId(`modal:edit:${id}`).setTitle('Edit listing').addComponents(input('price','New price per Billion'),input('quantity','New total quantity (Billions)'),input('minimum','New minimum quantity (Billions)')));
  if(action==='proof'){try{const u=await client.users.fetch(l.seller_id);await u.send(`Please provide additional proof for listing **${id}** by replying to your review thread.`);}catch{}return ephemeral(i,'Requested additional proof from the seller.');}
  if(action==='close'){await i.channel.setArchived(true);return ephemeral(i,'Review thread archived.');}
 }
 if(group==='order'){
  const o=orderById(id);if(!o)return ephemeral(i,'Order not found.');
  if(action==='close'){if(!isAdmin(i.member)&&![o.buyer_id,o.seller_id].includes(i.user.id))return ephemeral(i,'You are not part of this order.');await i.channel.setArchived(true);return ephemeral(i,'Order thread archived.');}
  if(action==='dispute'){if(![o.buyer_id,o.seller_id].includes(i.user.id)&&!isAdmin(i.member))return ephemeral(i,'Only the buyer, seller or staff can report an issue.');return i.showModal(new ModalBuilder().setCustomId(`modal:dispute:${id}`).setTitle('Report order issue').addComponents(input('reason','Describe the issue',TextInputStyle.Paragraph)));}
  if(!isAdmin(i.member)&&!(['accept','progress','complete'].includes(action)&&i.user.id===o.seller_id)&&!(action==='cancel'&&[o.buyer_id,o.seller_id].includes(i.user.id)))return ephemeral(i,'You are not authorized to perform this order action.');
  await i.deferReply({ephemeral:true});const updated=await changeOrder(client,id,action,i.user.id);return i.editReply(`Order **${id}** updated to **${updated.status}**.`);
 }
}
async function handleModal(i,client){
 const [,kind,id]=i.customId.split(':');
 if(kind==='sell'){
  await i.deferReply({ephemeral:true});
  const [ign,proof]=i.fields.getTextInputValue('ignproof').split(/\r?\n/).map(x=>x.trim());
  try{const listingId=await submitListing(client,i.user,{item:i.fields.getTextInputValue('item').trim(),quantity:i.fields.getTextInputValue('quantity'),price:i.fields.getTextInputValue('price'),minimum:i.fields.getTextInputValue('minimum'),ign,proof});return i.editReply(`Listing **${listingId}** submitted. A private review thread has been created.`);}catch(e){return i.editReply(e.message);}
 }
 if(kind==='buy'){
  await i.deferReply({ephemeral:true});
  if(i.fields.getTextInputValue('confirm').trim().toUpperCase()!=='BUY')return i.editReply('Order not placed. Confirmation must be BUY.');
  try{const orderId=reserve(id,i.user.id,i.fields.getTextInputValue('ign').trim(),Number(i.fields.getTextInputValue('quantity')));await createOrderThread(client,orderId);return i.editReply(`Order **${orderId}** created. Stock has been reserved in the private order thread.`);}catch(e){return i.editReply(e.message);}
 }
 if(kind==='ign'){const ign=i.fields.getTextInputValue('ign').trim();if(!/^[A-Za-z0-9_]{3,16}$/.test(ign))return ephemeral(i,'Minecraft IGN must be 3–16 letters, numbers or underscores.');ensureProfile.run(i.user.id);db.prepare('UPDATE profiles SET minecraft_ign=? WHERE user_id=?').run(ign,i.user.id);return ephemeral(i,`Minecraft IGN updated to **${ign}**.`);}
 if(kind==='reject'){await i.deferReply({ephemeral:true});try{await rejectListing(client,id,i.user.id,i.fields.getTextInputValue('reason'));return i.editReply('Listing rejected and seller notified.');}catch(e){return i.editReply(e.message);}}
 if(kind==='edit'){if(!isAdmin(i.member))return ephemeral(i,'Administrator only.');const l=listingById(id);if(!l)return ephemeral(i,'Listing not found.');const price=Number(i.fields.getTextInputValue('price')),qty=Number(i.fields.getTextInputValue('quantity')),min=Number(i.fields.getTextInputValue('minimum'));if(!Number.isFinite(price)||price<12||!Number.isFinite(qty)||qty<l.reserved||!Number.isFinite(min)||min<.55||min>qty-l.reserved)return ephemeral(i,'Invalid values. Price must be at least $12/B and minimum must be 0.55B or more.');db.prepare('UPDATE listings SET price=?,quantity=?,min_quantity=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(price,qty,min,id);record(i.user.id,'LISTING_EDITED','listing',id,{price,qty,min});await refreshPanel(client);return ephemeral(i,'Listing updated.');}
 if(kind==='dispute'){await i.deferReply({ephemeral:true});const reason=i.fields.getTextInputValue('reason');await changeOrder(client,id,'dispute',i.user.id,reason);await log(client,'Order disputed',`Order **${id}** issue reported by <@${i.user.id}>: ${reason}`,0xed4245);return i.editReply('Issue reported to staff.');}
}
async function handleSelect(i){if(i.customId==='market:choose'){const id=i.values[0];const l=listingById(id);if(!l||l.status!=='active')return ephemeral(i,'That listing is no longer available.');return i.showModal(buyModal(id));}return ephemeral(i,'This selection is no longer available. Refresh the marketplace panel.');}
async function handleCommand(i,client){
 const {isAdmin}=require('../utils/permissions');if(!isAdmin(i.member))return i.reply({content:'Administrator role required.',ephemeral:true});
 const name=i.commandName, opts=i.options;
 const get=(n)=>opts.getString(n), num=(n)=>opts.getNumber(n), user=(n)=>opts.getUser(n), channel=(n)=>opts.getChannel(n);
 try{
  if(name==='panel'||name==='refresh-market'){await i.deferReply({ephemeral:true});await refreshPanel(client,channel('channel')?.id);return i.editReply('Marketplace panel refreshed.');}
  if(name==='setup'){const ch=channel('panel-channel');const logch=channel('log-channel');const role=opts.getRole('admin-role');for(const [k,v] of Object.entries({panel_channel_id:ch?.id,log_channel_id:logch?.id,admin_role_id:role?.id}))if(v)db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k,v);await refreshPanel(client,ch.id);return i.reply({content:'Setup saved. The configured panel and log channels and admin role are now active.',ephemeral:true});}
  if(name==='approve'){await approveListing(client,get('listing-id'),i.user.id);return i.reply({content:'Listing approved.',ephemeral:true});}
  if(name==='reject'){await rejectListing(client,get('listing-id'),i.user.id,get('reason'));return i.reply({content:'Listing rejected.',ephemeral:true});}
  if(name==='remove-listing'){const id=get('listing-id');db.prepare("UPDATE listings SET status='removed',updated_at=CURRENT_TIMESTAMP WHERE id=? AND status IN ('active','pending')").run(id);record(i.user.id,'LISTING_REMOVED','listing',id);await refreshPanel(client);return i.reply({content:'Listing removed if it was active or pending.',ephemeral:true});}
  if(name==='add-stock'||name==='remove-stock'||name==='set-price'){const id=get('listing-id'),l=listingById(id);if(!l)return i.reply({content:'Listing not found.',ephemeral:true});if(name==='add-stock'){const q=num('quantity');if(q<=0)throw Error('Quantity must be positive.');db.prepare('UPDATE listings SET quantity=quantity+? WHERE id=?').run(q,id);}else if(name==='remove-stock'){const q=num('quantity');if(q<=0||q>l.quantity-l.reserved)throw Error('Cannot remove more than unreserved stock.');db.prepare('UPDATE listings SET quantity=quantity-? WHERE id=?').run(q,id);}else{const p=num('price');if(p<12)throw Error('Minimum price is $12/B.');db.prepare('UPDATE listings SET price=? WHERE id=?').run(p,id);}record(i.user.id,name.toUpperCase(),'listing',id);await refreshPanel(client);return i.reply({content:'Listing updated.',ephemeral:true});}
  if(name==='transactions'){const rows=db.prepare('SELECT * FROM transactions ORDER BY id DESC LIMIT 20').all();return i.reply({content:rows.length?rows.map(t=>`#${t.id} • ${t.action} • ${t.entity_type} ${t.entity_id} • <@${t.actor_id}> • ${t.created_at}`).join('\n'):'No transactions recorded.',ephemeral:true});}
  if(name==='orders'){const rows=db.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 15').all();return i.reply({content:rows.length?rows.map(o=>`${o.id} • ${o.status} • ${o.quantity}B • <@${o.buyer_id}> → <@${o.seller_id}>`).join('\n'):'No orders.',ephemeral:true});}
  if(name==='complete-order'||name==='cancel-order'){const o=await changeOrder(client,get('order-id'),name==='complete-order'?'complete':'cancel',i.user.id,get('reason')||'');return i.reply({content:`Order ${o.id}: ${o.status}`,ephemeral:true});}
  if(name==='seller-info'){const u=user('seller');const p=db.prepare('SELECT * FROM profiles WHERE user_id=?').get(u.id);const ls=db.prepare('SELECT * FROM listings WHERE seller_id=? ORDER BY created_at DESC LIMIT 10').all(u.id);return i.reply({content:`**${u.tag}** (${u.id})\nIGN: ${p?.minecraft_ign||'Not set'}\nBlacklisted: ${!!p?.blacklisted}\nListings: ${ls.length}\n${ls.map(l=>`${l.id} • ${l.status} • ${l.quantity-l.reserved}B`).join('\n')}`,ephemeral:true});}
  if(name==='blacklist'||name==='unblacklist'){const u=user('seller');ensureProfile.run(u.id);db.prepare('UPDATE profiles SET blacklisted=? WHERE user_id=?').run(name==='blacklist'?1:0,u.id);record(i.user.id,name.toUpperCase(),'seller',u.id);return i.reply({content:`${u.tag} ${name==='blacklist'?'restricted':'restored'}.`,ephemeral:true});}
  if(name==='market-stats'){const s=stats();return i.reply({content:`Balance: ${fmt(s.balance)}B\nSellers: ${s.sellers}\nListings: ${s.listings}\nLowest: ${s.lowest??'—'}\nCompleted: ${s.completed}`,ephemeral:true});}
  if(name==='close-thread'){if(!i.channel.isThread())throw Error('Use this command inside a thread.');await i.channel.setArchived(true);return i.reply({content:'Thread archived.',ephemeral:true});}
  if(name==='maintenance'){const v=get('enabled')==='true';db.prepare("INSERT INTO settings(key,value) VALUES('maintenance',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(String(v));return i.reply({content:`Maintenance ${v?'enabled':'disabled'}.`,ephemeral:true});}
 }catch(e){return i.reply({content:e.message,ephemeral:true}).catch(()=>i.followUp({content:e.message,ephemeral:true}));}
}
async function handleInteraction(i,client){try{if(i.isChatInputCommand())return handleCommand(i,client);if(i.isButton())return handleButton(i,client);if(i.isModalSubmit())return handleModal(i,client);if(i.isStringSelectMenu())return handleSelect(i);}catch(e){error(e,`interaction ${i.customId||i.commandName}`);if(i.isRepliable())return ephemeral(i,'Something went wrong. Please try again or contact staff.').catch(()=>{});}}
module.exports={handleInteraction};
