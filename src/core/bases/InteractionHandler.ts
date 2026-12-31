import type { Interaction, InteractionType } from 'discord.js';
import type { Client } from '../Client.js';

/**
 * Base class for the code that routes every interaction of one type to the right command.
 */
export abstract class InteractionHandler {
	/** The interaction type this handler receives */
	abstract readonly interactionType: InteractionType;
	/**
	 * Runs for every interaction of {@link InteractionHandler | `InteractionHandler.interactionType`}.
	 * Several interaction kinds share one type (e.g. slash and context menu commands),
	 * so implementations must narrow `interaction` before using it.
	 */
	abstract execute(interaction: Interaction, client: Client): Promise<void>;
}
