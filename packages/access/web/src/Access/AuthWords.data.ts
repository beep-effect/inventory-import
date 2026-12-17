/**
 * The app's sentences for Better Auth's refusals, by code, and the three said whatever the code: too many attempts, a
 * sign-up the server closed, and a test account the menu could not sign in as. Read by `AuthWords.rules.ts`.
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"

import { sayRequestIssue } from "@inventory/client/SayError.rules"

/**
 * Said for a refusal of too many attempts, whatever was asked.
 *
 * @category constants
 */
export const tooManyAttempts = "Too many attempts. Wait a minute, then try again."

/**
 * The same email validation message appears on the sign-in form and in Add person, whether the browser or the
 * server detects the malformed address.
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
 * Shown when Google or Microsoft does not open an account.
 *
 * @category constants
 */
export const socialSignInRefused =
  "That provider did not sign you in. Sign in with your password, or use an account whose address is already verified here."

/**
 * Shown when single sign-on does not start for the work email given.
 *
 * @category constants
 */
export const ssoSignInRefused =
  "Work account sign-in did not start for that email. Check the address, or ask your admin whether single sign-on is set up for it."

/**
 * The sign-in page's other ways of signing in: the quiet link or button that opens each, the title and line of its
 * view, and the words of the work account form.
 *
 * @category constants
 */
export const signInViewWords = {
  others: "Or",
  moreWays: "More ways to sign in",
  back: "Back to sign in",
  EmailCode: {
    open: "Email me a sign-in code instead",
    title: "Sign in with an email code",
    line: "A six-digit code goes to the address of your account."
  },
  WorkAccount: {
    open: "Sign in with your work account (SSO)",
    title: "Sign in with your work account",
    line: "Your organization's own sign-in page opens for your work email."
  },
  ResetPassword: {
    open: "Forgot your password?",
    title: "Reset your password",
    line: "A code goes to the address of your account; with it you set a new password."
  },
  VerifyAddress: {
    open: "Verify your address",
    title: "Verify your address",
    line: "A code goes to the address, to show it is yours."
  },
  SecondFactor: {
    title: "Confirm your sign-in",
    line: "Your password was right. Enter the code from your authenticator app, or one of your recovery codes."
  },
  Handoff: {
    open: "Use a handoff code",
    title: "Sign in from another browser",
    line: "Use a code from a browser where you are already signed in."
  },
  workEmail: "Work email",
  workSend: "Continue with single sign-on",
  workOpening: "Opening your organization's sign-in page…"
}

const alreadyAnAccount = "An account with this email already exists. Sign in instead, or use another email."

/**
 * Said when an address change names an address another account already uses.
 *
 * @category constants
 */
export const addressTaken = "That address is already an account. Choose another address."

/**
 * The sentences on the email-code screens.
 *
 * @category constants
 */
export const emailCodeWords = {
  refusedTitle: "That did not go through",
  verifyStatus: "If this address can be verified, check its inbox for a six-digit code.",
  verifyEmail: "Email to verify",
  verifyCode: "Verification code",
  verifySend: "Email me a verification code",
  verifySubmit: "Verify this address",
  verifyAgain: "Request another code",
  verifyDone: "This address is verified.",
  resetStatus: "If this address can reset its password, check its inbox for a six-digit code.",
  resetEmail: "Email for the account",
  resetCode: "Reset code",
  resetPassword: "New password",
  resetSend: "Email me a reset code",
  resetSubmit: "Set the new password",
  resetAgain: "Request another code",
  resetDone: "The password is updated. Sign in with it.",
  changeIntro:
    "A code goes to your current address, then a code to the new one. The address changes when the second code matches.",
  changeCurrentSend: "Email a code to my current address",
  changeCurrentStatus: "Check your current inbox for a six-digit code, then enter the new address.",
  changeCurrentCode: "Code from the current address",
  changeCurrentSubmit: "Email a code to the new address",
  changeUnavailable: "Sign in again to change the email.",
  changeStatus: "If this address is free, check its inbox for a six-digit code.",
  changeEmail: "New email",
  changeCode: "Code for the new email",
  changeSend: "Email a code to this address",
  changeSubmit: "Change the email",
  changeAgain: "Request another code",
  changeDone: "The email is updated."
} as const
const nameTaken = "An organization with this name already exists. Choose another name."
const reloadToSee = "Reload to see the organizations you belong to."

/**
 * The codes of Better Auth's refusals the app has a sentence for, each with it.
 *
 * @category constants
 */
export const byCode: R.ReadonlyRecord<string, string> = {
  INVALID_USERNAME_OR_PASSWORD: "The username or password is wrong. Check both, then sign in again.",
  MISSING_RESPONSE: "Complete the verification before submitting the form.",
  VERIFICATION_FAILED: "Verification expired or was refused. Complete the new challenge and try again.",
  INVALID_EMAIL_OR_PASSWORD: "The email or password is wrong. Check both, then sign in again.",
  INVALID_EMAIL: emailRefused,
  USER_ALREADY_EXISTS: alreadyAnAccount,
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: alreadyAnAccount,
  PASSWORD_COMPROMISED: "This password has appeared in a data breach. Choose another one.",
  INVALID_OTP: "That code is wrong. Try again, or request another code.",
  OTP_EXPIRED: "That code has expired. Request another code.",
  TOO_MANY_ATTEMPTS: "Too many attempts. Request another code.",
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
