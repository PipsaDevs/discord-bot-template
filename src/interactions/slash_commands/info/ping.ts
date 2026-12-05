import { SlashCommand } from '../../../core/bases/SlashCommand.js';
import {
	SlashCommandBuilder,
	EmbedBuilder,
	type ChatInputCommandInteraction,
} from 'discord.js';
import { escape } from '../../../util/index.js';
import { CommandCategory } from '../../../enums/index.js';
import type { Client } from '../../../core/index.js';

class PingCommand extends SlashCommand {
	data = new SlashCommandBuilder().setName('ping').setDescription('Pong!');
	category = CommandCategory.INFO;
	async execute(
		interaction: ChatInputCommandInteraction,
		client: Client,
	): Promise<void> {
		const sum = Date.now() - interaction.createdTimestamp;
		let wsStr: string = client.ws.ping.toString();
		if (client.ws.ping > 0) {
			wsStr = `+${wsStr}`;
		}
		const embed = new EmbedBuilder()
			.setColor('Blurple')
			.setTitle('Pong')
			.addFields(
				{
					name: 'Websocket',
					value: escape('diff', `${wsStr} ms`),
					inline: true,
				},
				{
					name: 'Bot',
					value: escape('diff', `+${sum} ms`),
					inline: true,
				},
			)
			.setTimestamp(new Date());
		await interaction.reply({
			embeds: [embed],
		});
	}
}
export const command = new PingCommand();
