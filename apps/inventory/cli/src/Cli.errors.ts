/**
 * The ways a command of the app's CLI ends other than well: it could not do its work and says why in a sentence, a
 * tool it ran ended with a code of its own, a tool it needs could not be started, or a check found what it looks for
 * and has already said so.
 *
 * @packageDocumentation
 */

import * as Runtime from "effect/Runtime"
import * as S from "effect/Schema"

import { diagnosticPath } from "@beep/cli-help/DiagnosticPath"

import { $I } from "../../src/internal/identity.ts"

/**
 * The command could not do its work. `message` is the whole sentence for the person; the CLI prints it on standard
 * error and exits with 1.
 *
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

  static readonly is = S.is(CommandFailed)
}

/**
 * `CommandFailed` as it is written.
 *
 * @category models
 */
export declare namespace CommandFailed {
  export interface Encoded {
    readonly _tag: "CommandFailed"
    readonly message: string
  }
}

/**
 * A tool the command ran ended with a code other than 0. What it said is already printed; the CLI exits with the
 * same code, as the script did.
 *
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
  export interface Encoded {
    readonly _tag: "ToolExited"
    readonly tool: string
    readonly code: number
  }
}

/**
 * A tool the command needs could not be started: it is not installed, or not on the `PATH`. The command that runs it
 * says what to do instead; the CLI prints `reason` when none did.
 *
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
) {}

/**
 * `ToolUnstarted` as it is written.
 *
 * @category models
 */
export declare namespace ToolUnstarted {
  export interface Encoded {
    readonly _tag: "ToolUnstarted"
    readonly tool: string
    readonly reason: string
  }
}

/**
 * A check found what it looks for. Its sentences are already printed; this only makes the CLI exit with 1.
 *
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
  export interface Encoded {
    readonly _tag: "CheckFailed"
  }
}
