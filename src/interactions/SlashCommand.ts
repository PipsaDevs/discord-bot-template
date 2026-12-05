import type {
	SlashCommandBuilder,
	SlashCommandOptionsOnlyBuilder,
	SlashCommandSubcommandsOnlyBuilder,
	ChatInputCommandInteraction,
	PermissionResolvable,
} from 'discord.js';
import type { Client } from '../core/Client.js';
import type { CommandCategory } from '../enums/index.js';

/**
 * Union type to define all possible slash commands data
 */
export type SlashCommandData =
	| SlashCommandBuilder
	| SlashCommandOptionsOnlyBuilder
	| SlashCommandSubcommandsOnlyBuilder;

/**
 * Slash command class
 */
export abstract class SlashCommand {
	abstract data: SlashCommandData;
	abstract category: CommandCategory;
	botPerms?: PermissionResolvable[];
	userPerms?: PermissionResolvable[];
	guildRequired?: boolean;
	abstract execute(
		interaction: ChatInputCommandInteraction,
		client: Client,
	): Promise<void>;
}
