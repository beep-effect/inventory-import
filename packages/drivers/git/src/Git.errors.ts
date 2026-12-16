/**
 * The ways a `Git` member fails: a git run that failed or was refused, and the domain cases a caller branches on
 * (not a repository, an unknown ref, a rejected push, a conflicted or blocked merge).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * How a git command failed: refused before it ran, failed when it ran, or cut off at the output ceiling.
 *
 * **Details**
 *
 * `Refused` is a pre-spawn guard's rejection (an option-like ref, an out-of-range number): no process was ever
 * spawned. `Failed` is git exiting non-zero, or the spawn or its input and output failing. `Truncated` is an output
 * stream that grew past the service's `maxOutputBytes` ceiling: the child was killed and nothing was parsed.
 *
 * **Example** (Tell a refused run)
 *
 * ```ts
 * import { GitCommandErrorKind } from "@beep/git/GitError"
 *
 * GitCommandErrorKind.is.Refused("Refused")
 * // => true
 * ```
 *
 * @see {@link GitCommandErrorKind.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const GitCommandErrorKind = LiteralKit(["Refused", "Failed", "Truncated"]).pipe(
  $I.annotate("GitCommandErrorKind", {
    description:
      "How a git command failed: refused before it ran, failed when it ran, or cut off at the output ceiling."
  })
)

export type GitCommandErrorKind = typeof GitCommandErrorKind.Type

export declare namespace GitCommandErrorKind {
  /**
   * {@link GitCommandErrorKind} as it is encoded.
   *
   * @see {@link GitCommandErrorKind} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "Refused" | "Failed" | "Truncated"
}

/**
 * git ran and failed in a way that is not one of the recognized domain cases, or the spawn itself failed before git
 * could run at all.
 *
 * **Details**
 *
 * `exitCode` and `stderr` are filled when git actually ran. `detail` explains a failure an exit code does not sum up:
 * an absorbed spawn failure, a timeout, a pre-spawn guard's refusal, an output stream past the ceiling, or output git
 * produced that the member could not parse. `kind` tells a refusal, a failure and a truncation apart, so retry and
 * fallback logic never parses the prose of `message` or `detail`.
 *
 * `message` is the rendering and `detail` the datum: forward `detail` only when it is set. When it is absent, git ran
 * and failed, and `exitCode` and `stderr` are the data to forward. `detail` may be set after git exited 0 (a log whose
 * output could not be parsed), so route on its presence, never on the assumption that git did not start.
 *
 * **Gotchas**
 *
 * `args` is the redacted argument vector: a config value reads `<redacted>` and a URL loses its `userinfo@`. The raw
 * argv is never kept in an error.
 *
 * **Example** (Render a failed run)
 *
 * ```ts
 * import { GitCommandError } from "@beep/git/GitError"
 *
 * const error = GitCommandError.make({ kind: "Failed", args: ["status"], cwd: "/repo", exitCode: 1, stderr: "failure" })
 * error.message
 * // => "git status in /repo failed (exit 1): failure"
 * ```
 *
 * @see {@link GitCommandError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class GitCommandError extends S.TaggedError<GitCommandError, { readonly brand: unique symbol }>(
  $I.id("GitCommandError")
)(
  "GitCommandError",
  {
    kind: GitCommandErrorKind.pipe(
      S.annotateKey({
        description: "Whether a pre-spawn guard refused the run, git failed, or an output stream outgrew the ceiling."
      })
    ),
    args: S.Array(S.String).pipe(
      S.annotateKey({ description: "The redacted argument vector, without the leading `git`." })
    ),
    cwd: S.String.pipe(S.annotateKey({ description: "The working directory the command ran in." })),
    exitCode: S.optionalKey(S.Finite).pipe(S.annotateKey({ description: "git's exit code, when it produced one." })),
    stderr: S.String.pipe(S.annotateKey({ description: "git's stderr, captured under `LC_ALL=C`." })),
    detail: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description:
          "A reason an exit code does not sum up: a spawn failure, a timeout, a guard's refusal or unparseable output."
      })
    )
  },
  {
    description:
      "git ran and failed in a way that is not one of the recognized domain cases, or the spawn itself failed before git could run at all."
  }
) {
  /**
   * Whether a value is a `GitCommandError`.
   *
   * **Example** (Tell a command failure)
   *
   * ```ts
   * import { GitCommandError } from "@beep/git/GitError"
   *
   * GitCommandError.is(GitCommandError.make({ kind: "Refused", args: [], cwd: "/repo", stderr: "" }))
   * // => true
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(this)

  /**
   * The invocation and its failure on one line.
   *
   * **Example** (Render a refused run)
   *
   * ```ts
   * import { GitCommandError } from "@beep/git/GitError"
   *
   * const error = GitCommandError.make({ kind: "Refused", args: ["-x"], cwd: "/repo", stderr: "", detail: "refused" })
   * error.message
   * // => "git -x in /repo: refused"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    const command = `git ${A.join(this.args, " ")} in ${this.cwd}`
    return O.match(O.fromUndefinedOr(this.detail), {
      onNone: () => {
        const exit = O.match(O.fromUndefinedOr(this.exitCode), { onNone: () => "?", onSome: String })
        return `${command} failed (exit ${exit}): ${this.stderr}`
      },
      onSome: (detail) => `${command}: ${detail}`
    })
  }
}

export declare namespace GitCommandError {
  /**
   * {@link GitCommandError} as it is encoded.
   *
   * @see {@link GitCommandError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "GitCommandError"
    readonly kind: GitCommandErrorKind.Encoded
    readonly args: ReadonlyArray<string>
    readonly cwd: string
    readonly exitCode?: number
    readonly stderr: string
    readonly detail?: string
  }
}

/**
 * `cwd` is not inside a git work tree.
 *
 * **Example** (Render a directory outside a repository)
 *
 * ```ts
 * import { NotARepositoryError } from "@beep/git/GitError"
 *
 * NotARepositoryError.make({ cwd: "/outside" }).message
 * // => "not a git repository: /outside"
 * ```
 *
 * @see {@link NotARepositoryError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class NotARepositoryError extends S.TaggedError<NotARepositoryError, { readonly brand: unique symbol }>(
  $I.id("NotARepositoryError")
)(
  "NotARepositoryError",
  { cwd: S.String.pipe(S.annotateKey({ description: "The working directory that is not a git repository." })) },
  { description: "`cwd` is not inside a git work tree." }
) {
  /**
   * Whether a value is a `NotARepositoryError`.
   *
   * **Example** (Tell a directory outside a repository)
   *
   * ```ts
   * import { NotARepositoryError } from "@beep/git/GitError"
   *
   * NotARepositoryError.is(NotARepositoryError.make({ cwd: "/outside" }))
   * // => true
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(this)

  /**
   * The failing directory on one line.
   *
   * **Example** (Render the message)
   *
   * ```ts
   * import { NotARepositoryError } from "@beep/git/GitError"
   *
   * NotARepositoryError.make({ cwd: "/tmp" }).message
   * // => "not a git repository: /tmp"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return `not a git repository: ${this.cwd}`
  }
}

export declare namespace NotARepositoryError {
  /**
   * {@link NotARepositoryError} as it is encoded.
   *
   * @see {@link NotARepositoryError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "NotARepositoryError"
    readonly cwd: string
  }
}

/**
 * `ref` does not resolve to an object in the repository at `cwd`.
 *
 * **Example** (Render an unresolved ref)
 *
 * ```ts
 * import { UnknownRefError } from "@beep/git/GitError"
 *
 * UnknownRefError.make({ cwd: "/repo", ref: "missing" }).message
 * // => "unknown ref 'missing' in /repo"
 * ```
 *
 * @see {@link UnknownRefError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class UnknownRefError extends S.TaggedError<UnknownRefError, { readonly brand: unique symbol }>(
  $I.id("UnknownRefError")
)(
  "UnknownRefError",
  {
    ref: S.String.pipe(S.annotateKey({ description: "The ref (or ref range) that failed to resolve." })),
    cwd: S.String.pipe(S.annotateKey({ description: "The working directory the ref was resolved against." }))
  },
  { description: "`ref` does not resolve to an object in the repository at `cwd`." }
) {
  /**
   * Whether a value is an `UnknownRefError`.
   *
   * **Example** (Tell an unresolved ref)
   *
   * ```ts
   * import { UnknownRefError } from "@beep/git/GitError"
   *
   * UnknownRefError.is(UnknownRefError.make({ cwd: "/repo", ref: "missing" }))
   * // => true
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(this)

  /**
   * The unresolvable ref on one line.
   *
   * **Example** (Render the message)
   *
   * ```ts
   * import { UnknownRefError } from "@beep/git/GitError"
   *
   * UnknownRefError.make({ cwd: "/repo", ref: "v9" }).message
   * // => "unknown ref 'v9' in /repo"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return `unknown ref '${this.ref}' in ${this.cwd}`
  }
}

export declare namespace UnknownRefError {
  /**
   * {@link UnknownRefError} as it is encoded.
   *
   * @see {@link UnknownRefError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "UnknownRefError"
    readonly ref: string
    readonly cwd: string
  }
}

/**
 * A `git push` was rejected because the remote ref has moved: the classic non-fast-forward rejection (`fetch first` /
 * `non-fast-forward`), or a `--force-with-lease` lease failure (`stale info`).
 *
 * **Details**
 *
 * The typed signal a fetch-then-retry (or rebase-then-retry) fallback branches on: every other push failure stays a
 * {@link GitCommandError}. Only `Git.push` fails with it.
 *
 * **Example** (Render a rejected refspec)
 *
 * ```ts
 * import { NonFastForwardError } from "@beep/git/GitError"
 *
 * NonFastForwardError.make({ cwd: "/repo", refspec: "main" }).message
 * // => "push of 'main' rejected as non-fast-forward in /repo"
 * ```
 *
 * @see {@link NonFastForwardError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class NonFastForwardError extends S.TaggedError<NonFastForwardError, { readonly brand: unique symbol }>(
  $I.id("NonFastForwardError")
)(
  "NonFastForwardError",
  {
    cwd: S.String.pipe(S.annotateKey({ description: "The working directory the push ran in." })),
    refspec: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The refspec that was rejected, when the caller passed one." })
    )
  },
  {
    description:
      "A `git push` was rejected because the remote ref has moved: the classic non-fast-forward rejection (`fetch first` / `non-fast-forward`), or a `--force-with-lease` lease failure (`stale info`)."
  }
) {
  /**
   * Whether a value is a `NonFastForwardError`.
   *
   * **Example** (Tell a rejected push)
   *
   * ```ts
   * import { NonFastForwardError } from "@beep/git/GitError"
   *
   * NonFastForwardError.is(NonFastForwardError.make({ cwd: "/repo" }))
   * // => true
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(this)

  /**
   * The rejected push on one line, naming the refspec when there was one.
   *
   * **Example** (Render a push with no refspec)
   *
   * ```ts
   * import { NonFastForwardError } from "@beep/git/GitError"
   *
   * NonFastForwardError.make({ cwd: "/repo" }).message
   * // => "push rejected as non-fast-forward in /repo"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return O.match(O.fromUndefinedOr(this.refspec), {
      onNone: () => `push rejected as non-fast-forward in ${this.cwd}`,
      onSome: (refspec) => `push of '${refspec}' rejected as non-fast-forward in ${this.cwd}`
    })
  }
}

export declare namespace NonFastForwardError {
  /**
   * {@link NonFastForwardError} as it is encoded.
   *
   * @see {@link NonFastForwardError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "NonFastForwardError"
    readonly cwd: string
    readonly refspec?: string
  }
}

/**
 * A merge-shaped operation (`pull`, `stash pop`, `stash apply`) stopped with conflict markers in the working tree.
 *
 * **Gotchas**
 *
 * The conflicted state is real: git has already written conflict markers, and for `pull` `MERGE_HEAD` is set, so the
 * caller owns resolving or aborting. git reports a merge's conflict on stdout and a rebase-mode pull's on stderr; both
 * streams are read.
 *
 * **Example** (Render a conflicted merge)
 *
 * ```ts
 * import { MergeConflictError } from "@beep/git/GitError"
 *
 * MergeConflictError.make({ cwd: "/repo" }).message
 * // => "merge conflict in /repo: fix conflicts (or abort) before continuing"
 * ```
 *
 * @see {@link MergeConflictError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class MergeConflictError extends S.TaggedError<MergeConflictError, { readonly brand: unique symbol }>(
  $I.id("MergeConflictError")
)(
  "MergeConflictError",
  { cwd: S.String.pipe(S.annotateKey({ description: "The working directory the merge ran in." })) },
  {
    description:
      "A merge-shaped operation (`pull`, `stash pop`, `stash apply`) stopped with conflict markers in the working tree."
  }
) {
  /**
   * Whether a value is a `MergeConflictError`.
   *
   * **Example** (Tell a conflicted merge)
   *
   * ```ts
   * import { MergeConflictError } from "@beep/git/GitError"
   *
   * MergeConflictError.is(MergeConflictError.make({ cwd: "/repo" }))
   * // => true
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(this)

  /**
   * The conflicted merge on one line.
   *
   * **Example** (Render the message)
   *
   * ```ts
   * import { MergeConflictError } from "@beep/git/GitError"
   *
   * MergeConflictError.make({ cwd: "/work" }).message
   * // => "merge conflict in /work: fix conflicts (or abort) before continuing"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return `merge conflict in ${this.cwd}: fix conflicts (or abort) before continuing`
  }
}

export declare namespace MergeConflictError {
  /**
   * {@link MergeConflictError} as it is encoded.
   *
   * @see {@link MergeConflictError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "MergeConflictError"
    readonly cwd: string
  }
}

/**
 * A merge-shaped operation refused to start because local modifications would be overwritten: git's refusal reads
 * `Your local changes ... would be overwritten by merge`.
 *
 * **Details**
 *
 * The typed "commit or stash first" signal. Unlike {@link MergeConflictError} the working tree is untouched: git
 * stopped before changing anything. Only `pull`, `stashPop` and `stashApply` fail with it.
 *
 * **Example** (Render a blocked merge)
 *
 * ```ts
 * import { DirtyWorktreeError } from "@beep/git/GitError"
 *
 * DirtyWorktreeError.make({ cwd: "/repo" }).message
 * // => "local changes would be overwritten in /repo: commit or stash them first"
 * ```
 *
 * @see {@link DirtyWorktreeError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class DirtyWorktreeError extends S.TaggedError<DirtyWorktreeError, { readonly brand: unique symbol }>(
  $I.id("DirtyWorktreeError")
)(
  "DirtyWorktreeError",
  {
    cwd: S.String.pipe(
      S.annotateKey({ description: "The working directory whose local changes blocked the operation." })
    )
  },
  {
    description:
      "A merge-shaped operation refused to start because local modifications would be overwritten: git's refusal reads `Your local changes ... would be overwritten by merge`."
  }
) {
  /**
   * Whether a value is a `DirtyWorktreeError`.
   *
   * **Example** (Tell a blocked merge)
   *
   * ```ts
   * import { DirtyWorktreeError } from "@beep/git/GitError"
   *
   * DirtyWorktreeError.is(DirtyWorktreeError.make({ cwd: "/repo" }))
   * // => true
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(this)

  /**
   * The blocked operation on one line.
   *
   * **Example** (Render the message)
   *
   * ```ts
   * import { DirtyWorktreeError } from "@beep/git/GitError"
   *
   * DirtyWorktreeError.make({ cwd: "/work" }).message
   * // => "local changes would be overwritten in /work: commit or stash them first"
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return `local changes would be overwritten in ${this.cwd}: commit or stash them first`
  }
}

export declare namespace DirtyWorktreeError {
  /**
   * {@link DirtyWorktreeError} as it is encoded.
   *
   * @see {@link DirtyWorktreeError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DirtyWorktreeError"
    readonly cwd: string
  }
}

/**
 * A Git test double member was run without an explicit stub.
 *
 * **Details**
 *
 * `Git.makeTest` builds every member a test leaves out as an effect that dies with this defect when it runs, so a
 * test that reaches a member it did not stub fails loudly.
 *
 * **Example** (Read an unstubbed member's defect)
 *
 * ```ts
 * import { NotStubbedError } from "@beep/git/GitError"
 *
 * NotStubbedError.make({ message: "Git.status needs a stub." }).message
 * // => "Git.status needs a stub."
 * ```
 *
 * @see {@link NotStubbedError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class NotStubbedError extends S.TaggedError<NotStubbedError, { readonly brand: unique symbol }>(
  $I.id("NotStubbedError")
)(
  "NotStubbedError",
  { message: S.String.pipe(S.annotateKey({ description: "Which member ran without a stub." })) },
  { description: "A Git test double member was run without an explicit stub." }
) {
  /**
   * Whether a value is a `NotStubbedError`.
   *
   * **Example** (Tell an unstubbed member's defect)
   *
   * ```ts
   * import { NotStubbedError } from "@beep/git/GitError"
   *
   * NotStubbedError.is(NotStubbedError.make({ message: "Git.status needs a stub." }))
   * // => true
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(this)
}

export declare namespace NotStubbedError {
  /**
   * {@link NotStubbedError} as it is encoded.
   *
   * @see {@link NotStubbedError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "NotStubbedError"
    readonly message: string
  }
}
