/**
 * Who may make an account. Benjamin's decision "infra I8": sign-up is closed, and he adds accounts. An account is
 * made only for an email he has named in the `SIGN_UP` setting; that person signs up and, as before, is the admin of
 * the organization they create. Nobody else can, whatever they send. Development leaves sign-up open.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"

import type { SignUpEmail } from "./values/SignUpEmail.value.ts"
import { SignUpRule } from "./values/SignUpRule.value.ts"

/**
 * Whether a schema-normalized email key may make an account under a rule.
 *
 * **Example** (An open rule admits any valid email)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { mayCreateAccount } from "@inventory/access-domain/Session/SignUp.rules"
 * import { SignUpEmail } from "@inventory/access-domain/Session/values/SignUpEmail.value"
 * import { SignUpOpen } from "@inventory/access-domain/Session/values/SignUpRule.value"
 *
 * const email = await Effect.runPromise(S.decodeEffect(SignUpEmail)("ada@example.com"))
 * mayCreateAccount(SignUpOpen.make({}), email) // => true
 * ```
 */
export const mayCreateAccount: {
  (email: SignUpEmail): (rule: SignUpRule) => boolean
  (rule: SignUpRule, email: SignUpEmail): boolean
} = dual(2, (rule: SignUpRule, email: SignUpEmail): boolean => SignUpRule.allows(rule)(email))

/**
 * What the sign-in page is told of a rule: `open` (offer sign-up), `invited` (offer it, saying it is for invited
 * emails) or `closed` (do not offer it). The emails themselves never leave the server.
 */
export const signUpOfferOf = SignUpRule.offer

/** What a refused sign-up is told. */
export const signUpClosedMessage =
  "New accounts are not open here. Ask the person who runs this app to add your email, then try again."
