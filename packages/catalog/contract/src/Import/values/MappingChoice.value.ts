/**
 * A column the person chose for a field. The one thing not to break: `column` none (null on the wire) means none, on
 * purpose, never a column not chosen yet.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"
import { nullAsNone } from "@beep/schema/Wire"

import { $I } from "../../internal/identity.ts"
import { Field } from "../../values/Field.value.ts"

/**
 * A column the person chose for a field; column null means none, on purpose
 *
 * **Details**
 *
 * A column the person chose for a field. `column` none (null on the wire) means none, on purpose.
 *
 * @see {@link MappingChoice.Encoded} for fields such as `field` and `column`
 * @category models
 */
export class MappingChoice extends S.Opaque<MappingChoice, { readonly brand: unique symbol }>()(
  S.Struct({
    field: Field,
    column: S.Int.pipe(nullAsNone({ description: "The file column's position, from 0; null for none, on purpose" })),
    by: S.Literals(["Person"]).annotateKey({ description: "Who chose it: always a person" }),
    // The key's description sits before the decoding default, so the published document keeps it.
    at: S.Int.annotateKey({
      description:
        "The first matching of the import (counted from 1) on which the field read this column by a person's choice: a decision made on an earlier matching was made before the field read this column, so a decision that rests on the field's column (an accept, an undone fix, and for the SKU a Replace, a Keep-stored or a keep-one-of-two) is not applied. Choosing the column the field already reads changes nothing: the choice keeps the matching it had, 0 when the field read the column by its heading"
    }).pipe(S.withDecodingDefaultKey(Effect.succeed(0)))
  }).pipe(
    $I.annotate("MappingChoice", {
      description: "A column the person chose for a field; column null means none, on purpose"
    })
  )
) {
  /** The saved choices for the mapping. */
  static readonly Collection = this.pipe(
    S.Array,
    withStatics((items) => ({
      FromJson: items.pipe(
        S.fromJsonString,
        withStatics((wire) => ({ decodeEffect: S.decodeEffect(wire) }))
      )
    }))
  )
}
export declare namespace MappingChoice {
  /**
   * `MappingChoice` on the wire.
   *
   * @see {@link MappingChoice} for the schema that checks fields such as `field` and `column`
   * @category models
   */
  export interface Encoded {
    readonly field: Field.Encoded
    readonly column: number | null
    readonly by: "Person"
    readonly at?: number
  }
}
