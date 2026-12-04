# GLaDOS TTS para OpenCode

![GLaDOS TTS para OpenCode](opencode-glados-tts.jpg)

[![Versión](https://img.shields.io/github/v/tag/OWar77/opencode-glados-tts?label=version&color=blue)](https://github.com/OWar77/opencode-glados-tts/tree/v0.1.0)
[![Licencia: AGPL-3.0](https://img.shields.io/github/license/OWar77/opencode-glados-tts)](https://github.com/OWar77/opencode-glados-tts/blob/main/LICENSE)
![OpenCode v2](https://img.shields.io/badge/OpenCode-v2-7C3AED)
![Plataformas](https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey)
[![Estrellas](https://img.shields.io/github/stars/OWar77/opencode-glados-tts?style=social)](https://github.com/OWar77/opencode-glados-tts/stargazers)

> Plugin para OpenCode. Permite que GLaDOS tome el control de la consola y llene de optimismo al usuario con su voz.

La imagen `social-preview.jpg` (1280×640) se usa como social preview del repositorio.

Versión en inglés: `README.md`.

Repositorio: https://github.com/OWar77/opencode-glados-tts

Plugin global (TUI) que narra **lo que ocurre entre la pregunta y la respuesta** con la voz de GLaDOS. Ya no lee la respuesta final (podía ser demasiado larga).

## Uso

<p align="center">
  <a href="https://youtu.be/uGPiSu2RHT8?si=_aVEWBLmIDsZm6t8" target="_blank" rel="noopener noreferrer">
    <img src="https://img.youtube.com/vi/uGPiSu2RHT8/hqdefault.jpg" alt="Demostración de GLaDOS TTS en YouTube" width="480">
  </a>
</p>

En cualquier sesión de OpenCode:

- `/glados` — activa/desactiva el modo voz. Al activarlo se reproduce una línea de prueba.
- `/glados-stop` — calla a GLaDOS, vacía la cola y detiene el canto (sin desactivar el modo).
- `/glados-test` — reproduce una frase de prueba.
- `/glados-roast` — suelta un sarcasmo aleatorio en inglés (reintenta si el motor está ocupado).
- `/glados-sing` — interpreta un himno original estilo "Still Alive" verso a verso.

Mientras el modo esté activo, GLaDOS comenta los pasos, pensamientos y herramientas de la ejecución en curso. El estado se guarda entre reinicios.

## Qué se narra

En `~/.config/opencode/plugins/glados/tui.ts` se pueden cambiar las frases del objeto `LINES`. La voz es `en-us`, así que las frases están en inglés para que suenen naturales.

Eventos usados (OpenCode v2):

| Evento | Narración |
| --- | --- |
| `session.execution.started` | Frase de inicio, reinicia contadores |
| `session.reasoning.started` | `Thought 1: ...` (no se lee el texto completo del razonamiento) |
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

Nota: el modelo TTS solo habla; para una canción real se necesita el MP3.

## Instalación para otras personas

La distribución es **solo por GitHub**; este plugin no se publica en npm.

El repositorio es https://github.com/OWar77/opencode-glados-tts. Se puede instalar directamente:

```sh
opencode plugin add github:OWar77/opencode-glados-tts
```

También se puede clonar/extraer el contenido aquí:

```text
~/.config/opencode/plugins/glados/
```

OpenCode lo descubre automáticamente; no hay que tocar `opencode.jsonc` ni `cli.json`.

Para fijar una versión concreta, se puede usar una etiqueta o un commit:

```sh
opencode plugin add github:OWar77/opencode-glados-tts#v0.1.0
```

Después se ejecuta `/reload` en OpenCode (o se inicia una sesión nueva) para cargar el `tui.ts`.

El `package.json` se conserva porque OpenCode lee desde ahí los puntos de entrada (`"."` y `"./tui"`); no es necesario publicarlo en npm. Además tiene `"private": true` para evitar publicaciones accidentales.

**No se incluye el MP3 de la banda sonora de Portal en una distribución pública:** tiene copyright. El plugin funciona igual sin él y usa el himno original en `tui.ts`.

## Requisitos y funcionamiento interno

- Paquete Python: `glados-voice-mcp[cpu]` (voz basada en `nimaid/GLaDOS-TTS`), instalable en Windows, macOS y Linux.
- Modelos: ~125 MB, descargados con `python -m glados_voice download-models` (en Windows quedan en `%LOCALAPPDATA%\glados-voice\models`).
- Python: se usa `GLADOS_PYTHON`, o el ejecutable del PATH (`python` en Windows, `python3` en macOS/Linux). También vale la opción `python` del plugin.
- Instalación automática: cuando se necesita la voz por primera vez, el plugin verifica el paquete Python y los modelos. Si falta algo, lo instala automáticamente y avisa antes de iniciar la descarga de los modelos (~125 MB).
- Plugin: esta carpeta, descubierta automáticamente desde `~/.config/opencode/plugins/`.
  No hace falta editar `opencode.jsonc` ni `cli.json`.

Tras actualizar el plugin, se ejecuta `/reload` en OpenCode (o se inicia una sesión nueva) para que la TUI cargue el `tui.ts` modificado.

## Configuración opcional

Opciones del plugin (en la configuración del plugin, si se usa configuración con `options`):

- `announce` — `all` (por defecto), `steps` (pasos y pensamientos) o `tools` (solo herramientas).
- `paceMs` — milisegundos entre frases (por defecto `1400`).
- `queueMax` — frases máximas en cola (por defecto `3`).
- `autoInstall` — instala el paquete Python y descarga los modelos de voz automáticamente (por defecto `true`; se puede poner en `false` para hacerlo manualmente).

Variables de entorno:

- `GLADOS_PORT` — puerto del demonio (por defecto `18765`).
- `GLADOS_PYTHON` — ruta al Python que tiene instalado `glados-voice-mcp`.
- `GLADOS_AUTO_INSTALL` — se puede poner en `0`, `false`, `no` u `off` para desactivar la instalación/descarga automática.

El demonio se apaga solo tras 10 minutos de inactividad y se reinicia automáticamente.

## Notas

- Los modelos de voz están entrenados en inglés; las frases se han escrito en inglés a propósito.
- La voz imita a un personaje de Portal: uso personal y no comercial.
- Para reinstalar los modelos: `python -m glados_voice download-models`.
- Para verificar la voz manualmente: `python -m glados_voice say "Hello, test subject."`.
- Licencia del plugin: **AGPL-3.0-only** (ver `LICENSE`). Los modelos de voz de terceros tienen su propia licencia, personal y no comercial.
