/**
 * Change the signed-in account's address: a code to the current address, entered with the new address, then the code
 * sent to the new one.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@inventory/ui/components/dialog"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { emailCodeWords } from "../Access/AuthWords.data.ts"
import { codeStepOf } from "../SignIn/CodeStep.atoms.ts"
import { CodeStep } from "../SignIn/CodeStep.component.tsx"
import * as CodeStepState from "../SignIn/CodeStep.state.ts"
import { CodePurpose } from "../SignIn/values/CodePurpose.value.ts"
import { changeEmailOpen } from "./ChangeEmail.atoms.ts"
import { sessionView } from "./Session.atoms.ts"

/** The current address's step until its code sent one to the new address, then the new address's step. */
function ChangeEmailSteps({ email }: { readonly email: Redacted.Redacted<string> }) {
  const next = useAtomValue(codeStepOf(CodePurpose.Enum.NewAddress))
  if (!CodeStepState.State.guards.Asking(next))
    return <CodeStep purpose={CodePurpose.Enum.NewAddress} primary={false} />
  return (
    <CodeStep
      purpose={CodePurpose.Enum.CurrentAddress}
      address={email}
      primary={false}
      second={
        <Field>
          <FieldLabel htmlFor="change-email">{emailCodeWords.newAddress}</FieldLabel>
          <Input id="change-email" name="second" type="email" autoComplete="email" required />
        </Field>
      }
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
