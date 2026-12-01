/**
 * One thing a tab has to say of the person's unsaved decisions; a tab's notices as this browser keeps them are worked
 * out of it (`NoticesKept.value.ts`). The one thing not to break: every row is named, with the decision where it
 * was let go and not only moved, and the text a tab wrote before a release is read by the next one.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"

/**
 * One thing a tab says until it is dismissed: rows of one import another tab of the person's took up, or decisions of
 * theirs let go because the import was removed. `at` is when, in milliseconds.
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
    at: S.Finite
  },
  Removed: {
    importId: S.String,
    fileName: S.OptionFromNullOr(S.String),
    rows: S.Record(S.String, S.OptionFromNullOr(RowDecision)),
    beside: S.Record(S.String, RowDecision.pipe(S.OptionFromNullOr, S.Array)),
    // What the server held of each row, beside the person's decisions; none where an older release wrote no record.
    theirs: S.Record(S.String, S.OptionFromNullOr(RowDecision)).pipe(
      S.withDecodingDefaultKey(Effect.succeed({})),
      S.withConstructorDefault(Effect.succeed({}))
    ),
    at: S.Finite
  }
}).annotate({ description: "What a tab says of the person's unsaved decisions, until it is dismissed" })
/** The decoded value of `Notice`. */
export type Notice = typeof Notice.Type
export declare namespace Notice {
  export type TakenUp = Extract<Notice, { readonly _tag: "TakenUp" }>
  export namespace TakenUp {
    export interface Encoded {
      readonly _tag: "TakenUp"
      readonly importId: string
      readonly fileName: string | null
      readonly rows: ReadonlyArray<string>
      readonly named?: boolean
      readonly at: number
    }
  }
  export type Removed = Extract<Notice, { readonly _tag: "Removed" }>
  export namespace Removed {
    export interface Encoded {
      readonly _tag: "Removed"
      readonly importId: string
      readonly fileName: string | null
      readonly rows: Readonly<Record<string, RowDecision.Encoded | null>>
      readonly beside: Readonly<Record<string, ReadonlyArray<RowDecision.Encoded | null>>>
      readonly theirs?: Readonly<Record<string, RowDecision.Encoded | null>>
      readonly at: number
    }
  }
  export type Encoded = TakenUp.Encoded | Removed.Encoded
}
