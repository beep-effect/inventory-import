/**
 * The two steps shared by verifying an address, resetting a password and changing an address: ask for a code, then enter it.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"

import type * as React from "react"

import { Button } from "@inventory/ui/components/button"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

import { submitEmailCode } from "./EmailCodeFlow.rules.ts"

/**
 * The words one email-code screen shows.
 *
 * @category models
 */
export type EmailCodeCopy = {
  readonly status: string
  readonly emailLabel: string
  readonly emailId: string
  readonly codeLabel: string
  readonly codeId: string
  readonly sendLabel: string
  readonly submitLabel: string
  readonly againLabel: string
  readonly done: string
}

type EmailCodeFlowProps = {
  readonly copy: EmailCodeCopy
  readonly awaitingCode: boolean
  readonly done: boolean
  readonly waiting: boolean
  readonly alert: O.Option<string>
  readonly secondField?: React.ReactNode
  readonly plain?: boolean
  /** The flow is the only action of its surface, so its send and submit button is the filled one. */
  readonly primary?: boolean
  readonly onSend: (email: Redacted.Redacted<string>) => void
  readonly onCode: (form: HTMLFormElement) => void
  readonly onAgain: () => void
}

/**
 * Ask for an address, then a six-digit code. `secondField` is shown with the code, for a new password.
 */
function EmailCodeStepFields({
  copy,
  awaitingCode,
  secondField
}: Pick<EmailCodeFlowProps, "copy" | "awaitingCode" | "secondField">) {
  if (!awaitingCode) {
    return (
      <Field key="email">
        <FieldLabel htmlFor={copy.emailId}>{copy.emailLabel}</FieldLabel>
        <Input id={copy.emailId} name="email" type="email" autoComplete="email" required />
      </Field>
    )
  }
  return (
    <Field key="code">
      <FieldLabel htmlFor={copy.codeId}>{copy.codeLabel}</FieldLabel>
      <Input
        id={copy.codeId}
        name="code"
        autoComplete="one-time-code"
        inputMode="numeric"
        pattern="[0-9]{6}"
        maxLength={6}
        required
      />
      {secondField}
    </Field>
  )
}

type EmailCodeFlowAlertProps = {
  readonly alert: O.Option<string>
}

/**
 * Display the optional error alert for an email code step.
 *
 * @category constructors
 */
export function EmailCodeFlowAlert({ alert }: EmailCodeFlowAlertProps) {
  return O.match(alert, {
    onNone: () => null,
    onSome: (sentence) => (
      <p role="alert" className="text-sm">
        {sentence}
      </p>
    )
  })
}

function EmailCodeActions({
  copy,
  awaitingCode,
  waiting,
  primary,
  onAgain
}: Pick<EmailCodeFlowProps, "copy" | "awaitingCode" | "waiting" | "onAgain"> & { readonly primary: boolean }) {
  return (
    <>
      <Button type="submit" variant={primary ? "default" : "outline"} disabled={waiting}>
        {awaitingCode ? copy.submitLabel : copy.sendLabel}
      </Button>
      {awaitingCode ? (
        <Button type="button" variant="ghost" disabled={waiting} onClick={onAgain}>
          {copy.againLabel}
        </Button>
      ) : null}
    </>
  )
}

/**
 * Ask for an address, then a six-digit code. `secondField` is shown with the code, for a new password.
 *
 * @category constructors
 */
export function EmailCodeFlow({
  copy,
  awaitingCode,
  done,
  waiting,
  alert,
  secondField,
  plain = false,
  primary = false,
  onSend,
  onCode,
  onAgain
}: EmailCodeFlowProps) {
  return (
    <form
      className={plain ? "grid gap-3" : "mt-5 grid gap-3 border-t pt-5"}
      onSubmit={submitEmailCode({ awaitingCode, onSend, onCode })}
    >
      <p role="status" className="text-sm">
        {done ? copy.done : copy.status}
      </p>
      <EmailCodeStepFields copy={copy} awaitingCode={awaitingCode} secondField={secondField} />
      <EmailCodeFlowAlert alert={alert} />
      <EmailCodeActions copy={copy} awaitingCode={awaitingCode} waiting={waiting} primary={primary} onAgain={onAgain} />
    </form>
  )
}
