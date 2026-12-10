import { readdir } from 'fs/promises';
import path from 'node:path';
/**
 * Recursively scans a directory for compiled JavaScript files
 * @param baseDir The directory to scan
 * @returns Absolute paths of every `.js` file found
 */
export async function scanDir(baseDir: string): Promise<string[]> {
	const entries = await readdir(baseDir, {
		recursive: true,
		withFileTypes: true,
	});
	return entries
		.filter((e) => e.isFile() && e.name.endsWith('.js'))
		.map((e) => path.join(e.parentPath, e.name));
}
