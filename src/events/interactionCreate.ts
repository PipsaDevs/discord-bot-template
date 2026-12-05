import { Events, type Interaction } from 'discord.js';
import { Event, type Client } from '../core/index.js';
import { toError } from '../util/index.js';

class InteractionCreate extends Event<Events.InteractionCreate> {
	readonly name = Events.InteractionCreate;

	async execute(interaction: Interaction, client: Client): Promise<void> {
		const handler = client.interactionHandlers.get(interaction.type);
		const isRepliable = interaction.isRepliable();
		if (!handler) {
			if (isRepliable) {
				await interaction.reply(
					'¡Ups! Todavía no reconozco este tipo de interacción. Considera reportar este incidente a mi desarrollador.',
				);
			}
			client.emit(
				'error',
				new Error(
					`No interaction handler was found for type ${interaction.type.toString()}`,
				),
			);
			return;
		}

		try {
			await handler.execute(interaction, client);
		} catch (err) {
			client.emit('error', toError(err));
			if (interaction.isRepliable()) {
				const message =
					'¡He tenido un error intentando ejecutar ese comando! Considera reportar este incidente a mi desarrollador.';
				if (interaction.replied || interaction.deferred) {
					await interaction.editReply(message);
				} else {
					await interaction.reply(message);
				}
			}
		}
	}
}

export const event = new InteractionCreate();
