import type { ButtonInteraction } from 'discord.js';
import { ButtonCommand, type Client } from '../../core/index.js';
import { ButtonOPCodes } from '../../enums/index.js';
class RoleSelector extends ButtonCommand {
	readonly opcode = ButtonOPCodes.giveRole;
	async execute(
		interaction: ButtonInteraction,
		client: Client,
		_opc: string,
		roleId?: string,
	): Promise<void> {
		if (!interaction.inCachedGuild()) {
			client.emit(
				'error',
				new Error(
					'Role selector button was used outside a cached guild',
				),
			);
			await interaction.reply(
				'¡Hola! Por alguna razón, me sale que no has ejecutado este botón dentro de un servidor. Considera reportar este incidente a mi desarrollador',
			);
			return;
		}

		if (!roleId) {
			client.emit(
				'error',
				new Error(
					`Role selector button has no role ID: ${interaction.customId}`,
				),
			);
			await interaction.reply({
				content:
					'¡Ups! Este botón no tiene un rol asignado. Considera reportar este incidente a mi desarrollador.',
				flags: ['Ephemeral'],
			});
			return;
		}

		const roles = interaction.member.roles;
		if (roles.cache.has(roleId)) {
			await roles.remove(roleId);
			await interaction.reply({
				content: `¡Listo! Ya no tienes el rol <@&${roleId}>`,
				flags: ['Ephemeral'],
			});
		} else {
			await roles.add(roleId);
			await interaction.reply({
				content: `¡Listo! Ya tienes el rol <@&${roleId}>`,
				flags: ['Ephemeral'],
			});
		}
	}
}

export const command = new RoleSelector();
