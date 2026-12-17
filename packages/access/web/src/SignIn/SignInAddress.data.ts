/**
 * The address of each signed-out view, so a refresh keeps the view and a mail can link to it.
 *
 * decision: 2026-12-16-each-signed-out-view-has-its-own-address
 *
 * @packageDocumentation
 */

/**
 * The path of each view reached from the password form; the password form itself shows wherever the person was.
 *
 * @category constants
 */
export const signInPaths = {
  EmailCode: "/sign-in/code",
  WorkAccount: "/sign-in/work-account",
  ResetPassword: "/sign-in/reset-password",
  VerifyAddress: "/sign-in/verify-address",
  Handoff: "/sign-in/handoff",
  SecondFactor: "/sign-in/second-factor"
} as const

/**
 * The path of the form that makes an account.
 *
 * @category constants
 */
export const signUpPath = "/sign-up"

/**
 * Every signed-out path starts with one of these.
 *
 * @category constants
 */
export const signedOutPrefixes = ["/sign-in", signUpPath] as const

/**
 * The query key that carries where to go once signed in.
 *
 * @category constants
 */
export const returnKey = "to"
