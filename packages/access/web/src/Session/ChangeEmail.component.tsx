/**
 * Change the signed-in account's address with a code sent to the new address.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@inventory/ui/components/dialog"

import { emailCodeWords } from "../Access/AuthWords.data.ts"
import { codeAlert } from "../SignIn/EmailCode.rules.ts"
import { EmailCodeFlow } from "../SignIn/EmailCodeFlow.component.tsx"
import {
  askEmailChange,
  changeEmailDone,
  changeEmailOpen,
  confirmEmailChange,
  nextAddress
} from "./ChangeEmail.atoms.ts"

const copy = {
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

function ChangeEmailForm() {
  const [destination, setDestination] = useAtom(nextAddress)
  const done = useAtomValue(changeEmailDone)
  const send = useAtomSet(askEmailChange)
  const submit = useAtomSet(confirmEmailChange)
  const sending = useAtomValue(askEmailChange)
  const confirming = useAtomValue(confirmEmailChange)
  const awaitingCode = O.isSome(destination)
  const result = awaitingCode ? confirming : sending
  return (
    <EmailCodeFlow
      copy={copy}
      awaitingCode={awaitingCode}
      done={done}
      waiting={result.waiting}
      plain
      alert={codeAlert("ChangeEmail")(result)}
      onSend={(email) => send(Redacted.make(email))}
      onCode={(code, form) => {
        form.reset()
        submit(Redacted.make(code))
      }}
      onAgain={() => setDestination(O.none())}
    />
  )
}

/**
 * Open the signed-in member's address change from the account menu.
 *
 * @category constructors
 */
export function ChangeEmailDialog() {
  const [open, setOpen] = useAtom(changeEmailOpen)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Email address</DialogTitle>
          <DialogDescription>
            A code goes to the new address. The address changes when that code matches.
          </DialogDescription>
        </DialogHeader>
        {open ? <ChangeEmailForm /> : null}
      </DialogContent>
    </Dialog>
  )
}
