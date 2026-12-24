/**
 * The ways a command of the app's CLI ends other than well: it could not do its work and says why in a sentence, a
 * tool it ran ended with a code of its own, a tool it needs could not be started, or a check found what it looks for
 * and has already said so.
 *
 * @packageDocumentation
 */

import * as Formatter from "effect/Formatter"
import type * as PlatformError from "effect/PlatformError"
import * as Runtime from "effect/Runtime"
import * as S from "effect/Schema"

import { diagnosticPath } from "@beep/cli-help/DiagnosticPath"
import { mapToError } from "@beep/utils/Errors"

import { $I } from "../../src/internal/identity.ts"

/**
 * The command could not do its work.
 *
 * **Details**
 *
 * `message` is the whole sentence for the person; the CLI prints it on standard error and exits with 1.
 *
 * @see {@link CommandFailed.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class CommandFailed extends S.TaggedError<CommandFailed, { readonly brand: unique symbol }>(
  $I.id("CommandFailed")
)(
  "CommandFailed",
  {
    message: S.String.pipe(S.annotateKey({ description: "The sentence for the person, naming what failed" }))
  },
  { description: "The command could not do its work." }
) {
  /** Preserve the schema constructor's options when formatting the diagnostic fields. */
  static override make(
    ...[fields, options]: [
      fields: Pick<CommandFailed.Encoded, "message"> & { readonly file?: string },
      options?: S.MakeOptions
    ]
  ): CommandFailed {
    return super.make({ message: diagnosticPath({ text: fields.message, file: fields.file }) }, options)
  }

  /** Translate a platform failure to remove a path. */
  static readonly mapRemoveError = mapToError(
    (path: string) => (cause: PlatformError.PlatformError) =>
      CommandFailed.make({ file: path, message: `${path} could not be removed: ${cause.message}` })
  )

  /** Translate a platform failure to read a file or directory. */
  static readonly mapReadError = mapToError(
    (path: string) => (cause: PlatformError.PlatformError | PlatformError.BadArgument) =>
      CommandFailed.make({ file: path, message: `${path} could not be read: ${cause.message}` })
  )

  /** Translate a platform failure to create a directory. */
  static readonly mapMakeDirectoryError = mapToError(
    (path: string) => (cause: PlatformError.PlatformError) =>
      CommandFailed.make({ file: path, message: `${path} could not be made: ${cause.message}` })
  )

  /** Translate a failure while encoding or writing a file. */
  static readonly mapWriteError = mapToError(
    (path: string) => (cause: PlatformError.PlatformError | S.SchemaError) =>
      CommandFailed.make({ file: path, message: `${path} could not be written: ${cause.message}` })
  )

  /** Report a failed operation with its original cause formatted for the CLI. */
  static readonly fromOperationError =
    (operation: string) =>
    (cause: unknown): CommandFailed =>
      CommandFailed.make({ message: `${operation}: ${Formatter.format(cause)}` })

  /** Translate a failed operation into a CLI diagnostic. */
  static readonly mapOperationError = mapToError(CommandFailed.fromOperationError)

  static readonly is = S.is(CommandFailed)
}

/**
 * `CommandFailed` as it is written.
 *
 * @category models
 */
export declare namespace CommandFailed {
  /**
   * The input representation of `CommandFailed`.
   *
   * @see {@link CommandFailed} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CommandFailed"
    readonly message: string
  }
}

/**
 * A tool the command ran ended with a code other than 0.
 *
 * **Details**
 *
 * What it said is already printed; the CLI exits with the same code, as the script did.
 *
 * @see {@link ToolExited.Encoded} for the `_tag`, `tool` and `code` fields
 * @category errors
 */
export class ToolExited extends S.TaggedError<ToolExited, { readonly brand: unique symbol }>($I.id("ToolExited"))(
  "ToolExited",
  {
    tool: S.String.pipe(S.annotateKey({ description: "The tool that ended, as it was started" })),
    code: S.Int.pipe(S.annotateKey({ description: "Its exit code, which becomes the CLI's own" }))
  },
  { description: "A tool the command ran ended with a code other than 0." }
) {
  override readonly [Runtime.errorExitCode] = this.code
}

/**
 * `ToolExited` as it is written.
 *
 * @category models
 */
export declare namespace ToolExited {
  /**
   * The input representation of `ToolExited`.
   *
   * @see {@link ToolExited} for the schema that checks the `_tag`, `tool` and `code` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ToolExited"
    readonly tool: string
    readonly code: number
  }
}

/**
 * A tool the command needs could not be started.
 *
 * **Details**
 *
 * The tool is missing or is not on the `PATH`.
 * The command that runs it says what to do instead. The CLI prints `reason` when the command gives no advice.
 *
 * @see {@link ToolUnstarted.Encoded} for the `_tag`, `tool` and `reason` fields
 * @category errors
 */
export class ToolUnstarted extends S.TaggedError<ToolUnstarted, { readonly brand: unique symbol }>(
  $I.id("ToolUnstarted")
)(
  "ToolUnstarted",
  {
    tool: S.String.pipe(S.annotateKey({ description: "The tool that could not be started" })),
    reason: S.String.pipe(S.annotateKey({ description: "Why, as the system said it" }))
  },
  { description: "A tool the command needs could not be started." }
) {
  /** Translate a tool's platform failure using the reason the system reported. */
  static readonly mapError = mapToError(
    (tool: string) => (cause: PlatformError.PlatformError | ToolUnstarted) =>
      ToolUnstarted.make({ tool, reason: cause.message })
  )
}

/**
 * `ToolUnstarted` as it is written.
 *
 * @category models
 */
export declare namespace ToolUnstarted {
  /**
   * The input representation of `ToolUnstarted`.
   *
   * @see {@link ToolUnstarted} for the schema that checks the `_tag`, `tool` and `reason` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ToolUnstarted"
    readonly tool: string
    readonly reason: string
  }
}

/**
 * A check found what it looks for.
 *
 * **Details**
 *
 * Its sentences are already printed; this only makes the CLI exit with 1.
 *
 * @see {@link CheckFailed.Encoded} for the `_tag` field
 * @category errors
 */
export class CheckFailed extends S.TaggedError<CheckFailed, { readonly brand: unique symbol }>($I.id("CheckFailed"))(
  "CheckFailed",
  {},
  { description: "A check found what it looks for." }
) {}

/**
 * `CheckFailed` as it is written.
 *
 * @category models
 */
export declare namespace CheckFailed {
  /**
   * The input representation of `CheckFailed`.
   *
   * @see {@link CheckFailed} for the schema that checks the `_tag` field
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CheckFailed"
  }
}
