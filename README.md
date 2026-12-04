# GLaDOS TTS for OpenCode

![GLaDOS TTS for OpenCode](opencode-glados-tts.jpg)

[![Version](https://img.shields.io/github/v/tag/OWar77/opencode-glados-tts?label=version&color=blue)](https://github.com/OWar77/opencode-glados-tts/tree/v0.1.0)
[![License: AGPL-3.0](https://img.shields.io/github/license/OWar77/opencode-glados-tts)](https://github.com/OWar77/opencode-glados-tts/blob/main/LICENSE)
![OpenCode v2](https://img.shields.io/badge/OpenCode-v2-7C3AED)
![Platforms](https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20%7C%20Linux-lightgrey)
[![Stars](https://img.shields.io/github/stars/OWar77/opencode-glados-tts?style=social)](https://github.com/OWar77/opencode-glados-tts/stargazers)

> Plugin for OpenCode. Allows GLaDOS to take over the console and fill the user with optimism using her voice.

The `social-preview.jpg` image (1280×640) is used as the repository's social preview.

Spanish version: `LEEME.md`.

Repository: https://github.com/OWar77/opencode-glados-tts

Global TUI plugin that narrates **what happens between the question and the answer** with GLaDOS's voice. It no longer reads the final answer (it could be too long).

## Usage

<p align="center">
  <a href="https://youtu.be/uGPiSu2RHT8?si=_aVEWBLmIDsZm6t8" target="_blank" rel="noopener noreferrer">
    <img src="https://img.youtube.com/vi/uGPiSu2RHT8/hqdefault.jpg" alt="GLaDOS TTS demo on YouTube" width="480">
  </a>
</p>

In any OpenCode session:

- `/glados` — toggles voice mode. When enabled, a test line is played.
- `/glados-stop` — silences GLaDOS, clears the queue and stops the singing (without disabling the mode).
- `/glados-test` — plays a test phrase.
- `/glados-roast` — delivers a random sarcastic line in English (retries if the engine is busy).
- `/glados-sing` — performs an original "Still Alive"-style anthem verse by verse.

While the mode is active, GLaDOS comments on the steps, thoughts and tools of the current execution. The state is preserved across restarts.

## What is narrated

The phrases in the `LINES` object can be edited in `~/.config/opencode/plugins/glados/tui.ts`. The voice is `en-us`, so the phrases are written in English to sound natural.

Events used (OpenCode v2):

| Event | Narration |
| --- | --- |
| `session.execution.started` | Start line, resets counters |
| `session.reasoning.started` | `Thought 1: ...` (the full reasoning text is not read) |
| `session.step.started` | `Step 1: ...` |
| `session.tool.called` / `success` / `failed` | `Tool 2: ...` and result |
| `session.skill.activated` / `session.shell.started` | Brief comment |
| `session.step.ended` | Step-completed line |
| `session.execution.succeeded` / `failed` / `interrupted` / `session.idle` | Closing line |

`session.text.started` and `session.text.ended` are **not** used: the final answer is not read.

Phrases are queued to a maximum of 3, spoken one every 1400 ms, and any excess is discarded. Only the session with the active execution is narrated.

## `/glados-sing`

`/glados-sing` can **play an audio file** or, if none is available, give a spoken rendition:

1. If an audio file exists in `~/.config/opencode/plugins/glados/` (for example `GLaDOS_-_Still_Alive_OST_Portal_1.mp3`), it is played automatically. Formats: `.mp3`, `.wav`, `.m4a`, `.aac`, `.ogg`, `.flac`, `.wma`. Player per OS: Windows → Media Foundation (PowerShell), macOS → `afplay`, Linux → `ffplay` / `mpv` / `vlc` / `paplay` (first available).
2. Otherwise, `still-alive.txt` is used (one verse per line; blank lines and lines starting with `#` are ignored, max. 40) and the verses are chained with `wait:true` to give rhythm. The default anthem is original: it does not reproduce the copyrighted "Still Alive" lyrics.
3. Variables:
   - `GLADOS_SING_FILE` — path to an MP3 **or** to a lyrics TXT (takes priority).
   - `GLADOS_SING_AUDIO` — path to an alternative audio file.

`/glados-stop` stops both the audio and the spoken rendition.

Note: the TTS model only speaks; a real song requires the MP3.

https://5564899-jonathan-coulton-feat-ellen-mclain-glados.mp3.pm/

## Installation for other users

Distribution is **GitHub-only**; this plugin is not published on npm.

The repository is https://github.com/OWar77/opencode-glados-tts. It can be installed directly:

```sh
opencode plugin add github:OWar77/opencode-glados-tts
```

Alternatively, the contents can be cloned or extracted here:

```text
~/.config/opencode/plugins/glados/
```

OpenCode discovers it automatically; `opencode.jsonc` and `cli.json` do not need to be touched.

To pin a specific version, a tag or commit can be used:

```sh
opencode plugin add github:OWar77/opencode-glados-tts#v0.1.0
```

Afterwards, `/reload` is run in OpenCode (or a new session is started) to load `tui.ts`.

The `package.json` is kept because OpenCode reads the entry points (`"."` and `"./tui"`) from it; publishing it on npm is not required. It also has `"private": true` to prevent accidental publications.

**The Portal soundtrack MP3 is not included in public distributions:** it is copyrighted. The plugin works without it and uses the original anthem in `tui.ts`.

## Requirements and internals

- Python package: `glados-voice-mcp[cpu]` (voice based on `nimaid/GLaDOS-TTS`), installable on Windows, macOS and Linux.
- Models: ~125 MB, downloaded with `python -m glados_voice download-models` (on Windows they are stored in `%LOCALAPPDATA%\glados-voice\models`).
- Python: `GLADOS_PYTHON` is used, or the PATH executable (`python` on Windows, `python3` on macOS/Linux). The plugin's `python` option also works.
- Automatic setup: when the voice engine is first needed, the plugin checks the Python package and the model files. If anything is missing, it installs it automatically and shows a notice that the model download is about ~125 MB before starting it.
- Plugin: this folder, discovered automatically from `~/.config/opencode/plugins/`. There is no need to edit `opencode.jsonc` or `cli.json`.

After updating the plugin, `/reload` is run in OpenCode (or a new session is started) so the TUI loads the modified `tui.ts`.

## Optional configuration

Plugin options (in the plugin configuration, when a configuration with `options` is used):

- `announce` — `all` (default), `steps` (steps and thoughts) or `tools` (tools only).
- `paceMs` — milliseconds between phrases (default `1400`).
- `queueMax` — maximum phrases in the queue (default `3`).
- `autoInstall` — install the Python package and download the voice models automatically (default `true`; set to `false` to do it manually).

Environment variables:

- `GLADOS_PORT` — daemon port (default `18765`).
- `GLADOS_PYTHON` — path to the Python that has `glados-voice-mcp` installed.
- `GLADOS_AUTO_INSTALL` — set to `0`, `false`, `no` or `off` to disable automatic installation/download.

The daemon shuts down automatically after 10 minutes of inactivity and restarts automatically.

## Notes

- The voice models are trained in English; the phrases are intentionally written in English.
- The voice imitates a Portal character: personal and non-commercial use.
- To reinstall the models: `python -m glados_voice download-models`.
- To verify the voice manually: `python -m glados_voice say "Hello, test subject."`.
- Plugin license: **AGPL-3.0-only** (see `LICENSE`). Third-party voice models have their own personal, non-commercial license.
