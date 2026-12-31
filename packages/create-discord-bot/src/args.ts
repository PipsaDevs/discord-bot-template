import { parseArgs } from 'node:util';
import { FEATURE_KEYS, type Feature } from './features.js';

/** Everything that can be given on the command line. Unset = ask. */
export interface CliArgs {
	directory?: string;
	name?: string;
	description?: string;
	author?: string;
	remote?: string;
	token?: string;
	tokenTesting?: string;
	/** Per-feature on/off; missing features are asked about. */
	features: Partial<Record<Feature, boolean>>;
	git?: boolean;
	install?: boolean;
	yes: boolean;
	here: boolean;
	help: boolean;
}

export const HELP = `
Usage: create-discord-bot [directory] [options]

Creates a Discord bot from discord-bot-template.
Anything you don't set with an option is asked interactively.

Options:
  --name <name>            Package name (package.json)
  --description <text>     Project description
  --author <author>        Project author
  --remote <url>           Git repository URL (set as the "origin" remote)
  --token <token>          Production bot token (DISCORD_TOKEN)
  --token-testing <token>  Testing bot token (DISCORD_TOKEN_TESTING)

  --lint / --no-lint       ESLint + Prettier
  --docs / --no-docs       TypeDoc
  --ci / --no-ci           GitHub Actions workflow (on by default)
  --nodemon / --no-nodemon nodemon for development (otherwise tsx watch)
  --pm2 / --no-pm2         \`prod\` script using pm2

  --git / --no-git         Initialize a git repository (on by default)
  --install / --no-install Install dependencies with pnpm (on by default)
  -y, --yes                Don't ask anything: use the defaults
  --here                   Configure the current repository (pnpm run setup)
  -h, --help               Show this help
`;

/**
 * Parses `argv` into {@link CliArgs}. Throws on unknown options.
 * @param argv Arguments without the node binary and script path
 */
export function parseCliArgs(argv: string[]): CliArgs {
	const { values, positionals } = parseArgs({
		// npm removes the `--` in `npm create … -- --yes`, but pnpm passes it on,
		// which would turn every option after it into a directory name
		args: argv.filter((arg) => arg !== '--'),
		allowPositionals: true,
		allowNegative: true,
		strict: true,
		options: {
			name: { type: 'string' },
			description: { type: 'string' },
			author: { type: 'string' },
			remote: { type: 'string' },
			token: { type: 'string' },
			'token-testing': { type: 'string' },
			lint: { type: 'boolean' },
			docs: { type: 'boolean' },
			ci: { type: 'boolean' },
			nodemon: { type: 'boolean' },
			pm2: { type: 'boolean' },
			git: { type: 'boolean' },
			install: { type: 'boolean' },
			yes: { type: 'boolean', short: 'y', default: false },
			here: { type: 'boolean', default: false },
			help: { type: 'boolean', short: 'h', default: false },
		},
	});

	if (positionals.length > 1) {
		throw new Error(
			`Only one directory is allowed, but got ${positionals.length}: ${positionals.join(' ')}`,
		);
	}
	if (values.here && positionals.length > 0) {
		throw new Error(
			`--here configures the current folder, so it doesn't take a directory (got "${positionals[0]}"). Use --name to choose the project's name.`,
		);
	}

	const features: Partial<Record<Feature, boolean>> = {};
	for (const feature of FEATURE_KEYS) {
		const value = values[feature];
		if (value !== undefined) {
			features[feature] = value;
		}
	}

	// exactOptionalPropertyTypes: only set keys that have a value
	const args: CliArgs = {
		features,
		yes: values.yes,
		here: values.here,
		help: values.help,
	};
	if (positionals[0] !== undefined) {
		args.directory = positionals[0];
	}
	if (values.name !== undefined) {
		args.name = values.name;
	}
	if (values.description !== undefined) {
		args.description = values.description;
	}
	if (values.author !== undefined) {
		args.author = values.author;
	}
	if (values.remote !== undefined) {
		args.remote = values.remote;
	}
	if (values.token !== undefined) {
		args.token = values.token;
	}
	if (values['token-testing'] !== undefined) {
		args.tokenTesting = values['token-testing'];
	}
	if (values.git !== undefined) {
		args.git = values.git;
	}
	if (values.install !== undefined) {
		args.install = values.install;
	}
	return args;
}
