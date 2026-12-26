/**
 * The download of the rows not imported, with their reasons: the writer is its own chunk, fetched at the press, and
 * each way the download can fail is said in the app's words. A writer chunk that did not
 * load (a deploy replaced it) says a newer version is out, with Reload; a failure of the writer or of the browser's
 * download is logged once with its whole cause and said as a defect; an interruption says nothing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { WordsShape } from "@beep/locale/Words"

import { saveCsv } from "@inventory/ui/SaveFile.browser"
import { toast } from "@inventory/ui/components/toast"

import type * as HeldCsv from "../Draft/HeldCsv.rules.ts"
import { RowView } from "../Draft/values/RowView.value.ts"
import { $I } from "../internal/identity.ts"
import { RegionControl, regionControls } from "./RegionControls.catalog.ts"

/**
 * The chunk of the not-imported rows' writer that the browser could not load
 *
 * **Details**
 *
 * The writer's chunk did not load: a newer version of the page is out. Review cannot use the client's adapter.
 *
 * @see {@link HeldWriterNotLoaded.Encoded} for the `_tag` and `cause` fields
 * @category errors
 */
export class HeldWriterNotLoaded extends S.TaggedError<HeldWriterNotLoaded, { readonly brand: unique symbol }>(
  $I.id("HeldWriterNotLoaded")
)(
  "HeldWriterNotLoaded",
  { cause: S.Defect({ includeStack: true }).annotateKey({ description: "What the browser rejected the import with" }) },
  { description: "The chunk of the not-imported rows' writer that the browser could not load" }
) {
  /** Preserve the cause of the rejected operation. */
  static readonly fromCause = (cause: unknown) => HeldWriterNotLoaded.make({ cause })
}
export declare namespace HeldWriterNotLoaded {
  /**
   * `HeldWriterNotLoaded` as it is encoded.
   *
   * @see {@link HeldWriterNotLoaded} for the schema that checks the `_tag` and `cause` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "HeldWriterNotLoaded"
    readonly cause: S.Json
  }
}

/**
 * What the writer is given: the rows as they stood when they were taken, with the words their reasons are said in.
 *
 * @category models
 */
export type HeldInput = Parameters<typeof HeldCsv.heldCsv>[0]

/**
 * The writer's one function the download calls.
 *
 * @category models
 */
export type HeldWriter = Pick<typeof HeldCsv, "heldCsv">

/**
 * Delivers the exact CSV prepared from the rows taken.
 *
 * @category models
 */
export type DeliverHeldCsv = (file: {
  readonly fileName: string
  readonly csv: string
  readonly rows: number
}) => Effect.Effect<void>

/**
 * How a caller delivers the rows' CSV itself: what the download waits for before it takes the rows, and who delivers
 * the file, chosen in the step the rows are taken in.
 *
 * @category models
 */
export interface HeldDelivery {
  /** Done once the rows may be taken. */
  readonly ready: Effect.Effect<void>
  /** Called in the step the rows are taken in, so what it reads is of the same moment as they are. */
  readonly take: () => DeliverHeldCsv
}

/**
 * Loads the CSV writer on demand when the person requests a download.
 *
 * @category models
 */
export type HeldWriterLoad = Extract<
  Parameters<typeof Effect.tryPromise<HeldWriter, HeldWriterNotLoaded>>[0],
  { readonly try: unknown }
>["try"]

/**
 * Fetches the writer's chunk: the writer, or `HeldWriterNotLoaded` where the browser could not fetch or run it.
 *
 * @category programs
 */
export const loadHeldWriter = (load: HeldWriterLoad): Effect.Effect<HeldWriter, HeldWriterNotLoaded> =>
  Effect.tryPromise({ try: load, catch: HeldWriterNotLoaded.fromCause })

/**
 * Fetches the writer, writes the rows not imported to `fileName` and hands the file to the browser. Never fails: a
 * missing chunk and a defect are each said in a toast, and any other failure is treated as a defect, logged by its kind without the cause.
 *
 * @category programs
 */
export const saveHeldRows = Effect.fn("review.saveHeldRows")(function* (input: {
  readonly fileName: string
  readonly held: HeldInput
  readonly reader: WordsShape
  readonly deliver?: DeliverHeldCsv | undefined
  /** The writer, fetched at the press (`loadHeldWriter`). */
  readonly writer: Effect.Effect<HeldWriter, HeldWriterNotLoaded>
}): Effect.fn.Return<void> {
  const c = RegionControl.cases
  const say = input.reader.say(regionControls)
  const reload = { label: say(c.ReloadButton.make({})), onAction: () => window.location.reload() }
  yield* input.writer.pipe(
    Effect.flatMap((writer) => Effect.sync(() => writer.heldCsv({ ...input.held, reader: input.reader }))),
    Effect.flatMap((csv) =>
      O.match(O.fromUndefinedOr(input.deliver), {
        onNone: () => Effect.sync(() => saveCsv(input.fileName, csv)),
        onSome: (deliver) =>
          deliver({
            fileName: input.fileName,
            csv,
            rows: A.countBy(input.held.views, (view) => !RowView.guards.Ready(view))
          })
      })
    ),
    Effect.catchTag("HeldWriterNotLoaded", () =>
      Effect.logWarning("The not-imported rows' writer did not load: a newer version is out").pipe(
        Effect.annotateLogs("error.type", "HeldWriterNotLoaded"),
        Effect.andThen(
          Effect.sync(() => {
            toast.error(say(c.DownloadReloadTitle.make({})), {
              description: say(c.DownloadReload.make({})),
              action: reload
            })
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
                toast.error(say(c.DownloadFailureTitle.make({})), {
                  description: say(c.DownloadCheckBeforeRetry.make({})),
                  action: reload
                })
              })
            )
          )
    )
  )
})
