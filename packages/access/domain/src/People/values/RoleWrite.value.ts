/**
 * What the people's store wrote for a change of role: the person changed, or why nothing was.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Person } from "@inventory/access-contract/People/values/Person.value"

import { $AccessDomainId } from "../../internal/identity.ts"

// The identifier keeps the subject it had in PeopleStore.port.ts: the annotation reads "People/PeopleStore".
const $I = $AccessDomainId.create("People/PeopleStore")

/**
 * What a change of role wrote: the person with the new role, nothing because it would leave no admin, or nothing
 * because the member is gone.
 *
 * @category schemas
 */
export const RoleWrite = S.TaggedUnion({ changed: { person: Person }, lastAdmin: {}, missing: {} }).pipe(
  $I.annoteSchema("RoleWrite", { description: "What a change of role wrote" })
)

/**
 * The decoded value of `RoleWrite`.
 *
 * @category models
 */
export type RoleWrite = typeof RoleWrite.Type
/** Each case of `RoleWrite`, and its encoded value written out. */
export declare namespace RoleWrite {
  /** The role was changed. */
  export type changed = Extract<RoleWrite, { readonly _tag: "changed" }>
  export namespace changed {
    export interface Encoded {
      readonly _tag: "changed"
      readonly person: Person.Encoded
    }
  }
  /** Nothing was changed: it would leave no admin. */
  export type lastAdmin = Extract<RoleWrite, { readonly _tag: "lastAdmin" }>
  export namespace lastAdmin {
    export interface Encoded {
      readonly _tag: "lastAdmin"
    }
  }
  /** Nothing was changed: the member is gone. */
  export type missing = Extract<RoleWrite, { readonly _tag: "missing" }>
  export namespace missing {
    export interface Encoded {
      readonly _tag: "missing"
    }
  }
  export type Encoded = changed.Encoded | lastAdmin.Encoded | missing.Encoded
}
