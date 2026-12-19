/**
 * A role change the person made on one row of the People table.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Person } from "@inventory/access-contract/People/values/Person.value"
import { Role } from "@inventory/kernel/Role"

import { $I } from "../../internal/identity.ts"

/**
 * The role chosen for one person.
 *
 * **Details**
 *
 * A role change the person made on one row.
 *
 * @see {@link RoleChange.Encoded} for the person and the newly selected role
 * @category models
 */
export class RoleChange extends S.Opaque<RoleChange, { readonly brand: unique symbol }>()(
  S.Struct({
    person: Person,
    role: Role.pipe(S.annotateKey({ description: "The new role selected for the write." }))
  }).pipe($I.annotate("RoleChange", { description: "The role chosen for one person." }))
) {}

export declare namespace RoleChange {
  /**
   * The encoded selection of a new role.
   *
   * @see {@link RoleChange} for the schema that decodes a role selection
   * @category models
   */
  export interface Encoded {
    readonly person: Person.Encoded
    readonly role: Role.Encoded
  }
}
