/**
 * Account settings for authenticator enrollment and the second step of a browser sign-in.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { readScalarForm } from "@inventory/form/ScalarForm.browser"
import { Button } from "@inventory/ui/components/button"
import { Checkbox } from "@inventory/ui/components/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@inventory/ui/components/dialog"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"
import { Label } from "@inventory/ui/components/label"

import { TurnstileChallenge } from "../SignIn/TurnstileChallenge.component.tsx"
import { matchAttempt } from "./Attempt.rules.ts"
import {
  authenticatorOpen,
  browserTrusted,
  enrollment,
  recoveryCodeChosen,
  secondFactor
} from "./Authenticator.atoms.ts"
import { RecoveryHistory } from "./RecoveryHistory.component.tsx"

const readConfirmation = readScalarForm(
  S.Struct({
    confirmation: S.RedactedFromValue(S.String).annotateKey({
      description: "Secret confirming the selected authenticator action"
    })
  })
)

type Enrollment = typeof enrollment
type Secret = Redacted.Redacted<string>
type AuthenticatorDialogProps = { readonly features: O.Option<SignInFeatures> }
type Attempt = { readonly failed: boolean; readonly waiting: boolean }

function ConfirmSecret(props: {
  readonly label: string
  readonly button: string
  readonly password?: boolean
  readonly waiting: boolean
  readonly failed: boolean
  readonly submit: (secret: Secret) => void
}) {
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const form = event.currentTarget
        const value = readConfirmation(form)
        if (O.isSome(value)) {
          form.reset()
          props.submit(value.value.confirmation)
        }
      }}
    >
      <Field>
        <FieldLabel htmlFor="authenticator-confirmation">{props.label}</FieldLabel>
        <Input
          id="authenticator-confirmation"
          name="confirmation"
          type={props.password === true ? "password" : "text"}
          autoComplete={props.password === true ? "current-password" : "one-time-code"}
          required
        />
      </Field>
      {props.failed ? <p role="alert">Inventory could not confirm that entry. Try again.</p> : null}
      <Button type="submit" disabled={props.waiting}>
        {props.button}
      </Button>
    </form>
  )
}

function SetupKey({
  actions,
  details
}: {
  readonly actions: Enrollment
  readonly details: { readonly totpURI: Secret; readonly backupCodes: ReadonlyArray<Secret> }
}) {
  const [result, activate] = useAtom(actions.activate)
  const setup = (attempt: Attempt) => {
    const key = new URL(Redacted.value(details.totpURI)).searchParams.get("secret")
    return (
      <div className="grid gap-3">
        <p>Add Inventory as a time-based account in your authenticator app using this setup key.</p>
        <code className="break-all select-all">{key}</code>
        <p>Save these ten recovery codes somewhere private. Each can be used once if you lose your authenticator.</p>
        <ul className="grid grid-cols-2 gap-1 font-mono">
          {A.map(details.backupCodes, (code) => (
            <li key={Redacted.value(code)}>{Redacted.value(code)}</li>
          ))}
        </ul>
        <ConfirmSecret
          label="Code from your authenticator"
          button="Activate authenticator"
          failed={attempt.failed}
          waiting={attempt.waiting}
          submit={activate}
        />
      </div>
    )
  }
  return matchAttempt({
    result,
    onAttempt: setup,
    onSuccess: () => <p role="status">Your authenticator is now enabled.</p>
  })
}

function PasswordEnrollment({ actions }: { readonly actions: Enrollment }) {
  const [result, begin] = useAtom(actions.byPassword)
  const confirm = (attempt: Attempt) => (
    <ConfirmSecret
      label="Current password"
      button="Set up authenticator"
      password
      failed={attempt.failed}
      waiting={attempt.waiting}
      submit={begin}
    />
  )
  return matchAttempt({
    result,
    onAttempt: confirm,
    onSuccess: (success) => <SetupKey actions={actions} details={success.value} />
  })
}

function EmailEnrollment({
  actions,
  email,
  features
}: AuthenticatorDialogProps & { readonly actions: Enrollment; readonly email: Secret }) {
  const [sent, send] = useAtom(actions.send)
  const [result, begin] = useAtom(actions.byEmail)
  const request = (attempt: Attempt) => (
    <div className="grid gap-3">
      <TurnstileChallenge features={features} />
      <p>Confirm your identity with a fresh sign-in code sent to {Redacted.value(email)}.</p>
      <Button variant="outline" disabled={sent.waiting || attempt.waiting} onClick={() => send(email)}>
        Send a fresh email code
      </Button>
      {AsyncResult.isFailure(sent) ? <p role="alert">Inventory could not send the code. Try again.</p> : null}
      {AsyncResult.isSuccess(sent) ? (
        <ConfirmSecret
          label="Email sign-in code"
          button="Set up authenticator"
          failed={attempt.failed}
          waiting={attempt.waiting}
          submit={(code) => begin({ email, code })}
        />
      ) : null}
    </div>
  )
  return matchAttempt({
    result,
    onAttempt: request,
    onSuccess: (success) => <SetupKey actions={actions} details={success.value} />
  })
}

function EnrollmentSettings(props: AuthenticatorDialogProps) {
  const actions = enrollment
  const status = useAtomValue(actions.status)
  return AsyncResult.match(status, {
    onInitial: () => <p role="status">Loading authenticator settings…</p>,
    onFailure: () => <p role="alert">Could not load authenticator settings.</p>,
    onSuccess: (success) => {
      if (success.value.enabled)
        return <p>Your authenticator is enabled. If you lose it, sign in with a recovery code.</p>
      if (success.value.hasPassword) return <PasswordEnrollment actions={actions} />
      if (!O.exists(props.features, (site) => O.contains(site.emailCode, true)))
        return <p>Email confirmation is unavailable on this site.</p>
      return <EmailEnrollment actions={actions} email={success.value.email} features={props.features} />
    }
  })
}

/**
 * The current member's authenticator setting.
 *
 * @category constructors
 */
