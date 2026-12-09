/**
 * The work account view of the sign-in page: a work email, then the organization's own sign-in.
 *
 * @packageDocumentation
 */

import { useAtom } from "@effect/atom-react"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { Button } from "@inventory/ui/components/button"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { signInViewWords, ssoSignInRefused } from "../Access/AuthWords.data.ts"
import { signInWithWorkAccount } from "./WorkAccountSignIn.atoms.ts"

/**
 * Ask for the work email and start single sign-on with it. Its button is the view's only action, so it is the filled
 * one; while the organization's page opens, the view says so.
 *
 * @category constructors
 */
export function WorkAccountSignIn() {
  const [result, start] = useAtom(signInWithWorkAccount)
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const email = new FormData(event.currentTarget).get("email")
        if (P.isString(email)) start(Redacted.make(email))
      }}
    >
      <Field>
        <FieldLabel htmlFor="work-email">{signInViewWords.workEmail}</FieldLabel>
        <Input id="work-email" name="email" type="email" autoComplete="email" required />
      </Field>
      {AsyncResult.isFailure(result) && !result.waiting ? (
        <p role="alert" className="text-sm">
          {ssoSignInRefused}
        </p>
      ) : null}
      {AsyncResult.isSuccess(result) ? (
        <p role="status" className="text-sm text-muted-foreground">
          {signInViewWords.workOpening}
        </p>
      ) : null}
      <Button type="submit" disabled={result.waiting}>
        {signInViewWords.workSend}
      </Button>
    </form>
  )
}
