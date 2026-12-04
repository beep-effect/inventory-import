/**
 * The reload action for a page whose signed-in member changed.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import { reloadStalePage } from "@inventory/access-web/Session/Session.atoms"
import { reloadAction } from "@inventory/client/Toast.browser"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"

import { staleFeedback } from "./Shell.atoms.ts"

/**
 * Said over a page that is no longer its member's (the browser's session became somebody else's, or ended), with the
 * one way on: Reload. The page under it stays as it was and sends nothing as whoever is signed in now.
 *
 * @category constructors
 */
export function StalePage() {
  const stale = useAtomValue(staleFeedback)
  const reload = useAtomSet(reloadStalePage)
  return O.match(stale, {
    onNone: () => null,
    onSome: (said) => (
      <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4">
        <Alert aria-live="assertive" className="pointer-events-auto max-w-md">
          <AlertTitle>{said.title}</AlertTitle>
          <AlertDescription>
            <p>{said.sentence}</p>
            <Button variant="outline" size="sm" onClick={() => reload()}>
              {reloadAction.label}
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    )
  })
}
