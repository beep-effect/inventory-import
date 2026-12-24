/**
 * One change an assistant request made, as the conversation keeps it in this browser.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { ViewChange } from "@inventory/catalog-contract/Assistant/values/ViewChange.value"

import { $I } from "../../internal/identity.ts"
import { Patch } from "./Patch.value.ts"

/**
 * An assistant change with its label and inverse patch
 *
 * **Details**
 *
 * One change a request made, what it says, what takes it back, and whether the person removed it.
 *
 * @see {@link Applied.Encoded} for fields such as `change` and `label`
 * @category models
 */
export class Applied extends S.Opaque<Applied, { readonly brand: unique symbol }>()(
  S.Struct({
    change: ViewChange,
    label: S.String,
    patch: Patch.annotateKey({ description: "The table state needed to undo this change" }),
    removed: S.Boolean.pipe(S.withConstructorDefault(Effect.succeed(false)))
  }).pipe($I.annotate("Applied", { description: "An assistant change with its label and inverse patch" }))
) {}
export declare namespace Applied {
  /**
   * The encoded form accepted by the `Applied` schema.
   *
   * @see {@link Applied} for the schema that checks fields such as `change` and `label`
   * @category models
   */
  export interface Encoded {
    readonly change: ViewChange.Encoded
    readonly label: string
    readonly patch: Patch.Encoded
    readonly removed: boolean
  }
}
