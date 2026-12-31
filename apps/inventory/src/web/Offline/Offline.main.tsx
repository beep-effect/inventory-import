/**
 * Start the static workspace without mounting the online session or telemetry.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import * as O from "effect/Option"

import * as ReactDOMClient from "react-dom/client"

import { browserWindow } from "@beep/browser/Window"

import { ThemeProvider } from "@inventory/ui/Theme.component"

import { enterWorkspace, localRegistry, startPage } from "./Offline.runtime.ts"
import { Offline } from "./Offline.screen.tsx"

import "../index.css"

O.map(browserWindow(), (page) => {
  // The browser gives a service worker and the private files to a secure page only.
  if (!page.isSecureContext) return
  O.map(O.fromNullOr(page.document.getElementById("root")), (root) => {
    ReactDOMClient.createRoot(root).render(
      <RegistryContext value={localRegistry}>
        <ThemeProvider>
          <Offline onRetry={() => enterWorkspace(page)} />
        </ThemeProvider>
      </RegistryContext>
    )
    startPage(page)
  })
})
