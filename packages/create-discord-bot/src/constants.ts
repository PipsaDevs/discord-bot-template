/**
 * Paths (relative to the template root) that only make sense in the
 * discord-bot-template repository itself. They are never copied into the
 * npm package's `template/` folder, and `pnpm run setup` deletes them when it
 * runs inside a repository created with GitHub's "Use this template".
 */
export const REPO_ONLY_PATHS = [
	'packages',
	'install.sh',
	'CHANGELOG.md',
	'LICENSE',
	'README.md',
	'pnpm-lock.yaml',
	'.github/workflows/scaffold.yml',
	'.github/workflows/publish.yml',
] as const;

/**
 * npm strips `.gitignore` files from published packages, so the template
 * stores it under this name and the CLI renames it back.
 */
export const GITIGNORE_ALIAS = '_gitignore';

/** Default answers used with `--yes` or when a prompt is left empty. */
export const DEFAULT_DIRECTORY = 'my-bot';

/** Version every generated project starts at. */
export const INITIAL_VERSION = '1.0.0';

/** Name of the root script that runs the CLI in place. */
export const SETUP_SCRIPT = 'setup';

/**
 * Web address of the template repository itself. In place, an `origin`
 * pointing here (a plain `git clone` of the template) is not the user's repo.
 */
export const TEMPLATE_REPO_URL =
	'https://github.com/PipsaDevs/discord-bot-template';
