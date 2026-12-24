/**
 * What the person has done so far on a screen, kept in this browser so a hard refresh or a closed tab never makes
 * them repeat it: the step they were on, the file they chose, the fix groups they unticked and how many rows they
 * have decided. The decisions themselves and their undo history are the server's, never kept here. What is read back
 * is decoded, so a record is never shown half: a version 1 record, which held the decisions, is read as version 2
 * without them (`SavedProgressFromV1.value.ts`), and one that does not decode reads as none. The record is small and
 * goes to localStorage through an atom per key (`SavedProgress.atoms.ts`); the file itself is a Blob in IndexedDB
 * (`SavedFile.browser.ts`). Who it belongs to and its key are `SavedProgress.rules.ts`. Its identity is the one it had
 * in `SavedProgress.schema.ts`.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { ProgressStep } from "./ProgressStep.value.ts"
import { StoredFile } from "./StoredFile.value.ts"
import { UntickedRows } from "./UntickedRows.value.ts"

const Count = S.Int.check(S.isGreaterThanOrEqualTo(0), S.isLessThanOrEqualTo(1_000_000))

/**
 * What one person has done so far on one screen
 *
 * **Details**
 *
 * Everything a screen keeps for one person: the step, the file, the unticked rows, and a count to offer "Continue"
 * by. Version 2: the decisions and their history are read from the server, so they are not here.
 *
 * @see {@link SavedProgress.Encoded} for fields such as `version` and `step`
 * @category models
 */
export class SavedProgress extends S.Opaque<SavedProgress, { readonly brand: unique symbol }>()(
  S.Struct({
    version: S.Literal(2).pipe(
      S.annotateKey({ description: "The stored format's version" }),
      S.withConstructorDefault(Effect.succeed(2 as const))
    ),
    step: ProgressStep.pipe(
      S.annotateKey({ description: "The step the person was on" }),
      S.withConstructorDefault(Effect.succeed("upload"))
    ),
    file: S.OptionFromNullOr(StoredFile).pipe(
      S.annotateKey({ description: "The file chosen; null for none" }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    unticked: UntickedRows.pipe(
      S.annotateKey({ description: "The unticked rows in each fix group" }),
      S.optionalKey,
      S.decodeTo(UntickedRows, {
        decode: SchemaGetter.withDefault<UntickedRows>(Effect.succeed({})),
        encode: SchemaGetter.transformOptional(O.filter((groups) => !R.isEmptyReadonlyRecord(groups)))
      }),
      S.withConstructorDefault(Effect.succeed({}))
    ),
    decided: Count.pipe(
      S.annotateKey({ description: 'Rows the person has decided, for "3 of 7 decided"' }),
      S.withConstructorDefault(Effect.succeed(0))
    ),
    needed: Count.pipe(
      S.annotateKey({ description: "Rows that needed a decision when the file was read" }),
      S.withConstructorDefault(Effect.succeed(0))
    ),
    savedAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When it was last saved" }))
  }).pipe($I.annotate("SavedProgress", { description: "What one person has done so far on one screen" }))
) {
  /** Progress at its first save: the upload step, nothing chosen or decided yet. */
  static readonly first = (savedAt: DateTime.Utc): SavedProgress => SavedProgress.make({ savedAt })

  static readonly decodeEffect = S.decodeEffect(this)

  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
  )
}
export declare namespace SavedProgress {
  /**
   * `SavedProgress` as it is stored.
   *
   * @see {@link SavedProgress} for the schema that checks fields such as `version` and `step`
   * @category models
   */
  export interface Encoded {
    readonly version: 2
    readonly step: ProgressStep.Encoded
    readonly file: StoredFile.Encoded | null
    readonly unticked?: UntickedRows.Encoded
    readonly decided: number
    readonly needed: number
    readonly savedAt: string
  }
}
