/**
 * {@link passwordStrength} scores the shape of a new password in the browser only.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/packages/core/src/lib/password-strength.ts#L44-L111

import * as A from "effect/Array"
import * as Redacted from "effect/Redacted"
import * as Str from "effect/String"

import { shortestPassword } from "../SignIn/SignIn.form.ts"

/** Advice levels from an untouched box through a stronger password.
 * {@link passwordStrength} scores the entered password.
 * @category models
 */
export type PasswordStrength = 0 | 1 | 2 | 3 | 4

const variety = [/\p{Ll}/u, /\p{Lu}/u, /\p{N}/u, /[^\p{L}\p{N}]/u]
const commonRun = /abcd|dcba|1234|4321|qwer|rewq|password/iu

/** Rate the password locally and keep only its score for the hint. Nonempty passwords shorter than
 * {@link shortestPassword} score one.
 * @category combinators
 */
export const passwordStrength = (value: Redacted.Redacted<string>): PasswordStrength => {
  const password = Redacted.value(value)
  if (Str.isEmpty(password)) return 0
  if (password.length < shortestPassword || A.dedupe(A.fromIterable(password)).length <= 2) return 1

  const lengthPoints = Math.floor((password.length - shortestPassword) / 4)
  const varietyPoints = A.countBy(variety, (pattern) => pattern.test(password))
  const score = 1 + lengthPoints + Math.max(0, varietyPoints - 2) - Number(commonRun.test(password))
  if (score >= 4) return 4
  if (score === 3) return 3
  if (score === 2) return 2
  return 1
}
