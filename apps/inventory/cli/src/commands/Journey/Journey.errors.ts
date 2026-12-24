/**
 * The ways a browser journey stops before it has seen what it came to see: no browser is there, a step could not be
 * taken (the browser, a page, the system), or the development server it starts never served its port.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { mapToError } from "@beep/utils/Errors"

import { $I } from "../../../../src/internal/identity.ts"

/**
 * A step of the journey threw or rejected: the browser could not be launched, a page did not do what was asked,
 * the system gave no port.
 *
 * **Details**
 *
 * `thrown` is what it threw, as it threw it; each journey words it on its last line.
 *
 * @see {@link StepThrew.Encoded} for the `_tag` and `thrown` fields
 * @category errors
 */
export class StepThrew extends S.TaggedError<StepThrew, { readonly brand: unique symbol }>($I.id("StepThrew"))(
  "StepThrew",
  {
    thrown: S.Unknown.pipe(S.annotateKey({ description: "What the step threw or rejected with" }))
  },
  {
    description:
      "A step of the journey threw or rejected: the browser could not be launched, a page did not do what was asked, the system gave no port."
  }
) {
  /** Wrap what a step threw without inspecting the cause. */
  static readonly fromCause = (thrown: unknown): StepThrew => StepThrew.make({ thrown })

  /** Preserve the cause of a failed step. */
  static readonly mapError = mapToError(() => StepThrew.fromCause)
}

/**
 * `StepThrew` as it is written.
 *
 * @category models
 */
export declare namespace StepThrew {
  /**
   * The input representation of `StepThrew`.
   *
   * @see {@link StepThrew} for the schema that checks the `_tag` and `thrown` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "StepThrew"
    readonly thrown: unknown
  }
}

/**
 * No browser is at any of the places looked at.
 *
 * **Details**
 *
 * `places` are those places, in order; each journey says what to set.
 *
 * @see {@link BrowserMissing.Encoded} for the `_tag` and `places` fields
 * @category errors
 */
export class BrowserMissing extends S.TaggedError<BrowserMissing, { readonly brand: unique symbol }>(
  $I.id("BrowserMissing")
)(
  "BrowserMissing",
  {
    places: S.Array(S.String.pipe(S.annotateKey({ description: "A path looked at" }))).pipe(
      S.annotateKey({ description: "Where a browser was looked for, in order" })
    )
  },
  { description: "No browser is at any of the places looked at." }
) {
  /** Keep the paths that the unsuccessful browser search inspected. */
  static readonly mapError = mapToError(() => (places: ReadonlyArray<string>) => BrowserMissing.make({ places }))
}

/**
 * `BrowserMissing` as it is written.
 *
 * @category models
 */
export declare namespace BrowserMissing {
  /**
   * The input representation of `BrowserMissing`.
   *
   * @see {@link BrowserMissing} for the schema that checks the `_tag` and `places` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "BrowserMissing"
    readonly places: ReadonlyArray<string>
  }
}

/**
 * The development server ended before it said it serves its port.
 *
 * **Details**
 *
 * `said` is everything it printed, without colour and trimmed.
 *
 * @see {@link ServerStopped.Encoded} for the `_tag`, `code` and `said` fields
 * @category errors
 */
export class ServerStopped extends S.TaggedError<ServerStopped, { readonly brand: unique symbol }>(
  $I.id("ServerStopped")
)(
  "ServerStopped",
  {
    code: S.Int.pipe(S.annotateKey({ description: "The server's exit code" })),
    said: S.String.pipe(S.annotateKey({ description: "What it printed before it stopped" }))
  },
  { description: "The development server ended before it said it serves its port." }
) {}

/**
 * `ServerStopped` as it is written.
 *
 * @category models
 */
export declare namespace ServerStopped {
  /**
   * The input representation of `ServerStopped`.
   *
   * @see {@link ServerStopped} for the schema that checks the `_tag`, `code` and `said` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ServerStopped"
    readonly code: number
    readonly said: string
  }
}

/**
 * The development server did not say it serves its port within the limit.
 *
 * **Details**
 *
 * `said` is everything it printed, without colour and trimmed.
 *
 * @see {@link ServerLate.Encoded} for the `_tag`, `port` and `said` fields
 * @category errors
 */
export class ServerLate extends S.TaggedError<ServerLate, { readonly brand: unique symbol }>($I.id("ServerLate"))(
  "ServerLate",
  {
    port: S.Port.pipe(S.annotateKey({ description: "The port it was started on" })),
    said: S.String.pipe(S.annotateKey({ description: "What it printed while it was waited for" }))
  },
  { description: "The development server did not say it serves its port within the limit." }
) {}

/**
 * `ServerLate` as it is written.
 *
 * @category models
 */
export declare namespace ServerLate {
  /**
   * The input representation of `ServerLate`.
   *
   * @see {@link ServerLate} for the schema that checks the `_tag`, `port` and `said` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ServerLate"
    readonly port: number
    readonly said: string
  }
}

/**
 * The journey stopped.
 *
 * **Details**
 *
 * `message` is its sentence, which the last line prints after the journey's name and `FAIL`.
 *
 * @see {@link JourneyFailed.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class JourneyFailed extends S.TaggedError<JourneyFailed, { readonly brand: unique symbol }>(
  $I.id("JourneyFailed")
)(
  "JourneyFailed",
  {
    message: S.String.pipe(S.annotateKey({ description: "What stopped the journey, in a sentence for the person" }))
  },
  { description: "The journey stopped." }
) {
  /** Report the message that stopped the journey. */
  static readonly mapError = mapToError(
    () => (cause: { readonly message: string }) => JourneyFailed.make({ message: cause.message })
  )
}

/**
 * `JourneyFailed` as it is written.
 *
 * @category models
 */
export declare namespace JourneyFailed {
  /**
   * The input representation of `JourneyFailed`.
   *
   * @see {@link JourneyFailed} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "JourneyFailed"
    readonly message: string
  }
}
