import type { ButtonInteraction } from 'discord.js';
import type { Client } from '../Client.js';
import type { ButtonOPCodes } from '../../enums/index.js';

/**
 * Base class for the code that runs when a button with a matching opcode is pressed
 */
export abstract class ButtonCommand {
	abstract readonly opcode: ButtonOPCodes;
	/**
	 * Runs when a button is pressed
	 * @param args The custom ID split by `-`, including the opcode at index 0
	 */
	abstract execute(
		interaction: ButtonInteraction,
		client: Client,
		...args: string[]
	): Promise<void>;
}
