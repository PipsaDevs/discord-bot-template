import { Events, type Client as DjsClient } from 'discord.js';
import { Event, type Client } from '../core/index.js';

class ClientReady extends Event<Events.ClientReady> {
	readonly name = Events.ClientReady;
	override readonly once = true;
	async execute(
		_readyClient: DjsClient<true>,
		client: Client,
	): Promise<void> {
		client.emit(
			'debug',
			`Ready, logged in as ${client?.user?.tag ?? 'null'} at ${client.readyAt}`,
		);
		client.emit(
			'debug',
			`Loaded ${client.slashCommands.items.size} commands`,
		);
	}
}

export const event = new ClientReady();
