/**
 * A person as the People table shows them: with whether their role is being saved.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Person } from "@inventory/access-contract/People/values/Person.value"

import { $I } from "../../internal/identity.ts"

/**
 * A person and whether their role is being saved.
 *
 * **Details**
 *
 * A person as the table shows them: with whether their role is being saved.
 *
 * @category models
 */
export class PersonRow extends S.Opaque<PersonRow, { readonly brand: unique symbol }>()(
  S.Struct({
    person: Person,
    saving: S.Boolean.pipe(S.annotateKey({ description: "Whether this row's role write is pending." }))
  }).pipe($I.annotate("PersonRow", { description: "A person and whether their role is being saved." }))
) {}

export declare namespace PersonRow {
  /**
   * The person shown in the table and whether their role change is being saved.
   *
   * @category models
   */
  export interface Encoded {
    readonly person: Person.Encoded
    readonly saving: boolean
  }
}
