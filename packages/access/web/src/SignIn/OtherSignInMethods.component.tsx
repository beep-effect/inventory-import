/**
 * The other ways of signing in under the password form: passkey, Google, Microsoft and a work account as one group
 * under a divider, then a quiet link to each way that has a view of its own.
 *
 * @packageDocumentation
 */

import { useAtomSet } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"

import * as React from "react"

import { Button } from "@inventory/ui/components/button"
import { Separator } from "@inventory/ui/components/separator"

import { signInViewWords } from "../Access/AuthWords.data.ts"
import { PasskeySignIn } from "../Session/Passkey.component.tsx"
import { LastLoginHint } from "./LastLoginHint.component.tsx"
import { signInView } from "./SignIn.atoms.ts"
import type { SignInProps } from "./SignIn.screen.tsx"
import { SocialSignIn } from "./SocialSignIn.component.tsx"
import type { SignInView } from "./values/SignInView.value.ts"

const DemoLinkRequest = React.lazy(() => import("./DemoLinkRequest.component.tsx"))

type OtherSignInMethodsProps = SignInProps

/**
 * Offer the methods this site serves. Every button of the group is outline and full width; the ways that need a form
 * of their own (an email code, a password reset, verifying an address, a handoff code) are quiet links, each opening
 * its view, so no two forms are open at once.
 *
 * @category constructors
 */
export function OtherSignInMethods({ features }: OtherSignInMethodsProps) {
  const open = useAtomSet(signInView)
  const emailCode = O.exists(features, (site) => O.contains(site.emailCode, true))
  const sso = O.exists(features, (site) => O.contains(site.sso, true))
  const grouped = O.exists(
    features,
    (site) => O.contains(site.passkey, true) || O.isSome(site.googleClientId) || O.contains(site.microsoft, true) || sso
  )
  const links: ReadonlyArray<Exclude<SignInView, "Password" | "WorkAccount">> = emailCode
    ? ["ResetPassword", "EmailCode", "VerifyAddress", "Handoff"]
    : ["Handoff"]
  return (
    <div className="mt-6 grid gap-4">
      {grouped ? (
        <>
          <div className="relative -my-2 h-5 text-sm">
            <Separator className="absolute inset-0 top-1/2" />
            <span className="relative mx-auto block w-fit bg-card px-2 text-muted-foreground">
              {signInViewWords.others}
            </span>
          </div>
          <div className="grid gap-2">
            <PasskeySignIn features={features} />
            <SocialSignIn features={features} />
            {sso ? (
              <Button type="button" variant="outline" className="w-full" onClick={() => open("WorkAccount")}>
                {signInViewWords.WorkAccount.open}
              </Button>
            ) : null}
          </div>
        </>
      ) : null}
      <nav aria-label={signInViewWords.moreWays} className="grid justify-items-center gap-1">
        {A.map(links, (view) => (
          <Button key={view} type="button" variant="quiet" size="sm" onClick={() => open(view)}>
            {signInViewWords[view].open}
          </Button>
        ))}
        {O.exists(features, (site) => O.contains(site.demoLinks, true)) ? (
          <React.Suspense fallback={null}>
            <DemoLinkRequest />
          </React.Suspense>
        ) : null}
        {emailCode ? <LastLoginHint method="email-otp" /> : null}
      </nav>
    </div>
  )
}
