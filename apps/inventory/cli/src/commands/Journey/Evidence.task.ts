/**
 * A browser run records only fixed checkpoints on early exit. Never serialize causes, page errors,
 * credentials or request headers into a diagnostic.
 *
 * @packageDocumentation
 */

import * as Cause from "effect/Cause"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as Scope from "effect/Scope"

import type { Page } from "playwright-core"

import { JourneyFailed } from "./Journey.errors.ts"
import { step } from "./Sample.task.ts"

/**
 * The alert dialog can have readable text before its opening transition reveals it in a screenshot.
 * Wait for the actual presentation, including on browsers with reduced motion.
 *
 * @category programs
 */
export const shownDialog = (page: Page) =>
  step(() =>
    page.waitForFunction(() => {
      const dialog = document.querySelector('[role="alertdialog"]:not([data-starting-style]):not([data-ending-style])')
      return (
        dialog instanceof HTMLElement &&
        dialog.getClientRects().item(0) instanceof DOMRect &&
        getComputedStyle(dialog).opacity === "1"
      )
    })
  ).pipe(Effect.asVoid)

/**
 * What a run was made of, so that its folder alone says which code ran.
 *
 * @category models
 */
export interface Ran {
  readonly commit: string
  /** Whether git named no changed and no new file as the run began. */
  readonly cleanTree: boolean
  readonly chromium: string
  readonly startedAt: string
}

/**
 * Update the last completed step before starting another browser operation.
 *
 * @category models
 */
export type Checkpoint = (name: string) => Effect.Effect<void, JourneyFailed>

/**
 * Leave an interrupted record until the normal verdict replaces it. On failure use the last completed
 * checkpoint even if the failed operation was itself a screenshot. A run that names what ran keeps it in each record.
 *
 * @category programs
 */
export const beginEvidence = Effect.fn("journey.beginEvidence")(function* (input: {
  readonly folder: string
  readonly ran: O.Option<Ran>
}): Effect.fn.Return<Checkpoint, JourneyFailed, FileSystem.FileSystem | Scope.Scope> {
  const { folder, ran } = input
  const fs = yield* FileSystem.FileSystem
  let lastStep = "Evidence directory created"
  const write = Effect.fnUntraced(function* (input: {
    readonly verdict: string
    readonly reason: string
  }): Effect.fn.Return<void, JourneyFailed> {
    const named = O.match(ran, { onNone: () => ({}), onSome: (ran) => ({ ran }) })
    const record = Formatter.formatJson({ ...input, lastStep, ...named }, { space: 2 })
    yield* fs.writeFileString(`${folder}/record.json`, record).pipe(JourneyFailed.mapError())
    yield* fs
      .writeFileString(`${folder}/record.txt`, `${input.verdict}  ${input.reason}\nLast completed step: ${lastStep}\n`)
      .pipe(JourneyFailed.mapError())
  })
  const incomplete = { verdict: "INTERRUPTED", reason: "No final verdict was recorded." }
  yield* Effect.addFinalizer((exit) =>
    Exit.match(exit, {
      onSuccess: () => Effect.void,
      onFailure: (cause) => {
        const cutOff = Cause.hasInterruptsOnly(cause)
        const failure = {
          verdict: "FAIL",
          reason: cause.pipe(Cause.findErrorOption, O.exists(P.isTagged("StepThrew")))
            ? "A browser operation failed. Inspect the last screenshot before retrying."
            : "A journey check or evidence write failed. Check the last step and preserve any pending receipt."
        }
        return write(cutOff ? incomplete : failure).pipe(
          Effect.catch(() => Console.warn("Could not save the journey failure record.")),
          Effect.andThen(cutOff ? Console.error(`Cut off after this step: ${lastStep}`) : Effect.void)
        )
      }
    })
  )
  yield* write(incomplete)
  return Effect.fnUntraced(function* (name: string): Effect.fn.Return<void, JourneyFailed> {
    lastStep = name
    yield* write(incomplete)
  })
})

/**
 * Publish the summary before atomically replacing the interrupted verdict. Only record.json
 * establishes completion. A process killed before rename leaves the previous verdict intact.
 *
 * @category programs
 */
export const publishEvidence = Effect.fn("journey.publishEvidence")(function* ({
  folder,
  json,
  report
}: {
  readonly folder: string
  readonly json: string
  readonly report: string
}): Effect.fn.Return<void, JourneyFailed, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const pending = folder + "/record.pending"
  yield* fs.writeFileString(pending, json).pipe(JourneyFailed.mapError())
  yield* fs.writeFileString(folder + "/record.txt", report + "\n").pipe(JourneyFailed.mapError())
  yield* fs.rename(pending, folder + "/record.json").pipe(JourneyFailed.mapError())
})

/**
 * Register after sign-in so that credentials never appear in a failed sign-in screenshot. The browser
 * scope closes after this finalizer. Failure to capture a page must preserve the original failure.
 *
 * @category programs
 */
export const captureFailure = ({
  page,
  folder,
  picture = "failure"
}: {
  readonly page: Page
  readonly folder: string
  readonly picture?: string
}) =>
  Effect.addFinalizer((exit) =>
    Exit.match(exit, {
      onSuccess: () => Effect.void,
      onFailure: () =>
        page.isClosed()
          ? Effect.void
          : step(() =>
              page.screenshot({
                path: `${folder}/${picture}.png`,
                timeout: 3000,
                animations: "disabled",
                mask: [page.locator("input, textarea, [contenteditable=true]")]
              })
            ).pipe(
              Effect.catch(() => Console.warn("The failure screenshot was unavailable.")),
              Effect.asVoid
            )
    })
  )
