import type { ConfigArray } from 'typescript-eslint';
import root from '../../eslint.config.mts';

const config: ConfigArray = [
	...root,
	{
		ignores: ['template/**', 'dist/**'],
	},
];

export default config;
