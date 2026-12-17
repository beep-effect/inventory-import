/**
 * The second step of a sign-in whose password was right, inside the sign-in card: the authenticator's code in the kit's
 * one-time-code input with the offer to trust this browser, or one of the recovery codes.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { SecondFactorProof } from "@beep/better-auth/ClientSchema"

import { readScalarForm } from "@inventory/form/ScalarForm.browser"
import { Button } from "@inventory/ui/components/button"
import { Checkbox } from "@inventory/ui/components/checkbox"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"
import { Label } from "@inventory/ui/components/label"
import { OTPInput, OTPInputGroup, OTPInputSlot } from "@inventory/ui/components/otp-input"

import { secondFactorWords } from "../Access/AuthWords.data.ts"
import * as SignInState from "./SignIn.state.ts"
import { signInCard } from "./SignInCard.atoms.ts"

const readProof = readScalarForm(
  S.Struct({
    code: S.RedactedFromValue(S.String).annotateKey({ description: "The authenticator's or a recovery code" })
  })
)

const codeSlots = A.range(0, 5)

/**
 * Asks for the second factor in the card. "Back to sign in" is the card's.
 *
 * **Details**
 *
 * decision: 2026-12-16-the-second-factor-is-a-step-inside-sign-in
 *
 * @category constructors
 */
export function SecondFactorStep() {
  const state = useAtomValue(signInCard)
  const tell = useAtomSet(signInCard)
  const step = SignInState.State.match(state, {
    Credentials: () => SignInState.assumed,
    Proving: (proving) => proving,
    Checking: ({ methods, proof, trust }) =>
      SignInState.State.cases.Proving.make({ methods, proof, trust, problem: O.none() })
  })
  const waiting = SignInState.State.guards.Checking(state)
  const recovery = SecondFactorProof.is.RecoveryCode(step.proof)
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        const form = event.currentTarget
        O.map(readProof(form), ({ code }) => {
          form.reset()
          tell(SignInState.Message.cases.Submit.make({ code }))
        })
      }}
    >
      <Field>
        <FieldLabel htmlFor="second-factor-code">
          {recovery ? secondFactorWords.recoveryLabel : secondFactorWords.codeLabel}
        </FieldLabel>
        {recovery ? (
          <Input id="second-factor-code" name="code" autoComplete="one-time-code" autoFocus required />
        ) : (
          <OTPInput
            id="second-factor-code"
            name="code"
            maxLength={6}
            autoFocus
            aria-invalid={O.isSome(step.problem)}
            aria-busy={waiting}
          >
            <OTPInputGroup>
              {A.map(codeSlots, (index) => (
                <OTPInputSlot key={index} index={index} />
              ))}
            </OTPInputGroup>
          </OTPInput>
        )}
      </Field>
      {recovery ? null : (
        <div className="flex items-center gap-2">
          <Checkbox
            id="trust-browser"
            checked={step.trust}
            onCheckedChange={(value) => tell(SignInState.Message.cases.TrustChosen.make({ trust: value === true }))}
          />
          <Label htmlFor="trust-browser">{secondFactorWords.trust}</Label>
        </div>
      )}
      {O.match(step.problem, {
        onNone: () => null,
        onSome: (sentence) => (
          <p role="alert" className="text-sm text-destructive">
            {sentence}
          </p>
        )
      })}
      <Button type="submit" disabled={waiting}>
        {secondFactorWords.submit}
      </Button>
      {SignInState.offersRecovery(step) ? (
        <Button
          type="button"
          variant="outline"
          disabled={waiting}
          onClick={() =>
            tell(
              SignInState.Message.cases.ProofChosen.make({
                proof: recovery ? SecondFactorProof.Enum.Authenticator : SecondFactorProof.Enum.RecoveryCode
              })
            )
          }
        >
          {recovery ? secondFactorWords.useApp : secondFactorWords.useRecovery}
        </Button>
      ) : null}
    </form>
  )
}
