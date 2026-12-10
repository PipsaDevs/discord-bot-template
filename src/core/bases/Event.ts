import type { Client } from '../Client.js';
import type { ClientEvents } from 'discord.js';

/**
 * Base class for defining actions after a client calls a discord.js event
 * @typeParam E the name of the event this class responds to
 */
export abstract class Event<E extends keyof ClientEvents = keyof ClientEvents> {
	abstract readonly name: E;
	readonly once: boolean = false;
	abstract execute(...args: [...ClientEvents[E], Client]): Promise<void>;
}
