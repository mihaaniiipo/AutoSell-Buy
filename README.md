# Donut SMP Marketplace Bot

A Discord.js v14 marketplace workflow with SQLite persistence, seller listing review, private order threads, stock reservation, admin commands, and a live marketplace panel.

## Requirements

- Node.js 20.11 or newer
- A Discord application and bot
- A Discord server where the bot can create private threads and send embeds
- A persistent Railway volume when hosted on Railway

## Setup

1. Create a Discord application at https://discord.com/developers/applications and add a bot.
2. Enable the **Server Members Intent** only if your server requires it; this bot primarily uses guild interactions and role cache. Invite the bot with `bot` and `applications.commands` scopes and permissions to View Channels, Send Messages, Embed Links, Attach Files, Create Private Threads, Send Messages in Threads, Manage Threads, and Read Message History.
3. Copy `.env.example` to `.env`. Fill in the token, application ID, server ID, panel channel ID, and admin role ID. Never commit `.env`.
4. Run `npm install`.
5. Run `npm run deploy` to register the guild slash commands.
6. Run `npm start`.
7. Run `/setup` in Discord to save the panel/log channel and admin role configuration, then `/panel` to create the dashboard.

The configured panel channel is also used as the parent for private review and order threads. It must be a normal guild text channel where the bot can create private threads. Ensure the bot's role is above the configured admin role if it needs to mention that role.

## Seller listing flow

Click **SELL**. The modal collects item, quantity in Billions, USD price per Billion, minimum quantity, and a final two-line field:

```text
MinecraftIGN
https://cdn.discordapp.com/attachments/.../proof.png
```

Discord modals cannot upload files directly. Upload the screenshot to a channel where the seller is allowed to post, copy its direct Discord image URL, and paste that URL on line two. The URL must be HTTPS and end in PNG, JPG, JPEG, or WEBP (query strings are accepted). A screenshot is only supporting evidence; staff must independently verify the trade and must not treat the image as payment verification.

Minimum stock and minimum sale quantity are 0.55B. Minimum listing price is $12/B. Quantities are stored as decimal Billions (for example, `1.25` means 1.25B).

## Order and stock behavior

- An order reserves stock inside a SQLite transaction. Concurrent requests cannot reserve the same stock twice.
- Accept and progress do not alter stock.
- Completing an order converts the reservation into a stock deduction exactly once.
- Cancelling an order releases its reservation exactly once.
- Disputes preserve the reservation until staff resolve the order by completing or cancelling it.
- All important transitions are recorded in the `transactions` table.

This bot coordinates listings and trade conversations. It does not process payments, verify payment screenshots, provide escrow, or guarantee delivery. Use trusted staff procedures for real trades.

## Admin commands

`/panel`, `/setup`, `/approve`, `/reject`, `/remove-listing`, `/add-stock`, `/remove-stock`, `/set-price`, `/orders`, `/complete-order`, `/cancel-order`, `/seller-info`, `/blacklist`, `/unblacklist`, `/market-stats`, `/refresh-market`, `/close-thread`, `/maintenance`.

All admin commands and review actions check the configured admin role(s) or Discord Administrator permission. Set `ADMIN_ROLE_ID` and optionally `ADMIN_ROLE_IDS` (comma-separated) in the environment. The bot logs administrative and marketplace events to `LOG_CHANNEL_ID`.

## Railway deployment

1. Push this folder to a GitHub repository.
2. Create a Railway project from the repository.
3. Add a persistent volume mounted at `/app/data`.
4. Set `DATABASE_PATH=/app/data/marketplace.sqlite` and all other variables from `.env.example` in Railway Variables.
5. Deploy with the default `npm start` command. `railway.json` is included.
6. Run `npm run deploy` locally or through a one-off Railway command after changing slash command definitions.

SQLite data survives restarts only when `DATABASE_PATH` points inside the mounted persistent volume. Do not run multiple bot replicas against the same SQLite file; use one replica.

## GitHub safety

- Commit `.env.example`, never `.env`.
- The `.gitignore` excludes secrets, dependencies, and SQLite files.
- Rotate the bot token immediately if it is ever exposed.

## Validation

Run `npm run check` for a basic JavaScript syntax check. Run `npm install` before starting the bot. Discord permissions, channel access, role hierarchy, and environment variables must be configured in the target server.
