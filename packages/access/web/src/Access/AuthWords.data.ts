/**
 * The app's sentences for Better Auth's refusals, by code, and the three said whatever the code: too many attempts, a
 * sign-up the server closed, and a test account the menu could not sign in as. Read by `AuthWords.rules.ts`.
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"

import { sayRequestIssue } from "@inventory/client/SayError.rules"

import type { SignInCopy } from "../SignIn/SignInWords.catalog.ts"

/**
 * Said for a refusal of too many attempts, whatever was asked.
 *
 * @category constants
 */
export const tooManyAttempts = "Too many attempts. Wait a minute, then try again."

/**
 * The sign-in form and Add person use the same email validation message from {@link sayRequestIssue} whether
 * the browser or the server detects the malformed address.
 *
 * **Details**
 *
 * decision: 2026-11-29-what-a-malformed-email-says-in-add-person
 *
 * @category constants
 */
export const emailRefused = sayRequestIssue(["email"], { fields: {} })

/**
 * Said for a sign-up the server closed to the email given: the sentence the server's own hook gives
 * (`signUpClosedMessage` in the access domain), written here, since Better Auth sends it with no code.
 *
 * @category constants
 */
export const signUpClosed =
  "New accounts are not open here. Ask the person who runs this app to add your email, then try again."

/**
 * Words for the account that is waiting for its first membership.
 *
 * @category constants
 */
export const organizationOnboardingWords = {
  waiting: "An operator or an admin adds you to an organization",
  signOut: "Sign out"
}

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
 * Said when an address change names an address another account already uses.
 *
 * @category constants
 */
export const addressTaken = "That address is already an account. Choose another address."

/**
 * The words every emailed-code step shares: the refusal's title, sending again and its count-down, and going back to
 * the address box.
 *
 * @category constants
 */
export const emailCodeWords = {
  refusedTitle: "That did not go through",
  again: "Send another code",
  sendIn: "Send another code in ",
  seconds: " s",
  otherAddress: "Use another address",
  waitToSend: "Too many codes were asked for. Send another once the count below ends.",
  changeIntro:
    "A code goes to your current address, then a code to the new one. The address changes when the second code matches.",
  changeUnavailable: "Sign in again to change the email.",
  newAddress: "New email",
  resetPassword: "New password"
} as const

/**
 * Credential refusals mapped to {@link SignInCopy} cases in the sign-in card's catalogue.
 *
 * @category constants
 */
export const credentialProblems: R.ReadonlyRecord<string, SignInCopy> = {
  INVALID_USERNAME_OR_PASSWORD: "WrongUsername",
  INVALID_EMAIL_OR_PASSWORD: "WrongEmail",
  MISSING_RESPONSE: "MissingChallenge",
  VERIFICATION_FAILED: "ChallengeFailed",
  PASSWORD_COMPROMISED: "Compromised",
  PASSWORD_TOO_SHORT: "TooShort",
  PASSWORD_TOO_LONG: "TooLong",
  USER_ALREADY_EXISTS: "AccountAlreadyExists",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "AccountAlreadyExists",
  INVALID_EMAIL: "EmailRefused"
}

const nameTaken = "An organization with this name already exists. Choose another name."
const reloadToSee = "Reload to see the organizations you belong to."

/**
 * The codes of Better Auth's refusals the app has a sentence for, each with it.
 *
 * @category constants
 */
export const byCode: R.ReadonlyRecord<string, string> = {
  INVALID_OTP: "That code is wrong. Try again, or request another code.",
  OTP_EXPIRED: "That code has expired. Request another code.",
  TOO_MANY_ATTEMPTS: "Too many attempts. Request another code.",
  OTP_HAS_EXPIRED: "That code has expired. Request another code.",
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE: "Too many attempts. Request another code.",
  INVALID_CODE:
    "That code from your authenticator is wrong. Check the app shows this account, then enter its newest code.",
  INVALID_BACKUP_CODE: "That recovery code is wrong or was already used. Each recovery code works once.",
  INVALID_TWO_FACTOR_COOKIE: "This sign-in waited too long. Go back and sign in with your password again.",
  ORGANIZATION_ALREADY_EXISTS: nameTaken,
  ORGANIZATION_SLUG_ALREADY_TAKEN: nameTaken,
  YOU_ARE_NOT_ALLOWED_TO_CREATE_A_NEW_ORGANIZATION:
    "Your account may not create an organization. Ask the person who runs this app to add you to one.",
  YOU_HAVE_REACHED_THE_MAXIMUM_NUMBER_OF_ORGANIZATIONS:
    "Your account has as many organizations as it may have. Ask the person who runs this app to add you to one.",
  USER_IS_NOT_A_MEMBER_OF_THE_ORGANIZATION: `You are no longer a member of that organization. ${reloadToSee}`,
  ORGANIZATION_NOT_FOUND: `That organization no longer exists. ${reloadToSee}`
}
