/**
 * The history a row keeps below its decisions, sealed into one text: how long it may grow, what stands for one that
 * was let go, and the bound a command's history is held to.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"

/**
 * What a row may keep below its decisions, in characters. Past it the oldest are let go and an undo stops there, so
 * nobody is ever refused a decision because of the history, and the state stays far from the largest value an object
 * stores.
 *
 * @category constants
 */
export const MOST_BELOW = 1_000_000
/**
 * What stands for a history that was let go. It can never be a seal: a seal starts with a number.
 *
 * @category constants
 */
export const CUT = "Cut"

/**
 * Text marking where a row's retained history was let go
 *
 * @see {@link CutText.Encoded} for the input alternatives `"Cut"` and `"cut"`
 * @category models
 */
// literal-case: Earlier row snapshots and undo events use the lowercase sentinel.
export const CutText = S.Literals([CUT, "cut"]).pipe(
  $I.annotate("CutText", { description: "Text marking where a row's retained history was let go" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type CutText = typeof CutText.Type
export declare namespace CutText {
  /**
   * The current and earlier stored spellings of a cut in the row's history.
   *
   * @see {@link CutText} for the schema that distinguishes the cases `"Cut"` and `"cut"`
   * @category models
   */
  export type Encoded = "Cut" | "cut"
}

const earlierCut = "cut"

const canonicalHistory = (text: string): string => {
  if (!Str.endsWith(earlierCut)(text)) return text
  const cutAt = text.length - CUT.length
  const header = /-?[0-9]+:-?[0-9]+:([0-9]+):([0-9]+):([0-9]+):([0-9]+):/y
  let at = 0
  while (at < cutAt) {
    header.lastIndex = at
    const parts = O.fromNullOr(header.exec(text))
    if (O.isNone(parts)) return text
    const [, by, step, label, flags] = parts.value
    const next = header.lastIndex + Number(by) + Number(step) + Number(label) + Number(flags)
    if (!Number.isSafeInteger(next) || next > cutAt) return text
    at = next
  }
  return at === cutAt ? Str.slice(0, cutAt)(text) + CUT : text
}

/**
 * History text as read from a row, an undo, or an earlier snapshot.
 *
 * **Details**
 *
 * A length-prefixed frame is copied byte for byte. Only a lowercase terminal sentinel after all complete frames
 * is rewritten, so the lock compares the same text if the two sides were written with different sentinel spellings.
 *
 * @see {@link SealedHistoryText.Encoded} for the sealed history text supplied as a string
 * @category models
 */
export const SealedHistoryText = S.String.pipe(
  S.decodeTo(S.String, {
    decode: SchemaGetter.transform(canonicalHistory),
    encode: SchemaGetter.transform(canonicalHistory)
  }),
  $I.annotate("SealedHistoryText", {
    description: "History text as read from a row, an undo, or an earlier snapshot."
  }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema),
    encodeOption: S.encodeOption(schema)
  }))
)
export type SealedHistoryText = typeof SealedHistoryText.Type
export declare namespace SealedHistoryText {
  /**
   * The `SealedHistoryText` shape as it is encoded.
   *
   * @see {@link SealedHistoryText} for the schema that checks the sealed history text supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A sealed history as a command brings it: at most MOST_BELOW characters
 *
 * **Details**
 *
 * A history is sealed only while it is at most `MOST_BELOW` long, so no true `below` a sender brings is longer. Not for
 * the `below` a row or an undo's event holds: `seal` can grow a history past the bound before it is let go.
 *
 * @see {@link Below.Encoded} for the below supplied as a string
 * @see {@link SealedHistoryText} for the history text held by a row or an undo event
 * @category models
 */
export const Below = SealedHistoryText.check(S.isMaxLength(MOST_BELOW)).pipe(
  $I.annotate("Below", {
    description: "A sealed history as a command brings it: at most MOST_BELOW characters"
  })
)
export type Below = typeof Below.Type
export declare namespace Below {
  /**
   * The `Below` shape as it is encoded.
   *
   * @see {@link Below} for the schema that checks the below supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * What a row keeps below its decisions: nothing, a history let go, or a sealed history
 *
 * **Details**
 *
 * What a row's `below` text says: nothing below (`""`), a history that was let go (`CUT`), or a sealed history (a
 * seal starts with a number).
 *
 * @see {@link BelowKind.Encoded} for the input alternatives including `"Nothing"` and `"Cut"`
 * @category models
 */
export const BelowKind = LiteralKit(["Nothing", "Cut", "Sealed"]).pipe(
  $I.annotate("BelowKind", {
    description: "What a row keeps below its decisions: nothing, a history let go, or a sealed history"
  })
)
export type BelowKind = typeof BelowKind.Type
export declare namespace BelowKind {
  /**
   * The `BelowKind` shape as it is encoded.
   *
   * @see {@link BelowKind} for the schema that distinguishes the cases including `"Nothing"` and `"Cut"`
   * @category models
   */
  export type Encoded = "Nothing" | "Cut" | "Sealed"
}

/**
 * Nothing below a row's decisions
 *
 * @see {@link NothingBelow.Encoded} for the `kind` field
 * @category models
 */
export class NothingBelow extends S.Opaque<NothingBelow, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Nothing") }).pipe(
    $I.annotate("NothingBelow", {
      description: "Nothing below a row's decisions"
    })
  )
) {}
export declare namespace NothingBelow {
  /**
   * The `NothingBelow` shape as it is encoded.
   *
   * @see {@link NothingBelow} for the schema that checks the `kind` field
   * @category models
   */
  export interface Encoded {
    readonly kind: "Nothing"
  }
}

