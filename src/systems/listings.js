const { randomUUID } = require('node:crypto');
const { db, transaction, record, ensureProfile, listingById } = require('../database/database');
const { createPrivateThread, refreshPanel } = require('./marketplace');
const { listingEmbed, reviewRows } = require('../utils/embeds');
const { log } = require('../utils/logger');
const MIN_STOCK = 0.55, MIN_PRICE = 12;
async function submitListing(client, user, data) {
 const maintenance = require('../database/database').getSetting.get('maintenance')?.value === 'true';
 if (maintenance) throw new Error('Marketplace is currently in maintenance mode.');
 const qty = Number(data.quantity), price = Number(data.price), min = Number(data.minimum);
 if (!data.item || data.item.length>60 || !Number.isFinite(qty) || qty<=0 || qty<MIN_STOCK || !Number.isFinite(price) || price<MIN_PRICE || !Number.isFinite(min) || min<MIN_STOCK || min>qty) throw new Error('Invalid listing. Stock/minimum must be at least 0.55B, price at least $12/B, and minimum cannot exceed stock.');
 if (!/^https:\/\//i.test(data.proof) || !/\.(png|jpe?g|webp)(\?.*)?$/i.test(data.proof)) throw new Error('Proof must be a direct HTTPS image URL (PNG, JPG, JPEG or WEBP). Upload the screenshot to Discord and paste its image link.');
 ensureProfile.run(user.id);
 if (db.prepare('SELECT blacklisted FROM profiles WHERE user_id=?').get(user.id)?.blacklisted) throw new Error('Your marketplace account is restricted.');
 if (db.prepare("SELECT 1 FROM listings WHERE seller_id=? AND lower(item_name)=lower(?) AND status IN ('pending','active')").get(user.id,data.item)) throw new Error('You already have a pending or active listing for this item.');
 const id = randomUUID().slice(0,8).toUpperCase();
 db.prepare(`INSERT INTO listings(id,seller_id,item_name,quantity,price,min_quantity,minecraft_ign,proof_url) VALUES(?,?,?,?,?,?,?,?)`).run(id,user.id,data.item,qty,price,min,data.ign,data.proof);
 record(user.id,'LISTING_SUBMITTED','listing',id,data);
 const reviewChannelId = require('../database/database').getSetting.get('panel_channel_id')?.value || process.env.PANEL_CHANNEL_ID;
 const reviewChannel = await client.channels.fetch(reviewChannelId);
 const thread = await createPrivateThread(reviewChannel,`review-${id}-${user.username}`,[user.id]);
 db.prepare('UPDATE listings SET review_thread_id=? WHERE id=?').run(thread.id,id);
 const listing = listingById(id);
 await thread.send({content:`<@${user.id}> ${process.env.ADMIN_ROLE_ID ? `<@&${process.env.ADMIN_ROLE_ID}>` : ''} New listing awaiting review.`,embeds:[listingEmbed(listing)],components:reviewRows(id)});
 await log(client,'Listing submitted',`Listing **${id}** submitted by <@${user.id}>.`);
 return id;
}
async function approveListing(client,id,actor) {
 const l=listingById(id); if(!l || l.status!=='pending') throw new Error('Listing not found or no longer pending.');
 db.prepare("UPDATE listings SET status='active',updated_at=CURRENT_TIMESTAMP WHERE id=?").run(id); record(actor,'LISTING_APPROVED','listing',id);
 try { const u=await client.users.fetch(l.seller_id); await u.send(`Your Donut SMP listing **${id}** has been approved and is now visible in the marketplace.`); } catch {}
 await refreshPanel(client); await log(client,'Listing approved',`Listing **${id}** approved by <@${actor}>.`,0x57f287); return l;
}
async function rejectListing(client,id,actor,reason) {
 const l=listingById(id); if(!l || l.status!=='pending') throw new Error('Listing not found or no longer pending.');
 db.prepare("UPDATE listings SET status='rejected',updated_at=CURRENT_TIMESTAMP WHERE id=?").run(id); record(actor,'LISTING_REJECTED','listing',id,{reason});
 try { const u=await client.users.fetch(l.seller_id); await u.send(`Your listing **${id}** was rejected. Reason: ${reason}`); } catch {}
 await refreshPanel(client); await log(client,'Listing rejected',`Listing **${id}** rejected by <@${actor}>. Reason: ${reason}`,0xed4245); return l;
}
module.exports={submitListing,approveListing,rejectListing,MIN_STOCK,MIN_PRICE};
