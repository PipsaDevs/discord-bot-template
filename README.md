# discord-bot-template, una plantilla lista para usar

Una plantilla para crear bots de Discord con [discord.js](https://discord.js.org)
y TypeScript. Los comandos, botones y eventos se cargan solos: para añadir uno,
basta con crear un archivo.

## Crear un bot

Solo necesitas [Node.js](https://nodejs.org) LTS (22.4 o superior):

```sh
pnpm create @pipsadevs/discord-bot mi-bot
# o, sin pnpm:
npm create @pipsadevs/discord-bot mi-bot
```

El instalador (en inglés) te pregunta el nombre, la descripción, el autor, el
repositorio y qué herramientas quieres incluir, y deja el proyecto listo para
usar. Los bots usan [pnpm](https://pnpm.io): si no lo tienes, al terminar te
indica cómo instalarlo.

También puedes usar el script de instalación, que antes comprueba tu versión de
Node.js:

```sh
curl -fsSL https://raw.githubusercontent.com/PipsaDevs/discord-bot-template/main/install.sh | sh -s -- mi-bot
```

### Con el botón "Use this template" de GitHub

Crea tu repositorio con el botón, clónalo y, desde su raíz, ejecuta:

```sh
pnpm install
pnpm run setup
```

> [!NOTE]
> Usa `pnpm run setup`, no `pnpm setup`: este último es un comando propio de pnpm.

`setup` te hace las mismas preguntas, borra los archivos propios de la plantilla
y quita las herramientas que no elijas. No hace commits: revisa los cambios con
`git status` y haz tú el commit. Solo se puede ejecutar una vez, y necesita un
repositorio git sin cambios pendientes, para que siempre puedas deshacerlo.

## Ponerlo en marcha

### 1. Crea el bot en Discord

Crea una aplicación en el
[portal de desarrolladores](https://discord.com/developers/applications) y:

1. En **Bot**, pulsa **Reset Token** y copia el token. No lo compartas con nadie.
2. En **Installation**, dentro de **Guild Install**, añade los scopes `bot` y
   `applications.commands` y los permisos que necesite tu bot (para
   `/selector-de-roles`, **Manage Roles**).
3. Abre el enlace de instalación de esa misma página para invitarlo a tu servidor.

La plantilla usa dos bots: el de producción y uno de pruebas para cuando estés
programando. Repite los pasos para crear el segundo o, si te basta con uno, usa
el mismo token para los dos.

### 2. Guarda los tokens

Ponlos en el archivo `.env` de tu proyecto. Si no existe, copia `.env.example`.

```sh
DISCORD_TOKEN=el token del bot de producción
DISCORD_TOKEN_TESTING=el token del bot de pruebas
```

### 3. Registra los comandos y arranca el bot

```sh
pnpm run build
pnpm run deploy:testing
pnpm dev
```

`pnpm dev` arranca el bot de pruebas y lo reinicia con cada cambio que hagas.
Para comprobar que funciona, escribe `/ping` en tu servidor.

## Qué incluye

| Comando                   | Qué hace                                                                |
| ------------------------- | ----------------------------------------------------------------------- |
| `/ping`                   | Muestra la latencia del bot                                             |
| `/ayuda`                  | Muestra los comandos disponibles                                        |
| `/selector-de-roles`      | Crea un botón para que cada uno se ponga o se quite un rol              |
| `/reiniciar-bot`, `/eval` | Solo para los [desarrolladores del bot](#comandos-para-desarrolladores) |

El código está en `src/`:

```
src/
├── index.ts                 Arranca el bot
├── deploySlashCommands.ts   Registra los comandos en Discord
├── core/                    El cliente y las clases base
├── enums/                   Categorías de comandos y códigos de botones
├── events/                  Eventos
├── interactions/
│   ├── slash_commands/      Comandos
│   ├── button_commands/     Botones
│   └── handlers/            Llevan cada interacción a su comando o botón
└── util/                    Funciones de utilidad
```

## Añadir un comando

Crea un archivo en `src/interactions/slash_commands/`, en la subcarpeta que
quieras. Por ejemplo, `info/hola.ts`:

```ts
import {
	SlashCommandBuilder,
	type ChatInputCommandInteraction,
} from 'discord.js';
import { SlashCommand } from '../../../core/index.js';
import { CommandCategory } from '../../../enums/index.js';

class HolaCommand extends SlashCommand {
	data = new SlashCommandBuilder()
		.setName('hola')
		.setDescription('Te saluda');
	category = CommandCategory.INFO;

	async execute(interaction: ChatInputCommandInteraction): Promise<void> {
		await interaction.reply(`¡Hola, ${interaction.user.displayName}!`);
	}
}

export const command = new HolaCommand();
```

La constante que exportas tiene que llamarse `command`. Para limitar quién puede
usarlo, añade a la clase:

| Propiedad                                      | Efecto                                         |
| ---------------------------------------------- | ---------------------------------------------- |
| `guildRequired = true`                         | Solo funciona dentro de un servidor            |
| `userPerms = [PermissionFlagsBits.BanMembers]` | Permisos que necesita quien lo usa             |
| `botPerms = [PermissionFlagsBits.BanMembers]`  | Permisos que necesita el bot                   |
| `category = CommandCategory.DEV`               | Solo funciona para los desarrolladores del bot |

Las categorías están en `src/enums/CommandCategory.ts`, y puedes añadir las tuyas.

Cada vez que añadas un comando, o cambies su nombre, su descripción o sus
opciones, vuelve a registrarlos:

```sh
pnpm run build
pnpm run deploy:testing
```

## Añadir un botón

El ID de cada botón empieza por un código que indica qué botón es. Detrás puedes
poner los datos que necesites, separados por `-` (100 caracteres en total).

1. Añade el código al enum de `src/enums/ButtonOPCodes.ts`:

    ```ts
    saludar = '2',
    ```

2. Crea `src/interactions/button_commands/saludar.ts`. Los datos del ID llegan
   como argumentos, después del código:

    ```ts
    import type { ButtonInteraction } from 'discord.js';
    import { ButtonCommand, type Client } from '../../core/index.js';
    import { ButtonOPCodes } from '../../enums/index.js';

    class SaludarButton extends ButtonCommand {
    	readonly opcode = ButtonOPCodes.saludar;

    	async execute(
    		interaction: ButtonInteraction,
    		_client: Client,
    		_opcode: string,
    		userId: string,
    	): Promise<void> {
    		await interaction.reply(`¡<@${userId}> te manda saludos!`);
    	}
    }

    export const command = new SaludarButton();
    ```

3. Envía el botón desde el `execute` de un comando:

    ```ts
    const button = new ButtonBuilder()
    	.setCustomId(`${ButtonOPCodes.saludar}-${interaction.user.id}`)
    	.setLabel('Saludar')
    	.setStyle(ButtonStyle.Primary);
    await interaction.reply({
    	content: '¡Pulsa el botón!',
    	components: [
    		new ActionRowBuilder<ButtonBuilder>().addComponents(button),
    	],
    });
    ```

Apunta qué datos lleva cada código en `src/interactions/handlers/OPCODES.md`.

## Añadir un evento

Crea un archivo en `src/events/` que exporte una constante llamada `event`. Por
ejemplo, `guildCreate.ts`, que se ejecuta cuando añaden el bot a un servidor:

```ts
import { Events, type Guild } from 'discord.js';
import { Event } from '../core/index.js';

class GuildCreate extends Event<Events.GuildCreate> {
	readonly name = Events.GuildCreate;

	async execute(guild: Guild): Promise<void> {
		console.log(`Me han añadido a ${guild.name}`);
	}
}

export const event = new GuildCreate();
```

Algunos eventos necesitan _intents_ que la plantilla no activa. Añádelos en
`src/core/Client.ts` y, si son privilegiados (como leer mensajes o ver a los
miembros), actívalos también en la página **Bot** del portal.

## Comandos para desarrolladores

`/reiniciar-bot`, `/eval` y los demás comandos de la categoría `DEV` solo
funcionan para el dueño de la aplicación. Si es de un equipo, también para sus
administradores y desarrolladores. Para añadir a más gente, pon sus IDs en
`src/index.ts`:

```ts
const client = new Client(10000, token, ['123456789012345678']);
```

`/eval` ejecuta cualquier código que le escribas, así que viene desactivado. Para
activarlo, añade `true` como cuarto argumento:

```ts
const client = new Client(10000, token, [], true);
```

## Pasar a producción

En la máquina donde vaya a ejecutarse el bot, con su archivo `.env`:

```sh
pnpm install
pnpm run build
pnpm run deploy
pnpm run start
```

`deploy` y `start` usan el bot de producción. Si elegiste pm2 en el instalador,
usa `pnpm run prod` en lugar de `start` (antes, instálalo con `pnpm add -g pm2`).

## Opciones del instalador

Todo lo que no indiques con una opción se pregunta de forma interactiva. Con
`--yes` no se pregunta nada y se usan los valores por defecto.

| Opción                                | Descripción                                                          |
| ------------------------------------- | -------------------------------------------------------------------- |
| `[directorio]`                        | Carpeta del proyecto (por defecto `my-bot`)                          |
| `--name`, `--description`, `--author` | Datos de `package.json`                                              |
| `--remote <url>`                      | Repositorio git: lo pone como `origin` y rellena `repository`/`bugs` |
| `--token`, `--token-testing`          | Tokens del bot, que se guardan solo en `.env`                        |
| `--lint` / `--no-lint`                | ESLint + Prettier (por defecto: no)                                  |
| `--docs` / `--no-docs`                | TypeDoc (por defecto: no)                                            |
| `--ci` / `--no-ci`                    | Workflow de GitHub Actions (por defecto: sí)                         |
| `--nodemon` / `--no-nodemon`          | nodemon para `pnpm dev`; si no, se usa `tsx watch` (por defecto: no) |
| `--pm2` / `--no-pm2`                  | Script `prod` con pm2 (por defecto: no)                              |
| `--git` / `--no-git`                  | Crear un repositorio git con un commit inicial (por defecto: sí)     |
| `--install` / `--no-install`          | Instalar las dependencias (por defecto: sí)                          |
| `-y`, `--yes`                         | No preguntar nada                                                    |

Con `npm create`, pon `--` antes de las opciones para que npm no se las quede
(`npm create @pipsadevs/discord-bot mi-bot -- --yes`).

Por ejemplo, un proyecto con lint y sin preguntas:

```sh
pnpm create @pipsadevs/discord-bot mi-bot --yes --lint --remote git@github.com:usuario/mi-bot.git
```
