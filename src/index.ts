import 'dotenv/config';
import { Client } from './core/Client.js';
import { isTesting } from './util/index.js';

const tokenVar = isTesting() ? 'DISCORD_TOKEN_TESTING' : 'DISCORD_TOKEN';
const token: string | undefined = process.env[tokenVar];
if (!token) {
	throw new Error(`${tokenVar} not found in .env file`);
}

const client = new Client(10000, token);

/**
 * Starts the bot
 */
async function main() {
	await client.start();
}

void main();
