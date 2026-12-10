/**
 * Read the active email-code step and clear confirmed secrets before submitting them.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import type * as React from "react"

import { readScalarForm } from "@inventory/form/ScalarForm.browser"

const secret = S.RedactedFromValue(S.String)
const readAddress = readScalarForm(
  S.Struct({ email: secret.annotateKey({ description: "Address requesting the code" }) })
)
const readCode = readScalarForm(
  S.Struct({ code: secret.annotateKey({ description: "Code confirming the active sign-in step" }) })
)

/**
 * Clear a verification or sign-in code before handing it to the action.
 *
 * @category constructors
 */
export const confirmCode = (submit: (code: Redacted.Redacted<string>) => void) => (form: HTMLFormElement) => {
  const value = readCode(form)
  if (O.isSome(value)) {
    form.reset()
    submit(value.value.code)
  }
}

/**
 * Dispatch a submitted form to its active step. Each confirmation owns its payload.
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
    readonly onSend: (email: Redacted.Redacted<string>) => void
    readonly onCode: (form: HTMLFormElement) => void
  }): React.SubmitEventHandler<HTMLFormElement> =>
  (event) => {
    event.preventDefault()
    const form = event.currentTarget
    if (awaitingCode) return onCode(form)
    const value = readAddress(form)
    if (O.isSome(value)) onSend(value.value.email)
  }
