/**
 * The address of each signed-out view, so a refresh keeps the view and a mail can link to it.
 *
 * **Details**
 *
 * decision: 2026-12-16-each-signed-out-view-has-its-own-address
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/packages/effect-ui/src/auth-view-paths.ts#L1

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
 * Every signed-out path starts with the shared prefix of {@link signInPaths} or with {@link signUpPath}.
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
