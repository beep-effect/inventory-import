/**
 * What the people's store wrote for a removal: the member removed, or why nothing was.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * What a removal wrote
 *
 * **Details**
 *
 * What a removal wrote: the member removed, nothing because it would leave no admin, or nothing because they are gone.
 *
 * @see {@link RemoveWrite.Encoded} for the payloads for removal, a missing member and a protected last admin
 * @category models
 */
export const RemoveWrite = S.TaggedUnion({ Removed: {}, LastAdmin: {}, Missing: {} }).pipe(
  $I.annotate("RemoveWrite", { description: "What a removal wrote" })
)

export type RemoveWrite = typeof RemoveWrite.Type
export declare namespace RemoveWrite {
  /**
   * The member was removed.
   *
   * @category models
   */
  export type removed = Extract<RemoveWrite, { readonly _tag: "Removed" }>
  /**
   * The serialized result of a successful removal.
   *
   * @category models
   */
  export namespace removed {
    /**
     * The removal result returned after the store removed the member.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Removed"
    }
  }
  /**
   * Nothing was Removed: it would leave no admin.
   *
   * @category models
   */
  export type lastAdmin = Extract<RemoveWrite, { readonly _tag: "LastAdmin" }>
  /**
   * The serialized result when removal would leave no administrator.
   *
   * @category models
   */
  export namespace lastAdmin {
    /**
     * The refusal returned when the final administrator would be removed.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "LastAdmin"
    }
  }
  /**
   * Nothing was Removed: the member is gone.
   *
   * @category models
   */
  export type missing = Extract<RemoveWrite, { readonly _tag: "Missing" }>
  /**
   * The serialized result when the member could not be found.
   *
   * @category models
   */
  export namespace missing {
    /**
     * The removal result for an absent member.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Missing"
    }
  }
  /**
   * The stored result of attempting to remove a member.
   *
   * @see {@link RemoveWrite} for the schema that distinguishes removal from a refused or missing write
   * @category models
   */
  export type Encoded = removed.Encoded | lastAdmin.Encoded | missing.Encoded
}
