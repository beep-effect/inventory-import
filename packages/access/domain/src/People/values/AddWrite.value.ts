/**
 * What the people's store wrote for an add: the person added, or that they were already a member.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { Person } from "@inventory/access-contract/People/values/Person.value"

import { $AccessDomainId } from "../../internal/identity.ts"

// The identifier keeps the subject it had in PeopleStore.port.ts: the annotation reads "People/PeopleStore".
const $I = $AccessDomainId.create("People/PeopleStore")

/**
 * What an add wrote: the person added, or nothing because the account is already a member (`existing` is them, none
 * if they left between the write and the read).
 *
 * @category schemas
 */
export const AddWrite = S.TaggedUnion({
  Added: { person: Person },
  AlreadyMember: { existing: S.Option(Person) }
}).pipe($I.annoteSchema("AddWrite", { description: "What an add wrote: the person, or that they were already there" }))

/**
 * The decoded value of `AddWrite`.
 *
 * @category models
 */
export type AddWrite = typeof AddWrite.Type
/** Each case of `AddWrite`, and its encoded value written out. */
export declare namespace AddWrite {
  /** The person was added. */
  export type added = Extract<AddWrite, { readonly _tag: "Added" }>
  export namespace added {
    export interface Encoded {
      readonly _tag: "Added"
      readonly person: Person.Encoded
    }
  }
  /** The account was already a member. */
  export type alreadyMember = Extract<AddWrite, { readonly _tag: "AlreadyMember" }>
  export namespace alreadyMember {
    export interface Encoded {
      readonly _tag: "AlreadyMember"
      readonly existing: O.Option<Person.Encoded>
    }
  }
  export type Encoded = added.Encoded | alreadyMember.Encoded
}
