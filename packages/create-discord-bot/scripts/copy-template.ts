/**
 * Copies the template (the repository root) into `template/` so it ships in
 * the npm package. Runs at prepack.
 *
 * Only files tracked by git are copied, so node_modules, dist, .env and any
 * stray local file (`.env.production`, `token.txt`…) never end up in the
 * published package.
 *
 * Set CREATE_DISCORD_BOT_INCLUDE_UNTRACKED=1 to also copy new files that are
 * not committed yet (and not ignored), e.g. to test uncommitted work with the
 * smoke test. They are listed so they can be checked. Never publish that way.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GITIGNORE_ALIAS, REPO_ONLY_PATHS } from '../src/constants.js';

const packageDir = fileURLToPath(new URL('..', import.meta.url));
const templateDir = join(packageDir, 'template');
const repoRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], {
	cwd: packageDir,
	encoding: 'utf8',
}).trim();

const includeUntracked =
	process.env.CREATE_DISCORD_BOT_INCLUDE_UNTRACKED === '1';

/** `git ls-files` with the given flags, as paths relative to the repo root. */
function gitFiles(...flags: string[]): string[] {
	return execFileSync('git', ['ls-files', ...flags, '-z'], {
		cwd: repoRoot,
		encoding: 'utf8',
	})
		.split('\0')
		.filter(Boolean);
}

const isTemplateFile = (file: string) =>
	!REPO_ONLY_PATHS.some(
		(path) => file === path || file.startsWith(`${path}/`),
	);

const untracked = includeUntracked
	? gitFiles('--others', '--exclude-standard').filter(isTemplateFile)
	: [];
if (untracked.length > 0) {
	console.warn(
		`Including ${untracked.length} uncommitted new files (CREATE_DISCORD_BOT_INCLUDE_UNTRACKED=1):\n${untracked.map((f) => `  ${f}`).join('\n')}`,
	);
}

const files = [...gitFiles('--cached'), ...untracked]
	.filter(isTemplateFile)
	// Tracked files deleted in the working tree are still listed by git
	.filter((file) => existsSync(join(repoRoot, file)));

rmSync(templateDir, { recursive: true, force: true });
for (const file of files) {
	const target = join(
		templateDir,
		file === '.gitignore' ? GITIGNORE_ALIAS : file,
	);
	mkdirSync(dirname(target), { recursive: true });
	cpSync(join(repoRoot, file), target);
}

console.log(`Template copied: ${files.length} files in ${templateDir}`);
