/**
 * The typed failure of the native FFmpeg driver: every failure names the driver operation that raised it and keeps
 * whatever process context (command, exit status, captured streams) the operation reached.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { alwaysEquivalent } from "@beep/schema/SchemaUtils/toEquivalence"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { hasInspectableObjectShape } from "@beep/utils/Predicate"

import { $I } from "./internal/identity.ts"

/**
 * Non-negative integer exit status of an ffmpeg or ffprobe run.
 *
 * **Example** (Check an exit status)
 *
 * ```ts
 * import { ProcessExitCode } from "@beep/ffmpeg/FFmpegError"
 *
 * ProcessExitCode.is(0) // => true
 * ProcessExitCode.is(-2) // => false
 * ```
 *
 * @see {@link ProcessExitCode.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ProcessExitCode = S.Int.check(
  S.isGreaterThanOrEqualTo(0, {
    title: "Process Exit Code Minimum",
    description: "An ffmpeg or ffprobe run exits with a non-negative integer status."
  })
).pipe(
  $I.annotate("ProcessExitCode", { description: "Non-negative integer exit status of an ffmpeg or ffprobe run." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

export type ProcessExitCode = typeof ProcessExitCode.Type

export declare namespace ProcessExitCode {
  /**
   * {@link ProcessExitCode} as it is encoded: the same integer.
   *
   * @see {@link ProcessExitCode} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = number
}

/** An originating failure, kept for diagnosis; it never takes part in deciding whether two failures are equal. */
const DriverDefect = S.Defect({ includeStack: true }).pipe(S.overrideToEquivalence(alwaysEquivalent))

/** The context every failure shape of the driver carries, each part present only when the operation got that far. */
const reachedContext = {
  command: S.OptionFromOptionalKey(S.String).pipe(
    S.annotateKey({ description: "Native executable path or command name involved in the failure, when available." }),
    S.withConstructorDefault(Effect.succeedNone)
  ),
  exitCode: S.OptionFromOptionalKey(ProcessExitCode).pipe(
    S.annotateKey({ description: "Native process exit status, when the process returned one." }),
    S.withConstructorDefault(Effect.succeedNone)
  ),
  stderr: S.OptionFromOptionalKey(S.String).pipe(
    S.annotateKey({ description: "Captured standard error text, when available." }),
    S.withConstructorDefault(Effect.succeedNone)
  ),
  stdout: S.OptionFromOptionalKey(S.String).pipe(
    S.annotateKey({ description: "Captured standard output text, when available." }),
    S.withConstructorDefault(Effect.succeedNone)
  )
}

/** The originating failure a driver failure may carry. */
const originatingDefect = S.OptionFromOptionalKey(DriverDefect).pipe(
  S.annotateKey({ description: "Inspectable originating defect, when available." }),
  S.withConstructorDefault(Effect.succeedNone)
)

/**
 * Additional process context captured for an FFmpeg failure.
 *
 * **Example** (Context of a failed ffprobe run)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { FFmpegErrorContext } from "@beep/ffmpeg/FFmpegError"
 *
 * const context = FFmpegErrorContext.make({ command: O.some("ffprobe"), exitCode: O.some(1) })
 * O.isNone(context.stdout) // => true
 * ```
 *
 * @see {@link FFmpegErrorContext.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FFmpegErrorContext extends S.Opaque<FFmpegErrorContext, { readonly brand: unique symbol }>()(
  S.Struct(reachedContext).pipe(
    $I.annotate("FFmpegErrorContext", { description: "Additional process context captured for an FFmpeg failure." })
  )
) {}

export declare namespace FFmpegErrorContext {
  /**
   * {@link FFmpegErrorContext} as it is encoded: each part omitted when the operation never reached it.
   *
   * @see {@link FFmpegErrorContext} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly command?: string
    readonly exitCode?: number
    readonly stderr?: string
    readonly stdout?: string
  }
}

/**
 * Options used when normalizing unknown FFmpeg boundary failures.
 *
 * **Example** (Options carrying an exit status)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { FFmpegErrorFromUnknownOptions } from "@beep/ffmpeg/FFmpegError"
 *
 * O.isSome(FFmpegErrorFromUnknownOptions.make({ exitCode: O.some(1) }).exitCode) // => true
 * ```
 *
 * @see {@link FFmpegErrorFromUnknownOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FFmpegErrorFromUnknownOptions extends S.Opaque<
  FFmpegErrorFromUnknownOptions,
  { readonly brand: unique symbol }
>()(
  S.Struct({ ...reachedContext, cause: originatingDefect }).pipe(
    $I.annotate("FFmpegErrorFromUnknownOptions", {
      description: "Options used when normalizing unknown FFmpeg boundary failures."
    })
  )
) {
  /**
   * Decode options from an unknown value.
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)

  /**
   * Encode options into their encoded shape.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace FFmpegErrorFromUnknownOptions {
  /**
   * {@link FFmpegErrorFromUnknownOptions} as it is encoded.
   *
   * @see {@link FFmpegErrorFromUnknownOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly cause?: S.Json
    readonly command?: string
    readonly exitCode?: number
    readonly stderr?: string
    readonly stdout?: string
  }
}

/** The loose context a caller hands to {@link FFmpegError.fromUnknown}, each part when it has one. */
interface LooseFailureContext {
  readonly cause?: unknown
  readonly command?: string
  readonly exitCode?: ProcessExitCode
  readonly stderr?: string
  readonly stdout?: string
}

