/**
 * Which of the sign-in page's two forms is shown: signing in, or making an account.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Which of the sign-in page's two forms is shown
 *
 * **Details**
 *
 * The sign-in page's two forms: signing in, or making an account.
 *
 * @category models
 */
export const ShownForm = LiteralKit(["SignIn", "SignUp"]).pipe(
  $I.annotate("ShownForm", { description: "Which of the sign-in page's two forms is shown" })
)

export type ShownForm = typeof ShownForm.Type

export declare namespace ShownForm {
  /**
   * The form selection, either SignIn or SignUp.
   *
   * @category models
   */
  export type Encoded = "SignIn" | "SignUp"
}
