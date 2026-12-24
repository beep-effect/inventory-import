/**
 * The marker identifying a single in-flight read, even if another starts at the same time.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * The marker for one outstanding request
 *
 * **Details**
 *
 * The identity of an outstanding request and the time it started.
 *
 * @see {@link Out.Encoded} for the `at` field
 * @category models
 */
export class Out extends S.Opaque<Out, { readonly brand: unique symbol }>()(
  S.Struct({
    at: S.DateTimeUtc.annotateKey({ description: "When the request started" })
  }).pipe($I.annotate("Out", { description: "The marker for one outstanding request" }))
) {}

export declare namespace Out {
  /**
   * The encoded form accepted by the `Out` schema, with `at`.
   *
   * @see {@link Out} for the schema that checks the `at` field
   * @category models
   */
  export interface Encoded {
    readonly at: DateTime.Utc
  }
}
