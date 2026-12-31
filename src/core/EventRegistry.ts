import { Events, type ClientEvents } from 'discord.js';
import { Registry } from './Registry.js';
import type { Client } from './Client.js';
import { Event } from './bases/Event.js';
import { toError } from '../util/index.js';

type Listener = (...args: unknown[]) => Promise<void>;
/**
 * Registry for {@link Event}s that also attaches a client listener for each loaded event
 * and detaches the previous listeners on reload.
 */
export class EventRegistry extends Registry<keyof ClientEvents, Event> {
	/** The listener attached for each event, kept so it can be removed later */
	private readonly listeners = new Map<Event, Listener>();

	/**
	 * Creates an empty event registry. Call {@link EventRegistry | `EventRegistry.load`} to fill it.
	 * @param dir Directory to scan recursively for compiled `.js` files
	 * @param client The client to attach listeners to
	 */
	constructor(
		dir: string,
		private readonly client: Client,
	) {
		super(dir, Event, (event) => event.name, 'event');
	}

	/**
	 * Loads the events like {@link Registry | `Registry.load`}, then replaces the attached listeners.
	 * If loading fails, the previous listeners stay attached.
	 */
	override async load(): Promise<void> {
		await super.load();
		for (const [event, listener] of this.listeners) {
			this.client.off(event.name, listener);
		}
		this.listeners.clear();
		for (const event of this.items.values()) {
			this.attach(event);
		}
	}

	/**
	 * Attaches a listener that calls the event's `execute` with the event's arguments
	 * and the client, sending any error to the client's `error` event.
	 * An `error` event's own errors are only printed, or it would call itself forever.
	 * @param event The event to attach a listener for
	 */
	private attach<E extends keyof ClientEvents>(event: Event<E>): void {
		const listener = async (...args: ClientEvents[E]): Promise<void> => {
			try {
				await event.execute(...args, this.client);
			} catch (err) {
				if (event.name === Events.Error) {
					console.error(
						'[ERROR] => An "error" event handler failed:',
						err,
					);
				} else {
					this.client.emit('error', toError(err));
				}
			}
		};
		this.listeners.set(event, listener as Listener);
		if (event.once) {
			this.client.once(event.name, listener);
		} else {
			this.client.on(event.name, listener);
		}
	}
}
