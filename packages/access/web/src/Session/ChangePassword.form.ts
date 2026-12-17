/**
 * Read the native password controls into redacted values.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { readScalarForm } from "@inventory/form/ScalarForm.browser"

import { shortestPassword } from "../SignIn/SignIn.form.ts"

/** Maximum new-password length accepted by the server.
 * @category constants
 */
export const longestPassword = 128

/** The password fields are decoded together, and omitted or out-of-policy fields cannot produce a submission.
 * @category constructors
 */
export const readChangePassword = readScalarForm(
  S.Struct({
    currentPassword: S.RedactedFromValue(S.NonEmptyString).annotateKey({
      description: "The current password, as entered by the member"
    }),
    newPassword: S.RedactedFromValue(
      S.String.check(S.isMinLength(shortestPassword), S.isMaxLength(longestPassword))
    ).annotateKey({ description: "The new password, as entered by the member" })
  })
)
