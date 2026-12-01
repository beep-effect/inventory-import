/**
 * A failure drawn as a toast, in `sayError`'s words: its title, the sentence under it and, on a line of its own, the
 * reference of a failure on our side. The rule this file protects: a toast says what `sayError` says and nothing else,
 * an interrupt draws none, and a chunk that did not load carries the Reload button, which reloads only when pressed.
 *
 * @packageDocumentation
 */

import type * as Cause from "effect/Cause"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { toast } from "sonner"

import { ChunkNotLoaded } from "./Chunk.browser.ts"
import { failureOf, referenceLine, sayError } from "./SayError.rules.ts"

/**
 * The button that goes with `newerVersion`: it reloads the page when pressed, and only then. Saved progress brings the
 * person back to their step.
 */
export const reloadAction: { readonly label: string; readonly onClick: () => void } = {
  label: "Reload",
  onClick: () => window.location.reload()
}

/**
 * Shows a failure as a toast: its title, the sentence under it, and `lead` before the sentence when the screen has
 * more to say ("Your line was not recorded."). `action` adds one button, such as "Edit again"; a chunk that did not
 * load (`ChunkNotLoaded`) gets the Reload button (`reloadAction`) when the screen gives none.
 */
export const toastError: {
  (options: {
    readonly lead: O.Option<string>
    readonly action?: { readonly label: string; readonly onClick: () => void }
  }): (error: unknown) => void
  (
    error: unknown,
    options: {
      readonly lead: O.Option<string>
      readonly action?: { readonly label: string; readonly onClick: () => void }
    }
  ): void
} = dual(
  2,
  (
    error: unknown,
    options: {
      readonly lead: O.Option<string>
      readonly action?: { readonly label: string; readonly onClick: () => void }
    }
  ): void => {
    const said = sayError(error, { fields: {} })
    // A chunk that did not load carries its Reload button, unless the screen gave a button of its own.
    const action = O.orElse(O.fromUndefinedOr(options.action), () =>
      S.is(ChunkNotLoaded)(error) ? O.some(reloadAction) : O.none()
    )
    const sentence = O.match(options.lead, {
      onNone: () => said.sentence,
      onSome: (lead) => `${lead} ${said.sentence}`
    })
    toast.error(said.title, {
      // The reference is a line of its own under the sentence (decision "the reference on its own line"): the
      // description keeps the line break.
      ...O.match(referenceLine(said), {
        onNone: () => ({ description: sentence }),
        onSome: (line) => ({ description: `${sentence}\n${line}`, style: { whiteSpace: "pre-line" } })
      }),
      ...R.getSomes({ action })
    })
  }
)

/**
 * Shows a cause as a toast, as `toastError` shows a failure, and shows nothing for an interrupt.
 */
export const toastCause: {
  (options: {
    readonly lead: O.Option<string>
    readonly action?: { readonly label: string; readonly onClick: () => void }
  }): <E>(cause: Cause.Cause<E>) => void
  <E>(
    cause: Cause.Cause<E>,
    options: {
      readonly lead: O.Option<string>
      readonly action?: { readonly label: string; readonly onClick: () => void }
    }
  ): void
} = dual(
  2,
  <E>(
    cause: Cause.Cause<E>,
    options: {
      readonly lead: O.Option<string>
      readonly action?: { readonly label: string; readonly onClick: () => void }
    }
  ): void => {
    const failed = failureOf(cause)
    if (O.isSome(failed)) toastError(failed.value, options)
  }
)
