/**
 * Change the signed-in account's address: confirm the current address, then the new one.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { readScalarForm } from "@inventory/form/ScalarForm.browser"
import { Button } from "@inventory/ui/components/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@inventory/ui/components/dialog"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { emailCodeWords } from "../Access/AuthWords.data.ts"
import { codeAlert } from "../SignIn/EmailCode.rules.ts"
import { EmailCodeFlow } from "../SignIn/EmailCodeFlow.component.tsx"
import { confirmCode } from "../SignIn/EmailCodeFlow.rules.ts"
import {
  askCurrentCode,
  askEmailChange,
  changeEmailDone,
  changeEmailOpen,
  confirmEmailChange,
  currentCodeAsked,
  nextAddress
} from "./ChangeEmail.atoms.ts"
import { sessionView } from "./Session.atoms.ts"

const readAddressChange = readScalarForm(
  S.Struct({
    "current-code": S.RedactedFromValue(S.String).annotateKey({ description: "The code sent to the current address" }),
    email: S.RedactedFromValue(S.String).annotateKey({ description: "The new email address" })
  })
)

const nextCopy = {
  status: emailCodeWords.changeStatus,
  emailLabel: emailCodeWords.changeEmail,
  emailId: "change-email",
  codeLabel: emailCodeWords.changeCode,
  codeId: "change-email-code",
  sendLabel: emailCodeWords.changeSend,
  submitLabel: emailCodeWords.changeSubmit,
  againLabel: emailCodeWords.changeAgain,
  done: emailCodeWords.changeDone
}

function CodeAlert({ alert }: { readonly alert: O.Option<string> }) {
  return O.match(alert, {
    onNone: () => null,
    onSome: (sentence) => (
      <p role="alert" className="text-sm">
        {sentence}
      </p>
    )
  })
}

function CurrentAddressCode({ email }: { readonly email: Redacted.Redacted<string> }) {
  const [asked, setAsked] = useAtom(currentCodeAsked)
  const send = useAtomSet(askCurrentCode)
  const submit = useAtomSet(askEmailChange)
  const sending = useAtomValue(askCurrentCode)
  const requesting = useAtomValue(askEmailChange)
  const waiting = sending.waiting || requesting.waiting
  const alert = asked ? codeAlert("ChangeEmail")(requesting) : codeAlert("ChangeEmail")(sending)
  if (!asked) {
    return (
      <div className="grid gap-3">
        <p role="status" className="text-sm">
          {emailCodeWords.changeCurrentStatus}
        </p>
        <CodeAlert alert={alert} />
        <Button type="button" variant="outline" disabled={waiting} onClick={() => send(email)}>
          {emailCodeWords.changeCurrentSend}
        </Button>
      </div>
    )
  }
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const value = readAddressChange(event.currentTarget)
        if (O.isSome(value)) submit({ code: value.value["current-code"], email: value.value.email })
      }}
    >
      <p role="status" className="text-sm">
        {emailCodeWords.changeCurrentStatus}
      </p>
      <Field>
        <FieldLabel htmlFor="change-current-code">{emailCodeWords.changeCurrentCode}</FieldLabel>
        <Input
          id="change-current-code"
          name="current-code"
          autoComplete="one-time-code"
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength={6}
          required
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="change-email">{emailCodeWords.changeEmail}</FieldLabel>
        <Input id="change-email" name="email" type="email" autoComplete="email" required />
      </Field>
      <CodeAlert alert={alert} />
      <Button type="submit" variant="outline" disabled={waiting}>
        {emailCodeWords.changeCurrentSubmit}
      </Button>
      <Button type="button" variant="ghost" disabled={waiting} onClick={() => setAsked(false)}>
        {emailCodeWords.changeAgain}
      </Button>
    </form>
  )
}

function NewAddressCode() {
  const setDestination = useAtomSet(nextAddress)
  const setAsked = useAtomSet(currentCodeAsked)
  const done = useAtomValue(changeEmailDone)
  const submit = useAtomSet(confirmEmailChange)
  const confirming = useAtomValue(confirmEmailChange)
  return (
    <EmailCodeFlow
      copy={nextCopy}
      awaitingCode
      done={done}
      waiting={confirming.waiting}
      plain
      alert={codeAlert("ChangeEmail")(confirming)}
      onSend={() => undefined}
      onCode={confirmCode(submit)}
      onAgain={() => {
        setDestination(O.none())
        setAsked(false)
      }}
    />
  )
}

function ChangeEmailSteps({ email }: { readonly email: Redacted.Redacted<string> }) {
  const destination = useAtomValue(nextAddress)
  const done = useAtomValue(changeEmailDone)
  if (O.isSome(destination) || done) return <NewAddressCode />
  return <CurrentAddressCode email={email} />
}

/**
 * Open the signed-in member's address change from the account menu.
 *
 * @category constructors
 */
export function ChangeEmailDialog() {
  const [open, setOpen] = useAtom(changeEmailOpen)
  const { email } = useAtomValue(sessionView)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Email address</DialogTitle>
          <DialogDescription>{emailCodeWords.changeIntro}</DialogDescription>
        </DialogHeader>
        {open
          ? O.match(email, {
              onNone: () => <p role="status">{emailCodeWords.changeUnavailable}</p>,
              onSome: (current) => <ChangeEmailSteps email={current.pipe(Redacted.value, Redacted.make)} />
            })
          : null}
      </DialogContent>
    </Dialog>
  )
}
