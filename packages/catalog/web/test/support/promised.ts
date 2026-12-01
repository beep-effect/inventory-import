/**
 * The promises the form and fixture tests wait on, as Effects whose failure says what failed.
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type { AnyFormApi } from "@tanstack/react-form"

/** A form's submit refused with an error of its own rather than settling. */
export class SubmitFailed extends S.TaggedError<SubmitFailed, { readonly brand: unique symbol }>()("SubmitFailed", {
  cause: S.Defect({ includeStack: true })
}) {}

export declare namespace SubmitFailed {
  export interface Encoded {
    readonly _tag: "SubmitFailed"
    readonly cause: S.Json
  }
}

/** The browser's digest of a file's bytes failed. */
export class DigestFailed extends S.TaggedError<DigestFailed, { readonly brand: unique symbol }>()("DigestFailed", {
  cause: S.Defect({ includeStack: true })
}) {}

export declare namespace DigestFailed {
  export interface Encoded {
    readonly _tag: "DigestFailed"
    readonly cause: S.Json
  }
}

/** Press a form's Save, as its submit button does, and wait for it to settle. */
export const submitted = (form: Pick<AnyFormApi, "handleSubmit">): Effect.Effect<void, SubmitFailed> =>
  Effect.tryPromise({ try: () => form.handleSubmit(), catch: (cause) => SubmitFailed.make({ cause }) })

/** The SHA-256 digest of some bytes, as the browser works it out. */
export const sha256 = (bytes: Uint8Array<ArrayBuffer>): Effect.Effect<ArrayBuffer, DigestFailed> =>
  Effect.tryPromise({
    try: () => crypto.subtle.digest("SHA-256", bytes),
    catch: (cause) => DigestFailed.make({ cause })
  })
