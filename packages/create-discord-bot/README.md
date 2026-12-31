# @pipsadevs/create-discord-bot

Create a Discord bot from
[discord-bot-template](https://github.com/PipsaDevs/discord-bot-template).

```sh
pnpm create @pipsadevs/discord-bot my-bot
# or
npm create @pipsadevs/discord-bot my-bot
```

It asks for the name, description, author, repository, bot tokens (optional)
and which tools to include: ESLint + Prettier, TypeDoc, GitHub Actions, nodemon
and pm2.

Every question can also be answered with an option, and `--yes` skips them all
and uses the defaults. See the full list with:

```sh
pnpm create @pipsadevs/discord-bot --help
```

With `npm create`, put `--` before the options so npm doesn't take them:
`npm create @pipsadevs/discord-bot my-bot -- --yes`.

More information in the
[template's README](https://github.com/PipsaDevs/discord-bot-template#crear-un-bot)
(in Spanish).
