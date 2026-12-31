#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import * as p from '@clack/prompts';
import { HELP, parseCliArgs, type CliArgs } from './args.js';
import { hasCommand, output } from './exec.js';
import { CancelledError, resolveOptions } from './prompts.js';
import {
	scaffold,
	type ScaffoldOptions,
	type ScaffoldResult,
} from './scaffold.js';

/**
 * Next steps shown at the end, depending on what was done. One command per
 * line and no `#` comments, so they can be pasted into any shell: Windows
 * PowerShell has no `&&`, and cmd and zsh don't take `#` as a comment.
 */
function nextSteps(
	opts: ScaffoldOptions,
	result: ScaffoldResult,
	cwd: string,
): string {
	const folder = relative(cwd, opts.targetDir);
	const commands: string[] = [];
	if (!hasCommand('pnpm')) {
		commands.push('npm install -g pnpm');
	}
	if (folder) {
		commands.push(`cd ${folder.includes(' ') ? `"${folder}"` : folder}`);
	}
	if (!result.installed) {
		commands.push('pnpm install');
		if (result.committed) {
			// The initial commit has no lockfile, and CI installs with --frozen-lockfile
			commands.push(
				'git add pnpm-lock.yaml',
				'git commit -m "chore: add lockfile"',
			);
		}
	}
	// `pnpm dev` runs the testing bot, so register the commands there
	commands.push('pnpm run build', 'pnpm run deploy:testing', 'pnpm dev');

	const tokensSaved =
		result.envWritten &&
		opts.tokens.DISCORD_TOKEN &&
		opts.tokens.DISCORD_TOKEN_TESTING;
	const lines = [
		tokensSaved
			? 'Now run:'
			: `Fill in the missing tokens in ${join(folder, '.env')}, then run:`,
		'',
		...commands.map((command) => `  ${command}`),
		'',
		'deploy:testing registers the slash commands for the testing bot.',
		'Run it again whenever you add or change one.',
	];
	if (opts.inPlace) {
		lines.push(
			'',
			'Nothing was committed: review the changes with git and commit them.',
		);
		if (result.originIsTemplate) {
			lines.push(
				'"origin" still points to the template. Before pushing, run:',
				'  git remote set-url origin <your repository>',
			);
		}
	}
	return lines.join('\n');
}

/**
 * Setup deletes and rewrites files, so it only runs if git can undo it: the
 * project must be in a repository, with everything committed. pnpm-lock.yaml
 * doesn't count: `pnpm install` may rewrite it and setup replaces it anyway.
 * @returns Why setup can't run, or `undefined` if it can
 */
function setupBlocker(cwd: string): string | undefined {
	// `git status` alone would find nothing to report in a folder that an outer
	// repository ignores
	const tracked = output(
		'git',
		['ls-files', '--error-unmatch', 'package.json'],
		cwd,
	);
	// Explicit, because `status.showUntrackedFiles` can hide new files
	const status = output(
		'git',
		['status', '--porcelain', '--untracked-files=normal'],
		cwd,
	);
	if (tracked === undefined || status === undefined) {
		return `Setup deletes and rewrites files, so it only runs if git can undo it, and git can't find this project in a repository.

If it isn't in one yet, run:
  git init
  git add -A
  git commit -m "Initial commit"

If it is, "git status" will tell you what's wrong.`;
	}

	const dirty = status
		.split('\n')
		.filter((line) => line.trim() && !line.endsWith('pnpm-lock.yaml'));
	if (dirty.length > 0) {
		return `This repository has uncommitted changes:\n${dirty.map((line) => `  ${line}`).join('\n')}\n\nCommit them (or run "git stash -u") before running setup, so you can undo it with git if you need to.`;
	}
	return undefined;
}

async function main(): Promise<number> {
	let args: CliArgs;
	try {
		args = parseCliArgs(process.argv.slice(2));
	} catch (error) {
		console.error((error as Error).message);
		console.error('Run with --help to see the available options.');
		return 1;
	}
	if (args.help) {
		console.log(HELP);
		return 0;
	}

	const cwd = process.cwd();
	if (args.here && !existsSync(join(cwd, 'packages', 'create-discord-bot'))) {
		console.error(
			'--here only works at the root of a repository created from discord-bot-template (and only once).',
		);
		return 1;
	}
	if (args.here) {
		const blocker = setupBlocker(cwd);
		if (blocker) {
			console.error(blocker);
			return 1;
		}
	}
	if (!args.yes && !process.stdin.isTTY) {
		console.error(
			'There is no interactive terminal. Use --yes (plus any options you want) to create the project without questions.',
		);
		return 1;
	}

	p.intro(args.here ? 'Set up discord-bot-template' : 'create-discord-bot');
	try {
		const opts = await resolveOptions(args, cwd);
		const result = scaffold(opts);
		p.note(nextSteps(opts, result, cwd), 'Next steps');
		p.outro('All done! Happy coding 🚀');
		return 0;
	} catch (error) {
		if (error instanceof CancelledError) {
			p.cancel('Operation cancelled');
			return 1;
		}
		p.log.error((error as Error).message);
		p.outro('The setup could not be completed');
		return 1;
	}
}

// Ctrl+D closes the input without answering the prompt, which then never
// finishes: Node would exit with a warning and leave the cursor hidden
let finished = false;
process.once('beforeExit', () => {
	if (!finished) {
		process.stdout.write('\x1b[?25h');
		p.cancel('Operation cancelled');
		process.exit(1);
	}
});

process.exitCode = await main();
finished = true;
