/**
 * The second step of a sign-in whose password was right, inside the sign-in card: the authenticator's code in
 * the kit's {@link OTPInput} with the offer to trust this browser, or one of the recovery codes.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/two-factor/two-factor-challenge.tsx

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { SecondFactorProof } from "@beep/better-auth/ClientSchema"

import { readerWording } from "@inventory/client/Reader.atoms"
import { readScalarForm } from "@inventory/form/ScalarForm.browser"
import { Button } from "@inventory/ui/components/button"
import { Checkbox } from "@inventory/ui/components/checkbox"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"
import { Label } from "@inventory/ui/components/label"
import { OTPInput, OTPInputGroup, OTPInputSlot } from "@inventory/ui/components/otp-input"

import { CodeStepProblem as Problem } from "./CodeStepProblem.catalog.ts"
import { CodeStepProblem } from "./CodeStepProblem.component.tsx"
import { secondFactorBook } from "./SecondFactorStep.catalog.ts"
import * as SignInState from "./SignIn.state.ts"
import { signInCard } from "./SignInCard.atoms.ts"

const readProof = readScalarForm(
  S.Struct({
    code: S.RedactedFromValue(S.String).annotateKey({ description: "The authenticator's or a recovery code" })
  })
)

const codeSlots = A.range(0, 5)

/**
 * Asks for the second factor and sends the proof to {@link signInCard}. "Back to sign in" is the card's.
 *
 * **Details**
 *
 * decision: 2026-12-16-the-second-factor-is-a-step-inside-sign-in
 *
 * @category constructors
 */
export function SecondFactorStep() {
  const state = useAtomValue(signInCard)
  const words = useAtomValue(readerWording)
  const say = words.say(secondFactorBook)
  const tell = useAtomSet(signInCard)
  const step = SignInState.State.match(state, {
    Credentials: () => SignInState.assumed,
    Proving: (proving) => proving,
    Checking: ({ methods, proof, trust }) =>
      SignInState.State.cases.Proving.make({ methods, proof, trust, problem: O.none() })
  })
  const waiting = SignInState.State.guards.Checking(state)
  const recovery = SecondFactorProof.is.RecoveryCode(step.proof)
  const codeInvalid = O.exists(
    step.problem,
    (problem) =>
      Problem.is.WrongAuthenticatorCode(problem) ||
      Problem.is.ExpiredAuthenticatorCode(problem) ||
      Problem.is.WrongRecoveryCode(problem)
  )
  if (!SignInState.offersRecovery(step)) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {say("Unavailable")}
      </p>
    )
  }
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
        <FieldLabel htmlFor="second-factor-code">{say(recovery ? "RecoveryCode" : "AppCode")}</FieldLabel>
        {recovery ? (
          <Input
            id="second-factor-code"
            name="code"
            className="min-h-11"
            autoComplete="one-time-code"
            autoFocus
            readOnly={waiting}
            aria-invalid={codeInvalid}
            required
          />
        ) : (
          <OTPInput
            id="second-factor-code"
            name="code"
            maxLength={6}
            pattern="digits"
            required
            readOnly={waiting}
            autoFocus
            aria-invalid={codeInvalid}
            aria-busy={waiting}
          >
            <OTPInputGroup>
              {A.map(codeSlots, (index) => (
                <OTPInputSlot key={index} index={index} className="h-11" />
              ))}
            </OTPInputGroup>
          </OTPInput>
        )}
      </Field>
      {recovery ? null : (
        <div className="flex items-center gap-2">
          <Checkbox
            id="trust-browser"
            className="size-11"
            disabled={waiting}
            checked={step.trust}
            onCheckedChange={(value) => tell(SignInState.Message.cases.TrustChosen.make({ trust: value === true }))}
          />
          <Label htmlFor="trust-browser" className="min-h-11">
            {say("Trust")}
          </Label>
        </div>
      )}
      <CodeStepProblem problem={step.problem} />
      <Button type="submit" size="touch" disabled={waiting}>
        {say("Submit")}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="touch"
        disabled={waiting}
        onClick={() =>
          tell(
            SignInState.Message.cases.ProofChosen.make({
              proof: recovery ? SecondFactorProof.Enum.Authenticator : SecondFactorProof.Enum.RecoveryCode
            })
          )
        }
      >
        {say(recovery ? "UseApp" : "UseRecovery")}
      </Button>
    </form>
  )
}
