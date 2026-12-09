/**
 * The submit of an email-code form: what the person typed, handed on as the address until a code was sent, then as
 * the code.
 *
 * @packageDocumentation
 */

import type * as React from "react"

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
