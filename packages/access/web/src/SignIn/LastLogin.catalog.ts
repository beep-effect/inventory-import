/**
 * Wording for the last sign-in method on this browser.
 *
 * @packageDocumentation
 */

import { LoginMethod } from "@beep/better-auth/ClientSchema"
import type { Book } from "@beep/locale/Catalog"

/**
 * The sign-in form that this browser last used successfully.
 *
 * @category constants
 */
export const lastLoginBook = {
  cases: LoginMethod,
  en: {
    email: "You last signed in with a password on this browser.",
    "email-otp": "You last signed in with an email code on this browser.",
    google: "You last signed in with Google on this browser.",
    microsoft: "You last signed in with Microsoft on this browser."
  },
  es: {},
  "es-MX": {}
} satisfies Book<typeof LoginMethod>
