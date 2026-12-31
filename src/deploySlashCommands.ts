import 'dotenv/config';
import { Client } from './core/Client.js';
import { Routes } from 'discord.js';
import type { APIUser } from 'discord.js';
import { isTesting } from './util/index.js';

const tokenVar = isTesting() ? 'DISCORD_TOKEN_TESTING' : 'DISCORD_TOKEN';
const token: string | undefined = process.env[tokenVar];
if (!token) {
	throw new Error(`${tokenVar} not found in .env`);
}
const client = new Client(50, token);

/**
 * Initializes the essential parts of the client to push the command data to the Discord Rest API
 */
async function main() {
	await client.loadAll();
	// Discord replaces the bot's whole command list with what we send, so an
	// empty list (e.g. commands not found because the wrong files were loaded)
	// would delete every registered command.
	if (
		client.slashCommands.items.size === 0 &&
		!process.argv.includes('--allow-empty')
	) {
		console.error(
			'No slash commands were loaded, so nothing was deployed: an empty list would delete every command registered for this bot. Pass --allow-empty if that is really what you want.',
		);
		process.exit(1);
	}
	const usr = (await client.rest.get(Routes.user('@me'))) as APIUser;
	const id =
		usr.id ||
		Buffer.from(client.token!.split('.')[0]!, 'base64').toString('utf-8');
	const r = await client.rest.put(Routes.applicationCommands(id), {
		body: client.slashCommands.items.map((c) => c.data.toJSON()),
	});
	console.log(r);
	process.exit(0);
}

void main();
