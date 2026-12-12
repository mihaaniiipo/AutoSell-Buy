require('dotenv').config();
const { REST, Routes }=require('discord.js');
const commands=require('./commands/definitions');
if(!process.env.DISCORD_TOKEN||!process.env.CLIENT_ID||!process.env.GUILD_ID)throw new Error('Set DISCORD_TOKEN, CLIENT_ID and GUILD_ID in .env');
const rest=new REST({version:'10'}).setToken(process.env.DISCORD_TOKEN);
(async()=>{await rest.put(Routes.applicationGuildCommands(process.env.CLIENT_ID,process.env.GUILD_ID),{body:commands});console.log(`Registered ${commands.length} guild slash commands.`);})().catch(e=>{console.error(e);process.exit(1);});
