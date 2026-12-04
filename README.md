# GLaDOS TTS para OpenCode

> Plugin for OpenCode. Let GLaDOS take over your console and fill you with optimism using her voice.

Repositorio: https://github.com/OWar77/opencode-glados-tts

Plugin global (TUI) que narra **lo que ocurre entre tu pregunta y la respuesta** con la voz de GLaDOS. Ya no lee la respuesta final (podía ser demasiado larga).

## Uso

En cualquier sesión de OpenCode:

- `/glados` — activa/desactiva el modo voz. Al activarlo se reproduce una línea de prueba.
- `/glados-stop` — calla a GLaDOS, vacía la cola y detiene el canto (sin desactivar el modo).
- `/glados-test` — reproduce una frase de prueba.
- `/glados-roast` — suelta un sarcasmo aleatorio en inglés (reintenta si el motor está ocupado).
- `/glados-sing` — interpreta un himno original estilo "Still Alive" verso a verso.

Mientras el modo esté activo, GLaDOS comenta los pasos, pensamientos y herramientas de la ejecución en curso. El estado se guarda entre reinicios.

## Qué se narra

Yendo a `~/.config/opencode/plugins/glados/tui.ts` puedes cambiar las frases del objeto `LINES`. La voz es `en-us`, así que las frases están en inglés para que suenen naturales.

Eventos usados (OpenCode v2):

| Evento | Narración |
| --- | --- |
| `session.execution.started` | Frase de inicio, reinicia contadores |
| `session.reasoning.started` | `Thought 1: ...` (nolee el texto completo del razonamiento) |
| `session.step.started` | `Step 1: ...` |
| `session.tool.called` / `success` / `failed` | `Tool 2: ...` y resultado |
| `session.skill.activated` / `session.shell.started` | Comentario breve |
| `session.step.ended` | Frase de paso completado |
| `session.execution.succeeded` / `failed` / `interrupted` / `session.idle` | Frase de cierre |

`session.text.started` y `session.text.ended` **no** se usan: la respuesta final no se lee.

Las frases se ponen en una cola de 3 como máximo, se hablan una cada 1400 ms y las que sobran se descartan. Solo se narra la sesión que tiene la ejecución en curso.

## `/glados-sing`

`/glados-sing` puede **reproducir un archivo de audio** o, si no hay ninguno, hacer una interpretación hablada:

1. Si hay un audio en `~/.config/opencode/plugins/glados/` (por ejemplo `GLaDOS_-_Still_Alive_OST_Portal_1.mp3`), se reproduce automáticamente. Formatos: `.mp3`, `.wav`, `.m4a`, `.aac`, `.ogg`, `.flac`, `.wma`. Reproductor por SO: Windows → Media Foundation (PowerShell), macOS → `afplay`, Linux → `ffplay` / `mpv` / `vlc` / `paplay` (el primero disponible).
2. Si no, usa `still-alive.txt` (un verso por línea; se ignoran vacías y líneas que empiecen por `#`, máx. 40) y encadena los versos con `wait:true` para dar ritmo. El himno por defecto es original: no reproduce la letra de "Still Alive", que tiene copyright.
3. Variables:
   - `GLADOS_SING_FILE` — ruta a un MP3 **o** a un TXT de letras (tiene prioridad).
   - `GLADOS_SING_AUDIO` — ruta a un audio alternativo.

`/glados-stop` detiene tanto el audio como la interpretación hablada.

Nota: el modelo TTS solo habla; para una canción real necesitas el MP3.

## Instalación para otras personas

Hay dos formas de distribuirlo:

### 1. Paquete npm (recomendado)

El autor del plugin hace:

```sh
npm login
npm publish
```

Quien lo quiere instalar hace:

```sh
opencode plugin add opencode-glados-tts@latest
```

También se puede añadir a `~/.config/opencode/opencode.jsonc`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["opencode-glados-tts@latest"]
}
```

Después, `/reload` en OpenCode. El nombre `opencode-glados-tts` está disponible en npm al momento de escribir esto.

### 2. Desde GitHub (sin npm)

El repositorio es https://github.com/OWar77/opencode-glados-tts. Se puede instalar directamente:

```sh
opencode plugin add github:OWar77/opencode-glados-tts
```

O clonar/extraer el contenido aquí:

```text
~/.config/opencode/plugins/glados/
```

OpenCode la descubre automáticamente; no hay que tocar `opencode.jsonc` ni `cli.json`.

Para fijar una versión concreta, usa una etiqueta o un commit:

```sh
opencode plugin add github:OWar77/opencode-glados-tts#v0.1.0
```

**No incluyas el MP3 de la banda sonora de Portal en una distribución pública:** tiene copyright. El plugin funciona igual sin él y usa el himno original en `tui.ts`.

## Requisitos y funcionamiento interno

- Paquete Python: `glados-voice-mcp[cpu]` (voz basada en `nimaid/GLaDOS-TTS`), instalable en Windows, macOS y Linux.
- Modelos: ~125 MB, descargados con `python -m glados_voice download-models` (en Windows quedan en `%LOCALAPPDATA%\glados-voice\models`).
- Python: se usa `GLADOS_PYTHON`, o el ejecutable del PATH (`python` en Windows, `python3` en macOS/Linux). También vale la opción `python` del plugin.
- Plugin: esta carpeta, descubierta automáticamente desde `~/.config/opencode/plugins/`.
  No hace falta editar `opencode.jsonc` ni `cli.json`.

Tras actualizar el plugin, ejecuta `/reload` en OpenCode (o inicia una sesión nueva) para que la TUI cargue el `tui.ts` modificado.

## Configuración opcional

Opciones del plugin (en la configuración del plugin, si se usa configuración con `options`):

- `announce` — `all` (por defecto), `steps` (pasos y pensamientos) o `tools` (solo herramientas).
- `paceMs` — milisegundos entre frases (por defecto `1400`).
- `queueMax` — frases máximas en cola (por defecto `3`).

Variables de entorno:

- `GLADOS_PORT` — puerto del demonio (por defecto `18765`).
- `GLADOS_PYTHON` — ruta al Python que tiene instalado `glados-voice-mcp`.

El demonio se apaga solo tras 10 minutos de inactividad y se reinicia automáticamente.

## Notas

- Los modelos de voz están entrenados en inglés; las frases se han escrito en inglés a propósito.
- La voz imita a un personaje de Portal: uso personal y no comercial.
- Para reinstalar los modelos: `python -m glados_voice download-models`.
- Para verificar la voz manualmente: `python -m glados_voice say "Hello, test subject."`.
- Licencia del plugin: **AGPL-3.0-only** (ver `LICENSE`). Los modelos de voz de terceros tienen su propia licencia, personal y no comercial.
