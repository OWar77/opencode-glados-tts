import { Plugin } from "@opencode/plugin"

// Parte servidor: mantiene el paquete descubrible desde la carpeta global de
// plugins y permite que OpenCode cargue tambien la parte TUI (tui.ts).
export default Plugin.define({
  id: "glados",
  setup() {},
})
