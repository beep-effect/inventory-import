/**
 * The refusal of a request whose records could not be reached: the database failed reading or writing them. Every
 * context's store answers it, so the person receives the same explanation for the same failure.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as ErrorReporter from "effect/ErrorReporter"
import type * as LogLevel from "effect/LogLevel"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"
import { modelEntry } from "@beep/locale/Entry"
import * as Span from "@beep/observability/Span"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * What failed: a read (nothing was loaded) or a write (one batch, so nothing was saved)
 *
 * **Details**
 *
 * What failed: a read, so nothing was loaded, or a write, one batch the database runs as one transaction, so nothing
 * was saved. A read that follows a write that went through is a read.
 *
 * @see {@link StorageStep.Encoded} for the input alternatives `"Read"` and `"Write"`
 * @category models
 */
export const StorageStep = LiteralKit(["Read", "Write"]).pipe(
  $I.annotate("StorageStep", {
    description: "What failed: a read (nothing was loaded) or a write (one batch, so nothing was saved)",
    examples: ["Write"]
  })
)

export type StorageStep = typeof StorageStep.Type

export declare namespace StorageStep {
  /**
   * Whether the records could not be read or the write could not be saved.
   *
   * @see {@link StorageStep} for the schema that distinguishes the cases `"Read"` and `"Write"`
   * @category models
   */
  export type Encoded = "Read" | "Write"
}

/**
 * What the person reads for each step, after the title "The records could not be reached" (`sayError`).
 *
 * **Example** (A failed write)
 *
 * ```ts
 * import { storageSentence } from "@inventory/kernel/Storage"
 *
 * storageSentence("Write")
 * // => "Nothing was saved. Try again in a moment."
 * ```
 *
 * @category constants
 */
export const storageSteps = {
  cases: StorageStep,
  en: {
    Read: "Nothing could be loaded just now. Try again in a moment.",
    Write: "Nothing was saved. Try again in a moment."
  },
  es: {
    Read: modelEntry({
      text: "No se pudo cargar nada en este momento. Inténtelo de nuevo en unos instantes.",
      sourceHash: "caf525d3f62001944143fd70153968b04d3dae86570e59673609eab3c74de5b4",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    }),
    Write: modelEntry({
      text: "No se guardó nada. Inténtelo de nuevo en unos instantes.",
      sourceHash: "83e90678b5287750221756ee76b6362dc3de836f36d3f0a30e4a918c6e1eb438",
      model: "anthropic/claude-haiku-5.5",
      on: "2026-12-03",
      reviewed: false
    })
  },
  "es-MX": {}
} satisfies Book<typeof StorageStep>
/**
 * Tell the person whether reading or saving failed and what to do next.
 *
 * @category formatting
 */
export const storageSentence = English.words.say(storageSteps)

/**
 * The records could not be reached. Nothing of a failed write was saved; try again in a moment.
 *
 * **Details**
 *
 * The records could not be reached: the database failed a read or a write. Nothing of a failed write was stored. Its
 * cause stays on the server's log line, never on the wire: a database's error can name a row.
 *
 * decision: 2026-12-01-a-storage-failure-is-one-kernel-refusal
 *
 * @see {@link StorageUnavailable.Encoded} for the `_tag` and `during` fields
 * @category errors
 */
export class StorageUnavailable extends S.TaggedError<StorageUnavailable, { readonly brand: unique symbol }>(
  $I.id("StorageUnavailable")
)(
  "StorageUnavailable",
  { during: StorageStep.pipe(S.annotateKey({ description: "What failed: a read or a write" })) },
  {
    description: "The records could not be reached. Nothing of a failed write was saved; try again in a moment.",
    httpApiStatus: 503
  }
) {
  /** Our side failed, though not the code: one Error line, with no stack. */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Error"
  }

  /** Which step failed, on the line the reporter writes. */
  override get [ErrorReporter.attributes](): R.ReadonlyRecord<string, unknown> {
    return { "app.storage.during": StorageStep.match(this.during, { Read: () => "read", Write: () => "write" }) }
  }

  static readonly is = S.is(this)

  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
  )
}

export declare namespace StorageUnavailable {
  /**
   * The storage refusal and the operation that failed.
   *
   * @see {@link StorageUnavailable} for the schema that checks the `_tag` and `during` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "StorageUnavailable"
    readonly during: StorageStep.Encoded
  }
}

/**
 * The refusal of a read or a write the database failed, after one warning that names the driver error's type and the
 * step.
 *
 * **Details**
 *
 * The warning carries no message and no cause of the driver's failure: they can include bound values.
 *
 * **Example** (Refusing a failed write)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { storageUnreachable } from "@inventory/kernel/Storage"
 *
 * const refusal = await storageUnreachable({ during: "Write", failure: new Error("Unavailable") }).pipe(
 *   Effect.flip,
 *   Effect.runPromise
 * )
 * refusal.during
 * // => "Write"
 * ```
 *
 * @category programs
 */
export const storageUnreachable = (input: {
  readonly during: StorageStep
  readonly failure: unknown
}): Effect.Effect<never, StorageUnavailable> =>
  Effect.logWarning("The records could not be reached").pipe(
    Effect.annotateLogs({ "error.type": Span.errorType(input.failure), "app.storage.during": input.during }),
    Effect.andThen(Effect.fail(StorageUnavailable.make({ during: input.during })))
  )

/**
 * Dies with the `StorageUnavailable` itself, for an effect whose only failure is that refusal: a storage refusal where
 * no person waits, inside a projection or a saga's step.
 *
 * **Details**
 *
 * A projection's handler fails with `never` and a saga's step with its declared rejections, so a refusal there stays
 * the defect it was before the refusal was typed, now named by the refusal itself, and the runtime does with it what
 * it did: a projection's batch is given again, a saga's run is handled as Alchemy handles a defect.
 *
 * @category combinators
 */
export const storageInBackground = <A, R>(
  effect: Effect.Effect<A, StorageUnavailable, R>
): Effect.Effect<A, never, R> => Effect.catchTag(effect, "StorageUnavailable", (refused) => Effect.die(refused))
