/**
 * Account settings for authenticator enrollment and the second step of a browser sign-in.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { useState } from "react"

import type { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { Button } from "@inventory/ui/components/button"
import { Checkbox } from "@inventory/ui/components/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@inventory/ui/components/dialog"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"
import { Label } from "@inventory/ui/components/label"

import { TurnstileChallenge } from "../SignIn/TurnstileChallenge.component.tsx"
import { authenticatorOpen, enrollmentActions, secondFactorAction } from "./Authenticator.atoms.ts"
import { RecoveryHistory } from "./RecoveryHistory.component.tsx"

type Enrollment = ReturnType<typeof enrollmentActions>
type Secret = Redacted.Redacted<string>
type AuthenticatorDialogProps = { readonly features: O.Option<SignInFeatures> }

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
        const value = new FormData(form).get("confirmation")
        if (typeof value === "string") {
          form.reset()
          props.submit(Redacted.make(value))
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
  if (AsyncResult.isSuccess(result)) return <p role="status">Your authenticator is now enabled.</p>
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
        failed={AsyncResult.isFailure(result)}
        waiting={result.waiting}
        submit={activate}
      />
    </div>
  )
}

function PasswordEnrollment({ actions }: { readonly actions: Enrollment }) {
  const [result, begin] = useAtom(actions.byPassword)
  if (AsyncResult.isSuccess(result)) return <SetupKey actions={actions} details={result.value} />
  return (
    <ConfirmSecret
      label="Current password"
      button="Set up authenticator"
      password
      failed={AsyncResult.isFailure(result)}
      waiting={result.waiting}
      submit={begin}
    />
  )
}

function EmailEnrollment({
  actions,
  email,
  features
}: AuthenticatorDialogProps & { readonly actions: Enrollment; readonly email: Secret }) {
  const [sent, send] = useAtom(actions.send)
  const [result, begin] = useAtom(actions.byEmail)
  if (AsyncResult.isSuccess(result)) return <SetupKey actions={actions} details={result.value} />
  return (
    <div className="grid gap-3">
      <TurnstileChallenge features={features} />
      <p>Confirm your identity with a fresh sign-in code sent to {Redacted.value(email)}.</p>
      <Button variant="outline" disabled={sent.waiting || result.waiting} onClick={() => send(email)}>
        Send a fresh email code
      </Button>
      {AsyncResult.isFailure(sent) ? <p role="alert">Inventory could not send the code. Try again.</p> : null}
      {AsyncResult.isSuccess(sent) ? (
        <ConfirmSecret
          label="Email sign-in code"
          button="Set up authenticator"
          failed={AsyncResult.isFailure(result)}
          waiting={result.waiting}
          submit={(code) => begin({ email, code })}
        />
      ) : null}
    </div>
  )
}

function EnrollmentSettings(props: AuthenticatorDialogProps) {
  const [actions] = useState(enrollmentActions)
  const status = useAtomValue(actions.status)
  if (AsyncResult.isFailure(status)) return <p role="alert">Could not load authenticator settings.</p>
  if (!AsyncResult.isSuccess(status)) return <p role="status">Loading authenticator settings…</p>
  if (status.value.enabled) return <p>Your authenticator is enabled. If you lose it, sign in with a recovery code.</p>
  if (status.value.hasPassword) return <PasswordEnrollment actions={actions} />
  if (!O.exists(props.features, (site) => O.contains(site.emailCode, true)))
    return <p>Email confirmation is unavailable on this site.</p>
  return <EmailEnrollment actions={actions} email={status.value.email} features={props.features} />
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
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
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
 * The challenge after the member has completed the first sign-in step.
 *
 * @category constructors
 */
export function AuthenticatorSignIn() {
  const [action] = useState(secondFactorAction)
  const [recovery, setRecovery] = useState(false)
  const [trustBrowser, setTrustBrowser] = useState(false)
  const result = useAtomValue(action)
  const verify = useAtomSet(action)
  return (
    <main className="mx-auto grid w-full max-w-sm gap-4 p-6">
      <h1 className="text-xl font-semibold">Confirm your sign-in</h1>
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
      <a href="/">Start sign-in again</a>
    </main>
  )
}
