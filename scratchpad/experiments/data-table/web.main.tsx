// The page's start. Served by `bun run beep scratch serve` at /experiments/data-table/; the app never loads it.
import { RegistryProvider } from "@effect/atom-react"

import * as React from "react"
import * as ReactDOMClient from "react-dom/client"

import { ThemeProvider } from "@inventory/ui/Theme.component"
import { TooltipProvider } from "@inventory/ui/components/tooltip"

import { DataTableScreen } from "./DataTable.screen.tsx"

import "./screen.css"

const root = document.getElementById("root")
if (root !== null) {
  ReactDOMClient.createRoot(root).render(
    <React.StrictMode>
      <RegistryProvider>
        <ThemeProvider>
          <TooltipProvider>
            <DataTableScreen />
          </TooltipProvider>
        </ThemeProvider>
      </RegistryProvider>
    </React.StrictMode>
  )
}
