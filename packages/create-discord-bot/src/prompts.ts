import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import * as p from '@clack/prompts';
import type { CliArgs } from './args.js';
import { DEFAULT_DIRECTORY } from './constants.js';
import { output } from './exec.js';
import {
	defaultFeatures,
	FEATURE_KEYS,
	FEATURES,
	type Feature,
} from './features.js';
import {
	isTemplateRemote,
	normalizeRemote,
	toPackageName,
	toWebUrl,
	validatePackageName,
} from './pkg.js';
import { getOrigin, isEmptyDir, type ScaffoldOptions } from './scaffold.js';

/** Thrown when the user cancels a prompt (Ctrl+C / Esc). */
export class CancelledError extends Error {}

const REMOTE_HINT = 'Enter the full URL, e.g. https://github.com/user/my-bot';

/**
 * Returns the flag value if given; otherwise the fallback when not
 * interactive; otherwise asks.
 */
async function ask<T>(
	given: T | undefined,
	fallback: T,
	interactive: boolean,
	// NoInfer: T comes from the flag/fallback, not from the prompt's result
	// (which also includes clack's cancel symbol)
	prompt: () => Promise<NoInfer<T> | symbol>,
): Promise<T> {
	if (given !== undefined) {
		return given;
	}
	if (!interactive) {
		return fallback;
	}
	const answer = await prompt();
	if (p.isCancel(answer)) {
		throw new CancelledError();
	}
	return answer as T;
}

/**
 * Resolves the folder the user typed. Expands `~`, which only shells do: typed
 * at the prompt, it would create a folder literally named `~`.
 */
export function resolveDirectory(cwd: string, directory: string): string {
	const path = directory.trim() || DEFAULT_DIRECTORY;
	return resolve(
		cwd,
		path.replace(/^~(?=$|[/\\])/, () => homedir()),
	);
}

/**
 * Checks the values given as flags, which skip the prompts' own validation,
 * so a mistake is reported before asking anything.
 */
function validateFlags(args: CliArgs): void {
	const nameError =
		args.name === undefined ? undefined : validatePackageName(args.name);
	if (nameError) {
		throw new Error(`Invalid --name "${args.name}". ${nameError}`);
	}
	if (args.remote?.trim() && !toWebUrl(args.remote)) {
		throw new Error(`Invalid --remote "${args.remote}". ${REMOTE_HINT}`);
	}
}

/**
 * Combines CLI flags with prompt answers into the engine's options.
 * Anything given as a flag is not asked; with `--yes` nothing is asked.
 * @param args Parsed CLI arguments
 * @param cwd Directory the CLI was started from
 */
