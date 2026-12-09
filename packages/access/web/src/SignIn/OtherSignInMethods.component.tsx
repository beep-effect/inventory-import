/**
 * Additional methods offered on the sign-in form.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { Separator } from "@inventory/ui/components/separator"

import { BrowserHandoffSignIn } from "../Session/BrowserHandoff.component.tsx"
import { PasskeySignIn } from "../Session/Passkey.component.tsx"
import { EmailCodeSignIn } from "./EmailCodeSignIn.screen.tsx"
import { ResetPassword } from "./ResetPassword.screen.tsx"
import type { SignInProps } from "./SignIn.screen.tsx"
import { SocialSignIn } from "./SocialSignIn.component.tsx"
import { VerifyAddress } from "./VerifyAddress.screen.tsx"

type OtherSignInMethodsProps = SignInProps

/**
 * Offer a browser handoff and the sign-in methods enabled for this site.
 *
 * @category constructors
 */
export function OtherSignInMethods({ features }: OtherSignInMethodsProps) {
  const emailCode = O.exists(features, (offer) => O.contains(offer.emailCode, true))
  return (
    <>
      <PasskeySignIn features={features} />
      <SocialSignIn features={features} />
      <Separator className="my-4" />
      <BrowserHandoffSignIn />
      {emailCode ? <EmailCodeSignIn /> : null}
      {emailCode ? <VerifyAddress /> : null}
      {emailCode ? <ResetPassword /> : null}
    </>
  )
}
