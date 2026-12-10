/**
 * Ask for and redeem an email sign-in code on a site configured for delivery.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { Button } from "@inventory/ui/components/button"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { submitEmailCode } from "./EmailCodeFlow.rules.ts"
import { ask, destination, redeem } from "./EmailCodeSignIn.atoms.ts"

function AskSignInCode({
  waiting,
  failed,
  onSend
}: {
  readonly waiting: boolean
  readonly failed: boolean
  readonly onSend: (email: string) => void
}) {
  return (
    <form className="grid gap-3" onSubmit={submitEmailCode({ awaitingCode: false, onSend, onCode: () => undefined })}>
      <Field key="email">
        <FieldLabel htmlFor="code-email">Email for a sign-in code</FieldLabel>
        <Input id="code-email" name="email" type="email" autoComplete="email" required />
      </Field>
      {failed ? (
        <p role="alert" className="text-sm">
          The request could not be completed. Try again.
        </p>
      ) : null}
      <Button type="submit" disabled={waiting}>
        Email me a sign-in code
      </Button>
    </form>
  )
}

function RedeemSignInCode({
  waiting,
  failed,
  onCode,
  onAgain
}: {
  readonly waiting: boolean
  readonly failed: boolean
  readonly onCode: (code: string) => void
  readonly onAgain: () => void
}) {
  return (
    <form
      className="grid gap-3"
      onSubmit={submitEmailCode({
        awaitingCode: true,
        onSend: () => undefined,
        onCode: ({ code, form }) => {
          form.reset()
          onCode(code)
        }
      })}
    >
      <Field key="code">
        <p role="status" className="text-sm">
          If this address can sign in, check its inbox for a six-digit code.
        </p>
        <FieldLabel htmlFor="sign-in-code">Sign-in code</FieldLabel>
        <Input
          id="sign-in-code"
          name="code"
          autoComplete="one-time-code"
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength={6}
          required
        />
      </Field>
      {failed ? (
        <p role="alert" className="text-sm">
          That code could not sign you in. Try again or request another code.
        </p>
      ) : null}
      <Button type="submit" disabled={waiting}>
        Sign in with code
      </Button>
      <Button type="button" variant="ghost" disabled={waiting} onClick={onAgain}>
        Request another code
      </Button>
    </form>
  )
}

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
      <RedeemSignInCode
        waiting={signingIn.waiting}
        failed={AsyncResult.isFailure(signingIn) && !signingIn.waiting}
        onCode={(code) => submit(Redacted.make(code))}
        onAgain={() => setTo(O.none())}
      />
    )
  }
  return (
    <AskSignInCode
      waiting={sending.waiting}
      failed={AsyncResult.isFailure(sending) && !sending.waiting}
      onSend={(email) => send(Redacted.make(email))}
    />
  )
}
