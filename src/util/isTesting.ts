/**
 * Whether the bot is running in testing mode.
 *
 * Testing mode is on when the `TESTING` environment variable is `1`
 * (nodemon sets it in `nodemon.json`) or when the process was started with
 * the `--testing` argument (e.g. `tsx watch src/index.ts --testing`), which
 * works on every OS without inline environment variables.
 * @returns `true` if the testing token should be used
 */
export function isTesting(): boolean {
	return process.env.TESTING === '1' || process.argv.includes('--testing');
}
