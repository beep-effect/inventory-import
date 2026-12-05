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
 * Add the person who signed up with this email, with this role.
 *
 * @category schemas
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
/** The encoded value of `AddPerson`, written out. */
export declare namespace AddPerson {
  export interface Encoded {
    readonly email: EmailToFind.Encoded
    readonly role: Role.Encoded
  }
}

/**
 * Give a member this role.
 *
 * @category schemas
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
/** The encoded value of `ChangeRole`, written out. */
export declare namespace ChangeRole {
  export interface Encoded {
    readonly role: Role.Encoded
  }
}

/**
 * What adding a person comes to: the person added (or already there with that role), or why not
 * (`AddPersonProblem`), answered with 200 either way: an email nobody signed up with is a problem with what the admin
 * typed, not a request error.
 *
 * @category schemas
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

/**
 * The decoded value of `AddPersonOutcome`: the person added, or why not.
 *
 * @category models
 */
export type AddPersonOutcome = typeof AddPersonOutcome.Type
/** The encoded value of `AddPersonOutcome`, written out. */
export declare namespace AddPersonOutcome {
  export type Encoded = Result.Result<Person.Encoded, AddPersonProblem.Encoded>
}
