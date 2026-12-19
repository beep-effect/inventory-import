/**
 * Read the native password controls into redacted values with {@link readChangePassword}.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { readScalarForm } from "@inventory/form/ScalarForm.browser"

import { shortestPassword } from "../SignIn/SignIn.form.ts"

/** Maximum new-password length accepted by the server, paired with {@link shortestPassword} in
 * {@link readChangePassword}.
 * @category constants
 */
export const longestPassword = 128

/** Decode both required fields together with {@link readScalarForm}. The new password must be between
 * {@link shortestPassword} and {@link longestPassword} characters inclusive.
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
