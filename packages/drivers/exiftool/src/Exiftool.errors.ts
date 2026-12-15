/**
 * The typed errors of the native ExifTool driver: every failure names the driver operation it came from and keeps the
 * captured process context it had.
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

/** An originating failure kept as a defect; it never decides whether two errors are equal. */
const ExiftoolDefect = S.Defect({ includeStack: true }).pipe(S.overrideToEquivalence(alwaysEquivalent))

/**
 * Non-negative integer process exit status.
 *
 * **Example** (Check an exit code)
 *
 * ```ts
 * import { ProcessExitCode } from "@beep/exiftool/ExiftoolError"
 *
 * ProcessExitCode.is(1) // => true
 * ProcessExitCode.is(-1) // => false
 * ```
 *
 * @category models
 */
export const ProcessExitCode = S.Int.check(
  S.isGreaterThanOrEqualTo(0, {
    title: "Process Exit Code Minimum",
    description: "Native process exit statuses are non-negative integers.",
    message: "Expected a non-negative process exit code"
  })
).pipe(
  $I.annotate("ProcessExitCode", { description: "Non-negative integer process exit status." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

export type ProcessExitCode = typeof ProcessExitCode.Type

export declare namespace ProcessExitCode {
  /**
   * {@link ProcessExitCode} as it is encoded.
   *
   * @category models
   */
  export type Encoded = number
}

/** The loose context a caller hands to {@link ExiftoolError.fromUnknown}, each part when it has one. */
interface ExiftoolErrorContextInput {
  readonly cause?: unknown
  readonly command?: string
  readonly exitCode?: ProcessExitCode
  readonly stderr?: string
  readonly stdout?: string
}

/**
 * Additional process context captured for an ExifTool failure.
 *
 * **Example** (Build error context)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { ExiftoolErrorContext } from "@beep/exiftool/ExiftoolError"
 *
 * O.isNone(ExiftoolErrorContext.make({ command: O.some("exiftool") }).stderr) // => true
 * ```
 *
 * @category models
 */
export class ExiftoolErrorContext extends S.Opaque<ExiftoolErrorContext, { readonly brand: unique symbol }>()(
  S.Struct({
    command: S.String.pipe(
      S.annotateKey({ description: "Native executable path or command name involved in the failure, when available." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    exitCode: ProcessExitCode.pipe(
      S.annotateKey({ description: "Native process exit status, when the process returned one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    stderr: S.String.pipe(
      S.annotateKey({ description: "Captured standard error text, when available." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    stdout: S.String.pipe(
      S.annotateKey({ description: "Captured standard output text, when available." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("ExiftoolErrorContext", { description: "Additional process context captured for an ExifTool failure." })
  )
) {}

export declare namespace ExiftoolErrorContext {
  /**
   * {@link ExiftoolErrorContext} as it is encoded.
   *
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
 * Options used when normalizing unknown ExifTool boundary failures.
 *
 * **Example** (Build from-unknown options)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { ExiftoolErrorFromUnknownOptions } from "@beep/exiftool/ExiftoolError"
 *
 * O.isSome(ExiftoolErrorFromUnknownOptions.make({ exitCode: O.some(1) }).exitCode) // => true
 * ```
 *
 * @category models
 */
export class ExiftoolErrorFromUnknownOptions extends S.Opaque<
  ExiftoolErrorFromUnknownOptions,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    cause: ExiftoolDefect.pipe(
      S.annotateKey({ description: "Inspectable originating defect, when available." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    command: S.String.pipe(
      S.annotateKey({ description: "Native executable path or command name involved in the failure, when available." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    exitCode: ProcessExitCode.pipe(
      S.annotateKey({ description: "Native process exit status, when the process returned one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    stderr: S.String.pipe(
      S.annotateKey({ description: "Captured standard error text, when available." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    stdout: S.String.pipe(
      S.annotateKey({ description: "Captured standard output text, when available." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("ExiftoolErrorFromUnknownOptions", {
      description: "Options used when normalizing unknown ExifTool boundary failures."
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

export declare namespace ExiftoolErrorFromUnknownOptions {
  /**
   * {@link ExiftoolErrorFromUnknownOptions} as it is encoded.
   *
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

/** The cause when it can be inspected safely, else none. */
const causeFromUnknown = (cause: unknown): O.Option<unknown> => O.liftPredicate(cause, hasInspectableObjectShape)

/** The loose context settled into the options' schema. */
const optionsFromInput = (options: ExiftoolErrorContextInput): ExiftoolErrorFromUnknownOptions =>
  ExiftoolErrorFromUnknownOptions.make({
    cause: causeFromUnknown(options.cause),
    command: O.fromUndefinedOr(options.command),
    exitCode: O.fromUndefinedOr(options.exitCode),
    stderr: O.fromUndefinedOr(options.stderr),
    stdout: O.fromUndefinedOr(options.stdout)
  })

/**
 * Technical ExifTool driver failure scoped to a driver operation.
 *
 * **Details**
 *
 * `operation` names the driver operation (`readTags`, `writeTags`, `writeXmpPacket`, `version`). The command, exit
 * code and captured streams are each present when the process got that far; an opaque `cause` never decides
 * equality.
 *
 * **Example** (Create an ExiftoolError)
 *
 * ```ts
 * import { ExiftoolError } from "@beep/exiftool/ExiftoolError"
 *
 * ExiftoolError.make({ message: "exiftool failed", operation: "readTags" }).operation // => "readTags"
 * ```
 *
 * @category errors
 */
export class ExiftoolError extends S.TaggedError<ExiftoolError, { readonly brand: unique symbol }>(
  $I.id("ExiftoolError")
)(
  "ExiftoolError",
  {
    command: S.String.pipe(
      S.annotateKey({ description: "Native executable path or command name involved in the failure, when available." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    cause: ExiftoolDefect.pipe(
      S.annotateKey({ description: "Inspectable originating defect, when available." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    exitCode: ProcessExitCode.pipe(
      S.annotateKey({ description: "Native process exit status, when the process returned one." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    message: S.String.pipe(S.annotateKey({ description: "Human-readable ExifTool driver failure summary." })),
    operation: S.String.pipe(S.annotateKey({ description: "Driver operation that emitted the failure." })),
    stderr: S.String.pipe(
      S.annotateKey({ description: "Captured standard error text, when available." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    stdout: S.String.pipe(
      S.annotateKey({ description: "Captured standard output text, when available." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  },
  { description: "Technical ExifTool driver failure scoped to a driver operation." }
) {
  /**
   * Tell whether a value is an `ExiftoolError`.
   *
   * **Example** (Recognise a driver failure)
   *
   * ```ts
   * import { ExiftoolError } from "@beep/exiftool/ExiftoolError"
   *
   * ExiftoolError.is(ExiftoolError.make({ message: "exiftool failed", operation: "version" })) // => true
   * ExiftoolError.is("exiftool failed") // => false
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(this)

  /**
   * Whether two driver errors carry the same declared fields, their causes aside.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(this)

  /**
   * Normalize an unknown process or platform failure into an {@link ExiftoolError}.
   *
   * **Details**
   *
   * A cause that already is an `ExiftoolError` is given back as it is. Any other cause is kept when it can be
   * inspected safely, beside the command, exit code and captured streams the caller has.
   *
   * @category constructors
   */
  static readonly fromUnknown: {
    /**
     * Data-first: the operation, the message, then the context.
     *
     * **Example** (Normalize a failure)
     *
     * ```ts
     * import { ExiftoolError } from "@beep/exiftool/ExiftoolError"
     *
     * ExiftoolError.fromUnknown("readTags", "exiftool failed", { command: "exiftool" }).operation // => "readTags"
     * ```
     */
    (operation: string, message: string, options: ExiftoolErrorContextInput): ExiftoolError
    /**
     * Data-last: the message and the context first, the operation after.
     *
     * **Example** (Normalize a failure in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import { ExiftoolError } from "@beep/exiftool/ExiftoolError"
     *
     * pipe("writeTags", ExiftoolError.fromUnknown("exiftool failed", { exitCode: 1 })).message // => "exiftool failed"
     * ```
     */
    (message: string, options: ExiftoolErrorContextInput): (operation: string) => ExiftoolError
  } = dual(3, (operation: string, message: string, options: ExiftoolErrorContextInput): ExiftoolError => {
    if (ExiftoolError.is(options.cause)) return options.cause
    const context = optionsFromInput(options)
    return ExiftoolError.make({
      cause: context.cause,
      command: context.command,
      exitCode: context.exitCode,
      message,
      operation,
      stderr: context.stderr,
      stdout: context.stdout
    })
  })
}

export declare namespace ExiftoolError {
  /**
   * {@link ExiftoolError} as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ExiftoolError"
    readonly command?: string
    readonly cause?: S.Json
    readonly exitCode?: number
    readonly message: string
    readonly operation: string
    readonly stderr?: string
    readonly stdout?: string
  }
}
