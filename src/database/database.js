const Database = require('better-sqlite3');
const path = require('node:path');
const fs = require('node:fs');

const dbPath = path.resolve(process.env.DATABASE_PATH || './data/marketplace.sqlite');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

db.exec(`
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS profiles (
 user_id TEXT PRIMARY KEY, minecraft_ign TEXT DEFAULT '', notifications INTEGER NOT NULL DEFAULT 1,
 blacklisted INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS listings (
 id TEXT PRIMARY KEY, seller_id TEXT NOT NULL, item_name TEXT NOT NULL, quantity REAL NOT NULL,
 reserved REAL NOT NULL DEFAULT 0, price REAL NOT NULL, min_quantity REAL NOT NULL,
 minecraft_ign TEXT NOT NULL, proof_url TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
 review_thread_id TEXT, public_message_id TEXT, public_channel_id TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_listings_status ON listings(status);
CREATE INDEX IF NOT EXISTS idx_listings_seller ON listings(seller_id);
CREATE TABLE IF NOT EXISTS orders (
 id TEXT PRIMARY KEY, listing_id TEXT NOT NULL, buyer_id TEXT NOT NULL, seller_id TEXT NOT NULL,
 buyer_ign TEXT NOT NULL, quantity REAL NOT NULL, unit_price REAL NOT NULL, total REAL NOT NULL,
 status TEXT NOT NULL DEFAULT 'Pending', thread_id TEXT, reserved INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(listing_id) REFERENCES listings(id)
);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE TABLE IF NOT EXISTS transactions (
 id INTEGER PRIMARY KEY AUTOINCREMENT, actor_id TEXT NOT NULL, action TEXT NOT NULL,
 entity_type TEXT NOT NULL, entity_id TEXT NOT NULL, details TEXT NOT NULL DEFAULT '{}',
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`);

const getSetting = db.prepare('SELECT value FROM settings WHERE key=?');
const setSetting = db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
const logTx = db.prepare('INSERT INTO transactions(actor_id,action,entity_type,entity_id,details) VALUES(?,?,?,?,?)');
const ensureProfile = db.prepare('INSERT OR IGNORE INTO profiles(user_id) VALUES(?)');

function transaction(fn) { return db.transaction(fn)(); }
function record(actor, action, type, id, details = {}) { logTx.run(actor, action, type, id, JSON.stringify(details)); }
function stats() {
 const row = db.prepare(`SELECT COALESCE(SUM(quantity-reserved),0) balance,
 COUNT(DISTINCT seller_id) sellers, COUNT(*) listings, MIN(price) lowest
 FROM listings WHERE status='active' AND quantity>reserved`).get();
 const completed = db.prepare("SELECT COUNT(*) n FROM orders WHERE status='Completed'").get().n;
 return { balance: row.balance, sellers: row.sellers, listings: row.listings, lowest: row.lowest, completed };
}
function listingById(id) { return db.prepare('SELECT * FROM listings WHERE id=?').get(id); }
function orderById(id) { return db.prepare('SELECT * FROM orders WHERE id=?').get(id); }
module.exports = { db, transaction, record, ensureProfile, getSetting, setSetting, stats, listingById, orderById };
