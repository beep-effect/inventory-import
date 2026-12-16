/**
 * What the people's store wrote for a change of role: the person changed, or why nothing was.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Person } from "@inventory/access-contract/People/values/Person.value"

import { $I } from "../../internal/identity.ts"

/**
 * What a change of role wrote
 *
 * **Details**
 *
 * What a change of role wrote: the person with the new role, nothing because it would leave no admin, or nothing
 * because the member is gone.
 *
 * @see {@link RoleWrite.Encoded} for the possible stored outcomes of a role change
 * @category models
 */
export const RoleWrite = S.TaggedUnion({ Changed: { person: Person }, LastAdmin: {}, Missing: {} }).pipe(
  $I.annotate("RoleWrite", { description: "What a change of role wrote" })
)

export type RoleWrite = typeof RoleWrite.Type
export declare namespace RoleWrite {
  /**
   * The role was changed.
   *
   * @category models
   */
  export type changed = Extract<RoleWrite, { readonly _tag: "Changed" }>
  /**
   * The serialized result of setting a member's role.
   *
   * @category models
   */
  export namespace changed {
    /**
     * The person returned after the requested role was written.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Changed"
      readonly person: Person.Encoded
    }
  }
  /**
   * Nothing was Changed: it would leave no admin.
   *
   * @category models
   */
  export type lastAdmin = Extract<RoleWrite, { readonly _tag: "LastAdmin" }>
  /**
   * The serialized result when a role change would leave no administrator.
   *
   * @category models
   */
  export namespace lastAdmin {
    /**
     * The refusal returned when the final administrator would lose that role.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "LastAdmin"
    }
  }
  /**
   * Nothing was Changed: the member is gone.
   *
   * @category models
   */
  export type missing = Extract<RoleWrite, { readonly _tag: "Missing" }>
  /**
   * The serialized result when a role change names an absent member.
   *
   * @category models
   */
  export namespace missing {
    /**
     * The role-change result for a missing member.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Missing"
    }
  }
  /**
   * The result of the store's role-change operation before decoding.
   *
   * @see {@link RoleWrite} for the schema that distinguishes a changed role from a refused or missing write
   * @category models
   */
  export type Encoded = changed.Encoded | lastAdmin.Encoded | missing.Encoded
}
