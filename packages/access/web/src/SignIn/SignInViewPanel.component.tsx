/**
 * One other way of signing in, opened from the password form, with the way back to it.
 *
 * @packageDocumentation
 */

import { useAtomSet } from "@effect/atom-react"

import { Button } from "@inventory/ui/components/button"

import { signInViewWords } from "../Access/AuthWords.data.ts"
import { BrowserHandoffSignIn } from "../Session/BrowserHandoff.component.tsx"
import { EmailCodeSignIn } from "./EmailCodeSignIn.screen.tsx"
import { ResetPassword } from "./ResetPassword.screen.tsx"
import { SecondFactorStep } from "./SecondFactorStep.component.tsx"
import * as SignInState from "./SignIn.state.ts"
import { signInCard } from "./SignInCard.atoms.ts"
import { signInView } from "./SignInView.atoms.ts"
import { VerifyAddress } from "./VerifyAddress.screen.tsx"
import { WorkAccountSignIn } from "./WorkAccountSignIn.component.tsx"
import { SignInView } from "./values/SignInView.value.ts"

type SignInViewPanelProps = { readonly view: SignInView }

/**
 * The view's own form, then "Back to sign in". A code already asked for in a view is still awaited when the person
 * goes back and returns, while the page is open.
 *
 * @category constructors
 */
export function SignInViewPanel({ view }: SignInViewPanelProps) {
  const open = useAtomSet(signInView)
  const tell = useAtomSet(signInCard)
  return (
    <div className="grid gap-3">
      {SignInView.match(view, {
        Password: () => null,
        EmailCode: () => <EmailCodeSignIn />,
        WorkAccount: () => <WorkAccountSignIn />,
        ResetPassword: () => <ResetPassword />,
        VerifyAddress: () => <VerifyAddress primary />,
        Handoff: () => <BrowserHandoffSignIn />,
        SecondFactor: () => <SecondFactorStep />
      })}
      <Button
        type="button"
        variant="ghost"
        onClick={() =>
          SignInView.is.SecondFactor(view) ? tell(SignInState.Message.cases.Restart.make({})) : open("Password")
        }
      >
        {signInViewWords.back}
      </Button>
    </div>
  )
}
