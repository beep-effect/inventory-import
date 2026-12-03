/**
 * What the people's store wrote for a removal: the member removed, or why nothing was.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $AccessDomainId } from "../../internal/identity.ts"

// The identifier keeps the subject it had in PeopleStore.port.ts: the annotation reads "People/PeopleStore".
const $I = $AccessDomainId.create("People/PeopleStore")

/**
 * What a removal wrote: the member removed, nothing because it would leave no admin, or nothing because they are gone.
 *
 * @category schemas
 */
export const RemoveWrite = S.TaggedUnion({ Removed: {}, LastAdmin: {}, Missing: {} }).pipe(
  $I.annoteSchema("RemoveWrite", { description: "What a removal wrote" })
)

/**
 * The decoded value of `RemoveWrite`.
 *
 * @category models
 */
export type RemoveWrite = typeof RemoveWrite.Type
/** Each case of `RemoveWrite`, and its encoded value written out. */
export declare namespace RemoveWrite {
  /** The member was removed. */
  export type removed = Extract<RemoveWrite, { readonly _tag: "Removed" }>
  export namespace removed {
    export interface Encoded {
      readonly _tag: "Removed"
    }
  }
  /** Nothing was Removed: it would leave no admin. */
  export type lastAdmin = Extract<RemoveWrite, { readonly _tag: "LastAdmin" }>
  export namespace lastAdmin {
    export interface Encoded {
      readonly _tag: "LastAdmin"
    }
  }
  /** Nothing was Removed: the member is gone. */
  export type missing = Extract<RemoveWrite, { readonly _tag: "Missing" }>
  export namespace missing {
    export interface Encoded {
      readonly _tag: "Missing"
    }
  }
  export type Encoded = removed.Encoded | lastAdmin.Encoded | missing.Encoded
}
