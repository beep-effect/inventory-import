/**
 * The fresh sign-in prompt ({@link FreshSignInDialog}) keeps the page in place while the account's
 * proofs are checked.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/reauthentication.tsx#L48-L69
// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/two-factor/two-factor-challenge.tsx#L207-L376

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { SecondFactorMethod, SecondFactorProof } from "@beep/better-auth/ClientSchema"

import { readerWording } from "@inventory/client/Reader.atoms"
import { readScalarForm } from "@inventory/form/ScalarForm.browser"
import { Button } from "@inventory/ui/components/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@inventory/ui/components/dialog"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"
import { OTPInput, OTPInputGroup, OTPInputSlot } from "@inventory/ui/components/otp-input"

import { CodeStepStatus, codeStepStatusBook } from "../SignIn/CodeStep.catalog.ts"
import { codeStepProblemBook } from "../SignIn/CodeStepProblem.catalog.ts"
import { TurnstileChallenge } from "../SignIn/TurnstileChallenge.component.tsx"
import { freshEmail, freshSignIn } from "./FreshSignIn.atoms.ts"
import { FreshSignInCopy, FreshSignInProblem, freshSignInBook } from "./FreshSignIn.catalog.ts"
import * as FreshSignInState from "./FreshSignIn.state.ts"
import { sessionView } from "./Session.atoms.ts"
import { FreshWay } from "./values/FreshWay.value.ts"

const readPassword = readScalarForm(
  S.Struct({ password: S.RedactedFromValue(S.String).annotateKey({ description: "The account's password" }) })
)
const readCode = readScalarForm(
  S.Struct({
    code: S.RedactedFromValue(S.String).annotateKey({ description: "The email, authenticator or recovery code" })
  })
)

const { Message, State } = FreshSignInState
const copy = FreshSignInCopy.cases
const slots = A.range(0, 5)
const close = Message.cases.Closed.make({})

type ProofState = Exclude<FreshSignInState.State, { readonly _tag: "Closed" | "Restoring" | "Recovery" }>
type ProofProps = { readonly state: ProofState; readonly waiting: boolean }

const isChallenge = State.isAnyOf(["Challenge", "Verifying"])
const hasProblem = State.isAnyOf(["Asking", "Challenge"])
const isWaiting = State.isAnyOf(["Sending", "Checking", "Verifying", "Restoring"])

function ProofCode({
  email,
  recovery,
  waiting
}: {
  readonly email: boolean
  readonly recovery: boolean
  readonly waiting: boolean
}) {
  const words = useAtomValue(readerWording)
  const say = words.say(freshSignInBook)
  const { address } = useAtomValue(freshEmail)
  return (
    <Field>
      {email && O.isSome(address) && (
        <p role="status" className="text-sm wrap-anywhere">
          {words.say(CodeStepStatus.cases.SignIn.make({ address: Redacted.value(address.value) }), codeStepStatusBook)}
        </p>
      )}
      <FieldLabel htmlFor="fresh-code">
        {say(email ? copy.EmailLabel.make({}) : recovery ? copy.RecoveryLabel.make({}) : copy.CodeLabel.make({}))}
      </FieldLabel>
      {recovery ? (
        <Input id="fresh-code" name="code" autoComplete="off" className="h-11" autoFocus required disabled={waiting} />
      ) : (
        <OTPInput
          id="fresh-code"
          name="code"
          maxLength={6}
          autoComplete="one-time-code"
          inputMode="numeric"
          pattern="digits"
          autoFocus
          required
          disabled={waiting}
        >
          <OTPInputGroup>
            {A.map(slots, (index) => (
              <OTPInputSlot key={index} index={index} className="h-11" />
            ))}
          </OTPInputGroup>
        </OTPInput>
      )}
    </Field>
  )
}

function EmailChoice({ email, waiting }: { readonly email: boolean; readonly waiting: boolean }) {
  const words = useAtomValue(readerWording)
  const say = words.say(freshSignInBook)
  const { seconds } = useAtomValue(freshEmail)
  const tell = useAtomSet(freshSignIn)
  return (
    <Button
      type="button"
      variant="ghost"
      size="touch"
      className="h-auto min-h-11 whitespace-normal"
      disabled={waiting || seconds > 0}
      onClick={() => tell(Message.cases.EmailRequested.make({}))}
    >
      {seconds > 0
        ? words.say(CodeStepStatus.cases.ResendIn.make({ seconds }), codeStepStatusBook)
        : say(email ? copy.ResendEmail.make({}) : copy.SendEmail.make({}))}
    </Button>
  )
}

function CredentialChoices({ state, waiting }: ProofProps) {
  const say = useAtomValue(readerWording).say(freshSignInBook)
  const tell = useAtomSet(freshSignIn)
  const email = FreshWay.is.EmailCode(state.way)
  return (
    <>
      {!FreshWay.is.Password(state.way) && (
        <Button
          type="button"
          variant="ghost"
          size="touch"
          disabled={waiting}
          onClick={() => tell(Message.cases.WayChosen.make({ way: FreshWay.Enum.Password }))}
        >
          {say(copy.UsePassword.make({}))}
        </Button>
      )}
      {state.passkeyAvailable && !FreshWay.is.Passkey(state.way) && (
        <Button
          type="button"
          variant="ghost"
          size="touch"
          disabled={waiting}
          onClick={() => tell(Message.cases.WayChosen.make({ way: FreshWay.Enum.Passkey }))}
        >
          {say(copy.UsePasskey.make({}))}
        </Button>
      )}
      {state.emailCodeAvailable && <EmailChoice email={email} waiting={waiting} />}
    </>
  )
}

function ProofChoices({ state, waiting }: ProofProps) {
  const say = useAtomValue(readerWording).say(freshSignInBook)
  const tell = useAtomSet(freshSignIn)
  const challenge = isChallenge(state)
  if (!challenge) {
    return <CredentialChoices state={state} waiting={waiting} />
  }
  const hasAuthenticator = A.contains(state.methods, SecondFactorMethod.Enum.totp)
  const recovery = SecondFactorProof.is.RecoveryCode(state.proof)
  return (
    <>
      {hasAuthenticator && (
        <Button
          type="button"
          variant="ghost"
          size="touch"
          disabled={waiting}
          onClick={() =>
            tell(
              Message.cases.ProofChosen.make({
                proof: recovery ? SecondFactorProof.Enum.Authenticator : SecondFactorProof.Enum.RecoveryCode
              })
            )
          }
        >
          {say(recovery ? copy.UseApp.make({}) : copy.UseRecovery.make({}))}
        </Button>
      )}
      <Button
        type="button"
        variant="ghost"
        size="touch"
        disabled={waiting}
        onClick={() => tell(Message.cases.StartAgain.make({}))}
      >
        {say(copy.StartAgain.make({}))}
      </Button>
    </>
  )
}

function ProofProblem({ problem, email }: { readonly problem: O.Option<FreshSignInProblem>; readonly email: boolean }) {
  const words = useAtomValue(readerWording)
  const sayCodeProblem = words.say(codeStepProblemBook)
  const say = words.say(freshSignInBook)
  return O.match(problem, {
    onNone: () => null,
    onSome: (message) => (
      <p role="alert" className="text-sm text-destructive">
        {email && FreshSignInProblem.guards.ChallengeAttemptsUsed(message)
          ? sayCodeProblem("EmailAttemptsUsed")
          : say(message)}
      </p>
    )
  })
}

const proofMode = (state: ProofState) => ({
  email: FreshWay.is.EmailCode(state.way),
  passkey: FreshWay.is.Passkey(state.way)
})

function ProofFields({ state, waiting }: ProofProps) {
  const { features } = useAtomValue(sessionView)
  const say = useAtomValue(readerWording).say(freshSignInBook)
  const challenge = isChallenge(state)
  const { email, passkey } = proofMode(state)
  return (
    <>
      {!challenge && (!passkey || state.emailCodeAvailable) && <TurnstileChallenge features={features} />}
      {challenge ? (
        <ProofCode email={false} recovery={SecondFactorProof.is.RecoveryCode(state.proof)} waiting={waiting} />
      ) : email ? (
        <ProofCode email recovery={false} waiting={waiting} />
      ) : passkey ? (
        <p className="text-sm">{say(copy.PasskeyLine.make({}))}</p>
      ) : (
        <Field>
          <FieldLabel htmlFor="fresh-password">{say(copy.Password.make({}))}</FieldLabel>
          <Input
            id="fresh-password"
            name="password"
            type="password"
            autoComplete="current-password"
            className="h-11"
            autoFocus
            required
            disabled={waiting}
          />
        </Field>
      )}
    </>
  )
}

function ProofForm({ state, waiting }: ProofProps) {
  const tell = useAtomSet(freshSignIn)
  const say = useAtomValue(readerWording).say(freshSignInBook)
  const challenge = isChallenge(state)
  const { email, passkey } = proofMode(state)
  const problem = hasProblem(state) ? state.problem : O.none()
  return (
    <form
      key={challenge ? state.proof : state.way}
      className="grid min-w-0 grid-cols-1 gap-3"
      aria-busy={waiting}
      onSubmit={(event) => {
        event.preventDefault()
        if (waiting) return
        const form = event.currentTarget
        if (challenge || email) {
          O.map(readCode(form), ({ code }) => {
            form.reset()
            tell(challenge ? Message.cases.CodeGiven.make({ code }) : Message.cases.EmailCodeGiven.make({ code }))
          })
        } else if (passkey) {
          tell(Message.cases.PasskeyChosen.make({}))
        } else {
          O.map(readPassword(form), ({ password }) => {
            form.reset()
            tell(Message.cases.PasswordGiven.make({ password }))
          })
        }
      }}
    >
      <ProofFields state={state} waiting={waiting} />
      <ProofProblem problem={problem} email={email && !challenge} />
      <ProofChoices state={state} waiting={waiting} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" size="touch" disabled={waiting} onClick={() => tell(close)}>
          {say(copy.Cancel.make({}))}
        </Button>
        <Button type="submit" size="touch" disabled={waiting}>
          {State.guards.Sending(state)
            ? say(copy.Sending.make({}))
            : waiting
              ? say(copy.Checking.make({}))
              : say(copy.Confirm.make({}))}
        </Button>
      </div>
    </form>
  )
}

function PromptStep({ state }: { readonly state: FreshSignInState.State }) {
  const tell = useAtomSet(freshSignIn)
  const say = useAtomValue(readerWording).say(freshSignInBook)
  return State.guards.Restoring(state) ? (
    <p role="status" className="text-sm">
      {say(copy.Restoring.make({}))}
    </p>
  ) : State.guards.Recovery(state) ? (
    <>
      <p role="alert">{say(FreshSignInProblem.cases.RestoreFailed.make({}))}</p>
      <Button size="touch" onClick={() => tell(Message.cases.StartAgain.make({}))}>
        {say(copy.StartAgain.make({}))}
      </Button>
      <Button size="touch" variant="outline" onClick={() => tell(close)}>
        {say(copy.Cancel.make({}))}
      </Button>
    </>
  ) : !State.guards.Closed(state) ? (
    <ProofForm state={state} waiting={isWaiting(state)} />
  ) : null
}

/**
 * Show the fresh sign-in and any second factor over the signed-in page.
 *
 * **Details**
 *
 * The dialog reads its step from {@link freshSignIn} and sends each choice back to it.
 *
 * decision: 2026-12-16-a-fresh-sign-in-is-asked-in-place
 *
 * @category constructors
 */
export function FreshSignInDialog() {
  const state = useAtomValue(freshSignIn)
  const tell = useAtomSet(freshSignIn)
  const say = useAtomValue(readerWording).say(freshSignInBook)
  const open = !State.guards.Closed(state)
  const waiting = isWaiting(state)
  return (
    <Dialog
      open={open}
      closeOnOutsidePress={false}
      onOpenChange={(next, details) => {
        if (next) return
        if (waiting) details.cancel()
        else tell(close)
      }}
    >
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{say(copy.Title.make({}))}</DialogTitle>
          <DialogDescription>{say(copy.Line.make({}))}</DialogDescription>
        </DialogHeader>
        <PromptStep state={state} />
      </DialogContent>
    </Dialog>
  )
}
