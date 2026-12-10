/**
 * Ask for and redeem an email sign-in code on a site configured for delivery.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { ask, destination, redeem } from "./EmailCodeSignIn.atoms.ts"
import { EmailCodeSignInStepsAsk, EmailCodeSignInStepsRedeem } from "./EmailCodeSignInSteps.component.tsx"

/**
 * The sign-in page's email-code view, where it is the only action, so its button is the filled one. The browser
 * discards the entered code on submission.
 *
 * @category constructors
 */
export function EmailCodeSignIn() {
  const [to, setTo] = useAtom(destination)
  const send = useAtomSet(ask)
  const submit = useAtomSet(redeem)
  const sending = useAtomValue(ask)
  const signingIn = useAtomValue(redeem)
  if (O.isSome(to)) {
    return (
      <EmailCodeSignInStepsRedeem
        waiting={signingIn.waiting}
        failed={AsyncResult.isFailure(signingIn) && !signingIn.waiting}
        onCode={(code) => submit(Redacted.make(code))}
        onAgain={() => setTo(O.none())}
      />
    )
  }
  return (
    <EmailCodeSignInStepsAsk
      waiting={sending.waiting}
      failed={AsyncResult.isFailure(sending) && !sending.waiting}
      onSend={(email) => send(Redacted.make(email))}
    />
  )
}
