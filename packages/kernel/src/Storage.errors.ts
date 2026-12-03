/**
 * The refusal of a request whose records could not be reached: the database failed reading or writing them. Every
 * context's store answers it, so the person reads one sentence for it wherever it happens, and never a bare 500
 * (decision of 2026-12-01, "a storage failure is one kernel refusal").
 *
 * @packageDocumentation
 */

import * as ErrorReporter from "effect/ErrorReporter"
import type * as LogLevel from "effect/LogLevel"
import * as S from "effect/Schema"

import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $KernelId } from "./internal/identity.ts"

const $I = $KernelId.create("Storage")

/**
 * What failed: a read, so nothing was loaded, or a write, one batch the database runs as one transaction, so nothing
 * was saved. A read that follows a write that went through is a read.
 *
 * @category schemas
 */
export const StorageStep = LiteralKit(["read", "write"]).pipe(
  $I.annoteSchema("StorageStep", {
    description: "What failed: a read (nothing was loaded) or a write (one batch, so nothing was saved)",
    examples: ["write"]
  })
)

/**
 * A read or a write.
 *
 * @category models
 */
export type StorageStep = typeof StorageStep.Type

/**
 * `StorageStep` on the wire.
 *
 * @category models
 */
export declare namespace StorageStep {
  export type Encoded = "read" | "write"
}

/**
 * What the person reads for each step, after the title "The records could not be reached" (`sayError`).
 *
 * @example storageSentence("write") // "Nothing was saved. Try again in a moment."
 */
const storageSteps = {
  cases: StorageStep,
  en: {
    read: "Nothing could be loaded just now. Try again in a moment.",
    write: "Nothing was saved. Try again in a moment."
  },
  es: {},
  "es-MX": {}
} satisfies Book<typeof StorageStep>
export const storageSentence = English.words.say(storageSteps)

/**
 * The records could not be reached: the database failed a read or a write. Nothing of a failed write was stored. Its
 * cause stays on the server's log line, never on the wire: a database's error can name a row.
 *
 * @category errors
 */
export class StorageUnavailable extends S.TaggedError<StorageUnavailable, { readonly brand: unique symbol }>(
  $I`StorageUnavailable`
)(
  "StorageUnavailable",
  { during: StorageStep.pipe(S.annotateKey({ description: "What failed: a read or a write" })) },
  $I.annoteError<StorageUnavailable>("StorageUnavailable", {
    description: "The records could not be reached. Nothing of a failed write was saved; try again in a moment.",
    httpApiStatus: 503
  })
) {
  /** Our side failed, though not the code: one Error line, with no stack (`docs/standards/errors.md`). */
  override get [ErrorReporter.severity](): LogLevel.Severity {
    return "Error"
  }

  /** Which step failed, on the line the reporter writes. */
  override get [ErrorReporter.attributes](): Readonly<Record<string, unknown>> {
    return { "app.storage.during": this.during }
  }
}

/**
 * `StorageUnavailable` on the wire.
 *
 * @category errors
 */
export declare namespace StorageUnavailable {
  export interface Encoded {
    readonly _tag: "StorageUnavailable"
    readonly during: StorageStep.Encoded
  }
}
