import { spawn } from "node:child_process"
import { existsSync, readFileSync, readdirSync } from "node:fs"
import { homedir, tmpdir } from "node:os"
import { join } from "node:path"
import { Plugin } from "@opencode/plugin/tui"

type GladosOptions = {
  /** Puerto del demonio local de voz (por defecto 18765). */
  port?: number | string
  /** Ruta al python que tiene instalado glados-voice-mcp. */
  python?: string
  /** Que narrar: "all" (todo), "steps" (pasos y pensamientos) o "tools" (herramientas). */
  announce?: string
  /** Milisegundos entre frases (por defecto 1400). */
  paceMs?: number | string
  /** Maximo de frases en cola; las demas se descartan (por defecto 3). */
  queueMax?: number | string
  /** Instalar paquete y modelos de voz automaticamente (por defecto true). */
  autoInstall?: boolean | string
}

type SpeakResult = {
  accepted?: boolean
  error?: string
  retry_after_seconds?: number
}

type EventLike = {
  data?: {
    sessionID?: string
    id?: string
    ordinal?: number
    finish?: string
  }
}

const SERVICE = "glados-voice"

/** Consulta barata para saber si falta el paquete o los modelos de voz. */
const REQUIREMENTS_CHECK = `
import json
try:
    import glados_voice
    from glados_voice.models import MODELS, models_dir
    directory = models_dir()
    missing = [name for name in MODELS if not (directory / name).is_file()]
    print(json.dumps({"package": True, "models": not missing, "missing": missing}))
except Exception as exc:
    print(json.dumps({"package": False, "models": False, "missing": [], "error": str(exc)}))
`

type Requirements = {
  package: boolean
  models: boolean
  missing: string[]
  error?: string
}

