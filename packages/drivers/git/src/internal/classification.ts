/**
 * Sorts what one git run did into the outcome a member branches on: its exit code, its stderr, a spawn that failed, a
 * stream past its ceiling and a run past its timeout, read in a fixed order so the shared failures win.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as PlatformError from "effect/PlatformError"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { GitCommandError, GitCommandErrorKind } from "../Git.errors.ts"
import type { GitInvocation } from "../GitCommand.schema.ts"
import type { GitOptions } from "../GitModels.schema.ts"
import { $I } from "./identity.ts"
import type { Collected } from "./run.ts"
import { OutputTooLarge, runCollected, streamName } from "./run.ts"

/**
 * The outcome of classifying one git run.
 *
 * **Details**
 *
 * `Success` and `Differs` carry git's stdout; `Failure` carries the `GitCommandError` the run became; every other case
 * is a domain answer a member turns into its own value or error.
 *
 * **Example** (Read a successful run's output)
 *
 * ```ts
 * import { Classified } from "./classification.ts"
 *
 * const outcome = Classified.cases.Success.make({ output: "abc\n" })
 * Classified.match(outcome, {
 *   Success: ({ output }) => output,
 *   Differs: ({ output }) => output,
 *   Absent: () => "",
 *   RefMissing: () => "",
 *   NotARepository: () => "",
 *   UnknownRef: () => "",
 *   NonFastForward: () => "",
 *   MergeConflict: () => "",
 *   DirtyWorktree: () => "",
 *   Failure: () => ""
 * })
 * // => "abc\n"
 * ```
 *
 * @see {@link Classified.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const Classified = S.TaggedUnion({
  Success: { output: S.String.pipe(S.annotateKey({ description: "The completed run's stdout." })) },
  Differs: { output: S.String.pipe(S.annotateKey({ description: "The stdout of a silent exit-1 data answer." })) },
  Absent: {},
  RefMissing: {},
  NotARepository: {},
  UnknownRef: {},
  NonFastForward: {},
  MergeConflict: {},
  DirtyWorktree: {},
  Failure: { error: GitCommandError.pipe(S.annotateKey({ description: "The classified command failure." })) }
}).pipe($I.annotate("Classified", { description: "The outcome of classifying one git run." }))

export type Classified = typeof Classified.Type

export declare namespace Classified {
  /**
   * A run that completed: its stdout.
   *
   * @category models
   */
  export type Success = Extract<Classified, { readonly _tag: "Success" }>
  /**
   * The wire form of the `Success` case of `Classified`, as `Encoded`.
   *
   * @category models
   */
  export namespace Success {
    /**
     * {@link Classified.Success} as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Success"
      readonly output: string
    }
  }
  /**
   * A silent exit 1 read as data: its stdout.
   *
   * @category models
   */
  export type Differs = Extract<Classified, { readonly _tag: "Differs" }>
  /**
   * The wire form of the `Differs` case of `Classified`, as `Encoded`.
   *
   * @category models
   */
  export namespace Differs {
    /**
     * {@link Classified.Differs} as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Differs"
      readonly output: string
    }
  }
  /**
   * A run that failed: the error it carries.
   *
   * @category models
   */
  export type Failure = Extract<Classified, { readonly _tag: "Failure" }>
  /**
   * The wire form of the `Failure` case of `Classified`, as `Encoded`.
   *
   * @category models
   */
  export namespace Failure {
    /**
     * {@link Classified.Failure} as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Failure"
      readonly error: GitCommandError.Encoded
    }
  }
  /**
   * {@link Classified} as it is encoded.
   *
   * @see {@link Classified} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | Success.Encoded
    | Differs.Encoded
    | Failure.Encoded
    | { readonly _tag: "Absent" }
    | { readonly _tag: "RefMissing" }
    | { readonly _tag: "NotARepository" }
    | { readonly _tag: "UnknownRef" }
    | { readonly _tag: "NonFastForward" }
    | { readonly _tag: "MergeConflict" }
    | { readonly _tag: "DirtyWorktree" }
}

/**
 * Which member-specific rows of the classification apply on top of the shared ones.
 *
 * **Details**
 *
 * `Show` turns a path absent at a ref into `Absent`; `RefExists` turns exit 1 into `RefMissing`; `Quiet` turns a
 * silent exit 1 into `Absent`; `NoSuchRemote` turns a missing remote into `Absent`; `Push` reads a rejected
 * non-fast-forward; `Merge` reads a dirty worktree and a merge conflict; `Log` turns an unborn `HEAD` into `Absent`;
 * `RevParse` reads `rev-parse --verify`'s two unknown-ref shapes (`Needed a single revision`, and `--quiet`'s silent
 * exit 1); `Differs` reads a silent exit 1 as data (`merge-tree --write-tree` conflicts, `diff --no-index`
 * differences) and merge-tree's unresolvable revision; `Generic` adds none.
 *
 * **Example** (Tell the quiet mode)
 *
 * ```ts
 * import { ClassifyKind } from "./classification.ts"
 *
 * ClassifyKind.is.Quiet("Quiet")
 * // => true
 * ```
 *
 * @see {@link ClassifyKind.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ClassifyKind = LiteralKit([
  "Show",
  "RefExists",
  "Quiet",
  "NoSuchRemote",
  "Push",
  "Merge",
  "Log",
  "RevParse",
  "Differs",
  "Generic"
]).pipe(
  $I.annotate("ClassifyKind", {
    description: "Which member-specific rows of the classification apply on top of the shared ones."
  })
)

export type ClassifyKind = typeof ClassifyKind.Type

export declare namespace ClassifyKind {
  /**
   * {@link ClassifyKind} as it is encoded.
   *
   * @see {@link ClassifyKind} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | "Show"
    | "RefExists"
    | "Quiet"
    | "NoSuchRemote"
    | "Push"
    | "Merge"
    | "Log"
    | "RevParse"
    | "Differs"
    | "Generic"
}

/**
 * The outcomes a classification mode can give: the shared four, and the rows its kind adds.
 *
 * @category models
 */
export type ClassifiedFor<K extends ClassifyKind> = Extract<
  Classified,
  {
    readonly _tag:
      | "Success"
      | "NotARepository"
      | "UnknownRef"
      | "Failure"
      | (K extends "Show" | "Quiet" | "NoSuchRemote" | "Log" ? "Absent" : never)
      | (K extends "RefExists" ? "RefMissing" : never)
      | (K extends "Differs" ? "Differs" : never)
      | (K extends "Push" ? "NonFastForward" : never)
      | (K extends "Merge" ? "MergeConflict" | "DirtyWorktree" : never)
  }
>

const NOT_A_REPOSITORY = "not a git repository"
const UNKNOWN_REF_PATTERNS: ReadonlyArray<string> = [
  "unknown revision",
  "bad revision",
  "Not a valid object name",
  "Not a valid commit name",
  "invalid object name",
  "couldn't find remote ref"
]
const ABSENT_AT_REF_PATTERNS: ReadonlyArray<string> = [
  "does not exist in",
  "exists on disk, but not in",
  "does not exist (neither on disk nor in the index)"
]
const PUSH_REJECTED_PATTERNS: ReadonlyArray<string> = ["non-fast-forward", "fetch first", "stale info"]
const MERGE_CONFLICT_PATTERNS: ReadonlyArray<string> = ["CONFLICT (", "Automatic merge failed", "could not apply"]
const DIRTY_WORKTREE_PATTERN = "would be overwritten by"
const UNBORN_HEAD_PATTERN = "does not have any commits yet"
const REV_PARSE_VERIFY_UNKNOWN_PATTERN = "Needed a single revision"
const MERGE_UNRESOLVED_PATTERN = "not something we can merge"

/** Whether a text holds any of the patterns. */
const matchesAny: {
  (patterns: ReadonlyArray<string>): (text: string) => boolean
  (text: string, patterns: ReadonlyArray<string>): boolean
} = dual(2, (text: string, patterns: ReadonlyArray<string>): boolean =>
  A.some(patterns, (pattern) => Str.includes(pattern)(text))
)

/** Whether a run exited 1 and said nothing on stderr. */
const isSilentExitOne = (outcome: Collected): boolean => outcome.exitCode === 1 && Str.isEmpty(outcome.stderr)

/** The words of a spawn that failed: git missing, or the platform's own reason. */
const spawnDetail = (outcome: PlatformError.PlatformError): string =>
  Match.value(outcome.reason).pipe(
    Match.tag("NotFound", () => "git is not installed (or the working directory does not exist)"),
    Match.tag("BadArgument", (reason) => `spawn failed: BadArgument: ${reason.message}`),
    Match.orElse(() => `spawn failed: ${outcome.message}`)
  )

/** What a run classifies against: where it ran and its redacted argv. */
interface Place {
  readonly cwd: string
  readonly args: ReadonlyArray<string>
}

/** What a failure adds to its place: its kind, git's stderr, and an exit code or a detail when there is one. */
interface FailureFields {
  readonly kind: GitCommandErrorKind
  readonly stderr: string
  readonly exitCode?: number
  readonly detail?: string
}

/** A failure at a place, as the classification's `Failure`. */
const failureAt: {
  (fields: FailureFields): (place: Place) => Classified
  (place: Place, fields: FailureFields): Classified
} = dual(2, (place: Place, fields: FailureFields): Classified =>
  Classified.cases.Failure.make({
    error: GitCommandError.make({ ...fields, args: place.args, cwd: place.cwd })
  })
)

/** The rows every mode shares: not a repository, then an unknown ref. */
const sharedFailureRow = (stderr: string): O.Option<Classified> =>
  Str.includes(NOT_A_REPOSITORY)(stderr)
    ? O.some(Classified.cases.NotARepository.make({}))
    : matchesAny(stderr, UNKNOWN_REF_PATTERNS)
      ? O.some(Classified.cases.UnknownRef.make({}))
      : O.none()

/** The `Merge` rows: a dirty worktree, then a conflict reported on either stream. */
const mergeRow = (outcome: Collected): O.Option<Classified> =>
  Str.includes(DIRTY_WORKTREE_PATTERN)(outcome.stderr)
    ? O.some(Classified.cases.DirtyWorktree.make({}))
    : matchesAny(outcome.stdout, MERGE_CONFLICT_PATTERNS) || matchesAny(outcome.stderr, MERGE_CONFLICT_PATTERNS)
      ? O.some(Classified.cases.MergeConflict.make({}))
      : O.none()

/** The `Differs` rows: a silent exit 1 is data, and merge-tree's unresolvable revision is an unknown ref. */
const differsRow = (outcome: Collected): O.Option<Classified> =>
  outcome.exitCode !== 1
    ? O.none()
    : Str.isEmpty(outcome.stderr)
      ? O.some(Classified.cases.Differs.make({ output: outcome.stdout }))
      : Str.includes(MERGE_UNRESOLVED_PATTERN)(outcome.stderr)
        ? O.some(Classified.cases.UnknownRef.make({}))
        : O.none()

/** The `Show` row: the first fatal diagnostic says the path is absent at the ref. */
const showRow = (outcome: Collected): O.Option<Classified> => {
  const absent = O.exists(Str.search(outcome.stderr, /^fatal: /m), (start) => {
    const firstFatal = Str.slice(start)(outcome.stderr)
    return Str.startsWith("fatal: path '")(firstFatal) && matchesAny(firstFatal, ABSENT_AT_REF_PATTERNS)
  })
  return absent ? O.some(Classified.cases.Absent.make({})) : O.none()
}

/** A row that answers `Absent` when its test holds. */
const absentWhen =
  (holds: (outcome: Collected) => boolean) =>
  (outcome: Collected): O.Option<Classified> =>
    holds(outcome) ? O.some(Classified.cases.Absent.make({})) : O.none()

/** Each mode's own rows. */
const KIND_ROWS: R.ReadonlyRecord<ClassifyKind, (outcome: Collected) => O.Option<Classified>> = {
  Show: showRow,
  RefExists: (outcome) => (outcome.exitCode === 1 ? O.some(Classified.cases.RefMissing.make({})) : O.none()),
  Quiet: absentWhen(isSilentExitOne),
  NoSuchRemote: absentWhen((outcome) => Str.includes("No such remote")(outcome.stderr)),
  Push: (outcome) =>
    Str.includes("[rejected]")(outcome.stderr) && matchesAny(outcome.stderr, PUSH_REJECTED_PATTERNS)
      ? O.some(Classified.cases.NonFastForward.make({}))
      : O.none(),
  Merge: mergeRow,
  Log: absentWhen((outcome) => Str.includes(UNBORN_HEAD_PATTERN)(outcome.stderr)),
  RevParse: (outcome) =>
    isSilentExitOne(outcome) || Str.includes(REV_PARSE_VERIFY_UNKNOWN_PATTERN)(outcome.stderr)
      ? O.some(Classified.cases.UnknownRef.make({}))
      : O.none(),
  Differs: differsRow,
  Generic: () => O.none()
}

/** A completed non-zero run: `Show`'s absent row first, then the shared rows, the mode's rows, and the exit itself. */
const classifyExit = (classifying: {
  readonly outcome: Collected
  readonly place: Place
  readonly kind: ClassifyKind
}): Classified => {
  const { outcome, place, kind } = classifying
  const specific = KIND_ROWS[kind](outcome)
  const showAbsent = O.filter(specific, (row) => ClassifyKind.is.Show(kind) && Classified.guards.Absent(row))
  const exit = failureAt(place, {
    kind: GitCommandErrorKind.Enum.Failed,
    exitCode: outcome.exitCode,
    stderr: outcome.stderr
  })
  const rows = A.getSomes([showAbsent, sharedFailureRow(outcome.stderr), specific])
  return A.headNonEmpty(A.append(rows, exit))
}

/** One run's outcome classified for a mode. */
const classify = (classifying: {
  readonly outcome: Collected | PlatformError.PlatformError | OutputTooLarge
  readonly place: Place
  readonly kind: ClassifyKind
}): Classified => {
  const { outcome, place, kind } = classifying
  return PlatformError.isPlatformError(outcome)
    ? failureAt(place, { kind: GitCommandErrorKind.Enum.Failed, stderr: "", detail: spawnDetail(outcome) })
    : OutputTooLarge.is(outcome)
      ? failureAt(place, {
          kind: GitCommandErrorKind.Enum.Truncated,
          stderr: "",
          detail: `${streamName(outcome.stream)} exceeded the ${outcome.limit} byte output limit (maxOutputBytes)`
        })
      : outcome.exitCode === 0
        ? Classified.cases.Success.make({ output: outcome.stdout })
        : classifyExit({ outcome, place, kind })
}

/** What one classified run needs besides the invocation: where, which mode, its environment and its limits. */
interface Classifying {
  readonly cwd: string
  readonly kind: ClassifyKind
  readonly env: Record<string, string>
  readonly options: GitOptions
}

/**
 * Runs an invocation's command in `cwd` and classifies what happened; it never fails.
 *
 * **Details**
 *
 * A spawn-level `PlatformError`, an output stream past its ceiling and a run past its timeout all become the
 * `Failure` outcome, never the effect's error channel. The argv handed to the classifier, and so kept in any
 * `GitCommandError`, is the invocation's redacted argv, never the raw one: the redaction mask the invocation carries
 * is applied here, at the one place every run is classified.
 *
 * `env` is applied here beside `cwd`: the fixed pins for a local run, and those pins with the resolved ssh command
 * for a network run. `options` carries the per-stream byte ceiling and the wall-clock timeout around the whole run.
 *
 * @category programs
 */
export const runClassified: {
  /**
   * Data-last: where, which mode, the environment and the limits first, for a pipe over the invocation.
   *
   * **Example** (Classify a revision lookup in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   * import { GitOptions } from "@beep/git/GitModels"
   *
   * import { runClassified } from "./classification.ts"
   *
   * const program = pipe(
   *   GitCommand.revParse("HEAD"),
   *   runClassified({ cwd: "/repo", kind: "Generic", env: {}, options: GitOptions.make({}) })
   * )
   * Effect.isEffect(program)
   * // => true
   * ```
   */
  <K extends ClassifyKind>(
    classifying: Classifying & { readonly kind: K }
  ): (invocation: GitInvocation) => Effect.Effect<ClassifiedFor<K>, never, ChildProcessSpawner.ChildProcessSpawner>
  /**
   * Data-first: the invocation, then where, which mode, the environment and the limits.
   *
   * **Example** (Classify a revision lookup)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { GitCommand } from "@beep/git/GitCommand"
   * import { GitOptions } from "@beep/git/GitModels"
   *
   * import { runClassified } from "./classification.ts"
   *
   * const program = runClassified(GitCommand.revParse("HEAD"), {
   *   cwd: "/repo",
   *   kind: "Generic",
   *   env: {},
   *   options: GitOptions.make({})
   * })
   * Effect.isEffect(program)
   * // => true
   * ```
   */
  <K extends ClassifyKind>(
    invocation: GitInvocation,
    classifying: Classifying & { readonly kind: K }
  ): Effect.Effect<ClassifiedFor<K>, never, ChildProcessSpawner.ChildProcessSpawner>
} = dual(
  2,
  (
    invocation: GitInvocation,
    classifying: Classifying
  ): Effect.Effect<Classified, never, ChildProcessSpawner.ChildProcessSpawner> => {
    const { cwd, kind, env, options } = classifying
    const place: Place = { cwd, args: invocation.redactedArgs }
    const command = invocation.command.pipe(ChildProcess.setCwd(cwd), ChildProcess.setEnv(env))
    return runCollected(command, options.maxOutputBytes).pipe(
      Effect.map((outcome) => classify({ outcome, place, kind })),
      Effect.catch((outcome) => Effect.succeed(classify({ outcome, place, kind }))),
      Effect.timeoutOrElse({
        duration: options.timeout,
        orElse: () =>
          Effect.succeed(
            failureAt(place, {
              kind: GitCommandErrorKind.Enum.Failed,
              stderr: "",
              detail: `timed out after ${Duration.format(options.timeout)}`
            })
          )
      })
    )
  }
)
