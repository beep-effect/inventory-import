/**
 * Whether an act still gives its rows what it decided: in force, or undone at a change. The one thing not to break:
 * the stored and sent `undoneAt` keeps its number, 0 while the act is in force.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Whether an act is in force or was undone.
 *
 * @category models
 * @since 0.0.0
 */
export const ActStandingKind = LiteralKit(["inForce", "undone"]).pipe($I.annotate("ActStandingKind", {
  description: "Whether an act still gives its rows what it decided, or was undone"
}))
/**
 * The decoded value of `ActStandingKind`.
 *
 * @category models
 * @since 0.0.0
 */
export type ActStandingKind = typeof ActStandingKind.Type
/** `ActStandingKind` on the wire. */
export declare namespace ActStandingKind {
  export type Encoded = "inForce" | "undone"
}

/**
 * An act that still gives its rows what it decided.
 *
 * @category models
 * @since 0.0.0
 */
export class InForce extends S.Opaque<InForce, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("inForce") }).pipe($I.annotate("InForce", {
    description: "An act that still gives its rows what it decided"
  }))
) {}
/** `InForce` in memory. */
export declare namespace InForce {
  export interface Encoded {
    readonly kind: "inForce"
  }
}

/**
 * An act that was undone, and the change that undid it: a change is numbered from 1.
 *
 * @category models
 * @since 0.0.0
 */
export class Undone extends S.Opaque<Undone, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("undone"),
    at: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "The change that undid the act, from 1" })
    )
  }).pipe($I.annotate("Undone", { description: "An act that was undone, and the change that undid it" }))
) {}
/** `Undone` in memory. */
export declare namespace Undone {
  export interface Encoded {
    readonly kind: "undone"
    readonly at: number
  }
}

/**
 * Whether an act is in force or undone, read with the union's own `match` and `guards`.
 *
 * @category models
 * @since 0.0.0
 */
export const ActStanding = ActStandingKind.mapMembers(() => Tuple.make(InForce, Undone)).pipe(S.toTaggedUnion("kind"))
/**
 * The decoded value of `ActStanding`.
 *
 * @category models
 * @since 0.0.0
 */
export type ActStanding = typeof ActStanding.Type
/** `ActStanding` in memory. */
export declare namespace ActStanding {
  export type Encoded = InForce.Encoded | Undone.Encoded
}

/**
 * An act's `undoneAt` read as its standing, and written back as the same number: 0 is in force, a change from 1 is
 * the change that undid it. A negative number is refused.
 *
 * **Details**
 *
 * The stored column and the state keep the number. The model's lock reads `undoneAt === 0` as written
 * (`DecideGroup.InForce`, `UndoGroup.AGroupIsTakenBackOnce`): step 9 of schema-and-unions moves those bodies here.
 *
 * @category models
 * @since 0.0.0
 */
export const ActStandingFromUndoneAt = S.Union([
  S.Literal(0).pipe(
    S.decodeTo(InForce, {
      decode: SchemaGetter.transform(() => ({ kind: "inForce" as const })),
      encode: SchemaGetter.transform((): 0 => 0)
    })
  ),
  S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
    S.decodeTo(Undone, {
      decode: SchemaGetter.transform((at: number) => ({ kind: "undone" as const, at })),
      encode: SchemaGetter.transform(({ at }: Undone.Encoded) => at)
    })
  )
]).pipe($I.annotate("ActStandingFromUndoneAt", {
  description: "An act's undoneAt read as in force (0) or undone at a change"
}))
/**
 * The decoded value of `ActStandingFromUndoneAt`.
 *
 * @category models
 * @since 0.0.0
 */
export type ActStandingFromUndoneAt = typeof ActStandingFromUndoneAt.Type
/** `ActStandingFromUndoneAt` on the wire: the act's `undoneAt`. */
export declare namespace ActStandingFromUndoneAt {
  export type Encoded = number
}
