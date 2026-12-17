/**
 * What an admin may ask about an organization's people, and what adding a person comes to.
 *
 * @packageDocumentation
 */

import type * as Result from "effect/Result"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { Role } from "@inventory/kernel/Role"

import { $I } from "../internal/identity.ts"
import { AddPersonProblem } from "./values/AddPersonProblem.value.ts"
import { EmailToFind, emailDescription } from "./values/EmailToFind.value.ts"
import { Person } from "./values/Person.value.ts"

/**
 * Add the person who signed up with this email, with this role
 *
 * @see {@link AddPerson.Encoded} for the submitted email and initial role
 * @category models
 */
export class AddPerson extends S.Opaque<AddPerson, { readonly brand: unique symbol }>()(
  S.Struct({
    email: EmailToFind.pipe(
      S.annotateKey({ description: emailDescription, messageMissingKey: "Give the email the person signed up with." })
    ),
    role: Role.pipe(
      S.annotateKey({
        description: "The role the person being added is given in this organization",
        messageMissingKey: "Choose a role: viewer, editor or admin."
      })
    )
  }).pipe($I.annotate("AddPerson", { description: "Add the person who signed up with this email, with this role" }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownResult = S.decodeUnknownResult(this)
}
export declare namespace AddPerson {
  /**
   * The email and role an administrator submits when adding a person.
   *
   * @see {@link AddPerson} for the schema that reads the email and role for a new member
   * @category models
   */
  export interface Encoded {
    readonly email: EmailToFind.Encoded
    readonly role: Role.Encoded
  }
}

/**
 * Give a member this role
 *
 * @see {@link ChangeRole.Encoded} for the replacement role in the request body
 * @category models
 */
export class ChangeRole extends S.Opaque<ChangeRole, { readonly brand: unique symbol }>()(
  S.Struct({
    role: Role.pipe(
      S.annotateKey({
        description: "The role the member is given in this organization, in place of the one they have",
        messageMissingKey: "Choose a role: viewer, editor or admin."
      })
    )
  }).pipe($I.annotate("ChangeRole", { description: "Give a member this role" }))
) {
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
  )
}
export declare namespace ChangeRole {
  /**
   * The member's replacement role sent by an administrator.
   *
   * @see {@link ChangeRole} for the schema that reads a member's new role
   * @category models
   */
  export interface Encoded {
    readonly role: Role.Encoded
  }
}

/**
 * The person added, or why they could not be (an AddPersonProblem)
 *
 * **Details**
 *
 * The HTTP 200 response is a `Result`. Its success value is the {@link Person} added or already in the organization
 * with that role. Its failure value is the {@link AddPersonProblem} the form shows beside the email.
 *
 * @see {@link AddPersonOutcome.Encoded} for the two possible response shapes
 * @category models
 */
export const AddPersonOutcome = S.Result(
  S.suspend(() => Person).annotate({
    description: "The person added, or already in the organization with that role"
  }),
  S.suspend(() => AddPersonProblem).annotate({
    description: "Why the person could not be added, shown beside the email typed"
  })
).pipe(
  $I.annotate("AddPersonOutcome", {
    description: "The person added, or why they could not be (an AddPersonProblem)"
  })
)

export type AddPersonOutcome = typeof AddPersonOutcome.Type
export declare namespace AddPersonOutcome {
  /**
   * The HTTP response carries a `Result`. On success, {@link Person} decodes the membership details.
   * On failure, {@link AddPersonProblem} decodes the reason and the suggested action for the admin.
   *
   * @see {@link AddPersonOutcome} for the schema that distinguishes a person from a form problem
   * @category models
   */
  export type Encoded = Result.Result<Person.Encoded, AddPersonProblem.Encoded>
}
