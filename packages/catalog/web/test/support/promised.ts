/**
 * The promises the form and fixture tests wait on, as Effects whose failure says what failed.
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type { AnyFormApi } from "@tanstack/react-form"

import { $I } from "../../src/internal/identity.ts"

/**
 * The form's submit returned an error
 *
 * @see {@link SubmitFailed.Encoded} for the `SubmitFailed` record
 * @category models
 */
export class SubmitFailed extends S.TaggedError<SubmitFailed, { readonly brand: unique symbol }>($I.id("SubmitFailed"))(
  "SubmitFailed",
  {
    cause: S.Defect({ includeStack: true })
  },
  { description: "The form's submit returned an error" }
) {
  /** Preserve the cause of the rejected operation. */
  static readonly fromCause = (cause: unknown) => SubmitFailed.make({ cause })
}

export declare namespace SubmitFailed {
  /**
   * The input representation of `SubmitFailed`.
   *
   * @see {@link SubmitFailed} for the schema that checks the `SubmitFailed` record
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SubmitFailed"
    readonly cause: S.Json
  }
}

/**
 * The browser could not compute the file's digest
 *
 * @see {@link DigestFailed.Encoded} for the `DigestFailed` record
 * @category models
 */
export class DigestFailed extends S.TaggedError<DigestFailed, { readonly brand: unique symbol }>($I.id("DigestFailed"))(
  "DigestFailed",
  {
    cause: S.Defect({ includeStack: true })
  },
  { description: "The browser could not compute the file's digest" }
) {
  /** Preserve the cause of the rejected operation. */
  static readonly fromCause = (cause: unknown) => DigestFailed.make({ cause })
}

export declare namespace DigestFailed {
  /**
   * The input representation of `DigestFailed`.
   *
   * @see {@link DigestFailed} for the schema that checks the `DigestFailed` record
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DigestFailed"
    readonly cause: S.Json
  }
}

/** Press a form's Save, as its submit button does, and wait for it to settle. */
export const submitted = (form: Pick<AnyFormApi, "handleSubmit">): Effect.Effect<void, SubmitFailed> =>
  Effect.tryPromise({ try: () => form.handleSubmit(), catch: SubmitFailed.fromCause })

/** The SHA-256 digest of some bytes, as the browser works it out. */
export const sha256 = (bytes: Uint8Array<ArrayBuffer>): Effect.Effect<ArrayBuffer, DigestFailed> =>
  Effect.tryPromise({
    try: () => crypto.subtle.digest("SHA-256", bytes),
    catch: DigestFailed.fromCause
  })

/**
 * A module the test imports on demand could not be loaded
 *
 * @see {@link ModuleNotLoaded.Encoded} for the `ModuleNotLoaded` record
 * @category models
 */
export class ModuleNotLoaded extends S.TaggedError<ModuleNotLoaded, { readonly brand: unique symbol }>(
  $I.id("ModuleNotLoaded")
)(
  "ModuleNotLoaded",
  {
    module: S.String,
    cause: S.Defect({ includeStack: true })
  },
  { description: "A module the test imports on demand could not be loaded" }
) {}

export declare namespace ModuleNotLoaded {
  /**
   * The input representation of `ModuleNotLoaded`.
   *
   * @see {@link ModuleNotLoaded} for the schema that checks the `ModuleNotLoaded` record
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ModuleNotLoaded"
    readonly module: string
    readonly cause: S.Json
  }
}

/**
 * The failure of a module a test imports on demand, naming the module: the `catch` of the `Effect.tryPromise` that
 * imports it. The import stays a literal at the call site, so the test runner still sees which module it is.
 */
export const notLoaded =
  (module: string) =>
  (cause: unknown): ModuleNotLoaded =>
    ModuleNotLoaded.make({ module, cause })
