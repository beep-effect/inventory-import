/**
 * The download of the rows not imported, with their reasons: the writer is its own chunk, fetched at the press, and
 * each way the download can fail is said in the app's words (docs/standards/errors.md). A writer chunk that did not
 * load (a deploy replaced it) says a newer version is out, with Reload; a failure of the writer or of the browser's
 * download is logged once with its whole cause and said as a defect; an interruption says nothing.
 *
 * @packageDocumentation
 */

import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { toast } from "sonner"

import { saveCsv } from "@inventory/ui/SaveFile.browser"

import type * as HeldCsv from "../Draft/HeldCsv.rules.ts"

/** The writer's chunk did not load: a newer version of the page is out. Review cannot use the client's adapter. */
export class HeldWriterNotLoaded extends S.TaggedError<HeldWriterNotLoaded, { readonly brand: unique symbol }>()(
  "HeldWriterNotLoaded",
  { cause: S.Defect({ includeStack: true }).annotateKey({ description: "What the browser rejected the import with" }) },
  { description: "The chunk of the not-imported rows' writer that the browser could not load" }
) {}
/** `HeldWriterNotLoaded` as it is encoded. */
export declare namespace HeldWriterNotLoaded {
  export interface Encoded {
    readonly _tag: "HeldWriterNotLoaded"
    readonly cause: S.Json
  }
}

/** What the writer is given: the rows as they stand at the press, with the words their reasons are said in. */
export type HeldInput = Parameters<typeof HeldCsv.heldCsv>[0]

/** The two sentences a toast says, with the Reload button where one helps. */
const newerVersion = { title: "A newer version is out", description: "Reload to carry on." }
const ourSide = {
  title: "Something went wrong on our side",
  description: "It may not have gone through. Reload the page to see what is stored before trying again."
}
const reload = { label: "Reload", onClick: () => window.location.reload() }

/** The writer's one function the download calls. */
export type HeldWriter = Pick<typeof HeldCsv, "heldCsv">

/** What fetches the writer's chunk: the platform's `() => import("../Draft/HeldCsv.rules.ts")`. */
export type HeldWriterLoad = Extract<
  Parameters<typeof Effect.tryPromise<HeldWriter, HeldWriterNotLoaded>>[0],
  { readonly try: unknown }
>["try"]

/** Fetches the writer's chunk: the writer, or `HeldWriterNotLoaded` where the browser could not fetch or run it. */
export const loadHeldWriter = (load: HeldWriterLoad): Effect.Effect<HeldWriter, HeldWriterNotLoaded> =>
  Effect.tryPromise({ try: load, catch: (cause) => HeldWriterNotLoaded.make({ cause }) })

/**
 * Fetches the writer, writes the rows not imported to `fileName` and hands the file to the browser. Never fails: a
 * missing chunk and a defect are each said in a toast, and the defect's whole cause is logged once.
 */
export const saveHeldRows = Effect.fn("review.saveHeldRows")(function* (input: {
  readonly fileName: string
  readonly held: HeldInput
  /** The writer, fetched at the press (`loadHeldWriter`). */
  readonly writer: Effect.Effect<HeldWriter, HeldWriterNotLoaded>
}): Effect.fn.Return<void> {
  yield* input.writer.pipe(
    Effect.flatMap((writer) => Effect.sync(() => saveCsv(input.fileName, writer.heldCsv(input.held)))),
    Effect.catchTag("HeldWriterNotLoaded", () =>
      Effect.logWarning("The not-imported rows' writer did not load: a newer version is out").pipe(
        Effect.annotateLogs("error.type", "HeldWriterNotLoaded"),
        Effect.andThen(
          Effect.sync(() => {
            toast.error(newerVersion.title, { description: newerVersion.description, action: reload })
          })
        )
      )
    ),
    Effect.catchCause((cause) =>
      Cause.hasInterruptsOnly(cause)
        ? Effect.void
        : Effect.logError("The not-imported rows could not be saved").pipe(
            Effect.annotateLogs("error.kind", Cause.hasDies(cause) ? "defect" : "failure"),
            Effect.andThen(
              Effect.sync(() => {
                toast.error(ourSide.title, { description: ourSide.description, action: reload })
              })
            )
          )
    )
  )
})
