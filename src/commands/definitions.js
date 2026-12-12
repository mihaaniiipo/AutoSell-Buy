const { SlashCommandBuilder, ChannelType } = require('discord.js');
const cmd=(name,description)=>new SlashCommandBuilder().setName(name).setDescription(description);
const listing=(name,desc)=>cmd(name,desc).addStringOption(o=>o.setName('listing-id').setDescription('Listing ID').setRequired(true));
const commands=[
 cmd('panel','Create or update the marketplace panel').addChannelOption(o=>o.setName('channel').setDescription('Panel channel').addChannelTypes(ChannelType.GuildText)),
 cmd('setup','Configure marketplace channels and admin role').addChannelOption(o=>o.setName('panel-channel').setDescription('Marketplace panel channel').addChannelTypes(ChannelType.GuildText).setRequired(true)).addChannelOption(o=>o.setName('log-channel').setDescription('Admin log channel').addChannelTypes(ChannelType.GuildText)).addRoleOption(o=>o.setName('admin-role').setDescription('Marketplace admin role')),
 listing('approve','Approve a pending listing'),listing('remove-listing','Remove a listing'),
 cmd('reject','Reject a pending listing').addStringOption(o=>o.setName('listing-id').setDescription('Listing ID').setRequired(true)).addStringOption(o=>o.setName('reason').setDescription('Reason').setRequired(true)),
 ...['add-stock','remove-stock'].map(n=>listing(n,'Adjust listing stock').addNumberOption(o=>o.setName('quantity').setDescription('Quantity in Billions').setRequired(true).setMinValue(.001))),
 listing('set-price','Update listing price').addNumberOption(o=>o.setName('price').setDescription('USD per Billion').setRequired(true).setMinValue(12)),
 cmd('orders','View recent marketplace orders'),cmd('transactions','View recent marketplace transaction history'),
 ...['complete-order','cancel-order'].map(n=>cmd(n,'Update an order').addStringOption(o=>o.setName('order-id').setDescription('Order ID').setRequired(true)).addStringOption(o=>o.setName('reason').setDescription('Optional reason'))),
 cmd('seller-info','View seller details').addUserOption(o=>o.setName('seller').setDescription('Seller').setRequired(true)),
 ...['blacklist','unblacklist'].map(n=>cmd(n,'Manage seller access').addUserOption(o=>o.setName('seller').setDescription('Seller').setRequired(true))),
 cmd('market-stats','View marketplace statistics'),cmd('refresh-market','Refresh marketplace dashboard').addChannelOption(o=>o.setName('channel').setDescription('Panel channel').addChannelTypes(ChannelType.GuildText)),
 cmd('close-thread','Archive the current thread'),cmd('maintenance','Enable or disable marketplace maintenance').addStringOption(o=>o.setName('enabled').setDescription('Maintenance state').setRequired(true).addChoices({name:'Enabled',value:'true'},{name:'Disabled',value:'false'}))
];
module.exports=commands.map(c=>c.toJSON());
