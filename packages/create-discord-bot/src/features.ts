/** Optional tooling the user can include or leave out. */
export type Feature = 'lint' | 'docs' | 'ci' | 'nodemon' | 'pm2';

/** What a feature adds to the template, i.e. what to strip when it's off. */
export interface FeatureDefinition {
	/** Label shown in the multiselect prompt. */
	label: string;
	/** Short hint shown next to the label. */
	hint: string;
	/** Selected by default (and with `--yes`). */
	default: boolean;
	/** Files or folders removed when the feature is off. */
	files: string[];
	/** package.json scripts removed when the feature is off. */
	scripts: string[];
	/** devDependencies removed when the feature is off. */
	devDependencies: string[];
}

/**
 * Every optional feature, in the order they're shown to the user.
 * Edits that don't fit "remove files/scripts/deps" (CI steps, overrides,
 * the `dev` script...) live in `scaffold.ts`.
 */
export const FEATURES: Record<Feature, FeatureDefinition> = {
	lint: {
		label: 'ESLint + Prettier',
		hint: 'lint, format, check and fix scripts',
		default: false,
		files: ['eslint.config.mts', '.prettierrc', '.prettierignore'],
		scripts: ['lint', 'lint:fix', 'format', 'format:check', 'check', 'fix'],
		devDependencies: [
			'eslint',
			'@eslint/js',
			'typescript-eslint',
			'eslint-config-prettier',
			'eslint-plugin-prettier',
			'globals',
			'prettier',
			'jiti',
		],
	},
	docs: {
		label: 'TypeDoc',
		hint: 'documentation generated from the code',
		default: false,
		files: ['typedoc.json'],
		scripts: ['docs:dev'],
		devDependencies: ['typedoc', '@clean-jsdoc-theme/typedoc'],
	},
	ci: {
		label: 'GitHub Actions CI',
		hint: 'checks types, and lint if included, on every push',
		default: true,
		files: ['.github/workflows/ci.yml'],
		scripts: [],
		devDependencies: [],
	},
	nodemon: {
		label: 'nodemon',
		hint: 'rebuilds and restarts on every change; without it, tsx watch is used',
		default: false,
		files: ['nodemon.json'],
		scripts: [],
		devDependencies: ['nodemon'],
	},
	pm2: {
		label: 'pm2',
		hint: '`prod` script for production',
		default: false,
		files: [],
		scripts: ['prod'],
		devDependencies: [],
	},
};

/** All feature keys, in display order. */
export const FEATURE_KEYS = Object.keys(FEATURES) as Feature[];

/** The features selected by default. */
export function defaultFeatures(): Set<Feature> {
	return new Set(FEATURE_KEYS.filter((f) => FEATURES[f].default));
}
