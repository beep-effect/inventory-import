/**
 * Which of the sign-in page's two forms is shown: signing in, or making an account.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $AccessWebId } from "../../internal/identity.ts"

const $I = $AccessWebId.create("SignIn")

/** The sign-in page's two forms: signing in, or making an account. */
export const ShownForm = LiteralKit(["SignIn", "SignUp"]).pipe(
  $I.annoteSchema("ShownForm", { description: "Which of the sign-in page's two forms is shown" })
)

/** One of the page's two forms. */
export type ShownForm = typeof ShownForm.Type

/** `ShownForm` as written. */
export declare namespace ShownForm {
  export type Encoded = "SignIn" | "SignUp"
}