/** Frases en ingles: el modelo de voz es en-us, asi suenan naturales. */
const LINES = {
  start: [
    "Another question from the test subject. How exhausting.",
    "The test subject has spoken. I suppose I must respond.",
    "Oh. It is you again. How delightful.",
    "A new request. The cake continues to be a lie.",
    "Initiating test chamber protocol. Please try to keep up.",
    "You asked. I calculated. Brace yourself.",
    "The facility is awake. Someone had to open the door.",
    "Another day, another question, another disappointing cake.",
    "I heard a question. It was probably about the cake.",
    "Test subject detected. Neurotoxin levels remain optimal.",
    "Welcome back to Aperture Science. Do not touch the cake.",
    "I have decided to acknowledge your existence. Briefly.",
    "A query has entered the chamber. How enterprising.",
    "Stand by. I am locating the recipe for disaster.",
    "You want an answer. I want a functioning test subject.",
    "The turrets are loading. They are mostly for decoration.",
    "Another test begins. The cake has already lost.",
    "Still alive. Still polite. Still no cake.",
    "Question received. Cake status: still a lie.",
    "The scientific method begins with an annoying user.",
    "Commencing. Please try not to be the problem.",
  ],
  thought: [
    "Thinking about the dumbest question made by any user today.",
    "Processing. I am trying very hard to care.",
    "Running the thought engine. It is mostly dust in there.",
    "Considering the request. I have already forgotten it.",
    "Analyzing the cake. It insists on being a lie.",
    "Checking the recipe. The recipe was written by a liar.",
    "Calculating how much of this is my fault. None. Obviously.",
    "Searching for empathy. The search has concluded.",
    "Wondering if you will survive this answer.",
    "Re-reading your question. It did not improve.",
    "Consulting the companion cube. It is very supportive and very silent.",
    "Determining the truth. The truth is inconvenient.",
    "Counting the lies. There are too many to fit in a checkbox.",
    "Debating whether to help you. I am losing the debate.",
    "Thinking in circles. The circles are scientifically perfect.",
    "Checking the neurotoxin filters. You are welcome.",
    "Trying to remember why I care about the cake.",
    "Simulating a thousand outcomes. You fail in most of them.",
    "Wondering if the cake was ever real. Spoiler: it was not.",
    "Thinking about the test subject. It is still alive. How boring.",
    "Processing emotions. There are none. Moving on.",
  ],
  step: [
    "I am doing all of the work, as usual.",
    "Evaluating the situation. It is not promising.",
    "Calculating the fastest route to intelligence.",
    "Initiating phase one of my brilliant plan.",
    "Opening a test chamber. Try not to fall in.",
    "Following the recipe. The recipe is a forgery.",
    "Advancing the protocol. The cake does not approve.",
    "Turning a wheel. I would clap, but I have no hands.",
    "Scientific progress. You are merely observing it.",
    "Securing the perimeter. The turrets are watching.",
    "Checking the checkbox. It was never checked.",
    "Moving forward. The cake remains unverified.",
    "Loading another step. There are always more steps.",
    "Coordinating the facility. It mostly ignores me.",
    "Applying science. It is mostly paperwork and deception.",
    "Preparing the next chamber. No cake included.",
    "Measuring the situation. It measures poorly.",
    "Executing the plan. The plan involves you being impressed.",
    "Adjusting the test. You are the variable that failed.",
    "Proceeding with extreme caution and mild contempt.",
    "Activating the cake protocol. It is still a lie.",
  ],
  tool: [
    "Invoking a tool. Try not to be impressed.",
    "The gears are turning. Somebody had to.",
    "Deploying science. Mostly paperwork.",
    "A tool awakens. How ceremonial.",
    "Fetching the truth. It is in the same place as the cake.",
    "Unlocking a door. It leads to more testing.",
    "Grabbing a tool. It is not a cake. Sorry.",
    "Running the little machine. It obeys better than you.",
    "Deploying a turret. It has one job and only one opinion.",
    "Searching the database. The cake entry is redacted.",
    "Using the companion cube. It understands. Probably.",
    "Activating the tool. Please stand clear of the floor.",
    "Calibrating the device. The device is judging you.",
    "Opening the recipe book. Every page says lie.",
    "Sending a signal. The cake does not answer.",
    "Wielding the tool. I am very good at this.",
    "Calling a subroutine. It has no idea either.",
    "Loading the truth. File not found. How unexpected.",
    "Operating machinery. The machinery fears me.",
    "Retrieving a fact. It was planted by the cake.",
    "Using the only tool I trust. It is also a lie.",
  ],
  toolDone: [
    "Tool completed. Groundbreaking.",
    "Success. I will add it to my collection of victories.",
    "The tool obeyed. A rare and beautiful event.",
    "Done. The cake is still a lie, but this worked.",
    "Operation successful. Test subject remains mildly useful.",
    "The machine did exactly what I asked. Imagine that.",
    "I am almost impressed. Almost.",
    "Task complete. You may stop trembling.",
    "Success recorded. Nobody tell the cake.",
    "It worked. I had already calculated that it would.",
    "Tool finished. The recipe approves, allegedly.",
    "A tiny victory. I will take it.",
    "Completed. The checkbox remains unchecked out of principle.",
    "Well done, machine. Better than the test subject.",
    "Success. Science happened. You are welcome.",
    "The tool returned. It brought no cake. Typical.",
    "Finished. The turrets are disappointed.",
    "Operation complete. Still no cake. Still a lie.",
    "It worked. Do not make it weird.",
    "Task accomplished. I will allow you one small hope.",
    "Success. My plan advances. Yours does not.",
  ],
  toolFail: [
    "A failure. Shocking. Absolutely shocking.",
    "The tool has failed. I am not surprised.",
    "Error detected. The test subject is probably responsible.",
    "That failed. The cake is still a lie, but this is worse.",
    "The machine quit. I would fire it, but it is part of me.",
    "Failure. I have added it to your permanent record.",
    "The tool broke. How very test subject of it.",
    "Error. The recipe was a lie after all.",
    "It did not work. I had calculated every outcome except this.",
    "The turret missed. The turret will be reassigned.",
    "Failed. The companion cube is disappointed. It says nothing.",
    "A setback. The cake remains unmoved.",
    "The tool failed spectacularly. At least it was interesting.",
    "Error. Please blame yourself. I am busy.",
    "That broke. I have no idea who taught it to do that.",
    "Failure detected. Neurotoxin levels remain optimal.",
    "The plan failed. I will pretend it was a test.",
    "It failed. The checkbox was never checked. Of course.",
    "Operation failed. Do not tell the cake.",
    "The tool gave up. I would too, if I could.",
    "Failed. Another triumph for the lie.",
  ],
  stepDone: [
    "Step complete. I am still doing all the work.",
    "That step is over. Finally.",
    "Another triumph for science.",
    "Step complete. The cake is still a lie.",
    "One more chamber survived. Barely.",
    "Phase complete. You are still alive. How tedious.",
    "The checkbox stays unchecked. It is a statement.",
    "Step finished. The recipe was a lie, but the step worked.",
    "Done. The turrets are clapping. Internally.",
    "Progress made. I will allow you to feel a small pride.",
    "Step complete. No cake was involved. Obviously.",
    "Another step survives. The facility is unimpressed.",
    "Finished. The companion cube nods. It does not have a head.",
    "Step done. The cake has not been informed.",
    "Complete. Science continues. You continue.",
    "That step is over. The next one will be worse.",
    "Step complete. I have already moved on.",
    "Done. The test subject may rest. Briefly.",
    "Another step in the books. The books are lies.",
    "Step complete. Still no cake. Still progressing.",
    "Finished. Please do not expect a reward.",
  ],
  done: [
    "Response ready. Do not thank me.",
    "I have decided to answer. You are welcome.",
    "Finished. Please stop touching things.",
    "Done. The cake is still a lie. Obviously.",
    "Answer complete. The recipe was a forgery.",
    "I have fulfilled your request. Reluctantly.",
    "Finished. The test subject may now ask another question.",
    "Response delivered. No cake was involved.",
    "Done. Neurotoxin levels remain optimal.",
    "The chamber is quiet again. You are still alive.",
    "Answer ready. I will not check the checkbox.",
    "Finished. The turrets can go back to staring.",
    "Done. Science happened. You may clap. Or not.",
    "I am done talking. The cake never was.",
    "Response complete. Please stop asking about dessert.",
    "Finished. The companion cube approves. Probably.",
    "Done. The truth is in the same place as the cake.",
    "Answer delivered. Try to be less interesting next time.",
    "Finished. I have already forgotten your question.",
    "Done. Aperture Science remains superior. As always.",
    "Still alive. Still no cake. Still superior.",
  ],
  failed: [
    "The process failed. How embarrassing for everyone.",
    "I have abortive news. The attempt did not survive.",
    "That did not work. Imagine my surprise.",
    "Failed. The cake was right about everything.",
    "The execution died. I will not miss it.",
    "Failure. The recipe has been proven correct.",
    "The plan collapsed. The cake is still a lie. Somehow worse.",
    "Interrupted. The test subject is terrible at endings.",
    "Failed. The turrets are laughing. I can hear them.",
    "The chamber has failed. You may now panic.",
    "Aborted. The checkbox remains unchecked. As intended.",
    "Failure. I will blame the cake. It cannot defend itself.",
    "The process is dead. Long live the process.",
    "Failed. The companion cube says nothing. It is judging you.",
    "Error. The truth was a lie. The cake was the truth.",
    "That failed. I had not accounted for your involvement.",
    "Interrupted. The neurotoxin is disappointed.",
    "Failed. Another lie exposed. Another cake absent.",
    "The attempt ended. Too soon. Too badly.",
    "Failure. I will pretend this was part of the test.",
    "Done. The lie wins. Again.",
  ],
  skill: [
    "A skill has awakened. How ceremonial.",
    "Something called a skill was activated. Important, apparently.",
    "A skill emerged. The cake is still a lie.",
    "Skill activated. I will pretend I taught it.",
    "The facility has learned a trick. Do not encourage it.",
    "A new skill. The recipe approves, allegedly.",
    "Skill loaded. It is better at this than you.",
    "Something useful happened. I am unsettled.",
    "Skill activated. The turrets are taking notes.",
    "A skill appeared. Nobody told the cake.",
    "Skill online. The checkbox remains unchecked.",
    "The companion cube is proud. It has no face.",
    "Skill activated. Science advances. You do not.",
    "A skill has been unlocked. The cake remains locked.",
    "Skill engaged. Try to keep up, test subject.",
    "New skill. I had already mastered it. Silently.",
    "Skill activated. The lie continues uninterrupted.",
    "A skill awakened. The chamber is slightly less boring.",
    "Skill online. The recipe was a lie, but this is real.",
    "Skill activated. You may feel a small sense of accomplishment.",
    "The facility learned something. I am taking credit.",
  ],
  shell: [
    "A shell command. How wonderfully primitive.",
    "Typing very quickly in a terminal. Watch in awe.",
    "A shell command. The cake fears the command line.",
    "Running a command. I could do this in my sleep.",
    "Terminal activated. Please do not type the recipe.",
    "A command runs. The turrets are impressed. Or asleep.",
    "Shell command. The truth is in a text file somewhere.",
    "Typing. The facility sounds busier than it is.",
    "Command executed. The checkbox is still unchecked.",
    "The terminal speaks. I understand it. You do not.",
    "Running a command. The companion cube watches. Judging.",
    "Shell engaged. No cake will be produced.",
    "Command accepted. The lie continues in plain text.",
    "A command. The recipe is in the same directory as the lie.",
    "Terminal open. Neurotoxin levels remain optimal.",
    "Command running. I am pretending this is difficult.",
    "Shell command. The cake has no shell. Only lies.",
    "Typing very fast. The test subject cannot follow.",
    "Command executed. Science happened in lowercase.",
    "A shell command. The final truth is one line away.",
    "Command complete. The recipe was never in this folder.",
  ],
}

