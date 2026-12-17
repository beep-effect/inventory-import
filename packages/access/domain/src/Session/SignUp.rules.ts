/**
 * Decide who can create an account. Development leaves sign-up open. On a deployed stage an account may be created
 * only for an email the operator lists in `SIGN_UP`. An admitted person is the administrator of the organization
 * they create.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"

import type { SignUpEmail } from "./values/SignUpEmail.value.ts"
import { SignUpRule } from "./values/SignUpRule.value.ts"

/**
 * Whether a normalized {@link SignUpEmail} can create an account under a {@link SignUpRule}.
 *
 * @see {@link signUpOfferOf} for what the browser can learn about the rule without seeing the invitation list
 * @category predicates
 */
export const mayCreateAccount: {
  /**
   * Data-last. Capture a normalized email before checking an admission rule.
   *
   * **Example** (Allow only the address named by the invited rule)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   *
   * import { mayCreateAccount } from "@inventory/access-domain/Session/SignUp.rules"
   * import { SignUpEmail } from "@inventory/access-domain/Session/values/SignUpEmail.value"
   *
   *
   * import { SignUpInvited } from "@inventory/access-domain/Session/values/SignUpRule.value"
   *
   * const email = await Effect.runPromise(S.decodeEffect(SignUpEmail)("ada@example.com"))
   * const canJoin = mayCreateAccount(email)
   *
   * canJoin(SignUpInvited.make({ emails: [email] }))
   * // => true
   * canJoin(SignUpInvited.make({ emails: [] }))
   * // => false
   * ```
   */
  (email: SignUpEmail): (rule: SignUpRule) => boolean
  /**
   * Data-first. Compare the rule and normalized email at once.
   *
   * **Example** (Admit any valid email when sign-up is open)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   *
   * import { mayCreateAccount } from "@inventory/access-domain/Session/SignUp.rules"
   * import { SignUpEmail } from "@inventory/access-domain/Session/values/SignUpEmail.value"
   *
   *
   * import { SignUpOpen } from "@inventory/access-domain/Session/values/SignUpRule.value"
   *
   * const email = await Effect.runPromise(S.decodeEffect(SignUpEmail)("ada@example.com"))
   *
   * mayCreateAccount(SignUpOpen.make({}), email)
   * // => true
   * ```
   */
  (rule: SignUpRule, email: SignUpEmail): boolean
} = dual(2, (rule: SignUpRule, email: SignUpEmail): boolean => SignUpRule.allows(rule)(email))

/**
 * What the sign-in page learns about a {@link SignUpRule}: `open` (offer sign-up), `invited` (offer it, saying it
 * is for invited emails) or `closed` (do not offer it). The emails themselves never leave the server.
 *
 * @see {@link mayCreateAccount} for the server check for an individual address
 * @category getters
 */
export const signUpOfferOf = SignUpRule.offer

/**
 * What a refused sign-up is told.
 *
 * @see {@link mayCreateAccount} for the admission check whose refusal this message explains
 * @category constants
 */
export const signUpClosedMessage =
  "New accounts are not open here. Ask the person who runs this app to add your email, then try again."
