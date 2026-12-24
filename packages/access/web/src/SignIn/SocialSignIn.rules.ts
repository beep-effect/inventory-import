/**
 * {@link socialReturnProblem} maps Better Auth's OAuth error codes to a {@link SocialSignInProblem}
 * for the sign-in card.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/packages/core/src/lib/auth-result.ts#L1

import * as Match from "effect/Match"
import * as O from "effect/Option"

import { SocialSignInProblem } from "./SocialSignIn.catalog.ts"

const reason = SocialSignInProblem.Enum

// Better Auth uses state_mismatch for both expired and mismatched state. Its
// linking guard uses account_not_linked when either side's email is unverified.
const callbackProblem = Match.type<string>().pipe(
  Match.when("access_denied", () => reason.Cancelled),
  Match.whenOr("state_not_found", "state_invalid", "state_mismatch", "expired_token", () => reason.Expired),
  Match.whenOr("email_not_verified", "account_not_linked", () => reason.Unverified),
  Match.when("email_not_found", () => reason.MissingEmail),
  Match.when("discord_email_unverified", () => reason.DiscordUnverified),
  Match.when("discord_link_required", () => reason.LinkRequired),
  Match.when("signup_disabled", () => reason.RegistrationClosed),
  Match.when("BANNED_USER", () => reason.Banned),
  Match.orElse(() => reason.Unavailable)
)

/**
 * Read only the callback's machine code to identify a {@link SocialSignInProblem}. Provider descriptions can
 * contain private details.
 *
 * @category getters
 */
export const socialReturnProblem = (params: URLSearchParams): O.Option<SocialSignInProblem> =>
  O.map(O.fromNullishOr(params.get("error")), callbackProblem)
