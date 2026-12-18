/**
 * One other way of signing in, opened from the password form, with the way back to it.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/auth.tsx#L1

import { useAtomSet, useAtomValue } from "@effect/atom-react"

import { Button } from "@inventory/ui/components/button"

import { BrowserHandoffSignIn } from "../Session/BrowserHandoff.component.tsx"
import { EmailCodeSignIn } from "./EmailCodeSignIn.screen.tsx"
import { ResetPassword } from "./ResetPassword.screen.tsx"
import { SecondFactorStep } from "./SecondFactorStep.component.tsx"
import * as SignInState from "./SignIn.state.ts"
import { signInCard } from "./SignInCard.atoms.ts"
import { signInView } from "./SignInView.atoms.ts"
import { signInLabels } from "./SignInWords.atoms.ts"
import { VerifyAddress } from "./VerifyAddress.screen.tsx"
import { WorkAccountSignIn } from "./WorkAccountSignIn.component.tsx"
import { SignInView } from "./values/SignInView.value.ts"

type SignInViewPanelProps = { readonly view: SignInView }

/**
 * The form for the selected {@link SignInView}, then "Back to sign in". A code already asked for in a view is
 * still awaited when the person goes back and returns, while the page is open.
 *
 * @category constructors
 */
export function SignInViewPanel({ view }: SignInViewPanelProps) {
  const say = useAtomValue(signInLabels)
  const open = useAtomSet(signInView)
  const checking = useAtomValue(signInCard, SignInState.State.guards.Checking)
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
        disabled={SignInView.is.SecondFactor(view) && checking}
        size="touch"
        onClick={() =>
          SignInView.is.SecondFactor(view) ? tell(SignInState.Message.cases.Restart.make({})) : open("Password")
        }
      >
        {say("Back")}
      </Button>
    </div>
  )
}
