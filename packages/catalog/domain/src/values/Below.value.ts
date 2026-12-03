/**
 * The history a row keeps below its decisions, sealed into one text: how long it may grow, what stands for one that
 * was let go, and the bound a command's history is held to.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

/**
 * What a row may keep below its decisions, in characters. Past it the oldest are let go and an undo stops there, so
 * nobody is ever refused a decision because of the history, and the state stays far from the largest value an object
 * stores.
 *
 * @category constants
 * @since 0.0.0
 */
export const MOST_BELOW = 1_000_000
/**
 * What stands for a history that was let go. It can never be a seal: a seal starts with a number.
 *
 * @category constants
 * @since 0.0.0
 */
export const CUT = "Cut"

// literal-case: Earlier row snapshots and undo events use the lowercase sentinel.
const CutText = S.Literals([CUT, "cut"])

/**
 * Whether the row's retained history was let go, including rows written before the sentinel changed.
 *
 * @category predicates
 */
export const isCut = S.is(CutText)

/**
 * Whether the sealed histories agree, treating the old spelling of the terminal sentinel as the same history.
 *
 * **Details**
 *
 * The rest of the lock text must match byte for byte. Walk the length-prefixed frames to confirm the final
 * three characters stand alone as the sentinel and do not belong to a level's flags, label, step or author.
 *
 * @category predicates
 */
export const sameSealedHistory = ({ left, right }: { readonly left: string; readonly right: string }): boolean => {
  if (left === right) return true
  const cutAt = left.length - CUT.length
  if (
    cutAt < 0 ||
    left.length !== right.length ||
    !isCut(Str.slice(cutAt)(left)) ||
    !isCut(Str.slice(cutAt)(right)) ||
    Str.slice(0, cutAt)(left) !== Str.slice(0, cutAt)(right)
  )
    return false
  const header = /-?[0-9]+:-?[0-9]+:([0-9]+):([0-9]+):([0-9]+):([0-9]+):/y
  let at = 0
  while (at < cutAt) {
    header.lastIndex = at
    const parts = header.exec(left)
    if (parts === null) return false
    const next = header.lastIndex + Number(parts[1]) + Number(parts[2]) + Number(parts[3]) + Number(parts[4])
    if (!Number.isSafeInteger(next) || next > cutAt) return false
    at = next
  }
  return at === cutAt
}

/**
 * **Details**
 *
 * A history is sealed only while it is at most `MOST_BELOW` long, so no true `below` a sender brings is longer. Not for
 * the `below` a row or an undo's event holds: `seal` can grow a history past the bound before it is let go.
 *
 * @category models
 * @since 0.0.0
 */
export const Below = S.String.check(S.isMaxLength(MOST_BELOW)).annotate({
  description: "A sealed history as a command brings it: at most MOST_BELOW characters"
})
export type Below = typeof Below.Type
export declare namespace Below {
  export type Encoded = string
}

/**
 * What a row's `below` text says: nothing below (`""`), a history that was let go (`CUT`), or a sealed history (a
 * seal starts with a number).
 *
 * @category models
 * @since 0.0.0
 */
export const BelowKind = LiteralKit(["Nothing", "Cut", "Sealed"]).annotate({
  identifier: "BelowKind",
  description: "What a row keeps below its decisions: nothing, a history let go, or a sealed history"
})
export type BelowKind = typeof BelowKind.Type
export declare namespace BelowKind {
  export type Encoded = "Nothing" | "Cut" | "Sealed"
}

/**
 * Nothing below a row's decisions.
 *
 * @category models
 * @since 0.0.0
 */
export class NothingBelow extends S.Opaque<NothingBelow, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Nothing") }).annotate({
    identifier: "NothingBelow",
    description: "Nothing below a row's decisions"
  })
) {}
export declare namespace NothingBelow {
  export interface Encoded {
    readonly kind: "Nothing"
  }
}

/**
 * A history below a row's decisions that was let go: an undo stops there.
 *
 * @category models
 * @since 0.0.0
 */
export class CutBelow extends S.Opaque<CutBelow, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Cut") }).annotate({
    identifier: "CutBelow",
    description: "A history below a row that was let go"
  })
) {}
export declare namespace CutBelow {
  export interface Encoded {
    readonly kind: "Cut"
  }
}

/**
 * A sealed history below a row's decisions, as `seal` wrote it.
 *
 * @category models
 * @since 0.0.0
 */
export class SealedBelow extends S.Opaque<SealedBelow, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Sealed"),
    seal: S.String.check(S.isPattern(/^-?[0-9]/, { expected: "a seal, which starts with a number" })).pipe(
      S.annotateKey({ description: "The sealed history, as `seal` wrote it" })
    )
  }).annotate({ identifier: "SealedBelow", description: "A sealed history below a row's decisions" })
) {}
export declare namespace SealedBelow {
  export interface Encoded {
    readonly kind: "Sealed"
    readonly seal: string
  }
}

/**
 * What a row keeps below its decisions, as a union read with its own `match`.
 *
 * @category models
 * @since 0.0.0
 */
export const BelowState = BelowKind.mapMembers(() => Tuple.make(NothingBelow, CutBelow, SealedBelow)).pipe(
  S.toTaggedUnion("kind")
)
export type BelowState = typeof BelowState.Type
export declare namespace BelowState {
  export type Encoded = NothingBelow.Encoded | CutBelow.Encoded | SealedBelow.Encoded
}

/**
 * A row's `below` text read as what it keeps. An empty string is nothing, either sentinel is history let go,
 * and a text that starts with a number is a seal. Encoding uses `CUT` for history let go.
 *
 * @category models
 * @since 0.0.0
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
  S.String.check(S.isPattern(/^-?[0-9]/, { expected: "a seal, which starts with a number" })).pipe(
    S.decodeTo(SealedBelow, {
      decode: SchemaGetter.transform((seal: string) => ({ kind: "Sealed" as const, seal })),
      encode: SchemaGetter.transform(({ seal }: SealedBelow.Encoded) => seal)
    })
  )
]).annotate({
  identifier: "BelowStateFromText",
  description: "A row's below text read as nothing, a history let go, or a sealed history"
})
export type BelowStateFromText = typeof BelowStateFromText.Type
export declare namespace BelowStateFromText {
  export type Encoded = string
}
