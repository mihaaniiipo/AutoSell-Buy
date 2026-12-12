function isAdmin(member) {
 if (!member) return false;
 let configured = []; try { const { getSetting } = require('../database/database'); configured = [getSetting.get('admin_role_id')?.value]; } catch {}
 const ids = [process.env.ADMIN_ROLE_ID, ...(process.env.ADMIN_ROLE_IDS || '').split(','), ...configured].filter(Boolean);
 return member.permissions?.has('Administrator') || ids.some(id => member.roles?.cache?.has(id));
}
module.exports = { isAdmin };
