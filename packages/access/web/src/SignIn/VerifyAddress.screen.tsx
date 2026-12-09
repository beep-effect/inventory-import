/**
 * Enter a code to verify an email address.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"

import { emailCodeWords } from "../Access/AuthWords.data.ts"
import { codeAlert } from "./EmailCode.rules.ts"
import { EmailCodeFlow } from "./EmailCodeFlow.component.tsx"
import { askVerification, confirmVerification, verifyDestination, verifyDone } from "./VerifyAddress.atoms.ts"

const copy = {
  status: emailCodeWords.verifyStatus,
  emailLabel: emailCodeWords.verifyEmail,
  emailId: "verify-email",
  codeLabel: emailCodeWords.verifyCode,
  codeId: "verify-code",
  sendLabel: emailCodeWords.verifySend,
  submitLabel: emailCodeWords.verifySubmit,
  againLabel: emailCodeWords.verifyAgain,
  done: emailCodeWords.verifyDone
}

type VerifyAddressProps = { readonly plain?: boolean; readonly primary?: boolean }

/**
 * Ask for a verification code, then enter it.
 *
 * @category constructors
 */
export function VerifyAddress({ plain, primary }: VerifyAddressProps) {
  const [destination, setDestination] = useAtom(verifyDestination)
  const done = useAtomValue(verifyDone)
  const send = useAtomSet(askVerification)
  const submit = useAtomSet(confirmVerification)
  const sending = useAtomValue(askVerification)
  const confirming = useAtomValue(confirmVerification)
  const awaitingCode = O.isSome(destination)
  const result = awaitingCode ? confirming : sending
  return (
    <EmailCodeFlow
      copy={copy}
      awaitingCode={awaitingCode}
      done={done}
      waiting={result.waiting}
      plain={plain === true}
      primary={primary === true}
      alert={codeAlert("VerifyEmail")(result)}
      onSend={(email) => send(Redacted.make(email))}
      onCode={({ code, form }) => {
        form.reset()
        submit(Redacted.make(code))
      }}
      onAgain={() => setDestination(O.none())}
    />
  )
}
