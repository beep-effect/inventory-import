/**
 * A role change the person made on one row of the People table.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Person } from "@inventory/access-contract/People/values/Person.value"
import { Role } from "@inventory/kernel/Role"

import { $AccessWebId } from "../../internal/identity.ts"

const $I = $AccessWebId.create("People")

/** A role change the person made on one row. */
export class RoleChange extends S.Opaque<RoleChange, { readonly brand: unique symbol }>()(
  S.Struct({
    person: Person,
    role: Role.pipe(S.annotateKey({ description: "The new role selected for the write." }))
  }).pipe($I.annoteSchema("RoleChange", { description: "The role chosen for one person." }))
) {}

/** The encoded selection of a new role. */
export declare namespace RoleChange {
  export interface Encoded {
    readonly person: Person.Encoded
    readonly role: Role.Encoded
  }
}
