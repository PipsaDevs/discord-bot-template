import { LogType, type ButtonOPCodes } from '../enums/index.js';
import { Log } from './Log.js';
import { BoundedQueue } from './BoundedQueue.js';
import { EventRegistry } from './EventRegistry.js';
import { Registry } from './Registry.js';
import {
	SlashCommand,
	ButtonCommand,
	InteractionHandler,
} from './bases/index.js';
import * as djs from 'discord.js';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const distRoot = path.resolve(__dirname, '..');

/**
 * The custom client class
 */
export class Client extends djs.Client {
	logs: BoundedQueue<Log>;
	readonly interactionHandlers: Registry<
		djs.InteractionType,
		InteractionHandler
	>;
	readonly slashCommands: Registry<string, SlashCommand>;
	readonly buttonCommands: Registry<ButtonOPCodes, ButtonCommand>;
	readonly events: EventRegistry;
	developers: string[];
	useEval: boolean;
	/**
	 * Instantiates an object of class Client
	 * @param logCapacity The capacity of the logs storage
	 * @param token The token of your bot
	 * @param developers An array of the ids of those whom you might consider as developers with access to developer-grade commands
	 * @defaultValue `[this.application.owner]`
	 * @param useEval Whether the eval command will be allowed for use
	 * @defaultValue `false``
	 */
	constructor(
		logCapacity: number,
		token: string,
		developers?: string[],
		useEval?: boolean,
	) {
		super({
			intents: [
				djs.GatewayIntentBits.Guilds,
				djs.GatewayIntentBits.GuildMessages,
			],
		});
		this.logs = new BoundedQueue<Log>(logCapacity);
		this.token = token;
		this.rest = new djs.REST({ version: '10' }).setToken(this.token);
		this.interactionHandlers = new Registry(
			path.join(distRoot, 'interactions/handlers'),
			InteractionHandler,
			(handler) => handler.interactionType,
			'handler',
		);
		this.slashCommands = new Registry(
			path.join(distRoot, 'interactions/slash_commands'),
			SlashCommand,
			(cmd) => cmd.data.name,
			'command',
		);
		this.buttonCommands = new Registry(
			path.join(distRoot, 'interactions/button_commands'),
			ButtonCommand,
			(btn) => btn.opcode,
			'command',
		);
		this.developers = developers ?? [];
		this.useEval = useEval ?? false;
		this.events = new EventRegistry(path.join(distRoot, 'events'), this);
	}

	/**
	 * Attaches loggers for debug, warning and events
	 */
	private attachLogger(): void {
		this.on('debug', (info: string) => {
			console.debug(`[DEBUG] => ${info}`);
			this.logs.push_back(new Log(LogType.DEBUG, Date.now(), info));
		});

		this.on('warn', (info: string) => {
			console.warn(`[WARNING] => ${info}`);
			this.logs.push_back(new Log(LogType.WARNING, Date.now(), info));
		});

		this.on('error', (err: Error) => {
			console.error(`[ERROR] => Incoming error is printed below`);
			console.error(err);
			this.logs.push_back(
				new Log(LogType.ERROR, Date.now(), err.message),
			);
		});
	}

	/**
	 * Loads all registries, those are: Slash commands, handlers, button commands and events
	 */
	async loadAll(): Promise<void> {
		await this.slashCommands.load();
		await this.interactionHandlers.load();
		await this.buttonCommands.load();
		await this.events.load();
	}
	/**
	 * Attaches the previous loggers, loads all collections and logs in the client.
	 */
	async start(): Promise<void> {
		await this.loadAll();
		this.attachLogger();
		await this.login();

		const app = await this.application!.fetch();
		const owner = app.owner;

		if (owner instanceof djs.User) {
			if (!this.developers.includes(owner.id)) {
				this.developers.unshift(owner.id);
			}
		} else if (owner instanceof djs.Team) {
			for (const member of owner.members.values()) {
				if (!this.developers.includes(member.id)) {
					this.developers.push(member.id);
				}
			}
		}
		for (const id of this.developers) {
			this.emit(
				'warn',
				`User with ID ${id} is now considered a developer`,
			);
		}
	}
}
