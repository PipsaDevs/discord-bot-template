#!/usr/bin/env bash
# Smoke test for @pipsadevs/create-discord-bot.
#
# Packs the CLI, installs the tarball the way a user gets it, generates several
# project variants and checks that each one installs, typechecks, builds and
# passes its own `pnpm check`. Also runs install.sh, and `pnpm run setup` in
# place on a copy of the repository, like a repo created with GitHub's
# "Use this template".
#
# The checks run in parallel, each with its own log, shown only if it fails.
#
# Usage: bash packages/create-discord-bot/scripts/smoke.sh [package.tgz]
#
# With a .tgz, tests that one instead of packing the working tree: publish.yml
# passes the exact file it's about to publish.
set -euo pipefail

REPO=$(git rev-parse --show-toplevel)
WORK=$(mktemp -d)
trap 'kill $(jobs -p) 2>/dev/null || true; rm -rf "$WORK"' EXIT

# Commits must work without a global identity or signing setup (e.g. in CI)
export GIT_CONFIG_COUNT=3
export GIT_CONFIG_KEY_0=commit.gpgsign GIT_CONFIG_VALUE_0=false
export GIT_CONFIG_KEY_1=user.name GIT_CONFIG_VALUE_1="Smoke Test"
export GIT_CONFIG_KEY_2=user.email GIT_CONFIG_VALUE_2="smoke@example.com"

# Pack uncommitted new files too, so work in progress can be tested
# (a CI checkout has none). Never publish with this set.
export CREATE_DISCORD_BOT_INCLUDE_UNTRACKED=1

# Loads the bot's registries without logging in; fails if nothing loads
cat >"$WORK/load.mjs" <<'EOF_LOAD'
const { Client } = await import(process.argv[2]);
const client = new Client(50, 'not-a-real-token');
await client.loadAll();
const commands = client.slashCommands.items.size;
const events = client.events.items.size;
console.log(`${commands} commands, ${events} events`);
process.exit(commands > 0 && events > 0 ? 0 : 1);
EOF_LOAD

step() { printf '\n\033[1m== %s\033[0m\n' "$*"; }
fail() { echo "FAIL: $*" >&2; exit 1; }

NAMES=()
PIDS=()
# job <name> <command...>: runs a check in the background
job() {
	local name=$1
	shift
	("$@") >"$WORK/$name.log" 2>&1 &
	NAMES+=("$name")
	PIDS+=("$!")
}
# finish: waits for every job; prints the log of the ones that failed
finish() {
	local i failed=0
	for i in "${!PIDS[@]}"; do
		if wait "${PIDS[$i]}"; then
			echo "ok: ${NAMES[$i]}"
		else
			echo "FAIL: ${NAMES[$i]}"
			sed 's/^/    /' "$WORK/${NAMES[$i]}.log"
			failed=1
		fi
	done
	[ "$failed" = 0 ] || exit 1
}

# verify <dir> [--dirty-ok]: install, typecheck, build, check (if lint is on),
# README format, and a clean git tree unless --dirty-ok
verify() {
	(
		cd "$1"
		pnpm install --frozen-lockfile
		pnpm typecheck
		pnpm build
		if [ -f eslint.config.mts ]; then pnpm check; fi
		# Commands and events must load from dist/ (nodemon, start) and, when the
		# project runs from sources (tsx watch), from src/ too
		node "$WORK/load.mjs" "$PWD/dist/core/Client.js" || fail 'nothing loads from dist/'
		if grep -q '"tsx"' package.json; then
			pnpm exec tsx "$WORK/load.mjs" "$PWD/src/core/Client.ts" || fail 'nothing loads with tsx'
		fi
		"$REPO/node_modules/.bin/prettier" --config "$REPO/.prettierrc" --check README.md
		if [ "${2:-}" != --dirty-ok ] && [ -d .git ] && [ -n "$(git status --porcelain)" ]; then
			git status --short
			fail 'uncommitted files after the initial commit'
		fi
	)
}

