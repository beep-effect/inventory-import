/**
 * A question about one step at two times.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"
import { WorkItemRef } from "./WorkItemRef.value.ts"

/**
 * A question about one step at two times.
 *
 * @see {@link GetWorkItemInput.Encoded} for the step reference and both timestamps.
 * @category models
 */
export class GetWorkItemInput extends S.Opaque<GetWorkItemInput, { readonly brand: unique symbol }>()(
  S.Struct({
    item: WorkItemRef.annotateKey({ description: "Step to inspect." }),
    validAt: S.DateTimeUtcFromString.annotateKey({ description: "Time the question concerns." }),
    knownAt: S.DateTimeUtcFromString.annotateKey({ description: "Latest admissible recording time." })
  }).pipe($I.annotate("GetWorkItemInput", { description: "A question about one step at two times." }))
) {}
export declare namespace GetWorkItemInput {
  /**
   * The encoded form of GetWorkItemInput.
   *
   * @see {@link GetWorkItemInput} for validating the step and decoding both query times.
   * @category models
   */
  export interface Encoded {
    readonly item: WorkItemRef.Encoded
    readonly validAt: string
    readonly knownAt: string
  }
}