export function AuthenticatorDialog(props: AuthenticatorDialogProps) {
  const [open, setOpen] = useAtom(authenticatorOpen)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-screen overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Authenticator app</DialogTitle>
          <DialogDescription>Use your authenticator for a second sign-in step.</DialogDescription>
        </DialogHeader>
        {open ? (
          <>
            <EnrollmentSettings features={props.features} />
            <RecoveryHistory />
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

/**
 * The second step of a sign-in whose password was right, inside the sign-in card: the authenticator's code, with the
 * offer to trust this browser, or a recovery code. "Back to sign in" is the card's.
 *
 * decision: 2026-12-16-the-second-factor-is-a-step-inside-sign-in
 *
 * @category constructors
 */
export function AuthenticatorSecondFactor() {
  const [recovery, setRecovery] = useAtom(recoveryCodeChosen)
  const [trustBrowser, setTrustBrowser] = useAtom(browserTrusted)
  const result = useAtomValue(secondFactor)
  const verify = useAtomSet(secondFactor)
  return (
    <div className="grid gap-4">
      {recovery ? null : (
        <div className="flex items-center gap-2">
          <Checkbox
            id="trust-browser"
            checked={trustBrowser}
            onCheckedChange={(value) => setTrustBrowser(value === true)}
          />
          <Label htmlFor="trust-browser">Trust this browser</Label>
        </div>
      )}
      <ConfirmSecret
        label={recovery ? "Recovery code" : "Code from your authenticator"}
        button="Sign in"
        failed={AsyncResult.isFailure(result)}
        waiting={result.waiting}
        submit={(code) => verify({ recovery, trustBrowser, code })}
      />
      <Button variant="outline" onClick={() => setRecovery(!recovery)}>
        {recovery ? "Use authenticator app" : "Use a recovery code"}
      </Button>
    </div>
  )
}
