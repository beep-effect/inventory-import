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
import { FailureText, failures } from "./Failure.catalog.ts"
import type { FailureOptions } from "./SayError.rules.ts"
import { failureOf, readerReferenceLine, renderForReader, sayError } from "./SayError.rules.ts"

/**
 * The button that goes with `newerVersion`: it reloads the page when pressed, and only then. Saved progress brings the
 * person back to their step.
 *
 * @category constants
 */
export const reloadAction: { readonly label: string; readonly onClick: () => void } = {
  label: "Reload",
  onClick: () => window.location.reload()
}

type ToastOptions = Pick<FailureOptions, "reader" | "refusal"> & {
  readonly lead: O.Option<string>
  readonly action?: { readonly label: string; readonly onClick: () => void }
}

/**
 * Shows a failure as a toast: its title, the sentence under it, and `lead` before the sentence when the screen has
 * more to say ("Your line was not recorded."). `action` adds one button, such as "Edit again"; a chunk that did not
 * load (`ChunkNotLoaded`) gets the Reload button (`reloadAction`) when the screen gives none.
 *
 * @category programs
 */
export const toastError: {
  /**
   * Data-last. Explaining which action needs another try.
   *
   * **Example** (Explaining which action needs another try)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { toast } from "sonner"
   * import { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
   * import { toastError } from "@inventory/client/Toast.browser"
   *
   * const failure = ChunkNotLoaded.make({ cause: new Error("chunk unavailable") })
   *
   * toastError({ lead: O.some("Open the report again.") })(failure)
   * const latest = toast.getHistory().at(-1)
   * const message = latest !== undefined && "description" in latest ? latest.description : undefined
   * message // => "Open the report again. Reload to carry on."
   * ```
   */
  (options: ToastOptions): (error: unknown) => void
  /**
   * Data-first. Offering to reload a missing chunk.
   *
   * **Example** (Offering to reload a missing chunk)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { toast } from "sonner"
   * import { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
   * import { toastError } from "@inventory/client/Toast.browser"
   *
   * const failure = ChunkNotLoaded.make({ cause: new Error("chunk unavailable") })
   *
   * toastError(failure, { lead: O.none() })
   * const latest = toast.getHistory().at(-1)
   * const message = latest !== undefined && "title" in latest ? latest.title : undefined
   * message // => "A newer version is out"
   * ```
   */
  (error: unknown, options: ToastOptions): void
} = dual(2, (error: unknown, options: ToastOptions): void => {
  renderForReader((reader) => {
    const said = sayError(error, { fields: {}, reader, refusal: options.refusal })
    // A chunk that did not load carries its Reload button, unless the screen gave a button of its own.
    const action = O.orElse(O.fromUndefinedOr(options.action), () =>
      S.is(ChunkNotLoaded)(error)
        ? O.some({ ...reloadAction, label: reader.say(FailureText.cases.ReloadButton.make({}), failures) })
        : O.none()
    )
    const sentence = O.match(options.lead, {
      onNone: () => said.sentence,
      onSome: (lead) => `${lead} ${said.sentence}`
    })
    toast.error(said.title, {
      // The reference is a line of its own under the sentence (decision "the reference on its own line"): the
      // description keeps the line break.
      ...O.match(readerReferenceLine(reader)(said), {
        onNone: () => ({ description: sentence }),
        onSome: (line) => ({ description: `${sentence}\n${line}`, style: { whiteSpace: "pre-line" } })
      }),
      ...R.getSomes({ action })
    })
  })(options)
})

/**
 * Shows a cause as a toast, as `toastError` shows a failure, and shows nothing for an interrupt.
 *
 * @category programs
 */
export const toastCause: {
  /**
   * Data-last. Keeping interruptions silent even with a custom lead.
   *
   * **Example** (Keeping interruptions silent even with a custom lead)
   *
   * ```ts
   * import * as Cause from "effect/Cause"
   * import * as O from "effect/Option"
   * import { toast } from "sonner"
   * import { toastCause } from "@inventory/client/Toast.browser"
   *
   * const count = toast.getHistory().length
   *
   * toastCause({ lead: O.some("Saving the row.") })(Cause.interrupt())
   * toast.getHistory().length - count // => 0
   * ```
   */
  (options: ToastOptions): <E>(cause: Cause.Cause<E>) => void
  /**
   * Data-first. Leaving interrupted work silent.
   *
   * **Example** (Leaving interrupted work silent)
   *
   * ```ts
   * import * as Cause from "effect/Cause"
   * import * as O from "effect/Option"
   * import { toast } from "sonner"
   * import { toastCause } from "@inventory/client/Toast.browser"
   *
   * const count = toast.getHistory().length
   *
   * toastCause(Cause.interrupt(), { lead: O.none() })
   * toast.getHistory().length - count // => 0
   * ```
   */
  <E>(cause: Cause.Cause<E>, options: ToastOptions): void
} = dual(2, <E>(cause: Cause.Cause<E>, options: ToastOptions): void => {
  const failed = failureOf(cause)
  if (O.isSome(failed)) toastError(failed.value, options)
})
