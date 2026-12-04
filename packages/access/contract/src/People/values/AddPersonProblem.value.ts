/**
 * Why an admin's "add a person" could not add them, with the two kinds of reason.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { Sentence } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"

/**
 * Nobody has signed up with the email, or they are already a member with another role
 *
 * **Details**
 *
 * The two reasons an add comes to nothing: nobody signed up with the email, or they are already a member.
 *
 * @category models
 */
export const AddPersonProblemKind = LiteralKit(["NoAccount", "AlreadyMember"]).pipe(
  $I.annotate("AddPersonProblemKind", {
    description: "Nobody has signed up with the email, or they are already a member with another role"
  })
)

/**
 * The decoded value of `AddPersonProblemKind`.
 *
 * @category models
 */
export type AddPersonProblemKind = typeof AddPersonProblemKind.Type
/** The encoded value of `AddPersonProblemKind`, written out. */
export declare namespace AddPersonProblemKind {
  export type Encoded = "NoAccount" | "AlreadyMember"
}

/**
 * Why a person could not be added, as data the form shows beside the email typed
 *
 * **Details**
 *
 * Why an admin's "add a person" could not add them, as data the form shows beside the email typed: nobody has
 * signed up with that email (`noAccount`), or they are already in the organization with another role
 * (`alreadyMember`). A problem with what the person typed, so never a request error.
 *
 * @category models
 */
export class AddPersonProblem extends S.Opaque<AddPersonProblem, { readonly brand: unique symbol }>()(
  S.TaggedStruct("AddPersonProblem", {
    kind: AddPersonProblemKind.pipe(S.annotateKey({ description: "Why the person could not be added" })),
    problem: S.RedactedFromValue(Sentence).pipe(
      S.flip,
      S.annotateKey({ description: "What is wrong with the email given, in a sentence" }),
      S.flip,
      S.annotateKey({ description: "What is wrong with the email given, in a sentence" })
    ),
    todo: Sentence.pipe(S.annotateKey({ description: "What the admin can do instead, in a sentence" }))
  }).pipe(
    $I.annotate("AddPersonProblem", {
      description: "Why a person could not be added, as data the form shows beside the email typed"
    })
  )
) {}
/** The encoded value of `AddPersonProblem`, written out. */
export declare namespace AddPersonProblem {
  export interface Encoded {
    readonly _tag: "AddPersonProblem"
    readonly kind: AddPersonProblemKind.Encoded
    readonly problem: Sentence.Encoded
    readonly todo: Sentence.Encoded
  }
}
