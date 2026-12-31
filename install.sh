#!/bin/sh
# Creates a Discord bot from discord-bot-template.
#
#   curl -fsSL https://raw.githubusercontent.com/PipsaDevs/discord-bot-template/main/install.sh | sh -s -- my-bot
#
# Every argument is passed on to @pipsadevs/create-discord-bot (try --help).
# It only needs Node.js: without pnpm, it uses npx.
#
# CREATE_DISCORD_BOT_PKG sets another version of the package, or a local .tgz.
#
# Everything runs from main(), called on the last line. With `curl | sh` the
# shell reads the script from stdin as it goes, so this makes it read the whole
# script before running any of it (and a partial download runs nothing).
set -eu

PKG="${CREATE_DISCORD_BOT_PKG:-@pipsadevs/create-discord-bot@latest}"

fail() {
	for line in "$@"; do
		echo "$line" >&2
	done
	exit 1
}

check_node() {
	command -v node >/dev/null 2>&1 ||
		fail "Error: Node.js was not found." \
			"Install the LTS version from https://nodejs.org and try again."

	# The oldest version the CLI is tested with
	node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 4) ? 0 : 1)' ||
		fail "Error: Node.js 22.4 or later is required (you have $(node --version))." \
			"Update to the LTS version from https://nodejs.org"
}

run_cli() {
	if command -v pnpm >/dev/null 2>&1; then
		exec pnpm dlx "$PKG" "$@"
	elif command -v npx >/dev/null 2>&1; then
		# --package + bin name: npx would try to execute a bare path spec (.tgz)
		exec npx -y --package="$PKG" create-discord-bot "$@"
	fi
	fail "Error: neither pnpm nor npx was found. Reinstall Node.js from https://nodejs.org"
}

main() {
	check_node
	# With `curl | sh`, stdin is the script itself: give the CLI the terminal
	# instead so its prompts work. Only the CLI's process gets it, never the
	# shell (which would then read the rest of the script from the keyboard).
	# Without a terminal (CI), the CLI asks for --yes.
	if [ ! -t 0 ] && (: </dev/tty) 2>/dev/null; then
		run_cli "$@" </dev/tty
	else
		run_cli "$@"
	fi
}

main "$@"
