/**
 * An enrollment proof form that clears the entered secret on submission.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import * as React from "react"

import { readScalarForm } from "@inventory/form/ScalarForm.browser"
import { Button } from "@inventory/ui/components/button"
import { Field, FieldLabel } from "@inventory/ui/components/field"
import { Input } from "@inventory/ui/components/input"
import { OTPInput, OTPInputGroup, OTPInputSlot } from "@inventory/ui/components/otp-input"

const readProof = readScalarForm(
  S.Struct({
    proof: S.RedactedFromValue(S.NonEmptyString).annotateKey({ description: "The confirmation proof for this request" })
  })
)
const slots = A.range(0, 5)

type AuthenticatorProofProps = {
  readonly children?: React.ReactNode
  readonly password?: boolean
  readonly waiting?: boolean
  readonly problem?: string
  readonly label: string
  readonly submit: string
  readonly onSubmit: (proof: Redacted.Redacted<string>) => void
  readonly onCancel?: () => void
  readonly cancel?: string
}

/**
 * Read a password or a six-digit code just before sending it to the flow.
 *
 * @category constructors
 */
export function AuthenticatorProof(props: AuthenticatorProofProps) {
  const field = React.useId()
  return (
    <form
      className="grid gap-3"
      aria-busy={props.waiting}
      onSubmit={(event) => {
        event.preventDefault()
        if (props.waiting === true) return
        const form = event.currentTarget
        O.map(readProof(form), ({ proof }) => {
          form.reset()
          props.onSubmit(proof)
        })
      }}
    >
      {props.children}
      <Field>
        <FieldLabel htmlFor={field}>{props.label}</FieldLabel>
        {props.password === true ? (
          <Input
            id={field}
            name="proof"
            type="password"
            autoComplete="current-password"
            className="h-11"
            readOnly={props.waiting === true}
            required
          />
        ) : (
          <OTPInput
            id={field}
            name="proof"
            autoComplete="one-time-code"
            inputMode="numeric"
            maxLength={6}
            pattern="digits"
            readOnly={props.waiting === true}
            required
          >
            <OTPInputGroup>
              {A.map(slots, (index) => (
                <OTPInputSlot key={index} index={index} className="h-11" />
              ))}
            </OTPInputGroup>
          </OTPInput>
        )}
      </Field>
      {props.problem === undefined ? null : (
        <p role="alert" className="text-sm text-destructive">
          {props.problem}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {props.onCancel === undefined ? null : (
          <Button size="touch" variant="outline" disabled={props.waiting} onClick={props.onCancel}>
            {props.cancel}
          </Button>
        )}
        <Button type="submit" size="touch" disabled={props.waiting}>
          {props.submit}
        </Button>
      </div>
    </form>
  )
}
