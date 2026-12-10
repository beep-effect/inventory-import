/**
 * Two-step forms for asking for and redeeming an email sign-in code.
 *
 * @packageDocumentation
 */

import { Button } from "@inventory/ui/components/button"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { submitEmailCode } from "./EmailCodeFlow.rules.ts"

type EmailCodeSignInStepsAskProps = {
  readonly waiting: boolean
  readonly failed: boolean
  readonly onSend: (email: string) => void
}

type EmailCodeSignInStepsRedeemProps = {
  readonly waiting: boolean
  readonly failed: boolean
  readonly onCode: (code: string) => void
  readonly onAgain: () => void
}

/**
 * Ask for a six-digit sign-in code for an email address.
 *
 * @category constructors
 */
export function EmailCodeSignInStepsAsk({ waiting, failed, onSend }: EmailCodeSignInStepsAskProps) {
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

/**
 * Redeem the six-digit sign-in code sent to the address, or return to request another code.
 *
 * @category constructors
 */
export function EmailCodeSignInStepsRedeem({ waiting, failed, onCode, onAgain }: EmailCodeSignInStepsRedeemProps) {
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
