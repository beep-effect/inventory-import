/**
 * The app's sentences for Better Auth's refusals, by code, and the three said whatever the code: too many attempts, a
 * sign-up the server closed, and a test account the menu could not sign in as. Read by `AuthWords.rules.ts`.
 *
 * @packageDocumentation
 */

import { sayRequestIssue } from "@inventory/client/SayError.rules"

/**
 * Said for a refusal of too many attempts, whatever was asked.
 *
 * @category constants
 */
export const tooManyAttempts = "Too many attempts. Wait a minute, then try again."

/**
 * Said for a sign-up the server closed to the email given: the sentence the server's own hook gives
 * (`signUpClosedMessage` in the access domain), written here, since Better Auth sends it with no code.
 *
 * @category constants
 */
export const signUpClosed =
  "New accounts are not open here. Ask the person who runs this app to add your email, then try again."

/**
 * Shown when switching to a test account fails. The person chose an account from a menu and entered no credentials.
 *
 * **Details**
 *
 * decision: 2026-12-03-a-refused-sign-in-as-has-its-own-sentence
 *
 * @category constants
 */
export const signInAsRefused = "That account could not be signed in. Try again, or sign out and sign in with its email."

/**
 * Shown when Google or Microsoft does not open an account.
 *
 * @category constants
 */
export const socialSignInRefused =
  "That provider did not sign you in. Sign in with your password, or use an account whose address is already verified here."

const alreadyAnAccount = "An account with this email already exists. Sign in instead, or use another email."
const nameTaken = "An organization with this name already exists. Choose another name."
const reloadToSee = "Reload to see the organizations you belong to."

/**
 * The codes of Better Auth's refusals the app has a sentence for, each with it.
 *
 * @category constants
 */
export const byCode: Readonly<Record<string, string>> = {
  INVALID_USERNAME_OR_PASSWORD: "The username or password is wrong. Check both, then sign in again.",
  MISSING_RESPONSE: "Complete the verification before submitting the form.",
  VERIFICATION_FAILED: "Verification expired or was refused. Complete the new challenge and try again.",
  INVALID_EMAIL_OR_PASSWORD: "The email or password is wrong. Check both, then sign in again.",
  INVALID_EMAIL: sayRequestIssue(["email"], { fields: {} }),
  USER_ALREADY_EXISTS: alreadyAnAccount,
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: alreadyAnAccount,
  PASSWORD_COMPROMISED: "This password has appeared in a data breach. Choose another one.",
  PASSWORD_TOO_SHORT: "This password is too short. Choose a longer one.",
  PASSWORD_TOO_LONG: "This password is too long. Choose a shorter one.",
  ORGANIZATION_ALREADY_EXISTS: nameTaken,
  ORGANIZATION_SLUG_ALREADY_TAKEN: nameTaken,
  YOU_ARE_NOT_ALLOWED_TO_CREATE_A_NEW_ORGANIZATION:
    "Your account may not create an organization. Ask the person who runs this app to add you to one.",
  YOU_HAVE_REACHED_THE_MAXIMUM_NUMBER_OF_ORGANIZATIONS:
    "Your account has as many organizations as it may have. Ask the person who runs this app to add you to one.",
  USER_IS_NOT_A_MEMBER_OF_THE_ORGANIZATION: `You are no longer a member of that organization. ${reloadToSee}`,
  ORGANIZATION_NOT_FOUND: `That organization no longer exists. ${reloadToSee}`
}
