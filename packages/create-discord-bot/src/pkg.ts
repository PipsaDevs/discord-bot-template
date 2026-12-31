import { readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { DEFAULT_DIRECTORY, TEMPLATE_REPO_URL } from './constants.js';

/** The subset of package.json the CLI reads or rewrites. */
export interface PackageJson {
	name?: string;
	version?: string;
	description?: string;
	author?: string;
	repository?: { type: string; url: string; directory?: string };
	bugs?: { url: string };
	homepage?: string;
	scripts?: Record<string, string>;
	dependencies?: Record<string, string>;
	devDependencies?: Record<string, string>;
	packageManager?: string;
	[key: string]: unknown;
}

/** Reads `<dir>/package.json`. */
export function readPackageJson(dir: string): PackageJson {
	return JSON.parse(
		readFileSync(join(dir, 'package.json'), 'utf8'),
	) as PackageJson;
}

/** Writes `<dir>/package.json` with tabs, matching the template's style. */
export function writePackageJson(dir: string, pkg: PackageJson): void {
	writeFileSync(
		join(dir, 'package.json'),
		`${JSON.stringify(pkg, null, '\t')}\n`,
	);
}

const NPM_NAME = /^(?:@[a-z0-9-*~][a-z0-9-*._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/;
const NPM_NAME_MAX_LENGTH = 214;

/**
 * Validates an npm package name.
 * @returns An error message, or `undefined` if it's valid
 */
export function validatePackageName(name: string): string | undefined {
	if (name.length === 0) {
		return 'The name cannot be empty';
	}
	if (name.length > NPM_NAME_MAX_LENGTH) {
		return `The name cannot be longer than ${NPM_NAME_MAX_LENGTH} characters`;
	}
	if (!NPM_NAME.test(name)) {
		return 'Use only lowercase letters, numbers, hyphens, dots or underscores (e.g. my-bot)';
	}
	return undefined;
}

/**
 * Turns an arbitrary folder name into a valid npm package name.
 * @param dir A directory path; only its last segment is used
 */
export function toPackageName(dir: string): string {
	const name = basename(dir)
		.toLowerCase()
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[^a-z0-9-._~]+/g, '-')
		.slice(0, NPM_NAME_MAX_LENGTH)
		.replace(/^[-._]+|[-._]+$/g, '');
	return name.length > 0 ? name : DEFAULT_DIRECTORY;
}

/** Repository metadata for package.json, derived from a git remote URL. */
export interface RepoInfo {
	repository: { type: string; url: string };
	bugs?: { url: string };
	homepage?: string;
}

/** A URL typed without its scheme: `github.com/user/repo`. */
const BARE_URL = /^[\w-]+(?:\.[\w-]+)+\/./;
/** scp-like syntax, `[user@]host:path`. One letter before `:` is a Windows drive. */
const SCP_LIKE = /^(?:[^@/\s]+@)?([^/:\s]{2,}):(?!\/\/)(.+)$/;

/**
 * Cleans up a repository URL typed by the user so git accepts it as a remote:
 * adds a missing `https://` (git would take `github.com/user/repo` for a local
 * path) and drops npm's `git+` prefix.
 */
export function normalizeRemote(remote: string): string {
	const url = remote.trim().replace(/^git\+/, '');
	return BARE_URL.test(url) ? `https://${url}` : url;
}

/**
 * Turns a git remote URL into the repository's web address.
 *
 * - SSH URLs (`ssh://git@host:22/user/repo.git`) and scp-like ones
 *   (`git@github.com:user/repo.git`) become https, without user or port.
 * - Credentials in https URLs (`https://user:token@…`) are dropped, so a
 *   token stored in a remote never ends up in package.json.
 * - A trailing `.git` or `/` is removed.
 * @returns The address, or `undefined` if `remote` isn't a repository URL
 * (e.g. a local path or a lone word)
 */
export function toWebUrl(remote: string): string | undefined {
	const url = normalizeRemote(remote);
	const scp = SCP_LIKE.exec(url);
	const full = scp ? `ssh://${scp[1]}/${scp[2]}` : url;
	if (!URL.canParse(full)) {
		return undefined;
	}
	const { protocol, host, hostname, pathname } = new URL(full);
	// Slashes first: `…/bot.git/` must lose both
	const path = pathname.replace(/\/+$/, '').replace(/\.git$/, '');
	if (!hostname || !path) {
		return undefined;
	}
	// `host` keeps an https port, `hostname` drops the SSH one; neither has credentials
	return protocol === 'http:' || protocol === 'https:'
		? `${protocol}//${host}${path}`
		: `https://${hostname}${path}`;
}

/** Whether a git remote URL is the template's own repository. */
export function isTemplateRemote(remote: string): boolean {
	return toWebUrl(remote)?.toLowerCase() === TEMPLATE_REPO_URL.toLowerCase();
}

/**
 * Derives `repository`, `bugs` and `homepage` from a git remote URL
 * (see {@link toWebUrl}). `bugs` and `homepage` are only set for GitHub,
 * GitLab and Codeberg URLs, whose layout we know.
 */
export function repoInfoFromRemote(remote: string): RepoInfo | undefined {
	const web = toWebUrl(remote);
	if (web === undefined) {
		return undefined;
	}
	const info: RepoInfo = {
		repository: { type: 'git', url: `git+${web}.git` },
	};
	if (/^https:\/\/(github\.com|gitlab\.com|codeberg\.org)\//.test(web)) {
		info.bugs = { url: `${web}/issues` };
		info.homepage = `${web}#readme`;
	}
	return info;
}
