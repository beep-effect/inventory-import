/**
 * The ways a command ends other than well: a rule found problems and said so, an edit hook refused a call, or the
 * command could not do its work at all.
 *
 * @packageDocumentation
 */

import type * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import type * as PlatformError from "effect/PlatformError"
import * as Runtime from "effect/Runtime"
import * as S from "effect/Schema"

import { diagnosticPath } from "@beep/cli-help/DiagnosticPath"

import { $I } from "./internal/identity.ts"

/**
 * A rule found problems and printed them: exit with 1
 *
 * **Details**
 *
 * A rule found problems. Its sentences are already printed; this only makes the process exit with 1, and is never
 * reported again.
 *
 * @see {@link CheckFailed.Encoded} for the `_tag` field
 * @category errors
 */
export class CheckFailed extends S.TaggedError<CheckFailed, { readonly brand: unique symbol }>($I.id("CheckFailed"))(
  "CheckFailed",
  {},
  { description: "A rule found problems and printed them: exit with 1" }
) {
  static readonly is = S.is(CheckFailed)
}

export declare namespace CheckFailed {
  /**
   * The encoded value of `CheckFailed`, written out.
   *
   * @see {@link CheckFailed} for the schema that checks the `_tag` field
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CheckFailed"
  }
}

/**
 * A value the CLI made did not encode: a broken invariant, a defect
 *
 * **Details**
 *
 * The CLI controls both the value and its encoder, so a failure here signals a programming error.
 * The CLI uses its own tag where the kernel's `Invariant` is unavailable. The message names the value
 * that failed to encode without disclosing its contents.
 *
 * @see {@link Unencodable.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class Unencodable extends S.TaggedError<Unencodable, { readonly brand: unique symbol }>($I.id("Unencodable"))(
  "Unencodable",
  {
    message: S.String.pipe(S.annotateKey({ description: "Which of the CLI's own values did not encode" }))
  },
  { description: "A value the CLI made did not encode: a broken invariant, a defect" }
) {}

export declare namespace Unencodable {
  /**
   * The encoded value of `Unencodable`, written out.
   *
   * @see {@link Unencodable} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Unencodable"
    readonly message: string
  }
}

/**
 * A text the CLI's own total codec did not read: a broken invariant, a defect
 *
 * **Details**
 *
 * A text did not read through one of the CLI's own total codecs (a tool's NUL-ended entries, its lines, one trimmed
 * line): those codecs accept every string, so this is a broken invariant, a defect. `message` names the codec, never
 * the text.
 *
 * @see {@link Undecodable.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class Undecodable extends S.TaggedError<Undecodable, { readonly brand: unique symbol }>($I.id("Undecodable"))(
  "Undecodable",
  {
    message: S.String.pipe(S.annotateKey({ description: "Which of the CLI's own codecs did not read its text" }))
  },
  {
    description: "A text the CLI's own total codec did not read: a broken invariant, a defect"
  }
) {}

export declare namespace Undecodable {
  /**
   * The encoded value of `Undecodable`, written out.
   *
   * @see {@link Undecodable} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "Undecodable"
    readonly message: string
  }
}

/**
 * A rule could not judge and printed why: exit with 2
 *
 * **Details**
 *
 * A rule stopped before it could judge anything, and said why: its sentence is already printed; this only makes the
 * process exit with 2 (`mutants patches` when an unchanged copy does not pass, as the script it replaces did).
 *
 * @see {@link CheckStopped.Encoded} for the `_tag` field
 * @category errors
 */
export class CheckStopped extends S.TaggedError<CheckStopped, { readonly brand: unique symbol }>($I.id("CheckStopped"))(
  "CheckStopped",
  {},
  { description: "A rule could not judge and printed why: exit with 2" }
) {
  override readonly [Runtime.errorExitCode] = 2
}

export declare namespace CheckStopped {
  /**
   * The encoded value of `CheckStopped`, written out.
   *
   * @see {@link CheckStopped} for the schema that checks the `_tag` field
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CheckStopped"
  }
}

/**
 * A file or tool the command needs could not be used
 *
 * **Details**
 *
 * The command could not do its work: a file it needs cannot be read or does not decode, or a tool it runs is not
 * installed. `message` is the whole sentence for the person, naming the path.
 *
 * @see {@link RepoError.Encoded} for fields such as `_tag` and `path`
 * @category errors
 */
export class RepoError extends S.TaggedError<RepoError, { readonly brand: unique symbol }>($I.id("RepoError"))(
  "RepoError",
  {
    path: S.String.pipe(S.annotateKey({ description: "The file, folder or tool the command could not use" })),
    message: S.String.pipe(S.annotateKey({ description: "The sentence for the person, naming the path" }))
  },
  { description: "A file or tool the command needs could not be used" }
) {
  /** Preserve the schema constructor's options when formatting the diagnostic fields. */
  static override make(
    ...[fields, options]: [
      fields: Pick<RepoError.Encoded, "path" | "message"> & { readonly root?: string | undefined },
      options?: S.MakeOptions
    ]
  ): RepoError {
    return super.make(
      {
        path: diagnosticPath({ text: fields.path, file: fields.path, root: fields.root }),
        message: diagnosticPath({ text: fields.message, file: fields.path, root: fields.root })
      },
      options
    )
  }

  /** Retain the original diagnosis for a file-system or codec operation on a path. */
  static readonly fromPathError =
    (path: string) =>
    (cause: PlatformError.PlatformError | S.SchemaError | RepoError): RepoError =>
      RepoError.make({ path, message: cause.message })

  /** Format a failed file or directory read relative to the selected repository. */
  static readonly mapReadError = ({ path, root }: { readonly path: string; readonly root: string | undefined }) =>
    Effect.mapError((cause: PlatformError.PlatformError) =>
      RepoError.make({ path, root, message: `${path} could not be read: ${Formatter.format(cause)}` })
    )

  /** Format a failed update relative to the selected repository. */
  static readonly mapWriteError = ({ path, root }: { readonly path: string; readonly root: string | undefined }) =>
    Effect.mapError((cause: PlatformError.PlatformError) =>
      RepoError.make({ path, root, message: `${path} could not be written: ${Formatter.format(cause)}` })
    )

  /** Report a file that could not be copied to the Alchemy proof tree. */
  static readonly fromProofCopyError =
    (path: string) =>
    (cause: PlatformError.PlatformError): RepoError =>
      RepoError.make({ path, message: `${path} could not be copied: ${Formatter.format(cause)}` })

  /** Prefix the original diagnosis with the failed lease lookup. */
  static readonly fromLeaseLookupError =
    (path: string) =>
    (cause: Config.ConfigError | PlatformError.PlatformError | RepoError): RepoError =>
      RepoError.make({ path, message: `${path}: ${cause.message}` })

  /** Tell the caller that its generated documentation model did not encode. */
  static readonly fromDocModelEncodeError =
    (path: string) =>
    (cause: S.SchemaError): RepoError =>
      RepoError.make({ path, message: `the model could not be written: ${cause.message}` })

  /** Name the proof directory and the action needed after a failed directory creation. */
  static readonly mapPatchProofDirectoryError = ({
    folder,
    proofFolder
  }: {
    readonly folder: string
    readonly proofFolder: string
  }) =>
    Effect.mapError((cause: PlatformError.PlatformError) =>
      RepoError.make({
        path: folder,
        message: `${proofFolder} has no folder for this run: ${cause.message}. Make it writable and run it again`
      })
    )

  /** Name the file the baseline run could not read or append. */
  static readonly fromBaselineEditError =
    (file: string) =>
    (cause: PlatformError.PlatformError): RepoError =>
      RepoError.make({ path: file, message: `The one-file case could not edit ${file}: ${Formatter.format(cause)}` })

  /** Name the GitHub CLI step whose reply failed the wire codec. */
  static readonly fromGhCodecError =
    (step: string) =>
    (cause: S.SchemaError): RepoError =>
      RepoError.make({ path: "gh", message: `${step}: gh answered what was not expected: ${cause.message}` })

  static readonly is = S.is(RepoError)
}

export declare namespace RepoError {
  /**
   * The encoded value of `RepoError`, written out.
   *
   * @see {@link RepoError} for the schema that checks fields such as `_tag` and `path`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "RepoError"
    readonly path: string
    readonly message: string
  }
}

/**
 * An edit hook refused the call and printed why: exit with 2
 *
 * **Details**
 *
 * An edit hook refused the tool call. Its words are already printed on standard error; this only makes the process
 * exit with 2, which Claude Code reads as "do not make this call" and hands the words back to the agent.
 *
 * @see {@link HookRefused.Encoded} for the `_tag` field
 * @category errors
 */
export class HookRefused extends S.TaggedError<HookRefused, { readonly brand: unique symbol }>($I.id("HookRefused"))(
  "HookRefused",
  {},
  { description: "An edit hook refused the call and printed why: exit with 2" }
) {
  override readonly [Runtime.errorExitCode] = 2
}

export declare namespace HookRefused {
  /**
   * The encoded form accepted by the `HookRefused` schema.
   *
   * @see {@link HookRefused} for the schema that checks the `_tag` field
   * @category models
   */
  export interface Encoded {
    readonly _tag: "HookRefused"
  }
}
