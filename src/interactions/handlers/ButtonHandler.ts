import { InteractionType, type Interaction } from 'discord.js';
import { InteractionHandler, type Client } from '../../core/index.js';
import { ButtonOPCodes } from '../../enums/index.js';

class ButtonHandler extends InteractionHandler {
	readonly interactionType = InteractionType.MessageComponent;
	async execute(interaction: Interaction, client: Client): Promise<void> {
		if (!interaction.isButton()) {
			return;
		}
		const args: string[] = interaction.customId.split('-');
		if (args[0] === '0') {
			return;
		}
		const opc = Object.values(ButtonOPCodes).find((v) => v === args[0]) as
			ButtonOPCodes | undefined;

		if (!opc) {
			client.emit(
				'error',
				new Error(
					`OPCode ${args[0]} was not found inside Client#buttonCommands collection`,
				),
			);
			await interaction.reply(
				'¡Ups! Todavía no tengo un programa para ejecutar este botón. Considera reportar este incidente a mi desarrollador.',
			);
			return;
		}
		const cmd = client.buttonCommands.get(opc);
		if (!cmd) {
			client.emit(
				'error',
				new Error(
					`OPCode ${args[0]} was not found inside Client#buttonCommands collection`,
				),
			);
			await interaction.reply(
				'¡Ups! Todavía no tengo un programa para ejecutar este botón. Considera reportar este incidente a mi desarrollador.',
			);
			return;
		}
		await cmd.execute(interaction, client, ...args);
	}
}

export const handler = new ButtonHandler();
