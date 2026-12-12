require('dotenv').config();
const { Client, GatewayIntentBits, Partials, Events }=require('discord.js');
const { handleInteraction }=require('./handlers/interactions');
const { refreshPanel }=require('./systems/marketplace');
const { error, log }=require('./utils/logger');
require('./database/database');
for(const key of ['DISCORD_TOKEN','CLIENT_ID','GUILD_ID','PANEL_CHANNEL_ID'])if(!process.env[key])throw new Error(`Missing required environment variable: ${key}`);
const client=new Client({intents:[GatewayIntentBits.Guilds,GatewayIntentBits.GuildMembers],partials:[Partials.Channel]});
client.once(Events.ClientReady,async c=>{console.log(`Logged in as ${c.user.tag}`);try{await refreshPanel(client);console.log('Marketplace panel synchronized.');}catch(e){error(e,'initial panel sync');}await log(client,'Marketplace bot online',`Connected as **${c.user.tag}**.`);});
client.on(Events.InteractionCreate,i=>handleInteraction(i,client));
client.on(Events.Error,e=>error(e,'Discord client'));
process.on('unhandledRejection',e=>error(e,'unhandled rejection'));
process.on('uncaughtException',e=>{error(e,'uncaught exception');process.exit(1);});
let stopping=false;
async function shutdown(signal){if(stopping)return;stopping=true;console.log(`${signal}: shutting down`);try{client.destroy();}finally{process.exit(0);}}
process.on('SIGTERM',()=>shutdown('SIGTERM'));process.on('SIGINT',()=>shutdown('SIGINT'));
client.login(process.env.DISCORD_TOKEN).catch(e=>{error(e,'login');process.exit(1);});
