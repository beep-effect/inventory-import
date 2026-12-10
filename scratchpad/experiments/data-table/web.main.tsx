/**
 * Mounts the data table in the experiment's page.
 *
 * @packageDocumentation
 */

import { RegistryProvider } from "@effect/atom-react"
import * as O from "effect/Option"

import * as React from "react"
import * as ReactDOMClient from "react-dom/client"

import { ThemeProvider } from "@inventory/ui/Theme.component"
import { TooltipProvider } from "@inventory/ui/components/tooltip"

import { DataTableScreen } from "./DataTableScreen.screen.tsx"

import "./screen.css"

const root = O.fromNullishOr(document.getElementById("root"))
if (O.isSome(root)) {
  ReactDOMClient.createRoot(root.value).render(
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
