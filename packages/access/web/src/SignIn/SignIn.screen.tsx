/**
 * The signed-out Inventory page.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"

import type { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"

import { SignInForms } from "./SignInForms.component.tsx"

/**
 * What the page takes: the {@link SignInFeatures} the server offers (test accounts, sign-up), once known.
 *
 * @category models
 */
export type SignInProps = { readonly features: O.Option<SignInFeatures> }

/**
 * The first screen when nobody is signed in: the test accounts in one click, sign in, or create an account. {@link SignInForms} renders the card and its views. Each view has its own address; the second factor is a step of the
 * same card. A good sign-in asks who is signed in again, and the app follows the answer to where the person was
 * going.
 *
 * @category converting
 */
export function SignIn(props: SignInProps) {
  return <SignInForms {...props} />
}
