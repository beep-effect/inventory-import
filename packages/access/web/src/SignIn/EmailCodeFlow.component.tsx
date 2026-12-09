/**
 * The two steps shared by verifying an address, resetting a password and changing an address: ask for a code, then enter it.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import type * as React from "react"

import { Button } from "@inventory/ui/components/button"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"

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

/**
 * The code a person entered, with the form it came from (a screen reads its other fields, then clears it).
 *
 * @category models
 */
export type EnteredCode = { readonly code: string; readonly form: HTMLFormElement }

/**
 * The submit of an email-code form: the address until a code was sent, then the code with its form.
 *
 * @category constructors
 */
export const submitEmailCode =
  ({
    awaitingCode,
    onSend,
    onCode
  }: {
    readonly awaitingCode: boolean
    readonly onSend: (email: string) => void
    readonly onCode: (entered: EnteredCode) => void
  }): React.SubmitEventHandler<HTMLFormElement> =>
  (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const value = new FormData(form).get(awaitingCode ? "code" : "email")
    if (typeof value !== "string") return
    if (awaitingCode) onCode({ code: value, form })
    else onSend(value)
  }

type EmailCodeFlowProps = {
  readonly copy: EmailCodeCopy
  readonly awaitingCode: boolean
  readonly done: boolean
  readonly waiting: boolean
  readonly alert: O.Option<string>
  readonly secondField?: React.ReactNode
  readonly plain?: boolean
  readonly onSend: (email: string) => void
  readonly onCode: (entered: EnteredCode) => void
  readonly onAgain: () => void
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
  plain,
  onSend,
  onCode,
  onAgain
}: EmailCodeFlowProps) {
  return (
    <form
      className={plain === true ? "grid gap-3" : "mt-5 grid gap-3 border-t pt-5"}
      onSubmit={submitEmailCode({ awaitingCode, onSend, onCode })}
    >
      {done ? (
        <p role="status" className="text-sm">
          {copy.done}
        </p>
      ) : (
        <p role="status" className="text-sm">
          {copy.status}
        </p>
      )}
      {awaitingCode ? (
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
      ) : (
        <Field key="email">
          <FieldLabel htmlFor={copy.emailId}>{copy.emailLabel}</FieldLabel>
          <Input id={copy.emailId} name="email" type="email" autoComplete="email" required />
        </Field>
      )}
      {O.match(alert, {
        onNone: () => null,
        onSome: (sentence) => (
          <p role="alert" className="text-sm">
            {sentence}
          </p>
        )
      })}
      <Button type="submit" variant="outline" disabled={waiting}>
        {awaitingCode ? copy.submitLabel : copy.sendLabel}
      </Button>
      {awaitingCode ? (
        <Button type="button" variant="ghost" disabled={waiting} onClick={onAgain}>
          {copy.againLabel}
        </Button>
      ) : null}
    </form>
  )
}
