/**
 * `Fact`, as `internal/schema/activity.ts` first wrote it.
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
 * @category models
 */
export class Fact extends S.Opaque<Fact, { readonly brand: unique symbol }>()(
  S.Struct({
    label: S.String.pipe(S.annotateKey({ description: "What the fact is about" })),
    value: S.String.pipe(S.annotateKey({ description: "The fact" }))
  }).pipe($I.annotate("Fact", { description: "A fact as label and value" }))
) {}

/** The encoded value of `Fact`, written out. */
export declare namespace Fact {
  export interface Encoded {
    readonly label: string
    readonly value: string
  }
}
