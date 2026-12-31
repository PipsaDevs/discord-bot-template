import { readdir } from 'fs/promises';
import path from 'node:path';

/** Compiled `.js` files (`dist/`) or `.ts` sources run directly with tsx */
const MODULE_FILE = /\.(?:js|ts)$/;

/**
 * Recursively scans a directory for loadable modules: compiled `.js` files
 * when running from `dist/`, or `.ts` sources when running them directly with
 * tsx (`pnpm dev` without nodemon). Declaration files (`.d.ts`) are skipped.
 * @param baseDir The directory to scan
 * @returns Absolute paths of every module file found
 */
export async function scanDir(baseDir: string): Promise<string[]> {
	const entries = await readdir(baseDir, {
		recursive: true,
		withFileTypes: true,
	});
	return entries
		.filter(
			(e) =>
				e.isFile() &&
				MODULE_FILE.test(e.name) &&
				!e.name.endsWith('.d.ts'),
		)
		.map((e) => path.join(e.parentPath, e.name));
}
