/**
 * What the people's store wrote for an add: the person added, or that they were already a member.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { Person } from "@inventory/access-contract/People/values/Person.value"

import { $I } from "../../internal/identity.ts"

/**
 * What an add wrote: the person, or that they were already there
 *
 * **Details**
 *
 * A successful add returns the {@link Person} added. If the account was already a member, nothing is written.
 * In that case `existing` holds the member unless they left between the write and the read.
 *
 * @see {@link AddWrite.Encoded} for the payloads for a successful add and an existing membership
 * @category models
 */
export const AddWrite = S.TaggedUnion({
  Added: { person: Person },
  AlreadyMember: { existing: S.Option(Person) }
}).pipe($I.annotate("AddWrite", { description: "What an add wrote: the person, or that they were already there" }))

export type AddWrite = typeof AddWrite.Type
export declare namespace AddWrite {
  /**
   * The person was added.
   *
   * @category models
   */
  export type added = Extract<AddWrite, { readonly _tag: "Added" }>
  /**
   * The serialized result of adding a new member.
   *
   * @category models
   */
  export namespace added {
    /**
     * The stored person returned after the add succeeded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Added"
      readonly person: Person.Encoded
    }
  }
  /**
   * The account was already a member.
   *
   * @category models
   */
  export type alreadyMember = Extract<AddWrite, { readonly _tag: "AlreadyMember" }>
  /**
   * The serialized result when the account was already a member.
   *
   * @category models
   */
  export namespace alreadyMember {
    /**
     * The overlapping-add result, including the existing member when it was read.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "AlreadyMember"
      readonly existing: O.Option<Person.Encoded>
    }
  }
  /**
   * The result of the add operation before decoding.
   *
   * @see {@link AddWrite} for the schema that distinguishes a new member from an existing one
   * @category models
   */
  export type Encoded = added.Encoded | alreadyMember.Encoded
}
