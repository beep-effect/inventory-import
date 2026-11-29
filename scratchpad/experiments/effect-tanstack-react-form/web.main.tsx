// The page's start. Served by `bun run scratch:serve experiments/effect-tanstack-react-form` on its own port; the app never loads it.
import { RegistryProvider } from "@effect/atom-react"
import { ThemeProvider } from "@inventory/ui/Theme"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { ItemEditorScreen } from "./ItemEditor.screen.tsx"
import "./screen.css"

const root = document.getElementById("root")
if (root !== null) {
  createRoot(root).render(
    <StrictMode>
      <RegistryProvider>
        <ThemeProvider>
          <ItemEditorScreen />
        </ThemeProvider>
      </RegistryProvider>
    </StrictMode>
  )
}
