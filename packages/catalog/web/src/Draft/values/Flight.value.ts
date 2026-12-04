/**
 * A save or a confirm that is out.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Side } from "./Side.value.ts"

/** A save or a confirm that is out: the id it was sent with, and the rows it carries. */
export class Flight extends S.Opaque<Flight, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.Int,
    rows: S.Record(S.String, Side)
  }).pipe($I.annotate("Flight", { description: "A request in flight and the rows it carries" }))
) {}
export declare namespace Flight {
  export interface Encoded {
    readonly id: number
    readonly rows: Readonly<Record<string, Side.Encoded>>
  }
}
