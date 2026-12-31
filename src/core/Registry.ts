import { Collection } from 'discord.js';
import { scanDir } from '../util/index.js';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Constructor type that accepts both abstract and concrete classes whose
 * instances are of type `T`, regardless of their constructor parameters.
 * @typeParam T The instance type the class produces
 */
export type AbstractConstructor<T> = abstract new (...args: never[]) => T;

/**
 * Loads modules from a directory, checks that each one exports an instance of
 * a given base class and stores those instances in a collection by key.
 *
 * @typeParam K The type of the key items are stored under
 * @typeParam V The type of the stored items
 *
 * @example
 * ```ts
 * const slashCommands = new Registry(
 *      path.join(distRoot, 'interactions/slash_commands'),
 *      SlashCommand,
 *      (cmd) => cmd.data.name,
 *      'command',
 * );
 * await slashCommands.load();
 * slashCommands.get('ping');
 * ```
 */
export class Registry<K, V> {
	readonly items = new Collection<K, V>();
	/**
	 * Creates an empty registry. Call {@link Registry | `Registry.load`} to fill it.
	 * @param dir Directory to scan recursively for compiled `.js` files
	 * @param base Class every loaded export must be an instance of
	 * @param keyOf Function that returns the key an item is stored under
	 * @param exportName Name of the export to read from each file
	 */
	constructor(
		private readonly dir: string,
		private readonly base: AbstractConstructor<V>,
		private readonly keyOf: (item: V) => K,
		private readonly exportName: string,
	) {}

	/**
	 * Alias for `Collection.get` on {@link Registry | `Registry.items`}.
	 * @param key The key of the item to get
	 * @returns The item, or `undefined` if no item has that key
	 */
	get(key: K): V | undefined {
		return this.items.get(key);
	}

	/**
	 * Scans the `dir` passed to the constructor recursively, imports every compiled
	 * `.js` file and stores the export named `exportName` in {@link Registry | `Registry.items`}.
	 *
	 * @remarks
	 * Loading is all-or-nothing: items are collected into a temporary collection
	 * and only replace {@link Registry | `Registry.items`} once every file has passed validation.
	 * If any file fails, the previously loaded items are kept unchanged.
	 *
	 * Each import appends a timestamp query to the module URL to bypass Node's ESM
	 * cache, so calling this again picks up changed files. Node never frees old
	 * module versions, so repeated calls slowly increase memory use; reload only
	 * occasionally (e.g. during development). Modules imported by the loaded files
	 * are still cached and will not be reloaded.
	 *
	 * @throws `Error`
	 * Thrown if a file's export is missing or is not an instance of `base`,
	 * or if two files produce the same key via `keyOf`.
	 *
	 * @returns A promise that resolves once all items have been loaded and stored
	 */
	async load(): Promise<void> {
		let files: string[];
		try {
			files = await scanDir(this.dir);
		} catch (err) {
			if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
				throw err;
			}
			files = [];
		}
		const next = new Collection<K, V>();
		for (const file of files) {
			const rel = path.relative(this.dir, file);
			const url = `${pathToFileURL(file).href}?t=${Date.now()}`;
			const mod = (await import(url)) as Record<string, unknown>;

			const item = mod[this.exportName];
			if (!(item instanceof this.base)) {
				throw new Error(
					`${rel}: Export "${this.exportName}" is missing or not an instance of ${this.base.name}`,
				);
			}
			const key = this.keyOf(item);
			if (next.has(key)) {
				throw new Error(`${rel}: duplicate key "${String(key)}"`);
			}
			next.set(key, item);
		}
		this.items.clear();
		for (const [key, val] of next) {
			this.items.set(key, val);
		}
	}
}
