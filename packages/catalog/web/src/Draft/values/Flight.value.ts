/**
 * A save or a confirm that is out.
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Side } from "./Side.value.ts"

/**
 * A request in flight and the rows it carries
 *
 * **Details**
 *
 * A save or a confirm that is out: the id it was sent with, and the rows it carries.
 *
 * @see {@link Flight.Encoded} for the `id` and `rows` fields
 * @category models
 */
export class Flight extends S.Opaque<Flight, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.Int,
    rows: S.Record(S.String, Side)
  }).pipe($I.annotate("Flight", { description: "A request in flight and the rows it carries" }))
) {}
export declare namespace Flight {
  /**
   * The encoded form accepted by the `Flight` schema, with `id`, `rows`.
   *
   * @see {@link Flight} for the schema that checks the `id` and `rows` fields
   * @category models
   */
  export interface Encoded {
    readonly id: number
    readonly rows: R.ReadonlyRecord<string, Side.Encoded>
  }
}
