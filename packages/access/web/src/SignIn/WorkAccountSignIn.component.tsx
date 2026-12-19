/**
 * The work account view of the sign-in page: a work email, then the organization's own sign-in.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/sso/email-first-sign-in.tsx#L1

import { useAtom, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"

import { readScalarForm } from "@inventory/form/ScalarForm.browser"
import { Button } from "@inventory/ui/components/button"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { signInLabels } from "./SignInWords.atoms.ts"
import { signInWithWorkAccount, workAddress } from "./WorkAccountSignIn.atoms.ts"

const readWorkEmail = readScalarForm(
  S.Struct({
    email: S.RedactedFromValue(S.String).annotateKey({ description: "Work email address for single sign-on" })
  })
)

/**
 * Ask for the work email and start single sign-on with {@link signInWithWorkAccount}. Its button is the view's
 * only action, so it is the filled one; while the organization's page opens, the view says so.
 *
 * @category constructors
 */
export function WorkAccountSignIn() {
  const say = useAtomValue(signInLabels)
  const [address, setAddress] = useAtom(workAddress)
  const [result, start] = useAtom(signInWithWorkAccount)
  const refused = AsyncResult.isFailure(result) && !result.waiting
  const missingProvider = result.pipe(
    AsyncResult.error,
    O.exists((error) => BetterAuthRefused.is(error) && O.contains(error.status, 404))
  )
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const value = readWorkEmail(event.currentTarget)
        if (O.isSome(value)) {
          setAddress(value.value.email)
          start(value.value.email)
        }
      }}
    >
      <Field>
        <FieldLabel htmlFor="work-email">{say("WorkEmail")}</FieldLabel>
        <Input
          id="work-email"
          name="email"
          type="email"
          autoComplete="email"
          className="h-11"
          value={Redacted.value(address)}
          onChange={(event) => setAddress(Redacted.make(event.currentTarget.value))}
          required
        />
      </Field>
      {refused ? (
        <p role="alert" className="text-sm text-destructive">
          {say(missingProvider ? "WorkNoProvider" : "WorkRefused")}
        </p>
      ) : null}
      {result.waiting || AsyncResult.isSuccess(result) ? (
        <p role="status" className="text-sm text-muted-foreground">
          {say("WorkOpening")}
        </p>
      ) : null}
      <Button type="submit" size="touch" disabled={result.waiting}>
        {say("WorkSend")}
      </Button>
    </form>
  )
}
