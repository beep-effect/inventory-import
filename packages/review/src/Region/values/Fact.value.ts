/**
 * Pairs a label with its value in the import activity panel.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * A fact as label and value
 *
 * **Details**
 *
 * A fact as label and value ("Model", "none").
 *
 * @see {@link Fact.Encoded} for the `label` and `value` fields
 * @category models
 */
export class Fact extends S.Opaque<Fact, { readonly brand: unique symbol }>()(
  S.Struct({
    label: S.String.pipe(S.annotateKey({ description: "What the fact is about" })),
    value: S.String.pipe(S.annotateKey({ description: "The fact" }))
  }).pipe($I.annotate("Fact", { description: "A fact as label and value" }))
) {}

export declare namespace Fact {
  /**
   * The encoded value of `Fact`, written out.
   *
   * @see {@link Fact} for the schema that checks the `label` and `value` fields
   * @category models
   */
  export interface Encoded {
    readonly label: string
    readonly value: string
  }
}
