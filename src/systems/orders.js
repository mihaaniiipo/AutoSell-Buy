const { randomUUID } = require('node:crypto');
const { db, transaction, record, listingById, orderById } = require('../database/database');
const { createPrivateThread, refreshPanel } = require('./marketplace');
const { orderEmbed, orderRows } = require('../utils/embeds');
const { log } = require('../utils/logger');
function reserve(listingId,buyerId,ign,quantity) {
 return transaction(()=>{
  if (require('../database/database').getSetting.get('maintenance')?.value === 'true') throw new Error('Marketplace is currently in maintenance mode.');
  if (db.prepare('SELECT blacklisted FROM profiles WHERE user_id=?').get(buyerId)?.blacklisted) throw new Error('Your marketplace account is restricted.');
  const l=listingById(listingId); if(!l || l.status!=='active') throw new Error('This listing is not available.');
  if(l.seller_id===buyerId) throw new Error('You cannot buy your own listing.');
  if(!Number.isFinite(quantity)||quantity<l.min_quantity||quantity>l.quantity-l.reserved) throw new Error(`Quantity must be at least ${l.min_quantity}B and no more than ${l.quantity-l.reserved}B.`);
  const changed=db.prepare("UPDATE listings SET reserved=reserved+?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='active' AND quantity-reserved>=?").run(quantity,listingId,quantity);
  if(!changed.changes) throw new Error('Stock changed while placing the order. Please try again.');
  const id=randomUUID().slice(0,8).toUpperCase(), total=quantity*l.price;
  db.prepare('INSERT INTO orders(id,listing_id,buyer_id,seller_id,buyer_ign,quantity,unit_price,total) VALUES(?,?,?,?,?,?,?,?)').run(id,listingId,buyerId,l.seller_id,ign,quantity,l.price,total);
  record(buyerId,'ORDER_RESERVED','order',id,{listingId,quantity,total}); return id;
 })();
}
async function createOrderThread(client,id) {
 const o=orderById(id), l=listingById(o.listing_id);
 const parentId=require('../database/database').getSetting.get('panel_channel_id')?.value || process.env.PANEL_CHANNEL_ID;
 const parent=await client.channels.fetch(parentId);
 const thread=await createPrivateThread(parent,`order-${id}`,[o.buyer_id,o.seller_id]);
 db.prepare('UPDATE orders SET thread_id=? WHERE id=?').run(thread.id,id);
 const fresh=orderById(id);
 await thread.send({content:`<@${o.buyer_id}> <@${o.seller_id}> ${process.env.ADMIN_ROLE_ID?`<@&${process.env.ADMIN_ROLE_ID}>`:''} New marketplace order.`,embeds:[orderEmbed(fresh)],components:orderRows(id,fresh.status)});
 await log(client,'Order created',`Order **${id}**: ${o.quantity}B from listing **${o.listing_id}**.`);
 await refreshPanel(client);
}
async function changeOrder(client,id,action,actor,reason='') {
 const o=orderById(id); if(!o) throw new Error('Order not found.');
 transaction(()=>{
  const current=orderById(id); let next=current.status;
  if(action==='accept' && current.status==='Pending') next='Accepted';
  else if(action==='progress' && current.status==='Accepted') next='In Progress';
  else if(action==='complete' && ['Accepted','In Progress','Disputed'].includes(current.status)) next='Completed';
  else if(action==='cancel' && !['Completed','Cancelled'].includes(current.status)) next='Cancelled';
  else if(action==='dispute' && !['Completed','Cancelled'].includes(current.status)) next='Disputed';
  else throw new Error(`Cannot ${action} an order in ${current.status} status.`);
  if(['Completed','Cancelled'].includes(next) && current.reserved) {
   const release=action==='cancel';
   if(release) db.prepare('UPDATE listings SET reserved=MAX(0,reserved-?),updated_at=CURRENT_TIMESTAMP WHERE id=?').run(current.quantity,current.listing_id);
   else db.prepare('UPDATE listings SET quantity=MAX(0,quantity-?),reserved=MAX(0,reserved-?),updated_at=CURRENT_TIMESTAMP WHERE id=?').run(current.quantity,current.quantity,current.listing_id);
   db.prepare('UPDATE orders SET reserved=0 WHERE id=?').run(id);
  }
  db.prepare('UPDATE orders SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(next,id);
  record(actor,`ORDER_${next.toUpperCase().replaceAll(' ','_')}`,'order',id,{reason});
 });
 const updated=orderById(id);
 if(updated.thread_id) { try { const t=await client.channels.fetch(updated.thread_id); const msgs=await t.messages.fetch({limit:10}); const m=msgs.find(x=>x.embeds[0]?.title?.includes(id)); if(m) await m.edit({embeds:[orderEmbed(updated)],components:orderRows(id,updated.status)}); await t.send(`Order status updated to **${updated.status}** by <@${actor}>.${reason?` Reason: ${reason}`:''}`); } catch(e){console.warn(e);} }
 await refreshPanel(client); await log(client,'Order updated',`Order **${id}** is now **${updated.status}**. Actor: <@${actor}>.`); return updated;
}
module.exports={reserve,createOrderThread,changeOrder};
