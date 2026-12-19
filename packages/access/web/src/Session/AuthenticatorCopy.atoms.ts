/**
 * {@link ClipboardScope} limits a clipboard action to the private material on screen.
 *
 * @packageDocumentation
 */

import * as ScopedAtom from "@effect/atom-react/ScopedAtom"
import * as Effect from "effect/Effect"
import * as Redacted from "effect/Redacted"
import * as Atom from "effect/reactivity/Atom"

/**
 * Copy only in response to the person's click and discard the result with its control.
 *
 * @category constants
 */
export const ClipboardScope = ScopedAtom.make((secret: Redacted.Redacted<string>) =>
  Atom.fn(() =>
    Effect.tryPromise({
      try: () => navigator.clipboard.writeText(Redacted.value(secret)),
      catch: () => undefined
    })
  )
)
