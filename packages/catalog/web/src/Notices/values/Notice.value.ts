/**
 * One thing a tab has to say of the person's unsaved decisions; a tab's notices as this browser keeps them are worked
 * out of it (`NoticesKept.value.ts`). The one thing not to break: every row is named, with the decision where it
 * was let go and not only moved, and the text a tab wrote before a release is read by the next one.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"

import { $I } from "../../internal/identity.ts"

/** Stored timestamps used to allow fractional milliseconds. ECMAScript dates span 100 million days either side of epoch. */
const noticeTime = S.Finite.check(S.isBetween({ minimum: -8.64e15, maximum: 8.64e15 })).pipe(
  S.decodeTo(S.DateTimeUtcFromMillis, SchemaTransformation.transform({ decode: Math.trunc, encode: identity }))
)

/**
 * What a tab says of the person's unsaved decisions, until it is dismissed
 *
 * **Details**
 *
 * One thing a tab says until it is dismissed: rows of one import another tab of the person's took up, or decisions of
 * theirs let go because the import was removed. `at` is when, in milliseconds.
 *
 * @see {@link Notice.Encoded} for the input alternatives `TakenUp.Encoded` and `Removed.Encoded`
 * @category models
 */
export const Notice = S.TaggedUnion({
  TakenUp: {
    importId: S.String,
    fileName: S.OptionFromNullOr(S.String),
    rows: S.String.pipe(S.Array),
    // True for rows an import that was closed left over: only to be named, never sent.
    named: S.Boolean.pipe(
      S.withDecodingDefaultKey(Effect.succeed(false)),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    at: noticeTime
  },
  Removed: {
    importId: S.String,
    fileName: S.OptionFromNullOr(S.String),
    rows: S.Record(S.String, S.OptionFromNullOr(RowDecision)),
    beside: S.Record(S.String, RowDecision.pipe(S.OptionFromNullOr, S.Array)),
    // What the server held of each row, beside the person's decisions; none where an older release wrote no record.
    theirs: S.Record(S.String, S.OptionFromNullOr(RowDecision)).pipe(
      S.withDecodingDefaultKey(Effect.succeed(R.empty())),
      S.withConstructorDefault(Effect.succeed(R.empty()))
    ),
    at: noticeTime
  }
}).pipe(
  $I.annotate("Notice", { description: "What a tab says of the person's unsaved decisions, until it is dismissed" }),
  withStatics((schema) => ({
    /** Whether a stored entry has a timestamp that can be read as a UTC date. */
    hasEncodedTime: S.is(S.Struct({ at: S.toEncoded(noticeTime) })),
    Collection: schema.pipe(
      S.Array,
      withStatics((items) => ({ decodeUnknownOption: S.decodeUnknownOption(items) }))
    )
  }))
)
export type Notice = typeof Notice.Type
export declare namespace Notice {
  /**
   * Narrows `Notice` to records whose `_tag` is `"TakenUp"`.
   *
   * @category models
   */
  export type TakenUp = Extract<Notice, { readonly _tag: "TakenUp" }>
  /**
   * The wire representation of the `TakenUp` case of `Notice` is available as `Encoded`.
   *
   * @category models
   */
  export namespace TakenUp {
    /**
     * The `TakenUp` case of `Notice` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "TakenUp"
      readonly importId: string
      readonly fileName: string | null
      readonly rows: ReadonlyArray<string>
      readonly named?: boolean
      readonly at: number
    }
  }
  /**
   * Narrows `Notice` to records whose `_tag` is `"Removed"`.
   *
   * @category models
   */
  export type Removed = Extract<Notice, { readonly _tag: "Removed" }>
  /**
   * The wire representation of the `Removed` case of `Notice` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Removed {
    /**
     * The `Removed` case of `Notice` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Removed"
      readonly importId: string
      readonly fileName: string | null
      readonly rows: R.ReadonlyRecord<string, RowDecision.Encoded | null>
      readonly beside: R.ReadonlyRecord<string, ReadonlyArray<RowDecision.Encoded | null>>
      readonly theirs?: R.ReadonlyRecord<string, RowDecision.Encoded | null>
      readonly at: number
    }
  }
  /**
   * The encoded form accepted by the `Notice` schema.
   *
   * @see {@link Notice} for the schema that distinguishes the cases `TakenUp.Encoded` and `Removed.Encoded`
   * @category models
   */
  export type Encoded = TakenUp.Encoded | Removed.Encoded
}
