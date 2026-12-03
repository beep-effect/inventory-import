/**
 * One part of a decision a match put out of force: the row, the field whose column moved, what kind of part it was,
 * the match that took it back and whose part it was (the row's own decision, or an act on a group).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { TakenBackKind } from "@inventory/catalog-contract/Import/values/TakenBackKind.value"
import { Field } from "@inventory/catalog-contract/values/Field.value"

import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"

/**
 * **Details**
 *
 * `field` is the field whose column the match moved; for an accept or an undone fix, the field accepted or undone; for
 * a Replace or Keep-stored taken back because the row compares otherwise with its stored item, the field named for
 * that change. `group` is the change of the act on a group that laid the part; none when it was the row's own
 * decision's.
 *
 * @category models
 * @since 0.0.0
 */
export class TakenBack extends S.Opaque<TakenBack, { readonly brand: unique symbol }>()(
  S.Struct({
    rowId: S.String.pipe(S.annotateKey({ description: "The row (`row-7`)" })),
    field: Field.pipe(S.annotateKey({ description: "The field whose column the match moved" })),
    kind: TakenBackKind.pipe(
      S.annotateKey({ description: "An accept, a Replace or Keep-stored, a keep of one of two, or an undone fix" })
    ),
    matching: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "The matching of the match that took it back" })
    ),
    group: S.NullOr(Change).pipe(
      S.annotateKey({ description: "The act on a group whose part it was, by its change; null for the row's own" }),
      S.decodeTo(Change.pipe(S.toType, S.Option), SchemaTransformation.optionFromNullOr())
    )
  }).pipe($I.annotate("TakenBack", { description: "One part of a decision a match put out of force" }))
) {}
/**
 * The encoded side of `TakenBack`: the same fields, `group` a change or null.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace TakenBack {
  export interface Encoded {
    readonly rowId: string
    readonly field: Field.Encoded
    readonly kind: TakenBackKind.Encoded
    readonly matching: number
    readonly group: number | null
  }
}
