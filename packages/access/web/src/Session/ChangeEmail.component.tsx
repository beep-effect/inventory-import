/**
 * Change the signed-in account's address with one {@link CodeStep} for the current address and one for
 * the new address.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/email-otp/change-email-otp.tsx

import { useAtom, useAtomValue } from "@effect/atom-react"
import * as Eq from "effect/Equal"
import type * as Redacted from "effect/Redacted"

import { readerWording } from "@inventory/client/Reader.atoms"
import { Button } from "@inventory/ui/components/button"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { codeStepOf } from "../SignIn/CodeStep.atoms.ts"
import { CodeStep } from "../SignIn/CodeStep.component.tsx"
import * as CodeStepState from "../SignIn/CodeStep.state.ts"
import { CodePurpose } from "../SignIn/values/CodePurpose.value.ts"
import { profileSettingsBook } from "./ProfileSettings.catalog.ts"

const currentPurpose = CodePurpose.Enum.CurrentAddress
const nextPurpose = CodePurpose.Enum.NewAddress
const back = CodeStepState.Message.cases.Back.make({})

type ChangeEmailSettingsProps = { readonly email: Redacted.Redacted<string> }

const addressProgress = ({
  current,
  next,
  email
}: ChangeEmailSettingsProps & {
  readonly current: CodeStepState.State
  readonly next: CodeStepState.State
}) => {
  const done = CodeStepState.State.guards.Done(next)
  const asking = CodeStepState.State.guards.Asking(current)
  const nextStarted = !CodeStepState.State.guards.Asking(next)
  const original = !asking && Eq.equals(current.address, email)
  const replaced = done && Eq.equals(next.address, email)
  return { done, nextStarted, needsRestart: (nextStarted || !asking) && !original && !replaced }
}

function AddressProof({ email, nextStarted }: ChangeEmailSettingsProps & { readonly nextStarted: boolean }) {
  const say = useAtomValue(readerWording).say(profileSettingsBook)
  return nextStarted ? (
    <CodeStep purpose={nextPurpose} />
  ) : (
    <CodeStep
      purpose={currentPurpose}
      address={email}
      second={
        <Field>
          <FieldLabel htmlFor="change-email">{say("NewEmail")}</FieldLabel>
          <Input id="change-email" name="second" type="email" autoComplete="email" className="min-h-11" required />
        </Field>
      }
    />
  )
}

/**
 * Confirm the current email and then confirm the replacement. Each {@link CodeStep} uses a different {@link CodePurpose}, first `CurrentAddress` and then `NewAddress`.
 *
 * @category constructors
 */
export function ChangeEmailSettings({ email }: ChangeEmailSettingsProps) {
  const say = useAtomValue(readerWording).say(profileSettingsBook)
  const [current, tellCurrent] = useAtom(codeStepOf(currentPurpose))
  const [next, tellNext] = useAtom(codeStepOf(nextPurpose))
  const { done, nextStarted, needsRestart } = addressProgress({ current, next, email })
  const isPending = CodeStepState.State.isAnyOf(["Sending", "Checking"])
  return (
    <section className="grid gap-3" aria-labelledby="profile-change-email">
      <div className="grid gap-1">
        <h3 id="profile-change-email" className="font-medium">
          {say("ChangeEmail")}
        </h3>
        <p className="text-sm text-muted-foreground">{say("ChangeDescription")}</p>
      </div>
      {needsRestart ? null : <AddressProof email={email} nextStarted={nextStarted} />}
      {done || needsRestart ? (
        <Button
          variant="outline"
          size="touch"
          disabled={isPending(current) || isPending(next)}
          onClick={() => {
            tellCurrent(back)
            tellNext(back)
          }}
        >
          {say(needsRestart ? "StartOver" : "ChangeAgain")}
        </Button>
      ) : null}
    </section>
  )
}
