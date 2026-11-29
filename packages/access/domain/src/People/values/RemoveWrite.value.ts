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
export const RemoveWrite = S.TaggedUnion({ removed: {}, lastAdmin: {}, missing: {} }).pipe(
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
  export type removed = Extract<RemoveWrite, { readonly _tag: "removed" }>
  export namespace removed {
    export interface Encoded {
      readonly _tag: "removed"
    }
  }
  /** Nothing was removed: it would leave no admin. */
  export type lastAdmin = Extract<RemoveWrite, { readonly _tag: "lastAdmin" }>
  export namespace lastAdmin {
    export interface Encoded {
      readonly _tag: "lastAdmin"
    }
  }
  /** Nothing was removed: the member is gone. */
  export type missing = Extract<RemoveWrite, { readonly _tag: "missing" }>
  export namespace missing {
    export interface Encoded {
      readonly _tag: "missing"
    }
  }
  export type Encoded = removed.Encoded | lastAdmin.Encoded | missing.Encoded
}