/**
 * A history below a row that was let go
 *
 * **Details**
 *
 * A history below a row's decisions that was let go: an undo stops there.
 *
 * @see {@link CutBelow.Encoded} for the `kind` field
 * @category models
 */
export class CutBelow extends S.Opaque<CutBelow, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Cut") }).pipe(
    $I.annotate("CutBelow", {
      description: "A history below a row that was let go"
    })
  )
) {}
export declare namespace CutBelow {
  /**
   * The `CutBelow` shape as it is encoded.
   *
   * @see {@link CutBelow} for the schema that checks the `kind` field
   * @category models
   */
  export interface Encoded {
    readonly kind: "Cut"
  }
}

/**
 * A sealed history below a row's decisions
 *
 * **Details**
 *
 * A sealed history below a row's decisions, as `seal` wrote it.
 *
 * @see {@link SealedBelow.Encoded} for the `kind` and `seal` fields
 * @category models
 */
export class SealedBelow extends S.Opaque<SealedBelow, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Sealed"),
    seal: S.String.check(S.isPattern(/^-?[0-9]/, { expected: "a seal, which starts with a number" })).pipe(
      S.annotateKey({ description: "The sealed history, as `seal` wrote it" })
    )
  }).pipe($I.annotate("SealedBelow", { description: "A sealed history below a row's decisions" }))
) {}
export declare namespace SealedBelow {
  /**
   * The `SealedBelow` shape as it is encoded.
   *
   * @see {@link SealedBelow} for the schema that checks the `kind` and `seal` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Sealed"
    readonly seal: string
  }
}

/**
 * What a row keeps below its decisions, as a union read with its own `match`.
 *
 * @see {@link BelowState.Encoded} for the input alternatives including `NothingBelow.Encoded` and `CutBelow.Encoded`
 * @see {@link NothingBelow} for the empty history case
 * @see {@link CutBelow} for the truncated history case
 * @see {@link SealedBelow} for the sealed history case
 * @category models
 */
export const BelowState = BelowKind.mapMembers(() => Tuple.make(NothingBelow, CutBelow, SealedBelow)).pipe(
  $I.annotate("BelowState", {
    description: "What a row keeps below its decisions, as a union read with its own `match`."
  }),
  S.toTaggedUnion("kind")
)
export type BelowState = typeof BelowState.Type
export declare namespace BelowState {
  /**
   * The `BelowState` shape as it is encoded.
   *
   * @see {@link BelowState} for the schema that distinguishes the cases including `NothingBelow.Encoded` and `CutBelow.Encoded`
   * @category models
   */
  export type Encoded = NothingBelow.Encoded | CutBelow.Encoded | SealedBelow.Encoded
}

/**
 * A row's below text read as nothing, a history let go, or a sealed history
 *
 * **Details**
 *
 * A row's `below` text read as what it keeps. An empty string is nothing, either sentinel is history let go,
 * and a text that starts with a number is a seal. Encoding uses `CUT` for history let go.
 *
 * @see {@link BelowStateFromText.Encoded} for the below state from text supplied as a string
 * @see {@link BelowState} for the three cases decoded from stored text
 * @category models
 */
export const BelowStateFromText = S.Union([
  S.Literal("").pipe(
    S.decodeTo(NothingBelow, {
      decode: SchemaGetter.transform(() => ({ kind: "Nothing" as const })),
      encode: SchemaGetter.transform((): "" => "")
    })
  ),
  CutText.pipe(
    S.decodeTo(CutBelow, {
      decode: SchemaGetter.transform(() => ({ kind: "Cut" as const })),
      encode: SchemaGetter.transform((): typeof CUT => CUT)
    })
  ),
  SealedHistoryText.check(S.isPattern(/^-?[0-9]/, { expected: "a seal, which starts with a number" })).pipe(
    S.decodeTo(SealedBelow, {
      decode: SchemaGetter.transform((seal: string) => ({ kind: "Sealed" as const, seal })),
      encode: SchemaGetter.transform(({ seal }: SealedBelow.Encoded) => seal)
    })
  )
]).pipe(
  $I.annotate("BelowStateFromText", {
    description: "A row's below text read as nothing, a history let go, or a sealed history"
  }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)
export type BelowStateFromText = typeof BelowStateFromText.Type
export declare namespace BelowStateFromText {
  /**
   * The `BelowStateFromText` shape as it is encoded.
   *
   * @see {@link BelowStateFromText} for the schema that checks the below state from text supplied as a string
   * @category models
   */
  export type Encoded = string
}
