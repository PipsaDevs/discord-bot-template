import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const isWindows = process.platform === 'win32';

/**
 * Package-manager binaries are `.cmd` shims on Windows, which Node can only
 * spawn through a shell (cmd.exe).
 */
function needsShell(command: string): boolean {
	return isWindows && ['pnpm', 'npx', 'npm'].includes(command);
}

/**
 * Quotes an argument for cmd.exe when it contains spaces or characters cmd
 * would interpret (`C:\Users\Juan Pérez\mi bot`, `a&b`). Paths can't contain
 * `"` on Windows; `%VAR%` is still expanded inside quotes, which cmd can't avoid.
 */
export function quoteForCmd(arg: string): string {
	return /[\s"&|<>^()%!,;=]/.test(arg) ? `"${arg.replace(/"/g, '""')}"` : arg;
}

/**
 * Spawns synchronously. Commands that need a shell get one quoted command
 * string: Node doesn't escape `args` with `shell: true` (and warns, DEP0190).
 */
function spawn(
	command: string,
	args: string[],
	options: Parameters<typeof spawnSync>[2],
) {
	return needsShell(command)
		? spawnSync([command, ...args.map(quoteForCmd)].join(' '), {
				...options,
				shell: true,
			})
		: spawnSync(command, args, options);
}

/** `npm_config_*` settings the user may rely on to reach their registry. */
const NETWORK_CONFIG =
	/^npm_config_(?:registry|proxy|https_proxy|noproxy|ca|cafile|cert|key|strict_ssl|userconfig|globalconfig|@.+|\/\/.+)$/i;

/**
 * The environment without the `npm_config_*` variables set by whatever
 * launched the CLI (`npx --package=…`, `pnpm dlx`). Inherited, they leak
 * into nested npx/pnpm runs: e.g. `npm_config_package` makes an inner
 * `npx pnpm@x` run the CLI's package instead of pnpm. Registry and proxy
 * settings are kept: without them the install may not reach the registry.
 */
export function cleanEnv(): NodeJS.ProcessEnv {
	return Object.fromEntries(
		Object.entries(process.env).filter(
			([key]) =>
				!key.toLowerCase().startsWith('npm_config_') ||
				NETWORK_CONFIG.test(key),
		),
	);
}

/**
 * Runs a command, streaming its output to the terminal.
 * @returns `true` if it exited with code 0
 */
export function run(
	command: string,
	args: string[],
	cwd: string,
	env: NodeJS.ProcessEnv = process.env,
): boolean {
	const result = spawn(command, args, { cwd, env, stdio: 'inherit' });
	return result.status === 0;
}

/**
 * Runs a command quietly and returns its stdout, without trailing whitespace.
 * @returns The output, or `undefined` if the command failed or doesn't exist
 */
export function output(
	command: string,
	args: string[],
	cwd: string = tmpdir(),
): string | undefined {
	const result = spawn(command, args, {
		cwd,
		encoding: 'utf8',
		stdio: ['ignore', 'pipe', 'ignore'],
	});
	return result.status === 0 ? String(result.stdout).trimEnd() : undefined;
}

/**
 * Whether a command is available on PATH. Runs from the temp dir so a
 * project's `devEngines` can't make npm refuse to start.
 */
export function hasCommand(command: string): boolean {
	return output(command, ['--version']) !== undefined;
}
