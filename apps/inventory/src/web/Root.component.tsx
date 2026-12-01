/**
 * The page as `web.main.tsx` draws it: the app inside the one atom registry a page has (`pageRegistry`), made by the same
 * `rootRegistry` the tests hold to its rules, with the app's API layer. The one thing not to break: there is no other
 * registry. `web.main.tsx` draws `Root` and makes none of its own, and a test reads it to say so.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"

import { ThemeProvider } from "@inventory/ui/Theme.component"
import { Toaster } from "@inventory/ui/components/sonner"
import { TooltipProvider } from "@inventory/ui/components/tooltip"

import { appLayer } from "@/lib/Api.runtime"
import { rootRegistry } from "@/lib/Root.atoms"

import App from "./App.component.tsx"

/**
 * The atoms' registry: everything a screen holds or reads is an atom in it (goals/atoms). One for the page's life, made
 * as the page's code loads, before anything is drawn.
 */
export const pageRegistry = rootRegistry({ api: appLayer })

/** The whole page: the app, its theme, its tooltips and its toasts, in the page's registry. */
export function Root() {
  return (
    <RegistryContext value={pageRegistry}>
      <ThemeProvider>
        <TooltipProvider delayDuration={300}>
          <App />
          {/* Top centre, under the bar: between a page's title and its buttons, so a message never covers the table's
              page controls or a confirm button. */}
          <Toaster position="top-center" offset={64} richColors closeButton />
        </TooltipProvider>
      </ThemeProvider>
    </RegistryContext>
  )
}
