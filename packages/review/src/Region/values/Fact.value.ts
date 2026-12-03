/**
 * `Fact`, as `internal/schema/activity.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $ReviewId } from "../../internal/identity.ts"

const $I = $ReviewId.create("ReviewRegion")

/** A fact as label and value ("Model", "none"). */
export class Fact extends S.Opaque<Fact, { readonly brand: unique symbol }>()(
  S.Struct({
    label: S.String.pipe(S.annotateKey({ description: "What the fact is about" })),
    value: S.String.pipe(S.annotateKey({ description: "The fact" }))
  }).pipe($I.annoteSchema("Fact", { description: "A fact as label and value" }))
) {}

/** The encoded value of `Fact`, written out. */
export declare namespace Fact {
  export interface Encoded {
    readonly label: string
    readonly value: string
  }
}