export async function resolveOptions(
	args: CliArgs,
	cwd: string,
): Promise<ScaffoldOptions> {
	const interactive = !args.yes;
	const inPlace = args.here;
	validateFlags(args);

	// --- Directory -------------------------------------------------------
	let targetDir: string;
	if (inPlace) {
		targetDir = cwd;
	} else {
		const directory = await ask(
			args.directory,
			DEFAULT_DIRECTORY,
			interactive,
			() =>
				p.text({
					message: 'Which folder should the bot be created in?',
					placeholder: DEFAULT_DIRECTORY,
					defaultValue: DEFAULT_DIRECTORY,
					validate: (value) =>
						isEmptyDir(resolveDirectory(cwd, value ?? ''))
							? undefined
							: 'That path already exists and is not an empty folder',
				}),
		);
		targetDir = resolveDirectory(cwd, directory);
		// A directory given as an argument (or the --yes default) isn't
		// validated by the prompt: fail now, not after every other question
		if (!isEmptyDir(targetDir)) {
			throw new Error(
				`${targetDir} already exists and is not an empty folder. Choose another one.`,
			);
		}
	}

	// --- Metadata ----------------------------------------------------------
	const defaultName = toPackageName(targetDir);
	const name = await ask(args.name, defaultName, interactive, () =>
		p.text({
			message: 'Project name (package.json)',
			placeholder: defaultName,
			defaultValue: defaultName,
			validate: (value) =>
				value ? validatePackageName(value) : undefined,
		}),
	);

	const defaultDescription = 'A Discord bot';
	const description = await ask(
		args.description,
		defaultDescription,
		interactive,
		() =>
			p.text({
				message: 'Description',
				placeholder: defaultDescription,
				defaultValue: defaultDescription,
			}),
	);

	const defaultAuthor = output('git', ['config', 'user.name']) ?? '';
	const author = await ask(args.author, defaultAuthor, interactive, () =>
		p.text({
			message: 'Author',
			placeholder: defaultAuthor || 'Your name',
			defaultValue: defaultAuthor,
		}),
	);

	// The folder may already be a repo with its own origin, the one GitHub
	// created: in place, or an empty repo that was just cloned
	let origin =
		inPlace || existsSync(join(targetDir, '.git'))
			? getOrigin(targetDir)
			: undefined;
	if (origin && isTemplateRemote(origin)) {
		p.log.warn(
			'The "origin" remote points to the template itself, so it won\'t be used as your project\'s repository.',
		);
		origin = undefined;
	} else if (origin && !toWebUrl(origin)) {
		// A local path: useless in package.json
		origin = undefined;
	}
	const remote = await ask(args.remote, origin ?? '', interactive, () =>
		p.text({
			message: 'Git repository URL (optional)',
			placeholder: 'https://github.com/user/my-bot',
			...(origin ? { initialValue: origin } : {}),
			validate: (value) =>
				!value?.trim() || toWebUrl(value) ? undefined : REMOTE_HINT,
		}),
	);

	// --- Features ---------------------------------------------------------
	const features = defaultFeatures();
	const unanswered: Feature[] = [];
	for (const feature of FEATURE_KEYS) {
		const given = args.features[feature];
		if (given === undefined) {
			unanswered.push(feature);
		} else if (given) {
			features.add(feature);
		} else {
			features.delete(feature);
		}
	}
	if (interactive && unanswered.length > 0) {
		const chosen = await ask<Feature[]>(undefined, [], true, () =>
			p.multiselect({
				message: 'Which tools do you want to include?',
				options: unanswered.map((feature) => ({
					value: feature,
					label: FEATURES[feature].label,
					hint: FEATURES[feature].hint,
				})),
				initialValues: unanswered.filter((f) => features.has(f)),
				required: false,
			}),
		);
		for (const feature of unanswered) {
			if (chosen.includes(feature)) {
				features.add(feature);
			} else {
				features.delete(feature);
			}
		}
	}

	// --- Tokens -------------------------------------------------------------
	const tokens: ScaffoldOptions['tokens'] = {};
	if (args.token !== undefined) {
		tokens.DISCORD_TOKEN = args.token;
	}
	if (args.tokenTesting !== undefined) {
		tokens.DISCORD_TOKEN_TESTING = args.tokenTesting;
	}
	const tokensGiven =
		args.token !== undefined || args.tokenTesting !== undefined;
	if (interactive && !tokensGiven) {
		const wantsTokens = await ask(undefined, false, true, () =>
			p.confirm({
				message:
					'Do you want to enter the bot tokens now? (they are only saved to .env)',
				initialValue: false,
			}),
		);
		if (wantsTokens) {
			const hint = ' (leave empty to fill it in later)';
			const production = await ask(undefined, '', true, () =>
				p.password({ message: `Production bot token${hint}` }),
			);
			const testing = await ask(undefined, '', true, () =>
				p.password({ message: `Testing bot token${hint}` }),
			);
			if (production) {
				tokens.DISCORD_TOKEN = production;
			}
			if (testing) {
				tokens.DISCORD_TOKEN_TESTING = testing;
			}
		}
	}

	// --- Git and install ---------------------------------------------------
	const git = inPlace
		? false
		: await ask(args.git, true, interactive, () =>
				p.confirm({
					message: 'Initialize a git repository?',
					initialValue: true,
				}),
			);
	const install = await ask(args.install, true, interactive, () =>
		p.confirm({
			message: 'Install the dependencies now?',
			initialValue: true,
		}),
	);

	if (inPlace && interactive) {
		const proceed = await ask(undefined, false, true, () =>
			p.confirm({
				message:
					"This deletes the template's own files (packages/, CHANGELOG.md, install.sh…) and rewrites README.md and package.json. Continue?",
				initialValue: true,
			}),
		);
		if (!proceed) {
			throw new CancelledError();
		}
	}

	const opts: ScaffoldOptions = {
		targetDir,
		inPlace,
		name,
		description,
		author,
		tokens,
		features,
		git,
		install,
	};
	if (remote.trim()) {
		opts.remote = normalizeRemote(remote);
	}
	return opts;
}
