// The page's start. Served by `bun run beep scratch serve` at /experiments/data-table/; the app never loads it.
import { RegistryProvider } from "@effect/atom-react"

import * as React from "react"
import * as ReactDOMClient from "react-dom/client"

import { ThemeProvider } from "@inventory/ui/Theme.component"
import { TooltipProvider } from "@inventory/ui/components/tooltip"

import { itemsKeep } from "./DataTable.atoms.ts"
import { DataTableScreen } from "./DataTable.screen.tsx"
import { TableKeep } from "./table/TableAddress.ts"

import "./screen.css"

const root = document.getElementById("root")
if (root !== null) {
  ReactDOMClient.createRoot(root).render(
    <React.StrictMode>
      {/* The items table keeps its query and view in the address, as today's Items page: a reload shows the same rows. */}
      <RegistryProvider initialValues={[[itemsKeep, TableKeep.cases.Address.make({ prefix: "" })]]}>
        <ThemeProvider>
          <TooltipProvider>
            <DataTableScreen />
          </TooltipProvider>
        </ThemeProvider>
      </RegistryProvider>
    </React.StrictMode>
  )
}
