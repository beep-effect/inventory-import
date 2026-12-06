/**
 * Whether an act still gives its rows what it decided: in force, or undone at a change. The one thing not to break:
 * the stored and sent `undoneAt` keeps its number, 0 while the act is in force.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"

/**
 * Whether an act still gives its rows what it decided, or was undone
 *
 * **Details**
 *
 * Whether an act is in force or was undone.
 *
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
   * @category models
   */
  export type Encoded = "InForce" | "Undone"
}

const readStanding = <const Current extends string, const Legacy extends string>({
  current,
  legacy
}: {
  readonly current: Current
  readonly legacy: Legacy
}) =>
  // literal-case: the reader accepts the old Durable Object snapshot's discriminator
  S.Union([S.Literal(current), S.Literal(legacy)]).pipe(
    S.decodeTo(
      S.tag(current),
      SchemaTransformation.transform({
        decode: (_input: Current | Legacy) => current,
        encode: (_value: Current): Current | Legacy => current
      })
    )
  )

/**
 * An act that still gives its rows what it decided
 *
 * @category models
 */
export class InForce extends S.Opaque<InForce, { readonly brand: unique symbol }>()(
  S.Struct({ kind: readStanding({ current: "InForce", legacy: "inForce" }) }).pipe(
    $I.annotate("InForce", {
      description: "An act that still gives its rows what it decided"
    })
  )
) {}
export declare namespace InForce {
  /**
   * The `InForce` shape as it is encoded.
   *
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
 * @category models
 */
export class Undone extends S.Opaque<Undone, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: readStanding({ current: "Undone", legacy: "undone" }),
    at: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "The change that undid the act, from 1" })
    )
  }).pipe($I.annotate("Undone", { description: "An act that was undone, and the change that undid it" }))
) {}
export declare namespace Undone {
  /**
   * The `Undone` shape as it is encoded.
   *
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
   * @category models
   */
  export type Encoded = InForce.Encoded | Undone.Encoded
}

/**
 * An act's undoneAt read as in force (0) or undone at a change
 *
 * **Details**
 *
 * An act's `undoneAt` read as its standing, and written back as the same number: 0 is in force, a change from 1 is
 * the change that undid it. A negative number is refused.
 *
 * The stored column and the state keep the number. The model's lock reads `undoneAt === 0` as written
 * (`DecideGroup.InForce`, `UndoGroup.AGroupIsTakenBackOnce`): moves those bodies here.
 *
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
   * @category models
   */
  export type Encoded = number
}
