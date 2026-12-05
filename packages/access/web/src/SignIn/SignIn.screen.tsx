/**
 * The signed-out Inventory page and its authenticator challenge.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import type { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"

import { AuthenticatorSignIn } from "../Session/Authenticator.component.tsx"
import { SignInForms } from "./SignInForms.component.tsx"

/**
 * What the page takes: what the server offers on it (test accounts, sign-up), once known.
 *
 * @category models
 */
export type SignInProps = { readonly features: O.Option<SignInFeatures> }

/**
 * The first screen when nobody is signed in: the test accounts in one click, sign in, or create an account. A good
 * sign-in or sign-up asks who is signed in again (`SignIn.form.ts`), and the app follows the answer.
 *
 * @category converting
 */
export function SignIn(props: SignInProps) {
  if (
    O.exists(props.features, (site) => O.contains(site.authenticator, true)) &&
    new URLSearchParams(globalThis.location?.search).get("verify") === "authenticator"
  )
    return <AuthenticatorSignIn />
  return <SignInForms {...props} />
}
