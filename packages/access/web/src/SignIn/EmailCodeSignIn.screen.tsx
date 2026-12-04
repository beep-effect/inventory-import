/**
 * Ask for and redeem an email sign-in code on a site configured for delivery.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { Button } from "@inventory/ui/components/button"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { auth } from "../Access/Auth.browser.ts"
import { refreshSession } from "../Session/Session.atoms.ts"

const destination = Atom.make(O.none<Redacted.Redacted<string>>())
const ask = Atom.fn((email: Redacted.Redacted<string>, get) =>
  auth.requestCode(email).pipe(Effect.tap(() => Effect.sync(() => get.set(destination, O.some(email)))))
)
const redeem = Atom.fn((code: Redacted.Redacted<string>, get) =>
  O.match(get(destination), {
    onNone: () => Effect.void,
    onSome: (email) =>
      auth.redeemCode(email, code).pipe(
        Effect.tap(() =>
          Effect.sync(() => {
            get.set(destination, O.none())
            get.set(refreshSession, undefined)
          })
        )
      )
  })
)

/**
 * The signed-out form for the controlled email trial. The browser discards the entered code on submission.
 *
 * @category constructors
 */
export function EmailCodeSignIn() {
  const [to, setTo] = useAtom(destination)
  const send = useAtomSet(ask)
  const submit = useAtomSet(redeem)
  const sending = useAtomValue(ask)
  const signingIn = useAtomValue(redeem)
  const awaitingCode = O.isSome(to)
  const result = awaitingCode ? signingIn : sending
  return (
    <form
      className="mt-5 grid gap-3 border-t pt-5"
      onSubmit={(event) => {
        event.preventDefault()
        const form = event.currentTarget
        const value = new FormData(form).get(awaitingCode ? "code" : "email")
        if (typeof value !== "string") return
        if (awaitingCode) {
          form.reset()
          submit(Redacted.make(value))
        } else {
          send(Redacted.make(value.trim()))
        }
      }}
    >
      {awaitingCode ? (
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
      ) : (
        <Field key="email">
          <FieldLabel htmlFor="code-email">Email for a sign-in code</FieldLabel>
          <Input id="code-email" name="email" type="email" autoComplete="email" required />
        </Field>
      )}
      {AsyncResult.isFailure(result) && !result.waiting ? (
        <p role="alert" className="text-sm">
          {awaitingCode
            ? "That code could not sign you in. Try again or request another code."
            : "The request could not be completed. Try again."}
        </p>
      ) : null}
      <Button type="submit" variant="outline" disabled={result.waiting}>
        {awaitingCode ? "Sign in with code" : "Email me a code"}
      </Button>
      {awaitingCode ? (
        <Button type="button" variant="ghost" disabled={result.waiting} onClick={() => setTo(O.none())}>
          Request another code
        </Button>
      ) : null}
    </form>
  )
}
