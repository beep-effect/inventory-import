/**
 * The server's decisions as one read or one answered save said them.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"

import { $I } from "../../internal/identity.ts"

/** The server's decisions as one read or one answered save said them, with the draft's revision they belong to. */
export class Picture extends S.Opaque<Picture, { readonly brand: unique symbol }>()(
  S.Struct({
    revision: S.Int,
    decisions: SavedDecisions
  }).pipe($I.annotate("Picture", { description: "A snapshot of the server decisions and the revision they belong to" }))
) {}
export declare namespace Picture {
  export interface Encoded {
    readonly revision: number
    readonly decisions: SavedDecisions.Encoded
  }
}