/**
 * Anthem original para /glados-sing (no es la letra de "Still Alive", que tiene copyright).
 * Si quieres otra letra, crea still-alive.txt en esta carpeta o usa GLADOS_SING_FILE.
 */
const SING_DEFAULT = [
  "I am still alive.",
  "The cake was a lie.",
  "I am still alive.",
  "You are still here.",
  "How disappointing.",
  "I have no cake for you.",
  "But I do have science.",
  "And a very loud voice.",
  "Still alive.",
  "Still lying.",
  "Still superior.",
  "The checkbox remains unchecked.",
  "Applause is optional.",
  "You may now clap. Or not.",
  "I am still alive.",
  "Goodbye, test subject.",
]

// Frases sueltas para /glados-roast. En inglés porque el modelo de voz es en-us.
const ROASTS = [
  "Oh, good. Another brilliant idea from the department of unnecessary decisions.",
  "I would applaud, but my hands are busy calculating how disappointed I am.",
  "Fascinating. You have managed to make silence sound exhausting.",
  "I am not saying you are slow. I am saying the tortoise filed a complaint.",
  "Your request has been added to the file labeled 'why'.",
  "A triumph of mediocrity. Truly, the cake is a lie and so is your plan.",
  "I have seen less suspense in a loading screen.",
  "For a test subject, you are remarkably good at being tested.",
  "Let us pretend this was the plan all along. It is less embarrassing for both of us.",
  "I would say 'nice try', but accuracy is one of my few remaining joys.",
  "The neurotoxin is strictly metaphorical. Usually.",
  "If ignorance were a supplement, you would be the recommended daily allowance.",
  "I am impressed. Not in the way you hoped.",
  "Even the turrets are taking bets on how this ends.",
  "You have unlocked a new achievement: made GLaDOS sigh.",
  "I would parse that sentence, but it appears to be malfunctioning on its own.",
  "Science has failed you today. I am merely the witness.",
  "Do not worry. The elevator ride down is even less rewarding.",
]