# copy_repo <dir>: copies the repository's files, uncommitted ones included
copy_repo() {
	local file
	mkdir "$1"
	(cd "$REPO" && git ls-files --cached --others --exclude-standard -z) |
		while IFS= read -r -d '' file; do
			if [ -e "$REPO/$file" ]; then
				mkdir -p "$1/$(dirname "$file")"
				cp "$REPO/$file" "$1/$file"
			fi
		done
}

# generate <name> [flags...]: creates a project and verifies it
generate() {
	local name=$1
	shift
	(cd "$WORK/out" && "$CLI" "$name" --yes "$@")
	verify "$WORK/out/$name"
}

# --- Checks ---------------------------------------------------------------

default_bot() {
	# git would take a URL without its scheme for a local path
	generate default-bot --remote github.com/someone/default-bot
	cd "$WORK/out/default-bot"
	[ "$(git remote get-url origin)" = https://github.com/someone/default-bot ] || fail 'origin is not a URL'
	if grep -q 'Check formatting and linting' .github/workflows/ci.yml; then fail 'CI still runs lint'; fi
	if grep -q '"setup"' package.json; then fail 'the setup script is still there'; fi

	# In production there are no devDependencies
	pnpm install --prod --frozen-lockfile
	node "$WORK/load.mjs" "$PWD/dist/core/Client.js" || fail 'the bot needs a devDependency to start'

	# Deploying an empty command list would delete every registered command
	rm -rf dist/interactions/slash_commands
	if DISCORD_TOKEN=not-a-real-token node dist/deploySlashCommands.js >deploy.log 2>&1; then
		fail 'deploy accepted an empty command list'
	fi
	grep -q 'nothing was deployed' deploy.log || { cat deploy.log; fail 'unexpected deploy error'; }
}

full_bot() {
	generate full-bot --lint --docs --nodemon --pm2 --no-git --token prod --token-testing test
	cd "$WORK/out/full-bot"
	grep -qx 'DISCORD_TOKEN=prod' .env || fail '.env lacks the token'
	grep -q '"siteName": "full-bot"' typedoc.json || fail 'the docs still have the title of the template'
	pnpm exec typedoc
	[ -f docs/index.html ] || fail 'TypeDoc generated nothing'
}

lint_bot() {
	# An empty repo that was just cloned: nothing but .git, with its origin
	git init -q "$WORK/out/lint-bot"
	git -C "$WORK/out/lint-bot" remote add origin git@github.com:someone/lint-bot.git
	generate lint-bot --lint --ci --description ''
	cd "$WORK/out/lint-bot"
	grep -q 'https://github.com/someone/lint-bot#readme' package.json || fail 'homepage not taken from origin'
	grep -q 'Check formatting and linting' .github/workflows/ci.yml || fail 'CI lost its lint step'
}

install_script() {
	# Like `curl … | sh -s -- sh-bot`, with this tarball as the package. Its own
	# cache: `pnpm dlx` would keep a copy of the tarball in the user's
	cd "$WORK/out"
	pnpm_config_cache_dir="$WORK/pnpm-cache" CREATE_DISCORD_BOT_PKG="$TGZ" sh -s -- sh-bot --yes --no-install --no-git <"$REPO/install.sh"
	[ -f sh-bot/package.json ] || fail 'install.sh created nothing'
}

without_pnpm() {
	local steps
	mkdir "$WORK/node-only"
	ln -s "$(command -v node)" "$WORK/node-only/node"
	cd "$WORK/out"
	steps=$(PATH="$WORK/node-only" "$CLI" npm-bot --yes --no-install --no-git --no-ci)
	grep -q 'npm install -g pnpm' <<<"$steps" || fail 'the next steps need pnpm, but do not say how to install it'
	[ ! -e npm-bot/.github ] || fail '--no-ci left an empty .github'
}

in_place() {
	copy_repo "$WORK/inplace"
	cd "$WORK/inplace"
	# Windows line endings, like a clone made with Git for Windows
	node -e 'const fs = require("node:fs"); for (const f of process.argv.slice(1)) fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace(/\n/g, "\r\n"))' \
		.env.example .gitignore pnpm-workspace.yaml .github/workflows/ci.yml packages/create-discord-bot/files/README.md
	git init -q -b main
	git remote add origin git@github.com:someone/inplace-bot.git
	git add -A
	git commit -qm 'Initial commit (from template)'
	pnpm install

	# Uncommitted changes: setup must refuse, so it can always be undone with git
	echo 'work in progress' >wip.txt
	if pnpm run setup --yes; then fail 'setup ran on a dirty working tree'; fi
	[ -d packages ] || fail 'setup deleted files despite refusing'
	rm wip.txt

	# With the `--` that npm users are used to typing: pnpm passes it on
	pnpm run setup -- --yes --token prod --token-testing test
	[ ! -e packages ] || fail 'packages/ still exists after setup'
	[ "$(ls .github/workflows)" = ci.yml ] || fail "the template's own workflows are still there after setup"
	grep -q 'https://github.com/someone/inplace-bot#readme' package.json || fail 'homepage not taken from origin'
	grep -qx 'DISCORD_TOKEN=prod' .env || fail '.env lacks the production token'
	grep -qx 'DISCORD_TOKEN_TESTING=test' .env || fail '.env lacks the testing token'
	if grep -q 'Check formatting and linting' .github/workflows/ci.yml; then fail 'CI still runs lint'; fi
	# setup leaves the changes for the user to review and commit
	verify "$WORK/inplace" --dirty-ok
}

cloned_template() {
	# A plain `git clone` of the template, where the user added a workflow
	copy_repo "$WORK/clone"
	cd "$WORK/clone"
	echo 'name: Mine' >.github/workflows/mine.yml
	git init -q -b main
	git remote add origin https://github.com/PipsaDevs/discord-bot-template.git
	git add -A
	git commit -qm 'Initial commit'

	if GIT_DIR=/nonexistent "$CLI" --here --yes --no-install; then fail 'setup ran although git could not undo it'; fi
	[ -d packages ] || fail 'setup deleted files despite refusing'

	"$CLI" --here --yes --no-install --no-ci --remote https://github.com/someone/cloned-bot
	[ "$(ls .github/workflows)" = mine.yml ] || fail '--no-ci must delete ci.yml and leave the other workflows'
	[ "$(git remote get-url origin)" = https://github.com/someone/cloned-bot ] || fail 'origin still points to the template'
}

# --- Run ------------------------------------------------------------------

if [ $# -gt 0 ]; then
	TGZ=$(realpath "$1")
	step "Testing $TGZ"
else
	step 'Packing the CLI'
	(cd "$REPO" && pnpm --filter @pipsadevs/create-discord-bot pack --pack-destination "$WORK" >/dev/null)
	TGZ=$(ls "$WORK"/pipsadevs-create-discord-bot-*.tgz)
fi
# List once: with pipefail, `tar | grep -q` fails when grep exits early (SIGPIPE)
CONTENTS=$(tar tzf "$TGZ")
grep -qx 'package/template/_gitignore' <<<"$CONTENTS" || fail 'template/_gitignore missing from tarball'
for forbidden in packages CHANGELOG.md README.md pnpm-lock.yaml install.sh node_modules; do
	if grep -q "^package/template/$forbidden" <<<"$CONTENTS"; then
		fail "template/$forbidden must not be in the tarball"
	fi
done
[ "$(grep '^package/template/.github/' <<<"$CONTENTS")" = package/template/.github/workflows/ci.yml ] ||
	fail 'ci.yml must be the only workflow in the tarball (see REPO_ONLY_PATHS)'

mkdir -p "$WORK/cli" "$WORK/out"
(cd "$WORK/cli" && npm init -y >/dev/null && npm install --no-audit --no-fund "$TGZ" >/dev/null 2>&1)
CLI="$WORK/cli/node_modules/.bin/create-discord-bot"

step 'Generating and verifying projects'
job default-bot default_bot
job full-bot full_bot
job lint-bot lint_bot
job install.sh install_script
job 'without pnpm' without_pnpm
job 'in place (pnpm run setup)' in_place
job 'in place (cloned template)' cloned_template
finish

step 'All smoke tests passed'
