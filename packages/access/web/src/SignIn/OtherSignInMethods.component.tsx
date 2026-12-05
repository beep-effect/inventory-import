/**
 * Additional methods offered on the sign-in form.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { BrowserHandoffSignIn } from "../Session/BrowserHandoff.component.tsx"
import { PasskeySignIn } from "../Session/Passkey.component.tsx"
import { EmailCodeSignIn } from "./EmailCodeSignIn.screen.tsx"
import type { SignInProps } from "./SignIn.screen.tsx"

/**
 * Offer a browser handoff and the sign-in methods enabled for this site.
 *
 * @category constructors
 */
export function OtherSignInMethods({ features }: SignInProps) {
  const emailCode = O.exists(features, (offer) => O.contains(offer.emailCode, true))
  return (
    <>
      <PasskeySignIn features={features} />
      <BrowserHandoffSignIn />
      {emailCode ? <EmailCodeSignIn /> : null}
    </>
  )
}
