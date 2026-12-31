# {{name}}

{{description}}

A Discord bot created with [discord-bot-template](https://github.com/PipsaDevs/discord-bot-template).

## Requirements

- [Node.js](https://nodejs.org) LTS
- [pnpm](https://pnpm.io). If you don't have it: `npm install -g pnpm`.

## Getting started

1. Install the dependencies:

    ```sh
    pnpm install
    ```

2. Put your bot tokens in `.env` (if the file doesn't exist, create it from
   `.env.example`). You can get them from the
   [Discord Developer Portal](https://discord.com/developers/applications).
    - `DISCORD_TOKEN`: the production bot.
    - `DISCORD_TOKEN_TESTING`: the testing bot, the one `pnpm dev` uses.

3. Register the slash commands for your testing bot:

    ```sh
    pnpm run build
    pnpm run deploy:testing
    ```

    For the production bot, use `pnpm run deploy`.

4. Start the bot in development mode:

    ```sh
    pnpm dev
    ```

{{#pm2}}
## Production

The `prod` script uses [pm2](https://pm2.keymetrics.io), which must be installed
globally (`pnpm add -g pm2`):

```sh
pnpm run build
pnpm run prod
```

{{/pm2}}
## Scripts

{{scripts}}
