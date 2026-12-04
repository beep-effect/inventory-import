// The page's start. Served by `bun run beep scratch serve` at /experiments/data-table/; the app never loads it.
import { RegistryProvider } from "@effect/atom-react"

import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import { ThemeProvider } from "@inventory/ui/Theme.component"

import { DataTableScreen } from "./DataTable.screen.tsx"

import "./screen.css"

const root = document.getElementById("root")
if (root !== null) {
  createRoot(root).render(
    <StrictMode>
      <RegistryProvider>
        <ThemeProvider>
          <DataTableScreen />
        </ThemeProvider>
      </RegistryProvider>
    </StrictMode>
  )
}
