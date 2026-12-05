/**
 * Additional methods offered on the sign-in form.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { BrowserHandoffSignIn } from "../Session/BrowserHandoff.component.tsx"
import { EmailCodeSignIn } from "./EmailCodeSignIn.screen.tsx"
import type { SignInProps } from "./SignIn.screen.tsx"

/**
 * Offer a handoff and any configured email sign-in method.
 *
 * @category constructors
 */
export function OtherSignInMethods({ features }: SignInProps) {
  const emailCode = O.exists(features, (offer) => O.contains(offer.emailCode, true))
  return (
    <>
      <BrowserHandoffSignIn />
      {emailCode ? <EmailCodeSignIn /> : null}
    </>
  )
}
