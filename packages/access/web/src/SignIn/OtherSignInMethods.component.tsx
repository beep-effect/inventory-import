/**
 * The other ways of signing in under the password form: passkey, Google, Microsoft and a work account as one group
 * under a divider, then a quiet link to each way that has a view of its own.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/provider-buttons.tsx#L1

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { Button } from "@inventory/ui/components/button"
import { Separator } from "@inventory/ui/components/separator"

import { PasskeySignIn } from "../Session/Passkey.component.tsx"
import { DemoLinkRequest } from "./DemoLinkRequest.component.tsx"
import { LastLoginHint } from "./LastLoginHint.component.tsx"
import type { SignInProps } from "./SignIn.screen.tsx"
import { signInView } from "./SignInView.atoms.ts"
import { signInLabels } from "./SignInWords.atoms.ts"
import { SocialSignIn } from "./SocialSignIn.component.tsx"
import type { SignInView } from "./values/SignInView.value.ts"

type OtherSignInMethodsProps = SignInProps

/**
 * Offer the methods this site serves, including {@link PasskeySignIn} and {@link SocialSignIn}. Every button of
 * the group is outline and full width; the ways that need a form of their own (an email code, a password reset,
 * verifying an address, a handoff code) are quiet links, each opening its own {@link SignInView}, so no two forms
 * are open at once.
 *
 * @category constructors
 */
export function OtherSignInMethods({ features }: OtherSignInMethodsProps) {
  const say = useAtomValue(signInLabels)
  const open = useAtomSet(signInView)
  const emailCode = O.exists(features, (site) => O.contains(site.emailCode, true))
  const sso = O.exists(features, (site) => O.contains(site.sso, true))
  const grouped = O.exists(
    features,
    (site) =>
      O.contains(site.passkey, true) ||
      O.isSome(site.googleClientId) ||
      O.contains(site.microsoft, true) ||
      site.discord ||
      sso
  )
  const links: ReadonlyArray<Exclude<SignInView, "Password" | "WorkAccount" | "SecondFactor">> = emailCode
    ? ["ResetPassword", "EmailCode", "VerifyAddress", "Handoff"]
    : ["Handoff"]
  return (
    <div className="mt-6 grid gap-4">
      {grouped ? (
        <>
          <div className="relative -my-2 h-5 text-sm">
            <Separator className="absolute inset-0 top-1/2" />
            <span className="relative mx-auto block w-fit bg-card px-2 text-muted-foreground">
              {say("OtherMethods")}
            </span>
          </div>
          <div className="grid gap-2">
            <PasskeySignIn features={features} />
            <SocialSignIn features={features} />
            {sso ? (
              <Button
                type="button"
                variant="outline"
                size="touch"
                className="w-full"
                onClick={() => open("WorkAccount")}
              >
                {say("OpenWorkAccount")}
              </Button>
            ) : null}
          </div>
        </>
      ) : null}
      <nav aria-label={say("MoreWays")} className="grid justify-items-center gap-1">
        {A.map(links, (view) => (
          <Button key={view} type="button" variant="quiet" size="touch" onClick={() => open(view)}>
            {say(`Open${view}`)}
            {view === "EmailCode" ? <LastLoginHint method="email-otp" /> : null}
          </Button>
        ))}
        {O.exists(features, (site) => O.contains(site.demoLinks, true)) ? <DemoLinkRequest /> : null}
      </nav>
    </div>
  )
}
