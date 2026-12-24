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
import { withStatics } from "@beep/schema/SchemaUtils"
import { tagOrLegacy } from "@beep/schema/Wire"

import { $I } from "../internal/identity.ts"

/**
 * Whether an act still gives its rows what it decided, or was undone
 *
 * @see {@link ActStandingKind.Encoded} for the input alternatives `"InForce"` and `"Undone"`
 * @see {@link ActStanding} for the union these tags distinguish
 * @category models
 */
export const ActStandingKind = LiteralKit(["InForce", "Undone"]).pipe(
  $I.annotate("ActStandingKind", {
    description: "Whether an act still gives its rows what it decided, or was undone"
  })
)
export type ActStandingKind = typeof ActStandingKind.Type
export declare namespace ActStandingKind {
  /**
   * The `ActStandingKind` shape as it is encoded.
   *
   * @see {@link ActStandingKind} for the schema that distinguishes the cases `"InForce"` and `"Undone"`
   * @category models
   */
  export type Encoded = "InForce" | "Undone"
}

/**
 * An act that still gives its rows what it decided
 *
 * @see {@link InForce.Encoded} for the `kind` field
 * @category models
 */
export class InForce extends S.Opaque<InForce, { readonly brand: unique symbol }>()(
  S.Struct({ kind: tagOrLegacy({ current: "InForce", legacy: "inForce" }) }).pipe(
    $I.annotate("InForce", {
      description: "An act that still gives its rows what it decided"
    })
  )
) {}
export declare namespace InForce {
  /**
   * The `InForce` shape as it is encoded.
   *
   * @see {@link InForce} for the schema that checks the `kind` field
   * @category models
   */
  export interface Encoded {
    readonly kind: "InForce" | "inForce"
  }
}

/**
 * An act that was undone, and the change that undid it
 *
 * **Details**
 *
 * An act that was undone, and the change that undid it: a change is numbered from 1.
 *
 * @see {@link Undone.Encoded} for the `kind` and `at` fields
 * @category models
 */
export class Undone extends S.Opaque<Undone, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: tagOrLegacy({ current: "Undone", legacy: "undone" }),
    at: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "The change that undid the act, from 1" })
    )
  }).pipe($I.annotate("Undone", { description: "An act that was undone, and the change that undid it" }))
) {}
export declare namespace Undone {
  /**
   * The `Undone` shape as it is encoded.
   *
   * @see {@link Undone} for the schema that checks the `kind` and `at` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Undone" | "undone"
    readonly at: number
  }
}

/**
 * Whether an act is in force or undone, read with the union's own `match` and `guards`.
 *
 * @see {@link ActStanding.Encoded} for the input alternatives `InForce.Encoded` and `Undone.Encoded`
 * @category models
 */
export const ActStanding = ActStandingKind.mapMembers(() => Tuple.make(InForce, Undone)).pipe(
  $I.annotate("ActStanding", {
    description: "Whether an act is in force or undone, read with the union's own `match` and `guards`."
  }),
  S.toTaggedUnion("kind"),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)
export type ActStanding = typeof ActStanding.Type
export declare namespace ActStanding {
  /**
   * The `ActStanding` shape as it is encoded.
   *
   * @see {@link ActStanding} for the schema that distinguishes the cases `InForce.Encoded` and `Undone.Encoded`
   * @category models
   */
  export type Encoded = InForce.Encoded | Undone.Encoded
}

/**
 * An act's undoneAt read as in force (0) or undone at a change
 *
 * **Details**
 *
 * An act's `undoneAt` read as its {@link ActStanding}, and written back as the same number: 0 is in force, a
 * change from 1 is the change that undid it. A negative number is refused.
 *
 * The stored column and the state keep the number. The model's lock reads `undoneAt === 0` as written
 * (`DecideGroup.InForce`, `UndoGroup.AGroupIsTakenBackOnce`).
 *
 * @see {@link ActStandingFromUndoneAt.Encoded} for the stored change number, with zero for an act still in force
 * @category models
 */
export const ActStandingFromUndoneAt = S.Union([
  S.Literal(0).pipe(
    S.decodeTo(InForce, {
      decode: SchemaGetter.transform(() => ({ kind: "InForce" as const })),
      encode: SchemaGetter.transform((): 0 => 0)
    })
  ),
  S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
    S.decodeTo(Undone, {
      decode: SchemaGetter.transform((at: number) => ({ kind: "Undone" as const, at })),
      encode: SchemaGetter.transform(({ at }: Undone.Encoded) => at)
    })
  )
]).pipe(
  $I.annotate("ActStandingFromUndoneAt", {
    description: "An act's undoneAt read as in force (0) or undone at a change"
  }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)
export type ActStandingFromUndoneAt = typeof ActStandingFromUndoneAt.Type
export declare namespace ActStandingFromUndoneAt {
  /**
   * The `ActStandingFromUndoneAt` shape as it is encoded.
   *
   * @see {@link ActStandingFromUndoneAt} for the schema that checks the act standing from undone at supplied as a number
   * @category models
   */
  export type Encoded = number
}