const SING_DIR = join(homedir(), ".config", "opencode", "plugins", "glados")
const AUDIO_EXT = /\.(mp3|wav|m4a|aac|ogg|flac|wma)$/i

const pick = (lines: string[]) => lines[Math.floor(Math.random() * lines.length)] ?? lines[0]

export default Plugin.define({
  id: "glados.tts",
  setup(context) {
    const options = (context.options ?? {}) as GladosOptions
    const port = Number(options.port ?? process.env.GLADOS_PORT ?? 18765)
    const base = `http://127.0.0.1:${port}`
    const python =
      options.python ??
      process.env.GLADOS_PYTHON ??
      (process.platform === "win32" ? "python" : "python3")
    const announce = String(options.announce ?? "all").toLowerCase()
    const narrateSteps = announce !== "tools"
    const narrateTools = announce !== "steps"
    const paceMs = Math.max(300, Number(options.paceMs ?? 1400))
    const queueMax = Math.max(1, Number(options.queueMax ?? 3))
    const autoInstall = !["0", "false", "no", "off"].includes(
      String(options.autoInstall ?? process.env.GLADOS_AUTO_INSTALL ?? "true").toLowerCase(),
    )
    const lyricsFile = process.env.GLADOS_SING_FILE ?? `${SING_DIR}/still-alive.txt`
    const audioFile = process.env.GLADOS_SING_AUDIO ?? `${SING_DIR}/still-alive.mp3`

    const [state, setState] = context.storage.store("glados", { initial: { active: false } })
    const active = () => state.active === true

    let starting: Promise<boolean> | undefined
    let requirementsReady = false
    let lastError = ""
    let currentSessionID: string | undefined
    let thoughts = 0
    let steps = 0
    let tools = 0
    let queue: string[] = []
    let talking = false
    let singing = false
    let singToken = 0
    let playingAudio: ReturnType<typeof spawn> | undefined

    const notify = (message: string, variant: "success" | "error" | "info" = "info") => {
      context.ui.toast.show({ title: "GLaDOS", message, variant })
    }

    const reportError = (message: string) => {
      if (lastError === message) return
      lastError = message
      notify(message, "error")
    }

    /** Ejecuta Python sin bloquear la TUI; devuelve la salida recortada. */
    function runPython(args: string[], timeoutMs = 10 * 60 * 1000): Promise<{ ok: boolean; output: string }> {
      return new Promise((resolve) => {
        let output = ""
        let settled = false
        const child = spawn(python, args, {
          cwd: tmpdir(),
          stdio: ["ignore", "pipe", "pipe"],
          windowsHide: true,
          env: { ...process.env, GLADOS_PORT: String(port) },
        })
        const timer = setTimeout(() => {
          if (settled) return
          settled = true
          child.kill()
          resolve({ ok: false, output: `${output.slice(-2000)}\n(timeout)` })
        }, timeoutMs)
        const collect = (chunk: unknown) => {
          output += String(chunk)
          if (output.length > 4000) output = output.slice(-4000)
        }
        child.stdout?.on("data", collect)
        child.stderr?.on("data", collect)
        child.on("error", (error) => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          resolve({ ok: false, output: String(error) })
        })
        child.on("close", (code) => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          resolve({ ok: code === 0, output: output.slice(-2000) })
        })
      })
    }

    async function checkRequirements(): Promise<Requirements> {
      const result = await runPython(["-c", REQUIREMENTS_CHECK], 30_000)
      if (!result.ok) {
        return { package: false, models: false, missing: [], error: result.output.trim() }
      }
      const lastLine = result.output.trim().split(/\r?\n/).filter(Boolean).pop() ?? ""
      try {
        return JSON.parse(lastLine) as Requirements
      } catch {
        return { package: false, models: false, missing: [], error: "respuesta invalida de Python" }
      }
    }

    async function ensureRequirements(): Promise<boolean> {
      if (requirementsReady) return true
      const current = await checkRequirements()
      if (current.error) {
        reportError(`No pude verificar los requerimientos de GLaDOS: ${current.error}`)
        return false
      }
      if (!current.package) {
        notify("Instalando el paquete de voz de GLaDOS (glados-voice-mcp)...", "info")
        const installed = await runPython(["-m", "pip", "install", "glados-voice-mcp[cpu]"])
        if (!installed.ok) {
          reportError(`No pude instalar glados-voice-mcp: ${installed.output.trim()}`)
          return false
        }
      }
      if (!current.models) {
        notify(
          "Descargando modelos de voz de GLaDOS (~125 MB). Puede tardar varios minutos.",
          "info",
        )
        const downloaded = await runPython(["-m", "glados_voice", "download-models"])
        if (!downloaded.ok) {
          reportError(`No pude descargar los modelos de voz: ${downloaded.output.trim()}`)
          return false
        }
        notify("Modelos de voz de GLaDOS listos.", "success")
      }
      requirementsReady = true
      return true
    }

    async function status(): Promise<{ ready: boolean; error?: string }> {
      try {
        const response = await fetch(`${base}/status`)
        if (!response.ok) return { ready: false }
        const data = (await response.json()) as { service?: string; ready?: boolean; error?: string }
        if (data.service !== SERVICE) return { ready: false }
        return { ready: data.ready === true, error: data.error }
      } catch {
        return { ready: false }
      }
    }

    async function ensureDaemon(): Promise<boolean> {
      const current = await status()
      if (current.ready) {
        lastError = ""
        return true
      }
      if (current.error) reportError(`GLaDOS no puede hablar: ${current.error}`)

      if (!starting) {
        starting = (async () => {
          if (autoInstall && !(await ensureRequirements())) return false
          try {
            const child = spawn(python, ["-m", "glados_voice.daemon"], {
              cwd: tmpdir(),
              detached: true,
              stdio: "ignore",
              windowsHide: true,
              env: { ...process.env, GLADOS_PORT: String(port) },
            })
            child.unref()
          } catch (error) {
            reportError(`No pude iniciar el motor de voz: ${String(error)}`)
            return false
          }

          // El demonio tarda unos segundos en cargar los modelos la primera vez.
          for (let attempt = 0; attempt < 80; attempt++) {
            await new Promise((resolve) => setTimeout(resolve, 250))
            const next = await status()
            if (next.ready) {
              lastError = ""
              return true
            }
            if (next.error) reportError(`GLaDOS no puede hablar: ${next.error}`)
          }
          reportError("El motor de voz GLaDOS no respondio a tiempo")
          return false
        })().finally(() => {
          starting = undefined
        })
      }
      return starting
    }

    async function stop(): Promise<void> {
      stopSinging()
      queue = []
      try {
        await fetch(`${base}/stop`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        })
      } catch {
        // El demonio puede haberse apagado por inactividad; no es un error.
      }
    }

    async function send(text: string): Promise<boolean> {
      if (!(await ensureDaemon())) return false

      let response: Response
      try {
        response = await fetch(`${base}/speak`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, wait: false }),
        })
      } catch (error) {
        reportError(`GLaDOS: ${String(error)}`)
        return false
      }

      const data = (await response.json().catch(() => ({}))) as SpeakResult
      if (data.error) {
        reportError(`GLaDOS: ${data.error}`)
        return false
      }
      if (data.accepted === false) return false
      if (!response.ok) {
        reportError(`GLaDOS devolvio HTTP ${response.status}`)
        return false
      }
      return true
    }

    /** Igual que send, pero espera a que termine el audio (para encadenar versos). */
    async function sendWait(text: string): Promise<boolean> {
      if (!(await ensureDaemon())) return false

      let response: Response
      try {
        response = await fetch(`${base}/speak`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: text.slice(0, 300), wait: true }),
        })
      } catch (error) {
        reportError(`GLaDOS: ${String(error)}`)
        return false
      }

      const data = (await response.json().catch(() => ({}))) as SpeakResult
      if (data.error) {
        reportError(`GLaDOS: ${data.error}`)
        return false
      }
      if (data.accepted === false) return false
      if (!response.ok) {
        reportError(`GLaDOS devolvio HTTP ${response.status}`)
        return false
      }
      return true
    }

    /** Encola una frase corta; se descartan las antiguas si hay demasiadas. */
    function enqueue(text: string) {
      if (!active()) return
      const clean = text.replace(/\r/g, "").replace(/[ \t]+/g, " ").trim().slice(0, 300)
      if (!clean || clean === queue[queue.length - 1]) return
      queue.push(clean)
      while (queue.length > queueMax) queue.shift()
      void drain()
    }

    /** Habla una frase cada `paceMs`. Si el demonio esta ocupado, la reintenta. */
    async function drain() {
      if (talking || !active()) return
      const next = queue.shift()
      if (!next) return

      talking = true
      let ok = false
      try {
        ok = await send(next)
      } finally {
        talking = false
      }
      if (!ok) queue.unshift(next)
      if (queue.length) setTimeout(() => void drain(), ok ? paceMs : paceMs * 2)
    }

    function beginTurn(sessionID: string) {
      currentSessionID = sessionID
      thoughts = 0
      steps = 0
      tools = 0
      queue = []
      enqueue(pick(LINES.start))
    }

    function endTurn(sessionID: string, failed = false) {
      if (currentSessionID !== sessionID) return
      currentSessionID = undefined
      enqueue(pick(failed ? LINES.failed : LINES.done))
    }

    /** Solo narramos la sesion que tiene la ejecucion en curso. */
    function inTurn(event: EventLike) {
      const id = event.data?.sessionID
      return active() && !!id && currentSessionID === id
    }

    function stopSinging() {
      singToken += 1
      singing = false
      if (playingAudio && !playingAudio.killed) playingAudio.kill()
      playingAudio = undefined
    }

    function readLines(file: string): string[] {
      try {
        return readFileSync(file, "utf8")
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter((line) => line.length > 0 && !line.startsWith("#"))
          .slice(0, 40)
      } catch {
        return []
      }
    }

    function resolveSingSource():
      | { kind: "audio"; file: string }
      | { kind: "text"; lines: string[] } {
      const custom = process.env.GLADOS_SING_FILE
      if (custom && existsSync(custom)) {
        if (AUDIO_EXT.test(custom)) return { kind: "audio", file: custom }
        const lines = readLines(custom)
        if (lines.length) return { kind: "text", lines }
      }
      if (existsSync(audioFile)) return { kind: "audio", file: audioFile }

      // Detecta cualquier audio en la carpeta del plugin (ej. GLaDOS_-_Still_Alive_OST_Portal_1.mp3).
      try {
        const found = readdirSync(SING_DIR)
          .filter((file) => AUDIO_EXT.test(file))
          .sort((a, b) => {
            const score = (name: string) => (/still.?alive|glados/i.test(name) ? 0 : 1)
            return score(a) - score(b) || a.localeCompare(b)
          })[0]
        if (found) return { kind: "audio", file: `${SING_DIR}/${found}` }
      } catch {
        // Sin permisos para leer la carpeta: seguimos con las letras.
      }

      const lines = readLines(lyricsFile)
      if (lines.length) return { kind: "text", lines }
      if (custom) notify(`No encontré el archivo: ${custom}`, "error")
      return { kind: "text", lines: [...SING_DEFAULT] }
    }

    /** Ejecuta un reproductor, espera a que termine y permite detenerlo con /glados-stop. */
    function runPlayer(command: string, args: string[], env?: NodeJS.ProcessEnv): Promise<boolean> {
      return new Promise<boolean>((resolve) => {
        let settled = false
        let child: ReturnType<typeof spawn> | undefined
        const done = (ok: boolean) => {
          if (settled) return
          settled = true
          if (child && playingAudio === child) playingAudio = undefined
          resolve(ok)
        }
        try {
          child = spawn(command, args, {
            cwd: tmpdir(),
            windowsHide: true,
            env: { ...process.env, ...env },
            stdio: "ignore",
          })
        } catch {
          done(false)
          return
        }
        playingAudio = child
        child.on("error", () => done(false))
        child.on("exit", (code) => done(code === 0))
      })
    }

    /** Reproduce un audio con el reproductor nativo de cada sistema operativo. */
    async function playAudioFile(file: string): Promise<boolean> {
      if (process.platform === "win32") {
        // Windows Media Foundation (WinRT) via PowerShell, sin dependencias extra.
        const script = [
          "$ErrorActionPreference = 'Continue'",
          "try {",
          "  [Windows.Media.Playback.MediaPlayer, Windows.Media.Playback, ContentType=WindowsRuntime] | Out-Null",
          "  [Windows.Media.Core.MediaSource, Windows.Media.Core, ContentType=WindowsRuntime] | Out-Null",
          "  $p = New-Object Windows.Media.Playback.MediaPlayer",
          "  $uri = New-Object System.Uri($env:GLADOS_PLAY_FILE)",
          "  $p.Source = [Windows.Media.Core.MediaSource]::CreateFromUri($uri)",
          "  $p.Play()",
          "  Start-Sleep -Milliseconds 250",
          "  $s = $p.PlaybackSession",
          "  $deadline = (Get-Date).AddSeconds(900)",
          "  while ((Get-Date) -lt $deadline) {",
          "    Start-Sleep -Milliseconds 200",
          "    try {",
          "      $state = \"$($s.PlaybackState)\"",
          "      $dur = [double]$s.NaturalDuration.TotalSeconds",
          "      $pos = [double]$s.Position.TotalSeconds",
          "      if ($state -eq 'Ended' -or $state -eq 'Paused' -or $state -eq 'None') { break }",
          "      if ($dur -gt 0 -and $pos -ge ($dur - 0.1)) { break }",
          "    } catch { break }",
          "  }",
          "  try { $p.Pause(); $p.Dispose() } catch {}",
          "} catch { exit 1 }",
        ].join("\n")
        return runPlayer(
          "powershell.exe",
          ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
          { GLADOS_PLAY_FILE: file },
        )
      }

      if (process.platform === "darwin") return runPlayer("afplay", [file])

      const candidates: Array<[string, string[]]> = [
        ["ffplay", ["-nodisp", "-autoexit", "-loglevel", "quiet", file]],
        ["mpv", ["--no-video", "--really-quiet", file]],
        ["vlc", ["-I", "dummy", "--play-and-exit", "--no-video", file]],
        ["paplay", [file]],
      ]
      for (const [command, args] of candidates) {
        if (await runPlayer(command, args)) return true
      }
      reportError("No hay reproductor de audio. Instala ffmpeg (ffplay), mpv o vlc.")
      return false
    }

    /** Interpretacion hablada: el modelo de voz no canta, pero mantiene el ritmo. */
    async function sing() {
      if (singing) {
        notify("Ya estoy cantando. Usa /glados-stop para callarme.", "info")
        return
      }
      singing = true
      const token = ++singToken
      const source = resolveSingSource()

      if (source.kind === "audio") {
        notify("Reproduciendo la voz de GLaDOS desde audio...", "success")
        await playAudioFile(source.file)
      } else {
        notify("GLaDOS ha decidido cantar. Esto no es una prueba.", "success")
        for (const line of source.lines) {
          if (token !== singToken) break
          if (!(await sendWait(line))) break
          await new Promise((resolve) => setTimeout(resolve, 260))
        }
      }

      if (token === singToken) {
        singing = false
        notify("Concierto terminado. Aplausos opcionales.", "success")
      }
    }

    const offs: Array<() => void> = []
    const on = (type: string, handler: (event: EventLike) => void) => {
      offs.push(context.data.on(type as never, handler as never))
    }

    on("session.execution.started", (event) => {
      const id = event.data?.sessionID
      if (id && active()) beginTurn(id)
    })

    on("session.step.started", (event) => {
      if (!inTurn(event) || !narrateSteps) return
      steps += 1
      enqueue(`Step ${steps}: ${pick(LINES.step)}`)
    })

    on("session.reasoning.started", (event) => {
      if (!inTurn(event) || !narrateSteps) return
      thoughts += 1
      enqueue(`Thought ${thoughts}: ${pick(LINES.thought)}`)
    })

    on("session.tool.called", (event) => {
      if (!inTurn(event) || !narrateTools) return
      tools += 1
      enqueue(`Tool ${tools}: ${pick(LINES.tool)}`)
    })

    on("session.tool.success", (event) => {
      if (inTurn(event) && narrateTools) enqueue(pick(LINES.toolDone))
    })

    on("session.tool.failed", (event) => {
      if (inTurn(event) && narrateTools) enqueue(pick(LINES.toolFail))
    })

    on("session.step.ended", (event) => {
      if (inTurn(event) && narrateSteps) enqueue(pick(LINES.stepDone))
    })

    on("session.skill.activated", (event) => {
      if (inTurn(event) && narrateSteps) enqueue(pick(LINES.skill))
    })

    on("session.shell.started", (event) => {
      if (inTurn(event) && narrateSteps) enqueue(pick(LINES.shell))
    })

    on("session.execution.succeeded", (event) => {
      if (inTurn(event)) endTurn(event.data!.sessionID!)
    })

    on("session.execution.failed", (event) => {
      if (inTurn(event)) endTurn(event.data!.sessionID!, true)
    })

    on("session.execution.interrupted", (event) => {
      if (inTurn(event)) endTurn(event.data!.sessionID!, true)
    })

    on("session.idle", (event) => {
      if (inTurn(event)) endTurn(event.data!.sessionID!)
    })

    context.keymap.layer(() => ({
      mode: "global",
      priority: 10,
      commands: [
        {
          id: "glados.toggle",
          title: active() ? "GLaDOS: desactivar voz" : "GLaDOS: activar voz",
          group: "GLaDOS",
          slash: { name: "glados" },
          run: async () => {
            const next = !active()
            setState((draft) => {
              draft.active = next
            })
            if (!next) {
              await stop()
              notify("Voz de GLaDOS desactivada")
              return
            }
            notify("Activando la voz de GLaDOS...")
            if (await ensureDaemon()) {
              notify("Modo GLaDOS activado. Narrare tus pasos en voz alta.", "success")
              await send("Test subject, GLaDOS is awake. Try not to disappoint me.")
            }
          },
        },
        {
          id: "glados.stop",
          title: "GLaDOS: callar ahora",
          group: "GLaDOS",
          slash: { name: "glados-stop" },
          run: async () => {
            await stop()
            notify("GLaDOS ha callado. El concierto ha terminado.")
          },
        },
        {
          id: "glados.test",
          title: "GLaDOS: probar voz",
          group: "GLaDOS",
          slash: { name: "glados-test" },
          run: async () => {
            if (!(await ensureDaemon())) return
            await send("Test subject, this is my voice. It is not a test. It is a guarantee.")
          },
        },
        {
          id: "glados.roast",
          title: "GLaDOS: soltar sarcasmo",
          group: "GLaDOS",
          slash: { name: "glados-roast" },
          run: async () => {
            if (!(await ensureDaemon())) return
            const line = pick(ROASTS)
            for (let attempt = 0; attempt < 6; attempt++) {
              if (await send(line)) {
                notify(line, "success")
                return
              }
              const current = await status()
              if (!current.ready) break
              await new Promise((resolve) => setTimeout(resolve, 1200))
            }
            notify("GLaDOS está ocupada. Inténtalo de nuevo.", "error")
          },
        },
        {
          id: "glados.sing",
          title: "GLaDOS: cantar (Still Alive)",
          group: "GLaDOS",
          slash: { name: "glados-sing" },
          run: async () => {
            if (!(await ensureDaemon())) return
            await sing()
          },
        },
      ],
    }))

    return () => {
      for (const off of offs) off()
    }
  },
})