/** The loose context settled into the options' schema, an uninspectable cause dropped. */
const settledContext = (loose: LooseFailureContext): FFmpegErrorFromUnknownOptions =>
  FFmpegErrorFromUnknownOptions.make({
    cause: O.liftPredicate(loose.cause, hasInspectableObjectShape),
    command: O.fromUndefinedOr(loose.command),
    exitCode: O.fromUndefinedOr(loose.exitCode),
    stderr: O.fromUndefinedOr(loose.stderr),
    stdout: O.fromUndefinedOr(loose.stdout)
  })

/**
 * Technical FFmpeg driver failure scoped to a driver operation.
 *
 * **Details**
 *
 * `operation` names the driver operation that failed (`probeVideo`, `extractFrames`, `extractFramesAt`,
 * `extractFrameAt`, `extractClip`, `renderGif`, `renderContactSheet`, `writeContainerMetadata`,
 * `probeRegionLuminance`). The command, exit code and captured streams are each present when the process got that
 * far; an opaque `cause` never decides equality.
 *
 * **Example** (A failed extraction)
 *
 * ```ts
 * import { FFmpegError } from "@beep/ffmpeg/FFmpegError"
 *
 * FFmpegError.make({ message: "ffmpeg failed", operation: "extractFrames" }).operation // => "extractFrames"
 * ```
 *
 * @see {@link FFmpegError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class FFmpegError extends S.TaggedError<FFmpegError, { readonly brand: unique symbol }>($I.id("FFmpegError"))(
  "FFmpegError",
  {
    ...reachedContext,
    cause: originatingDefect,
    message: S.String.pipe(S.annotateKey({ description: "Human-readable FFmpeg driver failure summary." })),
    operation: S.String.pipe(S.annotateKey({ description: "Driver operation that emitted the failure." }))
  },
  { description: "Technical FFmpeg driver failure scoped to a driver operation." }
) {
  /**
   * Tell whether a value is an `FFmpegError`.
   *
   * **Example** (Recognise a driver failure)
   *
   * ```ts
   * import { FFmpegError } from "@beep/ffmpeg/FFmpegError"
   *
   * FFmpegError.is(FFmpegError.make({ message: "ffprobe failed", operation: "probeVideo" })) // => true
   * FFmpegError.is("ffprobe failed") // => false
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(this)

  /**
   * Whether two driver failures carry the same declared fields, their causes aside.
   *
   * **Example** (Causes never decide equality)
   *
   * ```ts
   * import { FFmpegError } from "@beep/ffmpeg/FFmpegError"
   *
   * const first = FFmpegError.fromUnknown("probeVideo", "ffprobe failed", { cause: { reason: "first" } })
   * const second = FFmpegError.fromUnknown("probeVideo", "ffprobe failed", { cause: { reason: "second" } })
   * FFmpegError.equivalence(first, second) // => true
   * ```
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(this)

  /**
   * Normalize an unknown process or platform failure into an {@link FFmpegError}.
   *
   * **Details**
   *
   * A cause that already is an `FFmpegError` is given back as it is. Any other cause is kept when it can be inspected
   * safely, beside the command, exit code and captured streams the caller has.
   *
   * @category constructors
   */
  static readonly fromUnknown: {
    /**
     * Data-first: the operation, the message, then the context.
     *
     * **Example** (Normalize a spawn failure)
     *
     * ```ts
     * import { FFmpegError } from "@beep/ffmpeg/FFmpegError"
     *
     * FFmpegError.fromUnknown("probeVideo", "ffprobe failed", { command: "ffprobe" }).operation // => "probeVideo"
     * ```
     */
    (operation: string, message: string, context: LooseFailureContext): FFmpegError
    /**
     * Data-last: the message and the context first, the operation after.
     *
     * **Example** (Normalize a failure in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import { FFmpegError } from "@beep/ffmpeg/FFmpegError"
     *
     * pipe("renderGif", FFmpegError.fromUnknown("ffmpeg failed", { exitCode: 1 })).message // => "ffmpeg failed"
     * ```
     */
    (message: string, context: LooseFailureContext): (operation: string) => FFmpegError
  } = dual(3, (operation: string, message: string, context: LooseFailureContext): FFmpegError => {
    if (FFmpegError.is(context.cause)) return context.cause
    const settled = settledContext(context)
    return FFmpegError.make({
      cause: settled.cause,
      command: settled.command,
      exitCode: settled.exitCode,
      message,
      operation,
      stderr: settled.stderr,
      stdout: settled.stdout
    })
  })
}

export declare namespace FFmpegError {
  /**
   * {@link FFmpegError} as it is encoded.
   *
   * @see {@link FFmpegError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "FFmpegError"
    readonly cause?: S.Json
    readonly command?: string
    readonly exitCode?: number
    readonly message: string
    readonly operation: string
    readonly stderr?: string
    readonly stdout?: string
  }
}
