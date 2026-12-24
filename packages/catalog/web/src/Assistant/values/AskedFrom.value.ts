/**
 * Where a request to the table assistant was asked from, so its answer is applied only there.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { MemberKeyOrEmpty } from "@inventory/kernel/Member"

import { $I } from "../../internal/identity.ts"
import { AssistantScreen } from "./AssistantScreen.value.ts"

/**
 * The member and drawing in effect when the assistant was asked
 *
 * **Details**
 *
 * Where a request was asked from: who was signed in to which organization, and which drawing of the assistant.
 *
 * @see {@link AskedFrom.Encoded} for the `member` and `screen` fields
 * @category models
 */
export class AskedFrom extends S.Opaque<AskedFrom, { readonly brand: unique symbol }>()(
  S.Struct({ member: MemberKeyOrEmpty, screen: S.Option(AssistantScreen) }).pipe(
    $I.annotate("AskedFrom", {
      description: "The member and drawing in effect when the assistant was asked"
    })
  )
) {
  static readonly encodeEffect = S.encodeEffect(this)
}
export declare namespace AskedFrom {
  /**
   * The encoded form accepted by the `AskedFrom` schema, with `member`, `screen`.
   *
   * @see {@link AskedFrom} for the schema that checks the `member` and `screen` fields
   * @category models
   */
  export interface Encoded {
    readonly member: string
    readonly screen: O.Option<AssistantScreen.Encoded>
  }
}
