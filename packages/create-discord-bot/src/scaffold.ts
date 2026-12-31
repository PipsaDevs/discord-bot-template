import {
	cpSync,
	existsSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmdirSync,
	rmSync,
	statSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as p from '@clack/prompts';
import {
	GITIGNORE_ALIAS,
	INITIAL_VERSION,
	REPO_ONLY_PATHS,
	SETUP_SCRIPT,
} from './constants.js';
import { cleanEnv, hasCommand, output, run } from './exec.js';
import { FEATURE_KEYS, FEATURES, type Feature } from './features.js';
import {
	isTemplateRemote,
	readPackageJson,
	repoInfoFromRemote,
	toWebUrl,
	writePackageJson,
	type PackageJson,
} from './pkg.js';

/** Bundled template, filled in by `pnpm run copy-template` at prepack. */
export const TEMPLATE_DIR = fileURLToPath(
	new URL('../template', import.meta.url),
);
/** README written into generated projects. */
const README_TEMPLATE = fileURLToPath(
	new URL('../files/README.md', import.meta.url),
);

/**
 * `dev` script used when nodemon is left out. tsx only watches the files the
 * bot has loaded, so without `--include` it would miss new commands. The
 * quotes are double because cmd.exe doesn't understand single ones.
 */
export const TSX_DEV_SCRIPT =
	'tsx watch --include "src/**/*.ts" src/index.ts --testing';

/** Everything the engine needs; produced by `prompts.ts`. */
export interface ScaffoldOptions {
	/** Absolute path of the project. */
	targetDir: string;
	/** Configure `targetDir` itself (a repo made with "Use this template"). */
	inPlace: boolean;
	name: string;
	description: string;
	author: string;
	remote?: string;
	tokens: Partial<Record<'DISCORD_TOKEN' | 'DISCORD_TOKEN_TESTING', string>>;
	features: Set<Feature>;
	git: boolean;
	install: boolean;
}

/** What happened, so the summary can tell the user what's left to do. */
export interface ScaffoldResult {
	installed: boolean;
	committed: boolean;
	envWritten: boolean;
	/** In place: `origin` is still the template, so `git push` would go there. */
	originIsTemplate: boolean;
}

/**
 * Whether a project can be created at a path: it's missing, or it's a folder
 * with nothing in it but `.git` (an empty repo that was just cloned). A file
 * counts as taken.
 */
export function isEmptyDir(dir: string): boolean {
	if (!existsSync(dir)) {
		return true;
	}
	return (
		statSync(dir).isDirectory() &&
		readdirSync(dir).every((entry) => entry === '.git')
	);
}

/** Reads a text file with LF line endings: git checks out CRLF on Windows. */
function readText(file: string): string {
	return readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
}

/**
 * Creates or configures a project.
 * @param opts Resolved options
 */
export function scaffold(opts: ScaffoldOptions): ScaffoldResult {
	const dir = resolve(opts.targetDir);

	// In place, this file lives inside packages/, which gets deleted below.
	const readmeTemplate = readText(README_TEMPLATE);

	if (opts.inPlace) {
		p.log.step('Configuring the current repository');
	} else {
		copyTemplate(dir);
		p.log.step(`Template copied to ${dir}`);
	}

	// Before deleting packages/: if anything here fails in place, the CLI is
	// still there and `pnpm run setup` can be run again after undoing with git.
	const pkg = readPackageJson(dir);
	updateMetadata(pkg, opts);
	stripFeatures(dir, pkg, opts.features);
	writePackageJson(dir, pkg);
	p.log.step('package.json updated');

	removePaths(dir, REPO_ONLY_PATHS);
	editWorkspaceYaml(dir, (lines) => removeYamlKey(lines, 'packages'));
	// Title of the generated docs site (the file is gone without `docs`)
	editLines(join(dir, 'typedoc.json'), (lines) =>
		lines.map((line) =>
			line.replace(
				/("siteName": )".*"/,
				(_match, key: string) => key + JSON.stringify(opts.name),
			),
		),
	);

	writeFileSync(
		join(dir, 'README.md'),
		renderReadme(readmeTemplate, pkg, opts),
	);

	const envWritten = writeEnv(dir, opts.tokens);

	const installed = opts.install ? installDependencies(dir, pkg) : false;
	const committed = opts.git && !opts.inPlace ? initGit(dir, opts) : false;

	let originIsTemplate = false;
	// Only in the project's own repository, never in one that contains it
	if (opts.inPlace && existsSync(join(dir, '.git'))) {
		if (opts.remote) {
			setOrigin(dir, opts.remote);
		}
		originIsTemplate = isTemplateRemote(getOrigin(dir) ?? '');
	}

	return { installed, committed, envWritten, originIsTemplate };
}

function copyTemplate(dir: string): void {
	if (!existsSync(join(TEMPLATE_DIR, 'package.json'))) {
		throw new Error(
			`Template not found in ${TEMPLATE_DIR}. If you are developing the CLI, run "pnpm run copy-template" first.`,
		);
	}
	if (!isEmptyDir(dir)) {
		throw new Error(`${dir} already exists and is not an empty folder`);
	}
	cpSync(TEMPLATE_DIR, dir, { recursive: true });
	const alias = join(dir, GITIGNORE_ALIAS);
	if (existsSync(alias)) {
		renameSync(alias, join(dir, '.gitignore'));
	}
}

/** Deletes files or folders, along with any parent folder left empty. */
function removePaths(dir: string, paths: readonly string[]): void {
	for (const path of paths) {
		const target = join(dir, path);
		rmSync(target, { recursive: true, force: true });
		let parent = dirname(target);
		while (
			parent !== dir &&
			existsSync(parent) &&
			readdirSync(parent).length === 0
		) {
			rmdirSync(parent);
			parent = dirname(parent);
		}
	}
}

function updateMetadata(pkg: PackageJson, opts: ScaffoldOptions): void {
	pkg.name = opts.name;
	pkg.version = INITIAL_VERSION;
	pkg.description = opts.description;
	pkg.author = opts.author;

	// Assigning existing keys keeps their position in package.json
	const repo = opts.remote ? repoInfoFromRemote(opts.remote) : undefined;
	for (const key of ['repository', 'bugs', 'homepage'] as const) {
		if (repo?.[key] === undefined) {
			delete pkg[key];
		} else {
			Object.assign(pkg, { [key]: repo[key] });
		}
	}

	if (pkg.scripts) {
		delete pkg.scripts[SETUP_SCRIPT];
	}
}

function stripFeatures(
	dir: string,
	pkg: PackageJson,
	features: Set<Feature>,
): void {
	for (const feature of FEATURE_KEYS) {
		if (features.has(feature)) {
			continue;
		}
		const def = FEATURES[feature];
		removePaths(dir, def.files);
		for (const script of def.scripts) {
			delete pkg.scripts?.[script];
		}
		for (const dep of def.devDependencies) {
			delete pkg.devDependencies?.[dep];
		}
	}

	// Edits that aren't just "remove a file/script/dep"
	if (!features.has('lint') && features.has('ci')) {
		editLines(join(dir, '.github', 'workflows', 'ci.yml'), (lines) =>
			removeYamlListItem(lines, 'Check formatting and linting'),
		);
	}

	if (!features.has('docs')) {
		editWorkspaceYaml(dir, (lines) =>
			lines.filter((line) => !line.includes('typedoc>')),
		);
		editLines(join(dir, '.gitignore'), (lines) =>
			lines.filter((line) => line.trim() !== 'docs'),
		);
	}

	if (pkg.scripts) {
		if (features.has('nodemon')) {
			// tsx is only used by the nodemon-less `dev` script
			delete pkg.devDependencies?.['tsx'];
		} else {
			pkg.scripts['dev'] = TSX_DEV_SCRIPT;
		}
	}
}

function editLines(file: string, edit: (lines: string[]) => string[]): void {
	if (!existsSync(file)) {
		return;
	}
	writeFileSync(file, edit(readText(file).split('\n')).join('\n'));
}

function editWorkspaceYaml(
	dir: string,
	edit: (lines: string[]) => string[],
): void {
	editLines(join(dir, 'pnpm-workspace.yaml'), edit);
}

/** Removes a top-level YAML key and its indented block. */
export function removeYamlKey(lines: string[], key: string): string[] {
	const start = lines.findIndex((line) => line.startsWith(`${key}:`));
	if (start === -1) {
		return lines;
	}
	let end = start + 1;
	while (end < lines.length && /^\s+\S/.test(lines[end] ?? '')) {
		end++;
	}
	return [...lines.slice(0, start), ...lines.slice(end)];
}

/**
 * Removes a YAML list item (e.g. a workflow step) whose `name:` matches,
 * along with every line belonging to it.
 */
export function removeYamlListItem(lines: string[], name: string): string[] {
	const start = lines.findIndex((line) =>
		new RegExp(`^\\s*- name:\\s*${name}\\s*$`).test(line),
	);
	if (start === -1) {
		return lines;
	}
	const indent = (lines[start] ?? '').search(/\S/);
	let end = start + 1;
	while (end < lines.length) {
		const line = lines[end] ?? '';
		if (line.trim() !== '' && line.search(/\S/) <= indent) {
			break;
		}
		end++;
	}
	// Keep the item's trailing blank line only if there isn't one before it,
	// so the surrounding items keep a single separator
	const blankBefore = start > 0 && (lines[start - 1] ?? '').trim() === '';
	while (
		!blankBefore &&
		end > start + 1 &&
		(lines[end - 1] ?? '').trim() === ''
	) {
		end--;
	}
	return [...lines.slice(0, start), ...lines.slice(end)];
}

const SCRIPT_DESCRIPTIONS: Record<string, string> = {
	dev: 'Development mode: restarts the bot on every change, with the testing token',
	build: 'Deletes `dist/` and compiles the TypeScript code',
	clean: 'Deletes `dist/`',
	start: 'Starts the compiled bot',
	prod: 'Starts the compiled bot with pm2 (install it with `pnpm add -g pm2`)',
	deploy: 'Registers the slash commands for the production bot (run `build` first)',
	'deploy:testing':
		'Registers the slash commands for the testing bot (run `build` first)',
	typecheck: 'Checks the types without compiling',
	lint: 'Checks the code with ESLint',
	'lint:fix': 'Fixes what ESLint can fix on its own',
	format: 'Formats the code with Prettier',
	'format:check': 'Checks the formatting without changing any file',
	check: 'Checks formatting and linting (same as CI)',
	fix: 'Formats the code and fixes lint errors',
	'docs:dev':
		'Generates the documentation with TypeDoc and serves it locally',
};

/**
 * Renders a Markdown table with padded columns, the way Prettier formats it,
 * so `pnpm check` passes on a freshly generated project.
 */
export function markdownTable(header: string[], rows: string[][]): string {
	const widths = header.map((cell, i) =>
		Math.max(3, cell.length, ...rows.map((row) => (row[i] ?? '').length)),
	);
	const line = (cells: string[]) =>
		`| ${widths.map((w, i) => (cells[i] ?? '').padEnd(w)).join(' | ')} |`;
	return [
		line(header),
		`| ${widths.map((w) => '-'.repeat(w)).join(' | ')} |`,
		...rows.map(line),
	].join('\n');
}

/**
 * Fills in `files/README.md`. Supports `{{key}}` placeholders and
 * `{{#feature}}…{{/feature}}` blocks that are kept only if the feature is on.
 */
export function renderReadme(
	template: string,
	pkg: PackageJson,
	opts: Pick<ScaffoldOptions, 'name' | 'description' | 'features'>,
): string {
	const scripts = markdownTable(
		['Script', 'Description'],
		Object.keys(pkg.scripts ?? {}).map((script) => [
			`\`pnpm run ${script}\``,
			SCRIPT_DESCRIPTIONS[script] ?? '',
		]),
	);

	let readme = template.replace(
		/\{\{#(\w+)\}\}\n?([\s\S]*?)\{\{\/\1\}\}\n?/g,
		(_match, feature: string, body: string) =>
			opts.features.has(feature as Feature) ? body : '',
	);
	const values: Record<string, string> = {
		name: opts.name,
		description: opts.description,
		scripts,
	};
	readme = readme.replace(
		/\{\{(\w+)\}\}/g,
		(match, key: string) => values[key] ?? match,
	);
	// An empty description would leave extra blank lines, which Prettier rejects
	return readme.replace(/\n{3,}/g, '\n\n');
}

/**
 * Writes `.env` from the keys in `.env.example`. The example's placeholder
 * values become comments, and keys without a token are left empty, so the
 * bot fails with a clear "not found in .env" instead of trying a fake token.
 * @returns `true` if `.env` was written
 */
function writeEnv(dir: string, tokens: ScaffoldOptions['tokens']): boolean {
	const example = join(dir, '.env.example');
	const env = join(dir, '.env');
	if (!existsSync(example)) {
		return false;
	}
	if (existsSync(env)) {
		if (Object.values(tokens).some(Boolean)) {
			p.log.warn(
				'.env already exists, so it was not changed. Add the tokens to it yourself.',
			);
		}
		return false;
	}
	const lines = readText(example)
		.split('\n')
		.flatMap((line) => {
			const match = /^([A-Za-z0-9_]+)=(.*)$/.exec(line);
			if (!match) {
				return [line];
			}
			const [, key = '', placeholder = ''] = match;
			const value = tokens[key as keyof typeof tokens] ?? '';
			return placeholder.trim()
				? [`# ${placeholder.trim()}`, `${key}=${value}`]
				: [`${key}=${value}`];
		});
	writeFileSync(env, lines.join('\n'));
	p.log.step('.env created');
	return true;
}

/**
 * Runs `pnpm install`. Without pnpm on PATH, falls back to the pnpm version
 * from `packageManager` through npx, run from the temp dir: npm refuses to
 * start inside the project because its `devEngines` asks for pnpm.
 */
function installDependencies(dir: string, pkg: PackageJson): boolean {
	p.log.step('Installing dependencies…');
	let ok: boolean;
	if (hasCommand('pnpm')) {
		ok = run('pnpm', ['install'], dir, cleanEnv());
	} else if (hasCommand('npx')) {
		const pnpm = pkg.packageManager?.startsWith('pnpm@')
			? pkg.packageManager.split('+')[0]!
			: 'pnpm@latest';
		p.log.info(`pnpm is not installed; using ${pnpm} through npx`);
		ok = run(
			'npx',
			['-y', `--package=${pnpm}`, 'pnpm', 'install', '--dir', dir],
			tmpdir(),
			cleanEnv(),
		);
	} else {
		p.log.warn(
			'Neither pnpm nor npx was found; install pnpm and run "pnpm install".',
		);
		return false;
	}
	if (!ok) {
		p.log.warn(
			'The installation failed; you can try it again with "pnpm install".',
		);
	}
	return ok;
}

/** URL of the `origin` remote, or `undefined` if there isn't one. */
export function getOrigin(dir: string): string | undefined {
	return output('git', ['remote', 'get-url', 'origin'], dir);
}

/**
 * Makes `origin` point to the project's repository. An `origin` that already
 * does, maybe over another protocol (SSH or https), is left as it is.
 */
function setOrigin(dir: string, remote: string): void {
	const current = getOrigin(dir);
	const from = current && toWebUrl(current);
	const to = toWebUrl(remote);
	if (current !== undefined && from === to) {
		return;
	}
	const action = current === undefined ? 'add' : 'set-url';
	if (
		output('git', ['remote', action, 'origin', remote], dir) === undefined
	) {
		p.log.warn(`The "origin" remote could not be set to ${to}.`);
	} else if (current !== undefined) {
		// Web addresses: the URLs themselves may contain credentials
		p.log.step(`"origin" changed from ${from ?? current} to ${to}`);
	}
}

function initGit(dir: string, opts: ScaffoldOptions): boolean {
	if (!hasCommand('git')) {
		p.log.warn('git is not installed, so no repository was created.');
		return false;
	}
	const initialized =
		output('git', ['init', '-b', 'main'], dir) ??
		output('git', ['init'], dir); // git < 2.28 has no -b
	if (initialized === undefined) {
		// Going on could change a repository that contains this folder
		p.log.warn('"git init" failed, so no repository was created.');
		return false;
	}
	if (opts.remote) {
		setOrigin(dir, opts.remote);
	}
	output('git', ['add', '-A'], dir);
	// run (not output): with the terminal attached, GPG can ask for the
	// passphrase of users who sign their commits
	const message = 'chore: init from @pipsadevs/create-discord-bot';
	const committed = run('git', ['commit', '-q', '-m', message], dir);
	if (committed) {
		p.log.step('Git repository created with an initial commit');
	} else {
		p.log.warn(
			`Git repository created, but the initial commit failed (user.name/user.email not set, or GPG signing failed?). You can create it yourself with: git commit -m "${message}"`,
		);
	}
	return committed;
}
