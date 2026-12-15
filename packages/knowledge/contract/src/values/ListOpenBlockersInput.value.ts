/**
 * Cutoffs for listing blocked steps.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * Cutoffs for listing blocked steps.
 *
 * @category models
 */
export class ListOpenBlockersInput extends S.Opaque<ListOpenBlockersInput, { readonly brand: unique symbol }>()(
  S.Struct({
    validAt: S.DateTimeUtcFromString.annotateKey({ description: "Time the question concerns." }),
    knownAt: S.DateTimeUtcFromString.annotateKey({ description: "Latest admissible recording time." })
  }).pipe($I.annotate("ListOpenBlockersInput", { description: "Cutoffs for listing blocked steps." }))
) {}
export declare namespace ListOpenBlockersInput {
  /**
   * The encoded form of ListOpenBlockersInput.
   *
   * @category models
   */
  export interface Encoded {
    readonly validAt: string
    readonly knownAt: string
  }
}
