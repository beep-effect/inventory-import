/**
 * The labels on the Google and Microsoft sign-in buttons.
 *
 * @packageDocumentation
 */

import type { Book } from "@beep/locale/Catalog"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * A provider the sign-in page can offer
 *
 * @category models
 */
// literal-case: Better Auth's provider ids, sent to its social sign-in as written
export const SocialProvider = LiteralKit(["google", "microsoft"]).pipe(
  $I.annotate("SocialProvider", { description: "A provider the sign-in page can offer" })
)

export type SocialProvider = typeof SocialProvider.Type

export declare namespace SocialProvider {
  /**
   * The provider id on the wire.
   *
   * @category models
   */
  export type Encoded = "google" | "microsoft"
}

/**
 * The button label for each provider.
 *
 * @category constants
 */
export const socialProviderBook = {
  cases: SocialProvider,
  en: {
    google: "Sign in with Google",
    microsoft: "Sign in with Microsoft"
  },
  es: {},
  "es-MX": {}
} satisfies Book<typeof SocialProvider>
