/**
 * Why an admin's "add a person" could not add them, with the three kinds of reason.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { Sentence } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"

/**
 * Nobody has signed up with the email, they are already a member with another role, or they were removed a moment ago
 *
 * **Details**
 *
 * The three reasons an add comes to nothing: nobody signed up with the email, they are already a member, or, in an
 * organization the access model holds, the member another admin had just added them as was removed meanwhile, so the
 * add is held for the admin to send again.
 *
 * @see {@link AddPersonProblemKind.Encoded} for the three reason codes the form can receive
 * @category models
 */
export const AddPersonProblemKind = LiteralKit(["NoAccount", "AlreadyMember", "RemovedMeanwhile"]).pipe(
  $I.annotate("AddPersonProblemKind", {
    description:
      "Nobody has signed up with the email, they are already a member with another role, or they were removed a moment ago"
  })
)

export type AddPersonProblemKind = typeof AddPersonProblemKind.Type
export declare namespace AddPersonProblemKind {
  /**
   * The reason code for a missing account, an existing membership or a concurrent removal.
   *
   * @see {@link AddPersonProblemKind} for the schema that recognizes each reason an add failed
   * @category models
   */
  export type Encoded = "NoAccount" | "AlreadyMember" | "RemovedMeanwhile"
}

/**
 * Why a person could not be added, as data the form shows beside the email typed
 *
 * **Details**
 *
 * The {@link AddPersonProblemKind} distinguishes an unknown email (`NoAccount`), membership with another role
 * (`AlreadyMember`) and a member removed during the add (`RemovedMeanwhile`). The form shows the reason and
 * a suggested action beside the email.
 *
 * @see {@link AddPersonProblem.Encoded} for the reason, message and suggested action sent to the form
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
) {
  static readonly encodeEffect = S.encodeEffect(this)
}
export declare namespace AddPersonProblem {
  /**
   * A reason and an action for the add-person form, with the problem kind.
   *
   * @see {@link AddPersonProblem} for the schema that reads the problem shown beside the email
   * @category models
   */
  export interface Encoded {
    readonly _tag: "AddPersonProblem"
    readonly kind: AddPersonProblemKind.Encoded
    readonly problem: Sentence.Encoded
    readonly todo: Sentence.Encoded
  }
}
