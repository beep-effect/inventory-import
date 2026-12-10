/**
 * Reset a password with a code sent to the account's address.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { readScalarForm } from "@inventory/form/ScalarForm.browser"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { emailCodeWords } from "../Access/AuthWords.data.ts"
import { codeAlert } from "./EmailCode.rules.ts"
import { EmailCodeFlow } from "./EmailCodeFlow.component.tsx"
import { askReset, confirmReset, resetDestination, resetDone } from "./ResetPassword.atoms.ts"
import { shortestPassword } from "./SignIn.form.ts"

const secret = S.RedactedFromValue(S.String)
const readPasswordReset = readScalarForm(
  S.Struct({
    code: secret.annotateKey({ description: "Code authorizing the password reset" }),
    password: secret.annotateKey({ description: "New password when supplied as text" }).pipe(S.OptionFromOptionalKey)
  })
)

const copy = {
  status: emailCodeWords.resetStatus,
  emailLabel: emailCodeWords.resetEmail,
  emailId: "reset-email",
  codeLabel: emailCodeWords.resetCode,
  codeId: "reset-code",
  sendLabel: emailCodeWords.resetSend,
  submitLabel: emailCodeWords.resetSubmit,
  againLabel: emailCodeWords.resetAgain,
  done: emailCodeWords.resetDone
}

/**
 * Ask for a reset code, then set a new password with it: the sign-in page's own view, so its button is the filled one.
 *
 * @category constructors
 */
export function ResetPassword() {
  const [destination, setDestination] = useAtom(resetDestination)
  const done = useAtomValue(resetDone)
  const send = useAtomSet(askReset)
  const submit = useAtomSet(confirmReset)
  const sending = useAtomValue(askReset)
  const confirming = useAtomValue(confirmReset)
  const awaitingCode = O.isSome(destination)
  const result = awaitingCode ? confirming : sending
  return (
    <EmailCodeFlow
      copy={copy}
      awaitingCode={awaitingCode}
      done={done}
      waiting={result.waiting}
      plain
      primary
      alert={codeAlert("ResetPassword")(result)}
      secondField={
        <Field>
          <FieldLabel htmlFor="reset-password">{emailCodeWords.resetPassword}</FieldLabel>
          <Input
            id="reset-password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={shortestPassword}
          />
        </Field>
      }
      onSend={send}
      onCode={(form) => {
        const result = readPasswordReset(form)
        if (O.isNone(result)) return
        const { code, password } = result.value
        form.reset()
        if (O.isSome(password)) submit({ code, password: password.value })
      }}
      onAgain={() => setDestination(O.none())}
    />
  )
}
