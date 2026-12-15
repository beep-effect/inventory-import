/**
 * Typed git over the child-process spawner: read a repository's state at any ref without checking it out, and change
 * it through the members whose doc opens `Mutating:`, each run classified once into a typed failure.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual, identity, pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { getSomesStruct } from "@beep/utils/Option"

import {
  DirtyWorktreeError,
  GitCommandError,
  GitCommandErrorKind,
  MergeConflictError,
  NonFastForwardError,
  NotARepositoryError,
  NotStubbedError,
  UnknownRefError
} from "./Git.errors.ts"
import type {
  CurrentBranchMode,
  GitAddOptions,
  GitBranchCreateOptions,
  GitBranchListOptions,
  GitChangedFilesOptions,
  GitCheckIgnoreOptions,
  GitCheckoutOptions,
  GitCleanOptions,
  GitCommitOptions,
  GitConfigFileOptions,
  GitConfigListOptions,
  GitConfigScopeOptions,
  GitConfigUnsetOptions,
  GitFetchOptions,
  GitFirstParentOptions,
  GitForceOptions,
  GitInvocation,
  GitLsRemoteOptions,
  GitLsTreeOptions,
  GitNameStatusOptions,
  GitPullOptions,
  GitPushOptions,
  GitRemoteUrlOptions,
  GitResetOptions,
  GitRestoreOptions,
  GitRmOptions,
  GitRevListOptions,
  GitRevParseOptions,
  GitStashPushOptions,
  GitStatusOptions,
  GitSubmoduleAddOptions,
  GitSubmoduleDeinitOptions,
  GitSubmoduleForeachOptions,
  GitSubmodulePathsOptions,
  GitSubmoduleSetBranchOptions,
  GitSubmoduleUpdateOptions,
  GitTagCreateOptions,
  GitUntrackedFilesOptions,
  GitWorkingDiffOptions,
  GitWorktreeAddOptions,
  GitWorktreeLockOptions
} from "./GitCommand.schema.ts"
import type { DiffPatchOptions, LogOptions } from "./GitCommand.schema.ts"
import { GitCommand } from "./GitCommand.schema.ts"
import type {
  BranchEntry,
  CommitInfo,
  CommitLogEntry,
  ConfigListEntry,
  LsFilesEntry,
  LsRemoteEntry,
  LsTreeEntry,
  MergeTreeResult,
  NameStatusEntry,
  NoteEntry,
  NotesCommit,
  NoteWrite,
  RefEntry,
  StashEntry,
  StatusEntry,
  SubmoduleStatusEntry,
  WorktreeEntry
} from "./GitModels.schema.ts"
import { GitOptions } from "./GitModels.schema.ts"
import { quoteJson } from "./internal/config.ts"
import type { Execution } from "./internal/execution.ts"
import { makeWith as makeExecution } from "./internal/execution.ts"
import { $I } from "./internal/identity.ts"
import {
  isObjectId,
  parseBranchList,
  parseCommitInfo,
  parseConfigGetAll,
  parseConfigList,
  parseForEachRef,
  parseLogFor,
  parseLsFiles,
  parseLsRemote,
  parseLsTree,
  parseMergeTree,
  parseNameStatus,
  parseNotesList,
  parseNulSeparated,
  parseObjectId,
  parseRevListCount,
  parseStashList,
  parseStatus,
  parseSubmoduleStatus,
  parseUpstream,
  parseWorktreeList
} from "./internal/parsers.ts"

/** A count git takes as a flag value: a whole number from zero, past the safe-integer range included. */
const NonNegativeInteger = S.Finite.check(S.isMultipleOf(1), S.isGreaterThanOrEqualTo(0)).pipe(
  $I.annotate("GitNonNegativeInteger", {
    description: "A finite non-negative integer, including values beyond the safe-integer range."
  }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

/** A `--find-renames` similarity threshold. */
const RenameScorePercent = S.Finite.check(S.isInt(), S.isBetween({ minimum: 1, maximum: 100 })).pipe(
  $I.annotate("GitRenameScorePercent", {
    description: "A `--find-renames` similarity threshold, a whole percent from 1 to 100."
  }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

/** A `--diff-filter` value. */
const DiffFilter = S.String.check(S.isPattern(/^[ACDMRTUXB*]+$/i)).pipe(
  $I.annotate("GitDiffFilter", {
    description: "A non-empty `--diff-filter` set of git status letters or `*`, lower case excluding."
  }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

/** Leading and trailing whitespace, which git's one-line answers end with. */
const EDGE_WHITESPACE = /^\s+|\s+$/g

/** A one-line git answer without its surrounding whitespace. */
const trimmed = (text: string): string => Str.replace(EDGE_WHITESPACE, "")(text)

/** Whether git would read the argument as an option instead of a ref, path or value. */
const isOptionLike = (value: string): boolean => Str.startsWith("-")(value)

/** A refusal before any spawn: the arguments it names and why. */
interface Refusal {
  readonly args: ReadonlyArray<string>
  readonly detail: string
}

/** A refusal that holds when `refused` is true. */
interface Combination {
  readonly refused: boolean
  readonly args: ReadonlyArray<string>
  readonly detail: string
}

/** What a parsed member's output was read as, for the failure its parser's refusal becomes. */
interface ParseContext {
  readonly invocation: GitInvocation
  readonly cwd: string
  readonly what: string
}

/** A classification a member's own kind rules out, met anyway: a broken invariant of the classifier. */
class GitInvariantError extends S.TaggedError<GitInvariantError, { readonly brand: unique symbol }>(
  $I.id("GitInvariantError")
)(
  "GitInvariantError",
  { message: S.String.pipe(S.annotateKey({ description: "Which member met which classification." })) },
  { description: "A git run was classified in a way its member's classification kind rules out." }
) {}

/** The refused run's error, before any spawn. */
const refusedIn: {
  (refusal: Refusal): (cwd: string) => GitCommandError
  (cwd: string, refusal: Refusal): GitCommandError
} = dual(2, (cwd: string, refusal: Refusal): GitCommandError =>
  GitCommandError.make({
    kind: GitCommandErrorKind.Enum.Refused,
    args: refusal.args,
    cwd,
    stderr: "",
    detail: refusal.detail
  })
)

/** The values, with the optional one appended when it is given. */
const withDefined: {
  (optional: string | undefined): (values: ReadonlyArray<string>) => ReadonlyArray<string>
  (values: ReadonlyArray<string>, optional: string | undefined): ReadonlyArray<string>
} = dual(2, (values: ReadonlyArray<string>, optional: string | undefined): ReadonlyArray<string> =>
  P.isUndefined(optional) ? values : A.append(values, optional)
)

/** Refuses the first ref, path or name git would parse as an option, before any spawn. */
const rejectOptionLikeRefs: {
  (refs: ReadonlyArray<string>): (cwd: string) => Effect.Effect<void, GitCommandError>
  (cwd: string, refs: ReadonlyArray<string>): Effect.Effect<void, GitCommandError>
} = dual(2, (cwd: string, refs: ReadonlyArray<string>): Effect.Effect<void, GitCommandError> =>
  O.match(A.findFirst(refs, isOptionLike), {
    onNone: () => Effect.void,
    onSome: (offending) =>
      Effect.fail(
        refusedIn(cwd, {
          args: [offending],
          detail: `refused a ref argument git would parse as an option: ${quoteJson(offending)}`
        })
      )
  })
)

/** Refuses a sensitive value git would parse as an option, without naming the value. */
const rejectOptionLikeSecrets: {
  (values: ReadonlyArray<string>): (cwd: string) => Effect.Effect<void, GitCommandError>
  (cwd: string, values: ReadonlyArray<string>): Effect.Effect<void, GitCommandError>
} = dual(2, (cwd: string, values: ReadonlyArray<string>): Effect.Effect<void, GitCommandError> =>
  A.some(values, isOptionLike)
    ? Effect.fail(
        refusedIn(cwd, {
          args: ["<redacted>"],
          detail: "refused a sensitive argument git would parse as an option (value redacted)"
        })
      )
    : Effect.void
)

/** Refuses a count that is not a whole number from zero, before any spawn; an absent count passes. */
const rejectNonNaturalNumber: {
  (label: string, value: number | undefined): (cwd: string) => Effect.Effect<void, GitCommandError>
  (cwd: string, label: string, value: number | undefined): Effect.Effect<void, GitCommandError>
} = dual(3, (cwd: string, label: string, value: number | undefined): Effect.Effect<void, GitCommandError> =>
  P.isUndefined(value) || NonNegativeInteger.is(value)
    ? Effect.void
    : Effect.fail(
        refusedIn(cwd, {
          args: [String(value)],
          detail: `refused ${label}: expected a non-negative integer, received ${value}`
        })
      )
)

/** Refuses a rename score outside 1..100, before any spawn; an absent score passes. */
const rejectRenameScore: {
  (findRenames: number | undefined): (cwd: string) => Effect.Effect<void, GitCommandError>
  (cwd: string, findRenames: number | undefined): Effect.Effect<void, GitCommandError>
} = dual(2, (cwd: string, findRenames: number | undefined): Effect.Effect<void, GitCommandError> =>
  P.isUndefined(findRenames) || RenameScorePercent.is(findRenames)
    ? Effect.void
    : Effect.fail(
        refusedIn(cwd, {
          args: [String(findRenames)],
          detail: `refused a rename score: expected a whole percent 1..100, received ${findRenames}`
        })
      )
)

/** Refuses a diff filter outside git's status letters, before any spawn; an absent filter passes. */
const rejectDiffFilter: {
  (diffFilter: string | undefined): (cwd: string) => Effect.Effect<void, GitCommandError>
  (cwd: string, diffFilter: string | undefined): Effect.Effect<void, GitCommandError>
} = dual(2, (cwd: string, diffFilter: string | undefined): Effect.Effect<void, GitCommandError> => {
  if (P.isUndefined(diffFilter) || DiffFilter.is(diffFilter)) {
    return Effect.void
  }
  const encoded = quoteJson(diffFilter)
  return Effect.fail(
    refusedIn(cwd, {
      args: [encoded],
      detail: `refused a diff filter: expected letters from [ACDMRTUXB*] (lower case excludes), received ${encoded}`
    })
  )
})

/** Refuses a combination of options git would reject or misread, before any spawn. */
const rejectCombination: {
  (combination: Combination): (cwd: string) => Effect.Effect<void, GitCommandError>
  (cwd: string, combination: Combination): Effect.Effect<void, GitCommandError>
} = dual(2, (cwd: string, combination: Combination): Effect.Effect<void, GitCommandError> =>
  combination.refused
    ? Effect.fail(refusedIn(cwd, { args: combination.args, detail: `refused: ${combination.detail}` }))
    : Effect.void
)

/**
 * What `Git.updateRef` does to a ref: point it at an object, or delete it when it still holds an expected object.
 *
 * **Example** (Point a ref at a commit)
 *
 * ```ts
 * import { UpdateRefChange } from "@beep/git/Git"
 *
 * UpdateRefChange.cases.Create.make({ create: "0123abcd" }).create
 * // => "0123abcd"
 * ```
 *
 * @category models
 */
export const UpdateRefChange = S.TaggedUnion({
  Create: { create: S.String.pipe(S.annotateKey({ description: "The object the ref is pointed at." })) },
  Delete: { delete: S.String.pipe(S.annotateKey({ description: "The object the ref must hold to be deleted." })) }
}).pipe(
  $I.annotate("UpdateRefChange", {
    description:
      "What `Git.updateRef` does to a ref: point it at an object, or delete it when it still holds an expected object."
  })
)

export type UpdateRefChange = typeof UpdateRefChange.Type

export declare namespace UpdateRefChange {
  /**
   * A change that points the ref at an object.
   *
   * @category models
   */
  export type Create = Extract<UpdateRefChange, { readonly _tag: "Create" }>
  export namespace Create {
    /**
     * {@link UpdateRefChange.Create} as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Create"
      readonly create: string
    }
  }
  /**
   * A change that deletes the ref when it holds the expected object.
   *
   * @category models
   */
  export type Delete = Extract<UpdateRefChange, { readonly _tag: "Delete" }>
  export namespace Delete {
    /**
     * {@link UpdateRefChange.Delete} as it is encoded.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Delete"
      readonly delete: string
    }
  }
  /**
   * {@link UpdateRefChange} as it is encoded.
   *
   * @category models
   */
  export type Encoded = Create.Encoded | Delete.Encoded
}

/** Refuses a `diffPatch` request git would reject or misread, before any spawn. */
const rejectDiffPatchOptions: {
  (options: DiffPatchOptions): (cwd: string) => Effect.Effect<void, GitCommandError>
  (cwd: string, options: DiffPatchOptions): Effect.Effect<void, GitCommandError>
} = dual(
  2,
  Effect.fnUntraced(function* (cwd: string, options: DiffPatchOptions): Effect.fn.Return<void, GitCommandError> {
    const { base, findRenames, head, noIndex } = options
    const compared: ReadonlyArray<string> = P.isUndefined(noIndex) ? [] : noIndex
    const refs = pipe(withDefined([], base), withDefined(head), A.appendAll(options.pathspec), A.appendAll(compared))
    yield* rejectOptionLikeRefs(cwd, refs)
    yield* rejectNonNaturalNumber(cwd, "a unified context size", options.unified)
    yield* rejectRenameScore(cwd, findRenames)
    yield* rejectCombination(cwd, {
      refused: P.isNotUndefined(head) && P.isUndefined(base),
      args: ["head"],
      detail: "diffPatch needs a base for a head"
    })
    yield* rejectCombination(cwd, {
      refused: options.noRenames && P.isNotUndefined(findRenames),
      args: ["--no-renames", "--find-renames"],
      detail: "diffPatch cannot combine noRenames with findRenames"
    })
    yield* rejectCombination(cwd, {
      refused:
        P.isNotUndefined(noIndex) &&
        (P.isNotUndefined(base) || options.cached || A.isReadonlyArrayNonEmpty(options.pathspec)),
      args: ["--no-index"],
      detail: "diffPatch noIndex compares two files and takes no base, head, cached or pathspec"
    })
  })
)

/** The arms every classified run shares: not a repository, and a failure that is its own error. */
const repositoryFailureArms = (cwd: string): RepositoryArms => ({
  NotARepository: () => Effect.fail(NotARepositoryError.make({ cwd })),
  Failure: (classified) => Effect.fail(classified.error)
})

/** The arms every classified run shares. */
interface RepositoryArms {
  readonly NotARepository: () => Effect.Effect<never, NotARepositoryError>
  readonly Failure: (classified: { readonly error: GitCommandError }) => Effect.Effect<never, GitCommandError>
}

/** The shared arms plus an unknown ref. */
interface RefArms extends RepositoryArms {
  readonly UnknownRef: () => Effect.Effect<never, UnknownRefError>
}

/** The shared arms plus an unknown ref, which fails naming `ref`. */
const refFailureArms: {
  (ref: string): (cwd: string) => RefArms
  (cwd: string, ref: string): RefArms
} = dual(2, (cwd: string, ref: string): RefArms => ({
  ...repositoryFailureArms(cwd),
  UnknownRef: () => Effect.fail(UnknownRefError.make({ ref, cwd }))
}))

/** A parser's answer, or a `GitCommandError` naming the output it could not read. */
const failClosed: {
  (context: ParseContext): <A>(parsed: Result.Result<A, string>) => Effect.Effect<A, GitCommandError>
  <A>(parsed: Result.Result<A, string>, context: ParseContext): Effect.Effect<A, GitCommandError>
} = dual(2, <A>(parsed: Result.Result<A, string>, context: ParseContext): Effect.Effect<A, GitCommandError> =>
  Effect.fromResult(parsed).pipe(
    Effect.mapError((failure) =>
      GitCommandError.make({
        kind: GitCommandErrorKind.Enum.Failed,
        args: context.invocation.redactedArgs,
        cwd: context.cwd,
        stderr: "",
        detail: `unparseable ${context.what} output: ${failure}`
      })
    )
  )
)

/** A value given, or the fallback a member reads in its place. */
const givenOr: {
  (fallback: string): (value: string | undefined) => string
  (value: string | undefined, fallback: string): string
} = dual(2, (value: string | undefined, fallback: string): string => (P.isUndefined(value) ? fallback : value))

/** The empty list a member answers when git has nothing to read. */
const noEntries = <A>(): ReadonlyArray<A> => A.empty()

/** Reads one non-empty line per entry. */
const nonEmptyLines = (output: string): ReadonlyArray<string> => A.filter(Str.split("\n")(output), Str.isNonEmpty)

/** Where a run's failures point: its working directory and the ref an unknown-ref failure names. */
interface RunPlace {
  readonly cwd: string
  readonly refLabel: string
}

/** A run whose output a parser reads: an absent answer of a quiet run is read as empty output. */
interface ParsedRun<A> extends RunPlace {
  readonly kind: "Generic" | "Quiet"
  readonly parse: (output: string) => A
  readonly network: boolean
}

/** A run whose output a parser that can refuse reads. */
interface CheckedRun<A> extends RunPlace {
  readonly what: string
  readonly parse: (output: string) => Result.Result<A, string>
}

/** A config key to guard, with the file it names and the value it carries, whose spelling is never echoed. */
interface ConfigKeyGuard {
  readonly key: string
  readonly file: string | undefined
  readonly value: string | undefined
}

/** Which stash entry a member reads; absent means the newest. */
interface StashIndex {
  readonly index?: number | undefined
}

/** An absolute-path query: the member that asks, the answer's name and the invocation. */
interface PathQuery {
  readonly member: string
  readonly what: string
  readonly invocation: GitInvocation
}

/** The live members over one execution context: each guards its arguments, runs git once and classifies it. */
const makeShape = (execution: Execution): GitShape => {
  const { runFor, runForNetwork } = execution

  /** Runs a member whose answer is the run itself. */
  const runVoid: {
    (
      place: RunPlace
    ): (invocation: GitInvocation) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    (
      invocation: GitInvocation,
      place: RunPlace
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  } = dual(
    2,
    Effect.fnUntraced(function* (
      invocation: GitInvocation,
      place: RunPlace
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      const classified = yield* runFor(invocation, place.cwd, "Generic")
      return yield* Match.valueTags(classified, {
        Success: () => Effect.void,
        ...refFailureArms(place.cwd, place.refLabel)
      })
    })
  )

  /** Runs a member whose output a parser reads. */
  const runParsed: {
    <A>(
      run: ParsedRun<A>
    ): (invocation: GitInvocation) => Effect.Effect<A, GitCommandError | NotARepositoryError | UnknownRefError>
    <A>(
      invocation: GitInvocation,
      run: ParsedRun<A>
    ): Effect.Effect<A, GitCommandError | NotARepositoryError | UnknownRefError>
  } = dual(
    2,
    Effect.fnUntraced(function* <A>(
      invocation: GitInvocation,
      run: ParsedRun<A>
    ): Effect.fn.Return<A, GitCommandError | NotARepositoryError | UnknownRefError> {
      const runner = run.network ? runForNetwork : runFor
      const classified = yield* runner(invocation, run.cwd, run.kind)
      return yield* Match.valueTags(classified, {
        Success: (success) => Effect.succeed(run.parse(success.output)),
        Absent: () => Effect.succeed(run.parse("")),
        ...refFailureArms(run.cwd, run.refLabel)
      })
    })
  )

  /** Runs a member whose output a parser that can refuse reads; a refusal fails closed. */
  const runParsedChecked: {
    <A>(
      run: CheckedRun<A>
    ): (invocation: GitInvocation) => Effect.Effect<A, GitCommandError | NotARepositoryError | UnknownRefError>
    <A>(
      invocation: GitInvocation,
      run: CheckedRun<A>
    ): Effect.Effect<A, GitCommandError | NotARepositoryError | UnknownRefError>
  } = dual(
    2,
    Effect.fnUntraced(function* <A>(
      invocation: GitInvocation,
      run: CheckedRun<A>
    ): Effect.fn.Return<A, GitCommandError | NotARepositoryError | UnknownRefError> {
      const parsed = yield* runParsed(invocation, {
        cwd: run.cwd,
        refLabel: run.refLabel,
        kind: "Generic",
        parse: run.parse,
        network: false
      })
      return yield* failClosed(parsed, { invocation, cwd: run.cwd, what: run.what })
    })
  )

  /** Runs a member whose answer is a NUL-separated path list. */
  const collectPaths: {
    (
      place: RunPlace
    ): (
      invocation: GitInvocation
    ) => Effect.Effect<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError>
    (
      invocation: GitInvocation,
      place: RunPlace
    ): Effect.Effect<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError>
  } = dual(
    2,
    (
      invocation: GitInvocation,
      place: RunPlace
    ): Effect.Effect<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError> =>
      runParsed(invocation, {
        cwd: place.cwd,
        refLabel: place.refLabel,
        kind: "Generic",
        parse: parseNulSeparated,
        network: false
      })
  )

  const show: GitShape["show"] = dual(
    3,
    Effect.fn("Git.show")(function* (
      cwd: string,
      ref: string,
      path: string
    ): Effect.fn.Return<O.Option<string>, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, [ref])
      const invocation = GitCommand.show(ref, path)
      const classified = yield* runFor(invocation, cwd, "Show")
      return yield* Match.valueTags(classified, {
        Success: (success) => Effect.succeedSome(success.output),
        Absent: () => Effect.succeedNone,
        ...refFailureArms(cwd, ref)
      })
    })
  )

  const lsTree: GitShape["lsTree"] = dual(
    3,
    Effect.fn("Git.lsTree")(function* (
      cwd: string,
      ref: string,
      options: GitLsTreeOptions
    ): Effect.fn.Return<ReadonlyArray<LsTreeEntry>, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, [ref])
      const invocation = GitCommand.lsTree(ref, options)
      const classified = yield* runFor(invocation, cwd, "Generic")
      return yield* Match.valueTags(classified, {
        Success: (success) => parseLsTree(success.output).pipe(failClosed({ invocation, cwd, what: "ls-tree" })),
        ...refFailureArms(cwd, ref)
      })
    })
  )

  const refExists: GitShape["refExists"] = dual(
    2,
    Effect.fn("Git.refExists")(function* (
      cwd: string,
      ref: string
    ): Effect.fn.Return<boolean, GitCommandError | NotARepositoryError> {
      yield* rejectOptionLikeRefs(cwd, [ref])
      const invocation = GitCommand.refExists(ref)
      const classified = yield* runFor(invocation, cwd, "RefExists")
      return yield* Match.valueTags(classified, {
        Success: () => Effect.succeed(true),
        RefMissing: () => Effect.succeed(false),
        ...repositoryFailureArms(cwd),
        UnknownRef: () => Effect.succeed(false)
      })
    })
  )

  const mergeBase: GitShape["mergeBase"] = dual(
    3,
    Effect.fn("Git.mergeBase")(function* (
      cwd: string,
      a: string,
      b: string
    ): Effect.fn.Return<string, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, [a, b])
      const invocation = GitCommand.mergeBase(a, b)
      const classified = yield* runFor(invocation, cwd, "Generic")
      return yield* Match.valueTags(classified, {
        Success: (success) => Effect.succeed(trimmed(success.output)),
        ...refFailureArms(cwd, `${a}...${b}`)
      })
    })
  )

  const mergeBaseOption: GitShape["mergeBaseOption"] = dual(
    3,
    Effect.fn("Git.mergeBaseOption")(function* (
      cwd: string,
      a: string,
      b: string
    ): Effect.fn.Return<O.Option<string>, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, [a, b])
      const invocation = GitCommand.mergeBase(a, b)
      const classified = yield* runFor(invocation, cwd, "Quiet")
      return yield* Match.valueTags(classified, {
        Success: (success) => Effect.succeedSome(trimmed(success.output)),
        Absent: () => Effect.succeedNone,
        ...refFailureArms(cwd, `${a}...${b}`)
      })
    })
  )

  const mergeTree: GitShape["mergeTree"] = dual(
    3,
    Effect.fn("Git.mergeTree")(function* (
      cwd: string,
      base: string,
      head: string
    ): Effect.fn.Return<MergeTreeResult, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, [base, head])
      const invocation = GitCommand.mergeTree(base, head)
      const context: ParseContext = { invocation, cwd, what: "merge-tree" }
      const classified = yield* runFor(invocation, cwd, "Differs")
      return yield* Match.valueTags(classified, {
        Success: (success) => parseMergeTree(success.output, false).pipe(failClosed(context)),
        Differs: (differs) => parseMergeTree(differs.output, true).pipe(failClosed(context)),
        ...refFailureArms(cwd, `${base}...${head}`)
      })
    })
  )

  const isAncestor: GitShape["isAncestor"] = dual(
    3,
    Effect.fn("Git.isAncestor")(function* (
      cwd: string,
      ancestor: string,
      descendant: string
    ): Effect.fn.Return<boolean, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, [ancestor, descendant])
      const invocation = GitCommand.isAncestor(ancestor, descendant)
      const classified = yield* runFor(invocation, cwd, "Quiet")
      return yield* Match.valueTags(classified, {
        Success: () => Effect.succeed(true),
        Absent: () => Effect.succeed(false),
        ...refFailureArms(cwd, `${ancestor}...${descendant}`)
      })
    })
  )
  const changedFiles: GitShape["changedFiles"] = dual(
    2,
    Effect.fn("Git.changedFiles")(function* (
      cwd: string,
      options: GitChangedFilesOptions & { readonly base: string }
    ): Effect.fn.Return<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError> {
      const pathspec = P.isUndefined(options.pathspec) ? A.empty<string>() : options.pathspec
      yield* rejectOptionLikeRefs(cwd, A.appendAll([options.base, options.head], pathspec))
      yield* rejectDiffFilter(cwd, options.diffFilter)
      const range = options.twoDot === true ? `${options.base}..${options.head}` : `${options.base}...${options.head}`
      return yield* collectPaths(GitCommand.changedFiles(options.base, options), { cwd, refLabel: range })
    })
  )

  /** Refuses working-diff options git would misread, before any spawn. */
  const rejectWorkingDiff: {
    (options: GitWorkingDiffOptions): (cwd: string) => Effect.Effect<void, GitCommandError>
    (cwd: string, options: GitWorkingDiffOptions): Effect.Effect<void, GitCommandError>
  } = dual(
    2,
    Effect.fnUntraced(function* (cwd: string, options: GitWorkingDiffOptions): Effect.fn.Return<void, GitCommandError> {
      const pathspec = P.isUndefined(options.pathspec) ? A.empty<string>() : options.pathspec
      yield* rejectOptionLikeRefs(cwd, A.appendAll(withDefined([], options.head), pathspec))
      yield* rejectDiffFilter(cwd, options.diffFilter)
    })
  )

  const unstagedChanges: GitShape["unstagedChanges"] = dual(
    2,
    Effect.fn("Git.unstagedChanges")(function* (
      cwd: string,
      options: GitWorkingDiffOptions
    ): Effect.fn.Return<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectWorkingDiff(cwd, options)
      return yield* collectPaths(GitCommand.unstagedChanges(options), {
        cwd,
        refLabel: givenOr(options.head, "working tree")
      })
    })
  )

  const stagedChanges: GitShape["stagedChanges"] = dual(
    2,
    Effect.fn("Git.stagedChanges")(function* (
      cwd: string,
      options: GitWorkingDiffOptions
    ): Effect.fn.Return<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectWorkingDiff(cwd, options)
      return yield* collectPaths(GitCommand.stagedChanges(options), {
        cwd,
        refLabel: givenOr(options.head, "working tree")
      })
    })
  )

  const untrackedFiles: GitShape["untrackedFiles"] = dual(
    2,
    Effect.fn("Git.untrackedFiles")(function* (
      cwd: string,
      options: GitUntrackedFilesOptions
    ): Effect.fn.Return<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, P.isUndefined(options.pathspec) ? A.empty<string>() : options.pathspec)
      return yield* collectPaths(GitCommand.untrackedFiles(options), { cwd, refLabel: "working tree" })
    })
  )

  const workingChanges: GitShape["workingChanges"] = dual(
    2,
    Effect.fn("Git.workingChanges")(function* (
      cwd: string,
      options: { readonly relative?: boolean | undefined }
    ): Effect.fn.Return<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError> {
      const unstaged = yield* unstagedChanges(cwd, options)
      const staged = yield* stagedChanges(cwd, options)
      const untracked = yield* untrackedFiles(cwd, options)
      return pipe(unstaged, A.appendAll(staged), A.appendAll(untracked), A.dedupe)
    })
  )

  const nameStatus: GitShape["nameStatus"] = dual(
    2,
    Effect.fn("Git.nameStatus")(function* (
      cwd: string,
      options: GitNameStatusOptions & { readonly base: string }
    ): Effect.fn.Return<ReadonlyArray<NameStatusEntry>, GitCommandError | NotARepositoryError | UnknownRefError> {
      const { base, head, findRenames } = options
      const pathspec = P.isUndefined(options.pathspec) ? A.empty<string>() : options.pathspec
      yield* rejectOptionLikeRefs(cwd, A.appendAll(withDefined([base], head), pathspec))
      yield* rejectRenameScore(cwd, findRenames)
      yield* rejectDiffFilter(cwd, options.diffFilter)
      yield* rejectCombination(cwd, {
        refused: options.noRenames === true && P.isNotUndefined(findRenames),
        args: ["--no-renames", "--find-renames"],
        detail: "nameStatus cannot combine noRenames with findRenames"
      })
      const invocation = GitCommand.nameStatus(base, options)
      const separator = options.twoDot === true ? ".." : "..."
      const refLabel = P.isUndefined(head) ? base : `${base}${separator}${head}`
      const classified = yield* runFor(invocation, cwd, "Generic")
      return yield* Match.valueTags(classified, {
        Success: (success) =>
          parseNameStatus(success.output).pipe(failClosed({ invocation, cwd, what: "name-status" })),
        ...refFailureArms(cwd, refLabel)
      })
    })
  )

  const revParse: GitShape["revParse"] = dual(
    3,
    Effect.fn("Git.revParse")(function* (
      cwd: string,
      ref: string,
      options: GitRevParseOptions
    ): Effect.fn.Return<string, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, [ref])
      const plain = P.isUndefined(options.peel) && P.isUndefined(options.quiet)
      const invocation = plain ? GitCommand.revParse(ref) : GitCommand.revParse(ref, options)
      const classified = yield* runFor(invocation, cwd, "RevParse")
      return yield* Match.valueTags(classified, {
        Success: (success) => Effect.succeed(trimmed(success.output)),
        ...refFailureArms(cwd, ref)
      })
    })
  )

  const checkout: GitShape["checkout"] = dual(
    3,
    Effect.fn("Git.checkout")(function* (
      cwd: string,
      ref: string,
      options: GitCheckoutOptions
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, [ref])
      return yield* runVoid(GitCommand.checkout(ref, options), { cwd, refLabel: ref })
    })
  )

  const reset: GitShape["reset"] = dual(
    2,
    Effect.fn("Git.reset")(function* (
      cwd: string,
      options: GitResetOptions
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, withDefined([], options.ref))
      return yield* runVoid(GitCommand.reset(options), { cwd, refLabel: givenOr(options.ref, "HEAD") })
    })
  )

  const clean: GitShape["clean"] = dual(
    2,
    Effect.fn("Git.clean")(function* (
      cwd: string,
      options: GitCleanOptions
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      return yield* runVoid(GitCommand.clean(options), { cwd, refLabel: "working tree" })
    })
  )

  const restore: GitShape["restore"] = dual(
    3,
    Effect.fn("Git.restore")(function* (
      cwd: string,
      paths: ReadonlyArray<string>,
      options: GitRestoreOptions
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, withDefined([], options.source))
      return yield* runVoid(GitCommand.restore(paths, options), {
        cwd,
        refLabel: givenOr(options.source, "working tree")
      })
    })
  )

  const branchCreate: GitShape["branchCreate"] = dual(
    3,
    Effect.fn("Git.branchCreate")(function* (
      cwd: string,
      name: string,
      options: GitBranchCreateOptions
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, withDefined([name], options.startPoint))
      return yield* runVoid(GitCommand.branchCreate(name, options), {
        cwd,
        refLabel: givenOr(options.startPoint, name)
      })
    })
  )

  const branchDelete: GitShape["branchDelete"] = dual(
    3,
    Effect.fn("Git.branchDelete")(function* (
      cwd: string,
      name: string,
      options: GitForceOptions
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, [name])
      return yield* runVoid(GitCommand.branchDelete(name, options), { cwd, refLabel: name })
    })
  )

  const isShallow: GitShape["isShallow"] = Effect.fn("Git.isShallow")(function* (
    cwd: string
  ): Effect.fn.Return<boolean, GitCommandError | NotARepositoryError | UnknownRefError> {
    return yield* runParsed(GitCommand.isShallow(), {
      cwd,
      refLabel: "HEAD",
      kind: "Generic",
      parse: (output) => trimmed(output) === "true",
      network: false
    })
  })

  const fetchUnshallow: GitShape["fetchUnshallow"] = dual(
    2,
    Effect.fn("Git.fetchUnshallow")(function* (
      cwd: string,
      options: { readonly remote?: string | undefined }
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      const remote = givenOr(options.remote, "origin")
      yield* rejectOptionLikeRefs(cwd, [remote])
      const classified = yield* runForNetwork(GitCommand.fetchUnshallow(remote), cwd, "Generic")
      return yield* Match.valueTags(classified, {
        Success: () => Effect.void,
        ...refFailureArms(cwd, "--unshallow")
      })
    })
  )

  const fetch: GitShape["fetch"] = dual(
    2,
    Effect.fn("Git.fetch")(function* (
      cwd: string,
      options: GitFetchOptions & { readonly remote?: string | undefined }
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      const { depth, ref } = options
      const remote = givenOr(options.remote, "origin")
      const refLabel = givenOr(ref, "(configured refspecs)")
      yield* rejectOptionLikeRefs(cwd, withDefined([remote], ref))
      yield* rejectNonNaturalNumber(cwd, "a fetch depth", depth)
      yield* rejectCombination(cwd, {
        refused: options.tag === true && P.isUndefined(ref),
        args: ["tag"],
        detail: "fetch needs a ref to fetch as a tag"
      })
      yield* rejectCombination(cwd, {
        refused: options.unshallow === true && P.isNotUndefined(depth),
        args: ["--unshallow", "--depth", String(depth)],
        detail: "fetch cannot combine unshallow with depth (git rejects the pair)"
      })
      const classified = yield* runForNetwork(GitCommand.fetch(remote, options), cwd, "Generic")
      return yield* Match.valueTags(classified, {
        Success: () => Effect.void,
        ...refFailureArms(cwd, refLabel)
      })
    })
  )

  const fetchAny: GitShape["fetchAny"] = dual(
    2,
    Effect.fn("Git.fetchAny")(function* (
      cwd: string,
      options: {
        readonly ref: string
        readonly remote?: string | undefined
        readonly depth?: number | undefined
        readonly prune?: boolean | undefined
      }
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      return yield* fetch(cwd, { ...options, tag: true }).pipe(
        Effect.catchTag(["UnknownRefError", "GitCommandError"], (error) =>
          GitCommandError.is(error) && GitCommandErrorKind.is.Refused(error.kind)
            ? Effect.fail(error)
            : fetch(cwd, options)
        )
      )
    })
  )

  const submoduleUpdate: GitShape["submoduleUpdate"] = dual(
    2,
    Effect.fn("Git.submoduleUpdate")(function* (
      cwd: string,
      options: GitSubmoduleUpdateOptions
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectNonNaturalNumber(cwd, "a submodule update depth", options.depth)
      const classified = yield* runForNetwork(GitCommand.submoduleUpdate(options), cwd, "Generic")
      return yield* Match.valueTags(classified, {
        Success: () => Effect.void,
        ...refFailureArms(cwd, "submodule update")
      })
    })
  )

  const submoduleAdd: GitShape["submoduleAdd"] = dual(
    2,
    Effect.fn("Git.submoduleAdd")(function* (
      cwd: string,
      options: GitSubmoduleAddOptions & { readonly url: string }
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectNonNaturalNumber(cwd, "a submodule add depth", options.depth)
      const classified = yield* runForNetwork(GitCommand.submoduleAdd(options.url, options), cwd, "Generic")
      return yield* Match.valueTags(classified, {
        Success: () => Effect.void,
        ...refFailureArms(cwd, options.path)
      })
    })
  )

  const sparseCheckoutSet: GitShape["sparseCheckoutSet"] = dual(
    3,
    Effect.fn("Git.sparseCheckoutSet")(function* (
      cwd: string,
      patterns: ReadonlyArray<string>,
      options: { readonly cone: boolean }
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, patterns)
      return yield* runVoid(GitCommand.sparseCheckoutSet(patterns, options.cone), { cwd, refLabel: "sparse-checkout" })
    })
  )

  /** Refuses a config key or file git would parse as an option, and a value without naming it. */
  const guardConfigKey: {
    (key: ConfigKeyGuard): (cwd: string) => Effect.Effect<void, GitCommandError>
    (cwd: string, key: ConfigKeyGuard): Effect.Effect<void, GitCommandError>
  } = dual(
    2,
    Effect.fnUntraced(function* (cwd: string, key: ConfigKeyGuard): Effect.fn.Return<void, GitCommandError> {
      yield* rejectOptionLikeRefs(cwd, withDefined([key.key], key.file))
      yield* rejectOptionLikeSecrets(cwd, withDefined([], key.value))
    })
  )

  const configSet: GitShape["configSet"] = dual(
    4,
    Effect.fn("Git.configSet")(function* (
      cwd: string,
      key: string,
      value: string,
      options: { readonly file?: string | undefined; readonly add?: boolean | undefined }
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* guardConfigKey(cwd, { key, file: options.file, value })
      return yield* runVoid(GitCommand.configSet(key, { ...options, value }), { cwd, refLabel: key })
    })
  )

  const add: GitShape["add"] = dual(
    3,
    Effect.fn("Git.add")(function* (
      cwd: string,
      paths: ReadonlyArray<string>,
      options: GitAddOptions
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      return yield* runVoid(GitCommand.add(paths, options), { cwd, refLabel: "working tree" })
    })
  )

  const defaultBranch: GitShape["defaultBranch"] = dual(
    2,
    Effect.fn("Git.defaultBranch")(function* (
      cwd: string,
      options: { readonly remote?: string | undefined }
    ): Effect.fn.Return<O.Option<string>, GitCommandError | NotARepositoryError | UnknownRefError> {
      const remote = givenOr(options.remote, "origin")
      const prefix = `${remote}/`
      yield* rejectOptionLikeRefs(cwd, [remote])
      const classified = yield* runFor(GitCommand.defaultBranch(remote), cwd, "Quiet")
      return yield* Match.valueTags(classified, {
        Success: (success) => {
          const short = trimmed(success.output)
          return Effect.succeedSome(Str.startsWith(prefix)(short) ? Str.slice(prefix.length)(short) : short)
        },
        Absent: () => Effect.succeedNone,
        ...refFailureArms(cwd, `refs/remotes/${remote}/HEAD`)
      })
    })
  )

  const currentBranch: GitShape["currentBranch"] = dual(
    2,
    Effect.fn("Git.currentBranch")(function* (
      cwd: string,
      options: { readonly mode?: CurrentBranchMode | undefined }
    ): Effect.fn.Return<O.Option<string>, GitCommandError | NotARepositoryError | UnknownRefError> {
      return yield* runParsed(GitCommand.currentBranch(options.mode), {
        cwd,
        refLabel: "HEAD",
        kind: "Generic",
        parse: (output) => {
          const name = trimmed(output)
          return name === "HEAD" || Str.isEmpty(name) ? O.none() : O.some(name)
        },
        network: false
      })
    })
  )

  const repoRoot: GitShape["repoRoot"] = Effect.fn("Git.repoRoot")(function* (
    cwd: string
  ): Effect.fn.Return<string, GitCommandError | NotARepositoryError | UnknownRefError> {
    return yield* runParsed(GitCommand.repoRoot(), {
      cwd,
      refLabel: "working tree",
      kind: "Generic",
      parse: trimmed,
      network: false
    })
  })

  /** Runs a `--path-format=absolute` query and refuses an answer an old git printed back unread. */
  const absolutePathQuery: {
    (query: PathQuery): (cwd: string) => Effect.Effect<string, GitCommandError | NotARepositoryError>
    (cwd: string, query: PathQuery): Effect.Effect<string, GitCommandError | NotARepositoryError>
  } = dual(
    2,
    Effect.fnUntraced(function* (
      cwd: string,
      query: PathQuery
    ): Effect.fn.Return<string, GitCommandError | NotARepositoryError> {
      const { invocation, member, what } = query
      const classified = yield* runFor(invocation, cwd, "Generic")
      return yield* Match.valueTags(classified, {
        Success: (success) => {
          const answer = Str.replace(/\n$/, "")(success.output)
          return isOptionLike(answer)
            ? Effect.fail(
                GitCommandError.make({
                  kind: GitCommandErrorKind.Enum.Failed,
                  args: invocation.redactedArgs,
                  cwd,
                  stderr: "",
                  detail: `unparseable ${what} output (--path-format needs git 2.31 or later): ${quoteJson(answer)}`
                })
              )
            : Effect.succeed(answer)
        },
        UnknownRef: () =>
          Effect.die(GitInvariantError.make({ message: `${member}: unexpected classification UnknownRef` })),
        ...repositoryFailureArms(cwd)
      })
    })
  )

  const commonDir: GitShape["commonDir"] = Effect.fn("Git.commonDir")(function* (
    cwd: string
  ): Effect.fn.Return<string, GitCommandError | NotARepositoryError> {
    return yield* absolutePathQuery(cwd, {
      member: "Git.commonDir",
      what: "common-dir",
      invocation: GitCommand.commonDir()
    })
  })

  const gitDir: GitShape["gitDir"] = dual(
    2,
    Effect.fn("Git.gitDir")(function* (
      cwd: string,
      options: { readonly path?: string | undefined }
    ): Effect.fn.Return<string, GitCommandError | NotARepositoryError> {
      const { path } = options
      yield* rejectOptionLikeRefs(cwd, withDefined([], path))
      return yield* absolutePathQuery(cwd, {
        member: "Git.gitDir",
        what: P.isUndefined(path) ? "git-dir" : "git-path",
        invocation: GitCommand.gitDir(path)
      })
    })
  )

  const configGet: GitShape["configGet"] = dual(
    3,
    Effect.fn("Git.configGet")(function* (
      cwd: string,
      key: string,
      options: GitConfigScopeOptions
    ): Effect.fn.Return<O.Option<string>, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, [key])
      const classified = yield* runFor(GitCommand.configGet(key, options), cwd, "Quiet")
      return yield* Match.valueTags(classified, {
        Success: (success) => Effect.succeedSome(trimmed(success.output)),
        Absent: () => Effect.succeedNone,
        ...refFailureArms(cwd, key)
      })
    })
  )

  const remoteUrl: GitShape["remoteUrl"] = dual(
    2,
    Effect.fn("Git.remoteUrl")(function* (
      cwd: string,
      options: GitRemoteUrlOptions
    ): Effect.fn.Return<O.Option<string>, GitCommandError | NotARepositoryError | UnknownRefError> {
      const remote = givenOr(options.remote, "origin")
      yield* rejectOptionLikeRefs(cwd, [remote])
      const classified = yield* runFor(GitCommand.remoteUrl({ ...options, remote }), cwd, "NoSuchRemote")
      return yield* Match.valueTags(classified, {
        Success: (success) => Effect.succeedSome(trimmed(success.output)),
        Absent: () => Effect.succeedNone,
        ...refFailureArms(cwd, remote)
      })
    })
  )

  const commitInfo: GitShape["commitInfo"] = dual(
    2,
    Effect.fn("Git.commitInfo")(function* (
      cwd: string,
      options: { readonly ref?: string | undefined }
    ): Effect.fn.Return<CommitInfo, GitCommandError | NotARepositoryError | UnknownRefError> {
      const target = givenOr(options.ref, "HEAD")
      yield* rejectOptionLikeRefs(cwd, [target])
      const invocation = GitCommand.commitInfo(target)
      const classified = yield* runFor(invocation, cwd, "Generic")
      return yield* Match.valueTags(classified, {
        Success: (success) =>
          parseCommitInfo(success.output).pipe(
            Result.fromOption(() => "expected two NUL separators and a valid signature status"),
            failClosed({ invocation, cwd, what: "commitInfo" })
          ),
        ...refFailureArms(cwd, target)
      })
    })
  )
  const log: GitShape["log"] = dual(
    2,
    Effect.fn("Git.log")(function* (
      cwd: string,
      options: LogOptions
    ): Effect.fn.Return<ReadonlyArray<CommitLogEntry>, GitCommandError | NotARepositoryError | UnknownRefError> {
      const { findRenames, nameStatus, paths, revisions } = options
      yield* rejectOptionLikeRefs(cwd, revisions)
      yield* rejectNonNaturalNumber(cwd, "a log limit", options.limit)
      yield* rejectRenameScore(cwd, findRenames)
      yield* rejectDiffFilter(cwd, options.diffFilter)
      yield* rejectCombination(cwd, {
        refused: options.omitPaths && nameStatus,
        args: ["--name-status"],
        detail: "log cannot read name-status changes while omitting paths"
      })
      yield* rejectCombination(cwd, {
        refused: options.noRenames && P.isNotUndefined(findRenames),
        args: ["--no-renames", "--find-renames"],
        detail: "log cannot combine noRenames with findRenames"
      })
      const invocation = GitCommand.log(options)
      if (options.follow && paths.length !== 1) {
        return yield* Effect.fail(
          refusedIn(cwd, {
            args: invocation.redactedArgs,
            detail: `refused --follow: git follows exactly one path, received ${paths.length}`
          })
        )
      }
      const parse = parseLogFor({ nameStatus, includeBody: options.includeBody })
      const classified = yield* runFor(invocation, cwd, "Log")
      return yield* Match.valueTags(classified, {
        Success: (success) => parse(success.output).pipe(failClosed({ invocation, cwd, what: "log" })),
        Absent: () => Effect.succeed(noEntries<CommitLogEntry>()),
        ...repositoryFailureArms(cwd),
        UnknownRef: () =>
          A.isReadonlyArrayNonEmpty(revisions)
            ? Effect.fail(UnknownRefError.make({ ref: A.join(revisions, " "), cwd }))
            : Effect.succeed(noEntries<CommitLogEntry>())
      })
    })
  )

  const status: GitShape["status"] = dual(
    2,
    Effect.fn("Git.status")(function* (
      cwd: string,
      options: GitStatusOptions
    ): Effect.fn.Return<ReadonlyArray<StatusEntry>, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, P.isUndefined(options.pathspec) ? A.empty<string>() : options.pathspec)
      return yield* runParsedChecked(GitCommand.status(options), {
        cwd,
        refLabel: "working tree",
        what: "status",
        parse: parseStatus
      })
    })
  )

  const submoduleStatus: GitShape["submoduleStatus"] = dual(
    2,
    Effect.fn("Git.submoduleStatus")(function* (
      cwd: string,
      options: GitSubmodulePathsOptions
    ): Effect.fn.Return<ReadonlyArray<SubmoduleStatusEntry>, GitCommandError | NotARepositoryError | UnknownRefError> {
      return yield* runParsed(GitCommand.submoduleStatus(options), {
        cwd,
        refLabel: "submodule status",
        kind: "Generic",
        parse: parseSubmoduleStatus,
        network: false
      })
    })
  )

  const submoduleInit: GitShape["submoduleInit"] = dual(
    2,
    Effect.fn("Git.submoduleInit")(function* (
      cwd: string,
      options: { readonly paths?: ReadonlyArray<string> | undefined }
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      return yield* runVoid(GitCommand.submoduleInit(options.paths), { cwd, refLabel: "submodule init" })
    })
  )

  const submoduleDeinit: GitShape["submoduleDeinit"] = dual(
    2,
    Effect.fn("Git.submoduleDeinit")(function* (
      cwd: string,
      options: GitSubmoduleDeinitOptions & { readonly paths?: ReadonlyArray<string> | undefined }
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      const paths = P.isUndefined(options.paths) ? A.empty<string>() : options.paths
      yield* rejectCombination(cwd, {
        refused: options.all !== true && A.isReadonlyArrayEmpty(paths),
        args: ["submodule", "deinit"],
        detail: "submoduleDeinit needs either paths or all: true"
      })
      return yield* runVoid(GitCommand.submoduleDeinit(paths, options), { cwd, refLabel: "submodule deinit" })
    })
  )

  const submoduleSync: GitShape["submoduleSync"] = dual(
    2,
    Effect.fn("Git.submoduleSync")(function* (
      cwd: string,
      options: GitSubmodulePathsOptions
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      return yield* runVoid(GitCommand.submoduleSync(options), { cwd, refLabel: "submodule sync" })
    })
  )

  const submoduleSetUrl: GitShape["submoduleSetUrl"] = dual(
    3,
    Effect.fn("Git.submoduleSetUrl")(function* (
      cwd: string,
      path: string,
      url: string
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      return yield* runVoid(GitCommand.submoduleSetUrl(path, url), { cwd, refLabel: path })
    })
  )

  const submoduleSetBranch: GitShape["submoduleSetBranch"] = dual(
    3,
    Effect.fn("Git.submoduleSetBranch")(function* (
      cwd: string,
      path: string,
      options: GitSubmoduleSetBranchOptions
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, withDefined([], options.branch))
      return yield* runVoid(GitCommand.submoduleSetBranch(path, options), {
        cwd,
        refLabel: givenOr(options.branch, path)
      })
    })
  )

  const submoduleAbsorbgitdirs: GitShape["submoduleAbsorbgitdirs"] = dual(
    2,
    Effect.fn("Git.submoduleAbsorbgitdirs")(function* (
      cwd: string,
      options: { readonly paths?: ReadonlyArray<string> | undefined }
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      return yield* runVoid(GitCommand.submoduleAbsorbgitdirs(options.paths), {
        cwd,
        refLabel: "submodule absorbgitdirs"
      })
    })
  )

  const submoduleForeach: GitShape["submoduleForeach"] = dual(
    3,
    Effect.fn("Git.submoduleForeach")(function* (
      cwd: string,
      command: string,
      options: GitSubmoduleForeachOptions
    ): Effect.fn.Return<string, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, [command])
      return yield* runParsed(GitCommand.submoduleForeach(command, options), {
        cwd,
        refLabel: "submodule foreach",
        kind: "Generic",
        parse: identity,
        network: false
      })
    })
  )

  const lsRemote: GitShape["lsRemote"] = dual(
    3,
    Effect.fn("Git.lsRemote")(function* (
      cwd: string,
      remote: string,
      options: GitLsRemoteOptions
    ): Effect.fn.Return<ReadonlyArray<LsRemoteEntry>, GitCommandError | NotARepositoryError | UnknownRefError> {
      const patterns = P.isUndefined(options.patterns) ? A.empty<string>() : options.patterns
      yield* rejectOptionLikeRefs(cwd, A.prepend(patterns, remote))
      return yield* runParsed(GitCommand.lsRemote(remote, options), {
        cwd,
        refLabel: "ls-remote",
        kind: "Generic",
        parse: parseLsRemote,
        network: true
      })
    })
  )

  const remoteAdd: GitShape["remoteAdd"] = dual(
    3,
    Effect.fn("Git.remoteAdd")(function* (
      cwd: string,
      name: string,
      url: string
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, [name, url])
      return yield* runVoid(GitCommand.remoteAdd(name, url), { cwd, refLabel: name })
    })
  )

  const remoteRemove: GitShape["remoteRemove"] = dual(
    2,
    Effect.fn("Git.remoteRemove")(function* (
      cwd: string,
      name: string
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, [name])
      return yield* runVoid(GitCommand.remoteRemove(name), { cwd, refLabel: name })
    })
  )

  const remoteSetUrl: GitShape["remoteSetUrl"] = dual(
    3,
    Effect.fn("Git.remoteSetUrl")(function* (
      cwd: string,
      name: string,
      url: string
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, [name, url])
      return yield* runVoid(GitCommand.remoteSetUrl(name, url), { cwd, refLabel: name })
    })
  )

  const stashPush: GitShape["stashPush"] = dual(
    2,
    Effect.fn("Git.stashPush")(function* (
      cwd: string,
      options: GitStashPushOptions
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      return yield* runVoid(GitCommand.stashPush(options), { cwd, refLabel: "stash" })
    })
  )

  /** Pops or applies a stash entry: a conflict or a dirty worktree fails with its own error. */
  const stashRestore: {
    (member: string): (invocation: (index?: number) => GitInvocation) => GitShape["stashPop"]
    (invocation: (index?: number) => GitInvocation, member: string): GitShape["stashPop"]
  } = dual(2, (invocation: (index?: number) => GitInvocation, member: string): GitShape["stashPop"] =>
    dual(
      2,
      Effect.fn(member)(function* (
        cwd: string,
        options: StashIndex
      ): Effect.fn.Return<
        void,
        GitCommandError | NotARepositoryError | UnknownRefError | MergeConflictError | DirtyWorktreeError
      > {
        yield* rejectNonNaturalNumber(cwd, "a stash index", options.index)
        const classified = yield* runFor(invocation(options.index), cwd, "Merge")
        return yield* Match.valueTags(classified, {
          Success: () => Effect.void,
          ...refFailureArms(cwd, "stash"),
          MergeConflict: () => Effect.fail(MergeConflictError.make({ cwd })),
          DirtyWorktree: () => Effect.fail(DirtyWorktreeError.make({ cwd }))
        })
      })
    )
  )

  const stashPop: GitShape["stashPop"] = stashRestore(GitCommand.stashPop, "Git.stashPop")

  const stashApply: GitShape["stashApply"] = stashRestore(GitCommand.stashApply, "Git.stashApply")

  const stashDrop: GitShape["stashDrop"] = dual(
    2,
    Effect.fn("Git.stashDrop")(function* (
      cwd: string,
      options: StashIndex
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectNonNaturalNumber(cwd, "a stash index", options.index)
      return yield* runVoid(GitCommand.stashDrop(options.index), { cwd, refLabel: "stash" })
    })
  )

  const stashList: GitShape["stashList"] = Effect.fn("Git.stashList")(function* (
    cwd: string
  ): Effect.fn.Return<ReadonlyArray<StashEntry>, GitCommandError | NotARepositoryError | UnknownRefError> {
    return yield* runParsed(GitCommand.stashList(), {
      cwd,
      refLabel: "stash",
      kind: "Generic",
      parse: parseStashList,
      network: false
    })
  })

  const branchList: GitShape["branchList"] = dual(
    2,
    Effect.fn("Git.branchList")(function* (
      cwd: string,
      options: GitBranchListOptions
    ): Effect.fn.Return<ReadonlyArray<BranchEntry>, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, withDefined([], options.contains))
      return yield* runParsed(GitCommand.branchList(options), {
        cwd,
        refLabel: givenOr(options.contains, "branches"),
        kind: "Generic",
        parse: parseBranchList,
        network: false
      })
    })
  )

  const tagCreate: GitShape["tagCreate"] = dual(
    3,
    Effect.fn("Git.tagCreate")(function* (
      cwd: string,
      name: string,
      options: GitTagCreateOptions
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, withDefined([name], options.ref))
      return yield* runVoid(GitCommand.tagCreate(name, options), { cwd, refLabel: givenOr(options.ref, name) })
    })
  )

  const tagDelete: GitShape["tagDelete"] = dual(
    2,
    Effect.fn("Git.tagDelete")(function* (
      cwd: string,
      name: string
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, [name])
      return yield* runVoid(GitCommand.tagDelete(name), { cwd, refLabel: name })
    })
  )

  const tagList: GitShape["tagList"] = dual(
    2,
    Effect.fn("Git.tagList")(function* (
      cwd: string,
      options: { readonly pattern?: string | undefined }
    ): Effect.fn.Return<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, withDefined([], options.pattern))
      return yield* runParsed(GitCommand.tagList(options.pattern), {
        cwd,
        refLabel: "tags",
        kind: "Generic",
        parse: nonEmptyLines,
        network: false
      })
    })
  )

  const localOnlyCommitCount: GitShape["localOnlyCommitCount"] = Effect.fn("Git.localOnlyCommitCount")(function* (
    cwd: string
  ): Effect.fn.Return<number, GitCommandError | NotARepositoryError | UnknownRefError> {
    return yield* runParsedChecked(GitCommand.localOnlyCommitCount(), {
      cwd,
      refLabel: "HEAD",
      what: "local-only commit count",
      parse: parseRevListCount
    })
  })

  const forEachRef: GitShape["forEachRef"] = dual(
    2,
    Effect.fn("Git.forEachRef")(function* (
      cwd: string,
      options: { readonly patterns?: ReadonlyArray<string> | undefined }
    ): Effect.fn.Return<ReadonlyArray<RefEntry>, GitCommandError | NotARepositoryError | UnknownRefError> {
      const patterns = P.isUndefined(options.patterns) ? A.empty<string>() : options.patterns
      yield* rejectOptionLikeRefs(cwd, patterns)
      return yield* runParsedChecked(GitCommand.forEachRef(patterns), {
        cwd,
        refLabel: "for-each-ref",
        what: "for-each-ref",
        parse: parseForEachRef
      })
    })
  )

  const upstream: GitShape["upstream"] = dual(
    2,
    Effect.fn("Git.upstream")(function* (
      cwd: string,
      branch: string
    ): Effect.fn.Return<O.Option<string>, GitCommandError | NotARepositoryError> {
      yield* rejectOptionLikeRefs(cwd, [branch])
      const invocation = GitCommand.upstream(branch)
      const classified = yield* runFor(invocation, cwd, "Generic")
      return yield* Match.valueTags(classified, {
        Success: (success) =>
          parseUpstream(success.output, `refs/heads/${branch}`).pipe(failClosed({ invocation, cwd, what: "upstream" })),
        UnknownRef: () =>
          Effect.die(GitInvariantError.make({ message: "Git.upstream: unexpected classification UnknownRef" })),
        ...repositoryFailureArms(cwd)
      })
    })
  )

  const revList: GitShape["revList"] = dual(
    3,
    Effect.fn("Git.revList")(function* (
      cwd: string,
      ref: string,
      options: GitRevListOptions
    ): Effect.fn.Return<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, [ref])
      yield* rejectNonNaturalNumber(cwd, "a rev-list limit", options.limit)
      return yield* runParsed(GitCommand.revList(ref, options), {
        cwd,
        refLabel: ref,
        kind: "Generic",
        parse: nonEmptyLines,
        network: false
      })
    })
  )

  const revListCount: GitShape["revListCount"] = dual(
    3,
    Effect.fn("Git.revListCount")(function* (
      cwd: string,
      range: string,
      options: GitFirstParentOptions
    ): Effect.fn.Return<number, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, [range])
      return yield* runParsedChecked(GitCommand.revListCount(range, options), {
        cwd,
        refLabel: range,
        what: "rev-list count",
        parse: parseRevListCount
      })
    })
  )

  const notesList: GitShape["notesList"] = dual(
    2,
    Effect.fn("Git.notesList")(function* (
      cwd: string,
      ref: string
    ): Effect.fn.Return<ReadonlyArray<NoteEntry>, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, [ref])
      return yield* runParsedChecked(GitCommand.notesList(ref), {
        cwd,
        refLabel: ref,
        what: "notes list",
        parse: parseNotesList
      })
    })
  )

  const replaceNotes: GitShape["replaceNotes"] = dual(
    4,
    Effect.fn("Git.replaceNotes")(function* (
      cwd: string,
      ref: string,
      notes: ReadonlyArray<NoteWrite>,
      commit: NotesCommit
    ): Effect.fn.Return<string, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, [ref])
      yield* rejectCombination(cwd, {
        refused: !Str.startsWith("refs/notes/")(ref),
        args: [ref],
        detail: "a notes ref must live under refs/notes/"
      })
      const objects = A.map(notes, (note) => note.object)
      yield* rejectCombination(cwd, {
        refused: !A.every(objects, isObjectId),
        args: [ref],
        detail: "every annotated object must be a full lowercase object id"
      })
      yield* rejectCombination(cwd, {
        refused: A.dedupe(objects).length !== objects.length,
        args: [ref],
        detail: "each object may carry at most one note"
      })
      yield* rejectCombination(cwd, {
        refused: A.some([commit.name, commit.email], (part) =>
          A.some(["<", ">", "\n"], (forbidden) => Str.includes(forbidden)(part))
        ),
        args: [ref],
        detail: "the notes commit identity may not contain '<', '>' or a newline"
      })
      yield* runVoid(GitCommand.replaceNotes(ref, notes, commit), { cwd, refLabel: ref })
      return yield* revParse(cwd, ref, {})
    })
  )

  const hashObject: GitShape["hashObject"] = dual(
    2,
    Effect.fn("Git.hashObject")(function* (
      cwd: string,
      content: string
    ): Effect.fn.Return<string, GitCommandError | NotARepositoryError> {
      const invocation = GitCommand.hashObject(content)
      const classified = yield* runFor(invocation, cwd, "Generic")
      return yield* Match.valueTags(classified, {
        Success: (success) => parseObjectId(success.output).pipe(failClosed({ invocation, cwd, what: "hash-object" })),
        UnknownRef: () =>
          Effect.die(GitInvariantError.make({ message: "Git.hashObject: unexpected classification UnknownRef" })),
        ...repositoryFailureArms(cwd)
      })
    })
  )

  const updateRef: GitShape["updateRef"] = dual(
    3,
    Effect.fn("Git.updateRef")(function* (
      cwd: string,
      ref: string,
      change: UpdateRefChange
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      const value = UpdateRefChange.match(change, {
        Create: (create) => create.create,
        Delete: (deleted) => deleted.delete
      })
      yield* rejectOptionLikeRefs(cwd, [ref, value])
      const format = yield* runFor(GitCommand.checkRefFormat(ref), cwd, "Quiet")
      yield* Match.valueTags(format, {
        Success: () => Effect.void,
        Absent: () =>
          Effect.fail(
            refusedIn(cwd, {
              args: [ref],
              detail: `refused: updateRef needs a well-formed full refname, received ${quoteJson(ref)}`
            })
          ),
        ...refFailureArms(cwd, ref)
      })
      return yield* runVoid(GitCommand.updateRef(ref, change), { cwd, refLabel: value })
    })
  )

  const commit: GitShape["commit"] = dual(
    3,
    Effect.fn("Git.commit")(function* (
      cwd: string,
      message: string,
      options: GitCommitOptions
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      return yield* runVoid(GitCommand.commit(message, options), { cwd, refLabel: "HEAD" })
    })
  )

  const push: GitShape["push"] = dual(
    2,
    Effect.fn("Git.push")(function* (
      cwd: string,
      options: GitPushOptions & { readonly remote?: string | undefined }
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError | NonFastForwardError> {
      const { refspec } = options
      const remote = givenOr(options.remote, "origin")
      yield* rejectOptionLikeRefs(cwd, withDefined([remote], refspec))
      const classified = yield* runForNetwork(GitCommand.push(remote, options), cwd, "Push")
      return yield* Match.valueTags(classified, {
        Success: () => Effect.void,
        ...refFailureArms(cwd, givenOr(refspec, "HEAD")),
        NonFastForward: () =>
          Effect.fail(NonFastForwardError.make({ cwd, ...getSomesStruct({ refspec: O.fromUndefinedOr(refspec) }) }))
      })
    })
  )

  const pull: GitShape["pull"] = dual(
    2,
    Effect.fn("Git.pull")(function* (
      cwd: string,
      options: GitPullOptions & { readonly remote?: string | undefined }
    ): Effect.fn.Return<
      void,
      GitCommandError | NotARepositoryError | UnknownRefError | MergeConflictError | DirtyWorktreeError
    > {
      const { ref } = options
      const remote = givenOr(options.remote, "origin")
      yield* rejectOptionLikeRefs(cwd, withDefined([remote], ref))
      const classified = yield* runForNetwork(GitCommand.pull(remote, options), cwd, "Merge")
      return yield* Match.valueTags(classified, {
        Success: () => Effect.void,
        ...refFailureArms(cwd, givenOr(ref, "(upstream)")),
        MergeConflict: () => Effect.fail(MergeConflictError.make({ cwd })),
        DirtyWorktree: () => Effect.fail(DirtyWorktreeError.make({ cwd }))
      })
    })
  )

  const configList: GitShape["configList"] = dual(
    2,
    Effect.fn("Git.configList")(function* (
      cwd: string,
      options: GitConfigListOptions
    ): Effect.fn.Return<ReadonlyArray<ConfigListEntry>, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, withDefined([], options.file))
      return yield* runParsed(GitCommand.configList(options), {
        cwd,
        refLabel: "config",
        kind: "Generic",
        parse: parseConfigList,
        network: false
      })
    })
  )

  const configGetAll: GitShape["configGetAll"] = dual(
    3,
    Effect.fn("Git.configGetAll")(function* (
      cwd: string,
      key: string,
      options: GitConfigFileOptions
    ): Effect.fn.Return<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* guardConfigKey(cwd, { key, file: options.file, value: undefined })
      return yield* runParsed(GitCommand.configGetAll(key, options), {
        cwd,
        refLabel: key,
        kind: "Quiet",
        parse: parseConfigGetAll,
        network: false
      })
    })
  )

  const configUnset: GitShape["configUnset"] = dual(
    3,
    Effect.fn("Git.configUnset")(function* (
      cwd: string,
      key: string,
      options: GitConfigUnsetOptions
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* guardConfigKey(cwd, { key, file: options.file, value: options.value })
      return yield* runVoid(GitCommand.configUnset(key, options), { cwd, refLabel: key })
    })
  )

  const configRemoveSection: GitShape["configRemoveSection"] = dual(
    3,
    Effect.fn("Git.configRemoveSection")(function* (
      cwd: string,
      section: string,
      options: GitConfigFileOptions
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, withDefined([section], options.file))
      return yield* runVoid(GitCommand.configRemoveSection(section, options), { cwd, refLabel: section })
    })
  )

  const configRenameSection: GitShape["configRenameSection"] = dual(
    4,
    Effect.fn("Git.configRenameSection")(function* (
      cwd: string,
      oldName: string,
      newName: string,
      options: GitConfigFileOptions
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, withDefined([oldName, newName], options.file))
      return yield* runVoid(GitCommand.configRenameSection(oldName, { ...options, newName }), {
        cwd,
        refLabel: oldName
      })
    })
  )

  const rm: GitShape["rm"] = dual(
    3,
    Effect.fn("Git.rm")(function* (
      cwd: string,
      paths: ReadonlyArray<string>,
      options: GitRmOptions
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      return yield* runVoid(GitCommand.rm(paths, options), { cwd, refLabel: "working tree" })
    })
  )

  const mv: GitShape["mv"] = dual(
    4,
    Effect.fn("Git.mv")(function* (
      cwd: string,
      source: string,
      destination: string,
      options: GitForceOptions
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      return yield* runVoid(GitCommand.mv(source, { ...options, destination }), { cwd, refLabel: "working tree" })
    })
  )

  const checkIgnore: GitShape["checkIgnore"] = dual(
    3,
    Effect.fn("Git.checkIgnore")(function* (
      cwd: string,
      paths: ReadonlyArray<string>,
      options: GitCheckIgnoreOptions
    ): Effect.fn.Return<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError> {
      return yield* runParsed(GitCommand.checkIgnore(paths, options), {
        cwd,
        refLabel: "check-ignore",
        kind: "Quiet",
        parse: parseNulSeparated,
        network: false
      })
    })
  )

  const worktreeAdd: GitShape["worktreeAdd"] = dual(
    3,
    Effect.fn("Git.worktreeAdd")(function* (
      cwd: string,
      path: string,
      options: GitWorktreeAddOptions
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      const { newBranch, ref } = options
      yield* rejectOptionLikeRefs(cwd, A.appendAll(withDefined([path], ref), withDefined([], newBranch)))
      yield* rejectCombination(cwd, {
        refused: options.detach === true && P.isNotUndefined(newBranch),
        args: ["--detach", "-b"],
        detail: "worktreeAdd cannot create a branch in a detached worktree"
      })
      return yield* runVoid(GitCommand.worktreeAdd(path, options), { cwd, refLabel: givenOr(ref, path) })
    })
  )

  const worktreeList: GitShape["worktreeList"] = Effect.fn("Git.worktreeList")(function* (
    cwd: string
  ): Effect.fn.Return<ReadonlyArray<WorktreeEntry>, GitCommandError | NotARepositoryError | UnknownRefError> {
    return yield* runParsedChecked(GitCommand.worktreeList(), {
      cwd,
      refLabel: "worktrees",
      what: "worktree list",
      parse: parseWorktreeList
    })
  })

  const worktreePrune: GitShape["worktreePrune"] = Effect.fn("Git.worktreePrune")(function* (
    cwd: string
  ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
    return yield* runVoid(GitCommand.worktreePrune(), { cwd, refLabel: "worktrees" })
  })

  const worktreeLock: GitShape["worktreeLock"] = dual(
    3,
    Effect.fn("Git.worktreeLock")(function* (
      cwd: string,
      path: string,
      options: GitWorktreeLockOptions
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, [path])
      return yield* runVoid(GitCommand.worktreeLock(path, options), { cwd, refLabel: path })
    })
  )

  const worktreeUnlock: GitShape["worktreeUnlock"] = dual(
    2,
    Effect.fn("Git.worktreeUnlock")(function* (
      cwd: string,
      path: string
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, [path])
      return yield* runVoid(GitCommand.worktreeUnlock(path), { cwd, refLabel: path })
    })
  )

  const worktreeRemove: GitShape["worktreeRemove"] = dual(
    3,
    Effect.fn("Git.worktreeRemove")(function* (
      cwd: string,
      path: string,
      options: GitForceOptions
    ): Effect.fn.Return<void, GitCommandError | NotARepositoryError | UnknownRefError> {
      yield* rejectOptionLikeRefs(cwd, [path])
      return yield* runVoid(GitCommand.worktreeRemove(path, options), { cwd, refLabel: path })
    })
  )

  const lsFiles: GitShape["lsFiles"] = dual(
    2,
    Effect.fn("Git.lsFiles")(function* (
      cwd: string,
      options: { readonly pathspec?: ReadonlyArray<string> | undefined }
    ): Effect.fn.Return<ReadonlyArray<LsFilesEntry>, GitCommandError | NotARepositoryError | UnknownRefError> {
      return yield* runParsedChecked(GitCommand.lsFiles(options.pathspec), {
        cwd,
        refLabel: "index",
        what: "ls-files",
        parse: parseLsFiles
      })
    })
  )

  const diffPatch: GitShape["diffPatch"] = dual(
    2,
    Effect.fn("Git.diffPatch")(function* (
      cwd: string,
      options: DiffPatchOptions
    ): Effect.fn.Return<string, GitCommandError | NotARepositoryError | UnknownRefError> {
      const { base, head, noIndex } = options
      yield* rejectDiffPatchOptions(cwd, options)
      const refLabel = P.isUndefined(head) ? givenOr(base, "working tree") : `${base}..${head}`
      const classified = yield* runFor(
        GitCommand.diffPatch(options),
        cwd,
        P.isUndefined(noIndex) ? "Generic" : "Differs"
      )
      return yield* Match.valueTags(classified, {
        Success: (success) => Effect.succeed(success.output),
        Differs: (differs) => Effect.succeed(differs.output),
        ...refFailureArms(cwd, refLabel)
      })
    })
  )

  return {
    add,
    branchCreate,
    branchDelete,
    branchList,
    changedFiles,
    checkIgnore,
    checkout,
    clean,
    commit,
    commitInfo,
    commonDir,
    configGet,
    configGetAll,
    configList,
    configRemoveSection,
    configRenameSection,
    configSet,
    configUnset,
    currentBranch,
    defaultBranch,
    diffPatch,
    fetch,
    fetchAny,
    fetchUnshallow,
    forEachRef,
    gitDir,
    hashObject,
    isAncestor,
    isShallow,
    localOnlyCommitCount,
    log,
    lsFiles,
    lsRemote,
    lsTree,
    mergeBase,
    mergeBaseOption,
    mergeTree,
    mv,
    nameStatus,
    notesList,
    pull,
    push,
    refExists,
    remoteAdd,
    remoteRemove,
    remoteSetUrl,
    remoteUrl,
    replaceNotes,
    repoRoot,
    reset,
    restore,
    revList,
    revListCount,
    revParse,
    rm,
    show,
    sparseCheckoutSet,
    stagedChanges,
    stashApply,
    stashDrop,
    stashList,
    stashPop,
    stashPush,
    status,
    submoduleAbsorbgitdirs,
    submoduleAdd,
    submoduleDeinit,
    submoduleForeach,
    submoduleInit,
    submoduleSetBranch,
    submoduleSetUrl,
    submoduleStatus,
    submoduleSync,
    submoduleUpdate,
    tagCreate,
    tagDelete,
    tagList,
    unstagedChanges,
    untrackedFiles,
    updateRef,
    upstream,
    workingChanges,
    worktreeAdd,
    worktreeList,
    worktreeLock,
    worktreePrune,
    worktreeRemove,
    worktreeUnlock
  }
}

/**
 * Every git operation the service offers, each over the working directory it runs in.
 *
 * **Details**
 *
 * A consumer types a variable, field or test double with it; `Layer.succeed(Git, Git.of(fake))` accepts any
 * `GitShape`. Each member of two values or more takes the working directory (`self`) first (data-first) or last
 * (data-last), and every options value is required: pass `{}` for git's defaults.
 *
 * @category services
 */
export interface GitShape {
  /**
   * Mutating: `git add [--force] -- <paths...>` — stages `paths` in the index for
   * the next commit; `options.force` stages a path an ignore rule matches,
   * which git otherwise refuses.
   *
   * **Details**
   *
   * Data-first `add(cwd, paths, options)`; data-last `add(paths, options)(cwd)`.
   */
  readonly add: {
    /**
     * Data-last: the paths and options first, then the working directory.
     *
     * **Example** (Run add, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.add(["src"], {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      paths: ReadonlyArray<string>,
      options: GitAddOptions
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the paths and options in one call.
     *
     * **Example** (Run add in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.add("/repo", ["src"], {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      paths: ReadonlyArray<string>,
      options: GitAddOptions
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git branch [-f] <name> [<start-point>]` — creates a branch,
   * optionally from `options.startPoint`; `options.checkout` switches to it
   * on creation (`git checkout -b <name> [<start-point>]`), and
   * `options.force` resets the branch if it already exists (`branch -f`,
   * or `checkout -B` with `checkout`).
   *
   * **Details**
   *
   * Branch creation is a branch-member concern, not a `checkout` option:
   * `checkout`'s contract stays "move to an existing ref" with its
   * option-like-ref refusal intact. Both `name` and `startPoint` are
   * guarded — an option-like value is refused typed before any spawn.
   *
   * `force` with `checkout` replaces the delete-then-create longhand — a
   * swallowed `branchDelete(force: true)` followed by a plain create —
   * which papers over a real edge: `git branch -D` refuses to delete the
   * currently checked-out branch, so on a runner already sitting on that
   * branch the swallowed delete fails and the create then fails for real.
   * `checkout -B` handles both states in one invocation.
   *
   * Data-first `branchCreate(cwd, name, options)`; data-last `branchCreate(name, options)(cwd)`.
   */
  readonly branchCreate: {
    /**
     * Data-last: the name and options first, then the working directory.
     *
     * **Example** (Run branch create, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.branchCreate("feature", {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      name: string,
      options: GitBranchCreateOptions
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the name and options in one call.
     *
     * **Example** (Run branch create in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.branchCreate("/repo", "feature", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      name: string,
      options: GitBranchCreateOptions
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git branch -d <name>` (or `-D` with `options.force`) —
   * deletes a local branch. The default `-d` refuses a branch that is not
   * fully merged — a typed `GitCommandError`, which is usually the honest
   * answer; `force: true` deletes regardless.
   *
   * **Details**
   *
   * Data-first `branchDelete(cwd, name, options)`; data-last `branchDelete(name, options)(cwd)`.
   */
  readonly branchDelete: {
    /**
     * Data-last: the name and options first, then the working directory.
     *
     * **Example** (Run branch delete, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.branchDelete("feature", {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      name: string,
      options: GitForceOptions
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the name and options in one call.
     *
     * **Example** (Run branch delete in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.branchDelete("/repo", "feature", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      name: string,
      options: GitForceOptions
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git branch --list [--remotes | --all] [--contains <rev>]` — every branch as a
   * {@link BranchEntry} (short name, tip sha, current marker), via the
   * NUL-separated for-each-ref format. `all` wins when both flags are set;
   * `contains` keeps only the branches whose history includes `<rev>`, and
   * an option-like `contains` is refused typed before any spawn.
   *
   * **Details**
   *
   * Data-first `branchList(cwd, options)`; data-last `branchList(options)(cwd)`.
   */
  readonly branchList: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run branch list, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.branchList({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      options: GitBranchListOptions
    ): (
      self: string
    ) => Effect.Effect<ReadonlyArray<BranchEntry>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run branch list in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.branchList("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: GitBranchListOptions
    ): Effect.Effect<ReadonlyArray<BranchEntry>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git diff --name-only -z [--relative] [--no-renames] [--diff-filter=<letters>] [--ignore-submodules=<when>] (<base>...<head> | <base> <head>) [-- <pathspec>...]`
   * — the paths that differ. Pass `relative: true` to report paths relative
   * to `cwd` and exclude changes outside it (a workspace nested in a larger
   * repository).
   *
   * **Details**
   *
   * `diffFilter` keeps only the named status letters (`[ACDMRTUXB*]`, lower
   * case excludes them) and is refused typed outside that domain; `noRenames`
   * turns rename detection off so a moved file lists as both its old and new
   * path; `ignoreSubmodules` overrides `diff.ignoreSubmodules` and a
   * submodule's `ignore` setting (`none` lists every moved gitlink);
   * `pathspec` scopes the diff behind `--`, each entry passing the same
   * option-like guard as the refs; `twoDot` compares the two trees directly
   * (`<base> <head>`) instead of `head` against the merge base (`...`). With
   * no option passed the argv is unchanged from the range-only form.
   *
   * Data-first `changedFiles(cwd, options)`; data-last `changedFiles(options)(cwd)`.
   */
  readonly changedFiles: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run changed files, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.changedFiles({ base: "main", head: "HEAD" })
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      options: GitChangedFilesOptions & { readonly base: string }
    ): (self: string) => Effect.Effect<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run changed files in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.changedFiles("/repo", { base: "main", head: "HEAD" })
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: GitChangedFilesOptions & { readonly base: string }
    ): Effect.Effect<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git check-ignore [--no-index] -z --stdin` — the subset of `paths` git would ignore,
   * predicate-shaped: paths in, the ignored ones back. Paths are fed via
   * STDIN (NUL-separated both directions), so nothing caller-controlled
   * enters the argv and special-character paths survive unquoted. No path
   * ignored degrades to the empty array, never an error.
   *
   * **Details**
   *
   * Without `options.noIndex` git never reports a path the index tracks,
   * whatever the ignore rules say. With it the index is not consulted, so a
   * tracked path that an ignore rule matches (including a rule on a parent
   * directory) is reported too.
   *
   * Data-first `checkIgnore(cwd, paths, options)`; data-last `checkIgnore(paths, options)(cwd)`.
   */
  readonly checkIgnore: {
    /**
     * Data-last: the paths and options first, then the working directory.
     *
     * **Example** (Run check ignore, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.checkIgnore(["src"], {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      paths: ReadonlyArray<string>,
      options: GitCheckIgnoreOptions
    ): (self: string) => Effect.Effect<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the paths and options in one call.
     *
     * **Example** (Run check ignore in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.checkIgnore("/repo", ["src"], {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      paths: ReadonlyArray<string>,
      options: GitCheckIgnoreOptions
    ): Effect.Effect<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git checkout [--detach] <ref>` — moves the working tree
   * (and, for a branch ref, `HEAD`) to `ref`; `options.detach` checks it out
   * in detached-HEAD state instead of updating a branch.
   * Real git reports an unknown ref to checkout as a pathspec error, which
   * classifies as `GitCommandError` rather than `UnknownRefError`; the
   * `UnknownRefError` arm remains declared for the stderr shapes that do match.
   *
   * **Details**
   *
   * Data-first `checkout(cwd, ref, options)`; data-last `checkout(ref, options)(cwd)`.
   */
  readonly checkout: {
    /**
     * Data-last: the ref and options first, then the working directory.
     *
     * **Example** (Run checkout, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.checkout("HEAD", {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      ref: string,
      options: GitCheckoutOptions
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the ref and options in one call.
     *
     * **Example** (Run checkout in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.checkout("/repo", "HEAD", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      ref: string,
      options: GitCheckoutOptions
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git clean --force [-d] [-x] [-- <paths>...]` — deletes
   * untracked files (and, with `options.directories`, untracked directories;
   * with `options.ignored`, ignored files too), optionally scoped to
   * `options.paths`.
   *
   * **Details**
   *
   * `--force` is unconditional: this member exists so a consumer can restore
   * a tree to a known state before retrying a non-idempotent operation, and
   * without it git refuses to clean under the default `clean.requireForce`
   * config — **a clean that silently did nothing corrupts the retry**. Any
   * non-zero exit fails loudly as `GitCommandError`.
   *
   * Data-first `clean(cwd, options)`; data-last `clean(options)(cwd)`.
   */
  readonly clean: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run clean, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.clean({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      options: GitCleanOptions
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run clean in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.clean("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: GitCleanOptions
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git commit [--all] [--allow-empty] [--amend] [--no-gpg-sign] [--author=<author>] -m <message>`
   * — records a commit. The message rides argv; committer identity comes
   * from the caller's ENVIRONMENT (the pins this service applies are the
   * locale and the non-interactive set — never an identity), and
   * `options.author` is the explicit `--author=`
   * override. `options.noGpgSign` overrides a configured `commit.gpgSign`
   * for this one commit. "Nothing to commit" fails loudly as {@link GitCommandError}.
   *
   * **Details**
   *
   * Data-first `commit(cwd, message, options)`; data-last `commit(message, options)(cwd)`.
   */
  readonly commit: {
    /**
     * Data-last: the message and options first, then the working directory.
     *
     * **Example** (Run commit, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.commit("chore: save", {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      message: string,
      options: GitCommitOptions
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the message and options in one call.
     *
     * **Example** (Run commit in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.commit("/repo", "chore: save", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      message: string,
      options: GitCommitOptions
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git log -1 --format=%H%x00%G?%x00%B <ref>` — a single commit's sha,
   * signature verdict and raw (untrimmed) message. `options.ref` defaults to `HEAD`.
   *
   * **Details**
   *
   * Data-first `commitInfo(cwd, options)`; data-last `commitInfo(options)(cwd)`.
   */
  readonly commitInfo: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run commit info, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.commitInfo({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: {
      readonly ref?: string | undefined
    }): (self: string) => Effect.Effect<CommitInfo, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run commit info in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.commitInfo("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: { readonly ref?: string | undefined }
    ): Effect.Effect<CommitInfo, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git rev-parse --path-format=absolute --git-common-dir` — the absolute,
   * symlink-resolved directory a repository shares with all of its linked
   * worktrees, with git's terminating newline removed.
   *
   * **Details**
   *
   * Repository identity that holds across worktrees: every checkout of one
   * repository — the main worktree, any subdirectory, any linked worktree,
   * and any path reached through a symlink — answers the same string, so two
   * results compare with `===`. `repoRoot` cannot serve here, because each
   * worktree has its own toplevel. A bare repository answers its own
   * directory. Only git's terminating newline is removed, so a path ending in
   * whitespace keeps it.
   *
   * Needs git 2.31 or later. An older git echoes the unknown
   * `--path-format` flag and exits 0; that answer fails as a
   * `GitCommandError` (`kind: "failed"`) rather than passing as an identity.
   *
   * **Example** (Run common dir in a repository)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { GitShape } from "@beep/git/Git"
   * import { Git } from "@beep/git/Git"
   *
   * const program = Effect.gen(function* () {
   *   const git: GitShape = yield* Git
   *   return yield* git.commonDir("/repo")
   * })
   * Effect.isEffect(program) // => true
   * ```
   */
  readonly commonDir: (self: string) => Effect.Effect<string, GitCommandError | NotARepositoryError>

  /**
   * `git config [--<scope>] --get <key>` — the trimmed value, or `Option.none`
   * when the key is unset.
   *
   * **Details**
   *
   * With no `scope` this reads the MERGED configuration, so a globally set key
   * answers here even when this repository declares nothing. Pass
   * `{ scope: "local" }` to ask what this checkout itself declares — see
   * `Git.configList` for why the distinction matters.
   *
   * Data-first `configGet(cwd, key, options)`; data-last `configGet(key, options)(cwd)`.
   */
  readonly configGet: {
    /**
     * Data-last: the key and options first, then the working directory.
     *
     * **Example** (Run config get, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.configGet("user.name", {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      key: string,
      options: GitConfigScopeOptions
    ): (self: string) => Effect.Effect<O.Option<string>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the key and options in one call.
     *
     * **Example** (Run config get in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.configGet("/repo", "user.name", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      key: string,
      options: GitConfigScopeOptions
    ): Effect.Effect<O.Option<string>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git config [-f <file>] --get-all -z <key>` — every value of a
   * (possibly multi-valued) key, in order. An unset key degrades to the
   * empty array, never an error — the multi-valued sibling of `configGet`'s
   * `Option.none`.
   *
   * **Details**
   *
   * Data-first `configGetAll(cwd, key, options)`; data-last `configGetAll(key, options)(cwd)`.
   */
  readonly configGetAll: {
    /**
     * Data-last: the key and options first, then the working directory.
     *
     * **Example** (Run config get all, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.configGetAll("user.name", {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      key: string,
      options: GitConfigFileOptions
    ): (self: string) => Effect.Effect<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the key and options in one call.
     *
     * **Example** (Run config get all in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.configGetAll("/repo", "user.name", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      key: string,
      options: GitConfigFileOptions
    ): Effect.Effect<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git config [-f <file>] [--<scope>] --list -z` — every configuration entry
   * in scope (or in `options.file` only) as {@link ConfigListEntry} values.
   * `-z` keeps multi-line values lossless.
   *
   * **Gotchas**
   *
   * **With no `scope`, this reads the MERGED configuration** — repository-local
   * plus global plus system. That is right for "what is the effective value"
   * and wrong for "what does this checkout declare": a globally set key
   * otherwise shadows a decision that is really about one repository, and an
   * enumerate-then-remove flow reads more broadly than
   * `Git.configRemoveSection` writes, which defaults to the local file.
   * Pass `{ scope: "local" }` for the precise read.
   *
   * `file` and `scope` both select a source and git accepts only one — passing
   * both fails typed as a {@link GitCommandError} rather than silently
   * preferring either.
   *
   * **Details**
   *
   * Data-first `configList(cwd, options)`; data-last `configList(options)(cwd)`.
   */
  readonly configList: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run config list, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.configList({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      options: GitConfigListOptions
    ): (
      self: string
    ) => Effect.Effect<ReadonlyArray<ConfigListEntry>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run config list in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.configList("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: GitConfigListOptions
    ): Effect.Effect<ReadonlyArray<ConfigListEntry>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git config [-f <file>] --remove-section <section>` — removes
   * a whole configuration section (every key under it, and the header) from
   * the live config, or from `options.file`. The section-level sibling of
   * `configUnset` — clearing a stale `submodule.<name>` registration is one
   * invocation instead of a key-by-key probe-and-unset. Removing a section
   * that does not exist fails LOUDLY (git exits 128,
   * `fatal: no such section`) — the `configUnset` posture; probe with
   * `configList` first when idempotency is wanted.
   *
   * **Details**
   *
   * Data-first `configRemoveSection(cwd, section, options)`; data-last `configRemoveSection(section, options)(cwd)`.
   */
  readonly configRemoveSection: {
    /**
     * Data-last: the section and options first, then the working directory.
     *
     * **Example** (Run config remove section, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.configRemoveSection("remote.old", {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      section: string,
      options: GitConfigFileOptions
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the section and options in one call.
     *
     * **Example** (Run config remove section in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.configRemoveSection("/repo", "remote.old", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      section: string,
      options: GitConfigFileOptions
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git config [-f <file>] --rename-section <old> <new>` —
   * renames a configuration section, carrying every key under it across.
   * Renaming a section that does not exist fails LOUDLY (git exits 128,
   * `fatal: no such section`) — the same posture as `configRemoveSection`.
   *
   * **Details**
   *
   * Data-first `configRenameSection(cwd, oldName, newName, options)`; data-last `configRenameSection(oldName, newName, options)(cwd)`.
   */
  readonly configRenameSection: {
    /**
     * Data-last: the oldName, newName and options first, then the working directory.
     *
     * **Example** (Run config rename section, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.configRenameSection("remote.old", "remote.new", {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      oldName: string,
      newName: string,
      options: GitConfigFileOptions
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the oldName, newName and options in one call.
     *
     * **Example** (Run config rename section in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.configRenameSection("/repo", "remote.old", "remote.new", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      oldName: string,
      newName: string,
      options: GitConfigFileOptions
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git config [-f <file>] <key> <value>` — writes `value` for
   * `key` into the repository config, or into `options.file` when given
   * (e.g. `.gitmodules`).
   *
   * **Details**
   *
   * **The write is repository-LOCAL, always.** A bare
   * `git config <key> <value>` writes the checkout's own `.git/config`, and
   * this method emits no scope flag, so the setting applies to every later git
   * command in that checkout and reaches nothing outside it. That asymmetry with
   * `Git.configList` and `Git.configGet` — whose omitted `scope`
   * means the MERGED read — is deliberate rather than an oversight: a read
   * has a defensible "effective value" default, and a write does not. Writing
   * global or system config would leak a setting onto a shared machine or a
   * CI runner for every unrelated step in the job, so it is not offered here
   * at all rather than hidden behind an option that is easy to pass by
   * accident.
   *
   * With `options.add` the argv gains `--add` and the value is appended to a
   * multi-valued key rather than replacing it; without it, a key that
   * already holds several values fails loudly (git exits 5).
   *
   * The value never surfaces in an error: a failing `configSet` carries
   * `<redacted>` in `GitCommandError.args` and `.message`.
   *
   * **Gotchas**
   *
   * `git config` has no documented `--` separator, so `key`, `value` and
   * `file` all pass the option-like guard: a value beginning with `-` is
   * refused typed before any spawn and cannot be written through this method.
   * `configUnset`, `configRemoveSection` and `configRenameSection` guard their
   * positionals the same way.
   *
   * Data-first `configSet(cwd, key, value, options)`; data-last `configSet(key, value, options)(cwd)`.
   */
  readonly configSet: {
    /**
     * Data-last: the key, value and options first, then the working directory.
     *
     * **Example** (Run config set, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.configSet("user.name", "Ada", {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      key: string,
      value: string,
      options: { readonly file?: string | undefined; readonly add?: boolean | undefined }
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the key, value and options in one call.
     *
     * **Example** (Run config set in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.configSet("/repo", "user.name", "Ada", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      key: string,
      value: string,
      options: { readonly file?: string | undefined; readonly add?: boolean | undefined }
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git config [-f <file>] (--unset | --unset-all) [--fixed-value] <key> [<value>]` —
   * removes `key` (or, with `options.all`, every value of a multi-valued
   * key). With `options.value`, only the entries literally equal to it are
   * removed and the key's other values stay; the value is redacted from
   * error argv like `configSet`'s. Unsetting a key (or value) that was never
   * set fails LOUDLY (git exits 5) — an unset that silently did nothing is
   * indistinguishable from one that worked; probe with `configGetAll` first
   * when idempotency is wanted.
   *
   * **Details**
   *
   * Data-first `configUnset(cwd, key, options)`; data-last `configUnset(key, options)(cwd)`.
   */
  readonly configUnset: {
    /**
     * Data-last: the key and options first, then the working directory.
     *
     * **Example** (Run config unset, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.configUnset("user.name", {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      key: string,
      options: GitConfigUnsetOptions
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the key and options in one call.
     *
     * **Example** (Run config unset in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.configUnset("/repo", "user.name", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      key: string,
      options: GitConfigUnsetOptions
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git rev-parse --abbrev-ref HEAD` (the default `mode`, `"abbrev-ref"`) or
   * `git branch --show-current` (`"show-current"`) — the current branch name,
   * or `Option.none` when `HEAD` is detached (the literal answer `"HEAD"` and
   * `--show-current`'s empty line both degrade to the typed absence rather
   * than a fake branch name).
   *
   * **Details**
   *
   * The two modes differ on an unborn branch: `rev-parse` fails there (a
   * `GitCommandError`) while `branch --show-current` names the branch `HEAD`
   * points at, commits or not. Pick `"show-current"` when a freshly
   * initialised repository is a legitimate input.
   *
   * Data-first `currentBranch(cwd, options)`; data-last `currentBranch(options)(cwd)`.
   */
  readonly currentBranch: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run current branch, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.currentBranch({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: {
      readonly mode?: CurrentBranchMode | undefined
    }): (self: string) => Effect.Effect<O.Option<string>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run current branch in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.currentBranch("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: { readonly mode?: CurrentBranchMode | undefined }
    ): Effect.Effect<O.Option<string>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git symbolic-ref --quiet --short refs/remotes/<remote>/HEAD` — the
   * bare branch name, remote prefix stripped, or `Option.none` when the
   * remote's HEAD is unset — run `git remote set-head` to set it.
   *
   * **Details**
   *
   * Data-first `defaultBranch(cwd, options)`; data-last `defaultBranch(options)(cwd)`.
   */
  readonly defaultBranch: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run default branch, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.defaultBranch({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: {
      readonly remote?: string | undefined
    }): (self: string) => Effect.Effect<O.Option<string>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run default branch in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.defaultBranch("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: { readonly remote?: string | undefined }
    ): Effect.Effect<O.Option<string>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git diff --no-color --no-ext-diff [--binary] [--unified=<n>] [--no-renames | --find-renames=<n>%] [--cached] [<base> [<head>]] -- [<pathspec>...]`,
   * or `git diff --no-color --no-ext-diff [...] --no-index -- <a> <b>` — the
   * patch text, decoded and untrimmed. The full argv is on `GitCommand.diffPatch`.
   *
   * **Details**
   *
   * Without `base` the patch is the working tree against the index (with
   * `cached`, the index against `HEAD`); with `base` alone it is the working
   * tree (or the index) against `base`; with `head` too it is `base` against
   * `head`. `noIndex` compares two files outside any index, and works
   * outside a repository: there git's exit 1 means the files differ and is
   * the answer, while a file git cannot read fails as `GitCommandError`.
   *
   * Refused typed before any spawn: a `head` without a `base`; `noRenames`
   * with `findRenames`; `noIndex` with `base`, `head`, `cached` or
   * `pathspec`; a `unified` that is not a non-negative integer; a
   * `findRenames` outside 1..100; and any revision, pathspec entry or file
   * git would read as an option. A patch larger than the instance's
   * `maxOutputBytes` fails as kind `"truncated"`; build the instance with
   * `Git.makeWith` for a larger bound.
   *
   * Data-first `diffPatch(cwd, options)`; data-last `diffPatch(options)(cwd)`.
   */
  readonly diffPatch: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run diff patch, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     * import { DiffPatchOptions } from "@beep/git/GitCommand"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.diffPatch(DiffPatchOptions.make({}))
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      options: DiffPatchOptions
    ): (self: string) => Effect.Effect<string, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run diff patch in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     * import { DiffPatchOptions } from "@beep/git/GitCommand"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.diffPatch("/repo", DiffPatchOptions.make({}))
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: DiffPatchOptions
    ): Effect.Effect<string, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git fetch [--depth <n>] [--unshallow] [--prune] [--no-tags] [--no-write-fetch-head] <remote> [tag] [<ref>]` —
   * fetches `options.ref` from `options.remote` (default `origin`) into the
   * local object database, optionally shallow (`options.depth`), unshallowing
   * (`options.unshallow`), and/or as a tag (`options.tag`). A ref the remote
   * does not have surfaces as `UnknownRefError` — the typed signal a
   * tag-then-branch fetch fallback can branch on.
   *
   * **Details**
   *
   * `options.ref` also accepts a full refspec (`src:dst`, optionally
   * `+`-prefixed), passed through verbatim — never guessed at or
   * transformed. Under a single-branch clone (`actions/checkout`'s default
   * `fetch-depth: 1` shape) a bare-ref fetch updates only `FETCH_HEAD` and
   * never creates the remote-tracking ref, so
   * `+refs/heads/<b>:refs/remotes/origin/<b>` is the spelling that
   * materializes `origin/<b>`.
   *
   * `options.unshallow` follows `fetchUnshallow`'s caller-guards rule: git
   * rejects `--unshallow` in a non-shallow repository (a loud
   * `GitCommandError`, deliberately untolerated) — probe with `isShallow`
   * first. Combining it with `options.depth` is refused typed, pre-spawn,
   * exactly as git itself would reject the pair.
   *
   * With `options.ref` omitted git fetches the remote's configured refspecs
   * (`git fetch --prune origin` refreshes every remote-tracking ref);
   * `options.tag` needs a ref and is refused typed without one.
   * `options.noTags` turns tag auto-follow off, and
   * `options.noWriteFetchHead` leaves `FETCH_HEAD` untouched, so a fetch of
   * one pinned commit cannot disturb a concurrent reader of it.
   *
   * Data-first `fetch(cwd, options)`; data-last `fetch(options)(cwd)`.
   */
  readonly fetch: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run fetch, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.fetch({ ref: "main" })
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      options: GitFetchOptions & { readonly remote?: string | undefined }
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run fetch in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.fetch("/repo", { ref: "main" })
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: GitFetchOptions & { readonly remote?: string | undefined }
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: fetches `options.ref` from `options.remote` (default
   * `origin`) without knowing whether it names a tag — the tag form
   * (`git fetch [--depth <n>] <remote> tag <ref>`) runs first, and when it
   * fails as `UnknownRefError` (the typed "not a tag on the remote"
   * signal) or any `GitCommandError`, the plain form
   * (`git fetch [--depth <n>] <remote> <ref>`) runs as the fallback.
   *
   * **Details**
   *
   * `NotARepositoryError` from the tag attempt propagates immediately —
   * the plain form would fail identically. When both attempts fail, the
   * PLAIN fetch's error surfaces; the tag attempt's failure is discarded.
   *
   * Data-first `fetchAny(cwd, options)`; data-last `fetchAny(options)(cwd)`.
   */
  readonly fetchAny: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run fetch any, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.fetchAny({ ref: "main" })
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: {
      readonly ref: string
      readonly remote?: string | undefined
      readonly depth?: number | undefined
      readonly prune?: boolean | undefined
    }): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run fetch any in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.fetchAny("/repo", { ref: "main" })
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: {
        readonly ref: string
        readonly remote?: string | undefined
        readonly depth?: number | undefined
        readonly prune?: boolean | undefined
      }
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git fetch --unshallow <remote>` — converts a shallow clone
   * into a complete one by fetching all missing history from
   * `options.remote` (default `origin`).
   *
   * **Details**
   *
   * `--unshallow` is a distinct mode, not a depth value: **git rejects it in
   * a repository that is not shallow**, with
   * `--unshallow on a complete repository does not make sense` — and this
   * method deliberately does NOT tolerate that; the failure surfaces typed
   * as `GitCommandError`, because swallowing it would also swallow every
   * other fetch failure shape. The caller owns the guard: probe with
   * `isShallow` first and skip the fetch when the repository is already
   * complete.
   *
   * Data-first `fetchUnshallow(cwd, options)`; data-last `fetchUnshallow(options)(cwd)`.
   */
  readonly fetchUnshallow: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run fetch unshallow, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.fetchUnshallow({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: {
      readonly remote?: string | undefined
    }): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run fetch unshallow in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.fetchUnshallow("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: { readonly remote?: string | undefined }
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git for-each-ref [<patterns>...]` — every matching ref as a
   * {@link RefEntry} (full refname, sha, object type), via this package's
   * fixed `%(refname)%00%(objectname)%00%(objecttype)` format.
   *
   * **Details**
   *
   * Data-first `forEachRef(cwd, options)`; data-last `forEachRef(options)(cwd)`.
   */
  readonly forEachRef: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run for each ref, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.forEachRef({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: {
      readonly patterns?: ReadonlyArray<string> | undefined
    }): (
      self: string
    ) => Effect.Effect<ReadonlyArray<RefEntry>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run for each ref in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.forEachRef("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: { readonly patterns?: ReadonlyArray<string> | undefined }
    ): Effect.Effect<ReadonlyArray<RefEntry>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git rev-parse --path-format=absolute --git-dir`, or with `options.path`
   * `git rev-parse --path-format=absolute --git-path <path>` — the absolute
   * Git directory of THIS checkout, or where git keeps `$GIT_DIR/<path>`,
   * with git's terminating newline removed.
   *
   * **Details**
   *
   * The per-checkout sibling of `commonDir`: from a linked worktree the Git
   * directory is its own `.git/worktrees/<name>`, while `commonDir` is the
   * shared directory every checkout of the repository answers. `path` goes
   * through git's own relocation rules, so `info/attributes` or `hooks`
   * from a linked worktree resolve into the common directory, which joining
   * the path onto `--git-dir` by hand would miss. Only the terminating
   * newline is removed.
   *
   * Needs git 2.31 or later, failing as `GitCommandError` on an older git
   * exactly as `commonDir` does; an option-like `path` is refused typed
   * before any spawn.
   *
   * Data-first `gitDir(cwd, options)`; data-last `gitDir(options)(cwd)`.
   */
  readonly gitDir: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run git dir, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.gitDir({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: {
      readonly path?: string | undefined
    }): (self: string) => Effect.Effect<string, GitCommandError | NotARepositoryError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run git dir in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.gitDir("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: { readonly path?: string | undefined }
    ): Effect.Effect<string, GitCommandError | NotARepositoryError>
  }

  /**
   * `git hash-object --no-filters --stdin` — the blob id `content` would
   * have in this repository's object format, computed without writing the
   * object.
   *
   * **Details**
   *
   * One spawn per call: callers hashing many bodies bound their own
   * concurrency. The answer is decoded fail-closed as one full object id.
   *
   * Data-first `hashObject(cwd, content)`; data-last `hashObject(content)(cwd)`.
   */
  readonly hashObject: {
    /**
     * Data-last: the content first, then the working directory.
     *
     * **Example** (Run hash object, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.hashObject("hello")
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (content: string): (self: string) => Effect.Effect<string, GitCommandError | NotARepositoryError>
    /**
     * Data-first: the working directory and the content in one call.
     *
     * **Example** (Run hash object in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.hashObject("/repo", "hello")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, content: string): Effect.Effect<string, GitCommandError | NotARepositoryError>
  }

  /**
   * `git merge-base --is-ancestor <ancestor> <descendant>` — whether
   * `ancestor` is reachable from `descendant` (a commit counts as its own
   * ancestor). The negative answer is git's silent exit 1, read as `false`,
   * never an error; an unknown object is still `UnknownRefError`, and a noisy
   * exit 1 stays a loud `GitCommandError`.
   *
   * **Details**
   *
   * The reachability sibling of `mergeBaseOption`: where that member answers
   * "where do these histories meet", this one answers "is this commit already
   * contained in that one" without printing a sha. A caller that needs to tell
   * a missing object in a shallow clone apart from a bad citation checks
   * `isShallow` on the `UnknownRefError` arm.
   *
   * Data-first `isAncestor(cwd, ancestor, descendant)`; data-last `isAncestor(ancestor, descendant)(cwd)`.
   */
  readonly isAncestor: {
    /**
     * Data-last: the ancestor and descendant first, then the working directory.
     *
     * **Example** (Run is ancestor, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.isAncestor("main", "HEAD")
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      ancestor: string,
      descendant: string
    ): (self: string) => Effect.Effect<boolean, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the ancestor and descendant in one call.
     *
     * **Example** (Run is ancestor in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.isAncestor("/repo", "main", "HEAD")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      ancestor: string,
      descendant: string
    ): Effect.Effect<boolean, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git rev-parse --is-shallow-repository` — whether the repository is a
   * shallow clone.
   *
   * **Details**
   *
   * A dedicated predicate, deliberately not folded into `revParse`: that
   * method's contract is "resolve this REF"; this one takes no ref and
   * answers a repository-shape question. The intended pairing is
   * `isShallow` → `fetchUnshallow`.
   *
   * **Example** (Run is shallow in a repository)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { GitShape } from "@beep/git/Git"
   * import { Git } from "@beep/git/Git"
   *
   * const program = Effect.gen(function* () {
   *   const git: GitShape = yield* Git
   *   return yield* git.isShallow("/repo")
   * })
   * Effect.isEffect(program) // => true
   * ```
   */
  readonly isShallow: (self: string) => Effect.Effect<boolean, GitCommandError | NotARepositoryError | UnknownRefError>

  /**
   * `git rev-list --count --all --not --remotes --` — how many commits HEAD
   * or any local ref (branches, tags, stash, notes) reaches that no
   * remote-tracking ref reaches: the work a clone would lose if deleted.
   *
   * **Details**
   *
   * One spawn whatever the ref count. The answer is decoded fail-closed:
   * anything but one decimal count fails as `GitCommandError`, never as
   * zero. An unborn HEAD with no refs counts zero.
   *
   * **Example** (Run local only commit count in a repository)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { GitShape } from "@beep/git/Git"
   * import { Git } from "@beep/git/Git"
   *
   * const program = Effect.gen(function* () {
   *   const git: GitShape = yield* Git
   *   return yield* git.localOnlyCommitCount("/repo")
   * })
   * Effect.isEffect(program) // => true
   * ```
   */
  readonly localOnlyCommitCount: (
    self: string
  ) => Effect.Effect<number, GitCommandError | NotARepositoryError | UnknownRefError>

  /**
   * `git log -z --format=... --name-only [flags] [-- pathspec]` — the commit
   * history reachable from `HEAD`, newest first, each entry carrying its sha,
   * both dates, its author identity and the paths it touched. The full argv,
   * flag by flag, is on `GitCommand.log`.
   *
   * **Details**
   *
   * Scoped by `paths` (a git pathspec, relative to `cwd`) and, with
   * `follow: true`, walked ACROSS renames — git's `--follow`, which requires
   * exactly one path and is refused pre-spawn as a `"refused"`
   * `GitCommandError` otherwise. `limit` becomes `--max-count`, so
   * `limit: 0` is the empty listing rather than the whole history. A merge
   * commit contributes an entry with EMPTY `paths` unless
   * `firstParentDiffMerges` is set, which asks git for the first-parent diff
   * and so lists a merge that actually changed something (a conflict
   * resolution) while still hiding one TREESAME to its first parent.
   * **`follow: true` and merge commits do not combine**: `--follow`
   * linearizes the walk and drops merges outright (probed against git 2.54),
   * so a followed listing is not a superset of the unfollowed one — it trades
   * the merges away for the pre-rename history.
   *
   * An unborn `HEAD` and a pathspec no commit ever touched are both the
   * EMPTY listing, not a failure. A walk from `revisions` that git cannot
   * resolve is the one `UnknownRefError` this member raises; a walk from
   * `HEAD` never does. This
   * is the one read whose result depends on the ORDER of history rather than
   * a single tree, and the one that decodes dates: see `CommitLogEntry` for
   * what the UTC decoding does and does not preserve.
   *
   * `revisions` starts the walk at refs, ranges (`base..head`) or
   * exclusions (`^ref`) instead of `HEAD`; each is refused typed when git
   * would read it as an option. `noMerges` drops merge commits, `reverse`
   * prints oldest first (after `limit` is applied), and `since` keeps only
   * commits newer than git's approxidate. `omitPaths` lists no paths, so
   * every entry's `paths` is empty and a subject listing costs a fraction of
   * the bytes; it is refused with `nameStatus`. `includeBody` reads each
   * commit's raw `%b` into `CommitLogEntry.body`.
   *
   * With `nameStatus: true` the body is read as `--name-status` instead of
   * `--name-only`: every entry then carries `changes`, each touched path's
   * {@link NameStatusEntry} (status, rename pair, similarity score), and its
   * `paths` is the NEW path of every change. `diffFilter` and `findRenames`
   * apply in either mode and are validated pre-spawn exactly as `nameStatus`
   * validates them; a commit whose diff the filter empties is dropped from
   * the walk by git itself. `noRenames` turns rename detection off (a move
   * lists as a deletion plus an addition, and git reads no blob to pair it);
   * it is refused with `findRenames`. `noWalk` lists exactly `revisions`, in
   * the order given, without walking their ancestry; each listed commit
   * carries the same changes the walk would have given it. `quotePath: false` prepends the global
   * `-c core.quotePath=false` for a consumer whose argv contract names it;
   * under `-z` the paths are already raw. Every entry carries `subject` in
   * both modes.
   *
   * Data-first `log(cwd, options)`; data-last `log(options)(cwd)`.
   */
  readonly log: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run log, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     * import { LogOptions } from "@beep/git/GitCommand"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.log(LogOptions.make({ limit: 5 }))
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      options: LogOptions
    ): (
      self: string
    ) => Effect.Effect<ReadonlyArray<CommitLogEntry>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run log in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     * import { LogOptions } from "@beep/git/GitCommand"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.log("/repo", LogOptions.make({ limit: 5 }))
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: LogOptions
    ): Effect.Effect<ReadonlyArray<CommitLogEntry>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git ls-files --stage -z [-- <pathspec>...]` — every INDEX entry as an
   * {@link LsFilesEntry} (mode, oid, merge stage, path), optionally scoped
   * to `options.pathspec`.
   *
   * **Details**
   *
   * The index-side sibling of `lsTree`: the only read that sees a
   * staged-but-uncommitted gitlink (`160000 <oid> 0 <path>`) — the state a
   * stage-without-commit window (a submodule pin/add) deliberately
   * produces, which a HEAD-side `lsTree` misreports.
   *
   * Data-first `lsFiles(cwd, options)`; data-last `lsFiles(options)(cwd)`.
   */
  readonly lsFiles: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run ls files, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.lsFiles({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: {
      readonly pathspec?: ReadonlyArray<string> | undefined
    }): (
      self: string
    ) => Effect.Effect<ReadonlyArray<LsFilesEntry>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run ls files in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.lsFiles("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: { readonly pathspec?: ReadonlyArray<string> | undefined }
    ): Effect.Effect<ReadonlyArray<LsFilesEntry>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git ls-remote [--heads] [--tags] <remote> [<patterns>...]` — the refs
   * `remote` advertises, as {@link LsRemoteEntry} values, optionally
   * filtered to branch heads and/or tags and/or shell-glob patterns.
   *
   * **Details**
   *
   * The one read that talks to the NETWORK. Auth failure and an unreachable
   * remote stay {@link GitCommandError} deliberately — no consumer branches
   * on them, so they carry no dedicated type. The validate-before-mutate
   * consumer story: look for the wanted ref in the listing, and on a miss
   * hand the entries to `LsRemoteEntry.nearMatches` for a suggestion (the
   * monorepo-prefixed-tag case, `effect@<ref>`). `remote` may be a URL; an
   * embedded credential never surfaces in an error value.
   *
   * Data-first `lsRemote(cwd, remote, options)`; data-last `lsRemote(remote, options)(cwd)`.
   */
  readonly lsRemote: {
    /**
     * Data-last: the remote and options first, then the working directory.
     *
     * **Example** (Run ls remote, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.lsRemote("origin", {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      remote: string,
      options: GitLsRemoteOptions
    ): (
      self: string
    ) => Effect.Effect<ReadonlyArray<LsRemoteEntry>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the remote and options in one call.
     *
     * **Example** (Run ls remote in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.lsRemote("/repo", "origin", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      remote: string,
      options: GitLsRemoteOptions
    ): Effect.Effect<ReadonlyArray<LsRemoteEntry>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git ls-tree -r -z [--full-tree] <ref> [-- <pathspec>...]` — every path in
   * the tree at `ref`, recursively, optionally scoped to `pathspec`.
   * `fullTree: true` lists the whole tree with root-anchored paths whatever
   * the `cwd`, so a reader need not resolve `repoRoot` first.
   *
   * **Details**
   *
   * Data-first `lsTree(cwd, ref, options)`; data-last `lsTree(ref, options)(cwd)`.
   */
  readonly lsTree: {
    /**
     * Data-last: the ref and options first, then the working directory.
     *
     * **Example** (Run ls tree, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.lsTree("HEAD", {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      ref: string,
      options: GitLsTreeOptions
    ): (
      self: string
    ) => Effect.Effect<ReadonlyArray<LsTreeEntry>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the ref and options in one call.
     *
     * **Example** (Run ls tree in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.lsTree("/repo", "HEAD", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      ref: string,
      options: GitLsTreeOptions
    ): Effect.Effect<ReadonlyArray<LsTreeEntry>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git merge-base <a> <b>` — the best common ancestor commit, trimmed.
   * For when absence is EXCEPTIONAL: two refs with no common ancestor fail
   * loudly as `GitCommandError` (git's silent exit 1 rides the generic
   * failure arm). When "no common ancestor" is a legitimate answer at your
   * call site — a reachability probe — use `mergeBaseOption` instead.
   *
   * **Details**
   *
   * Data-first `mergeBase(cwd, a, b)`; data-last `mergeBase(a, b)(cwd)`.
   */
  readonly mergeBase: {
    /**
     * Data-last: the a and b first, then the working directory.
     *
     * **Example** (Run merge base, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.mergeBase("main", "HEAD")
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      a: string,
      b: string
    ): (self: string) => Effect.Effect<string, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the a and b in one call.
     *
     * **Example** (Run merge base in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.mergeBase("/repo", "main", "HEAD")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, a: string, b: string): Effect.Effect<string, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git merge-base <a> <b>` — the best common ancestor commit, trimmed, as
   * a PROBE: two refs with no common ancestor (disjoint histories — a
   * grafted CI clone, an orphan branch) answer `Option.none`, never an
   * error, because git signals that case as a silent exit 1. An unknown ref
   * is still a real failure (`UnknownRefError`), and a noisy exit 1 stays a
   * loud `GitCommandError`. The sibling of `mergeBase`, which fails loudly
   * when the ancestor is absent.
   *
   * **Details**
   *
   * The value is a plain sha string — no decode or brand step. A caller
   * that only wants reachability ("do these histories connect?") reads the
   * boolean directly: `Option.isSome(yield* git.mergeBaseOption(cwd, a, b))`.
   *
   * Data-first `mergeBaseOption(cwd, a, b)`; data-last `mergeBaseOption(a, b)(cwd)`.
   */
  readonly mergeBaseOption: {
    /**
     * Data-last: the a and b first, then the working directory.
     *
     * **Example** (Run merge base option, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.mergeBaseOption("main", "HEAD")
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      a: string,
      b: string
    ): (self: string) => Effect.Effect<O.Option<string>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the a and b in one call.
     *
     * **Example** (Run merge base option in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.mergeBaseOption("/repo", "main", "HEAD")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      a: string,
      b: string
    ): Effect.Effect<O.Option<string>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git merge-tree --write-tree -z --name-only <base> <head>` — merges two
   * commits in the object store only, without touching the index, the
   * working tree or any ref, and answers a {@link MergeTreeResult}.
   *
   * **Details**
   *
   * A clean merge answers `clean` with the merged tree. A conflict is data,
   * not a failure: git's exit 1 answers `conflicted` with the tree it wrote
   * (conflict markers included), each conflicted path once and git's
   * informational messages. A revision git cannot resolve fails as
   * `UnknownRefError`, unrelated histories (exit 128) as `GitCommandError`,
   * and output the parser cannot read fails closed as `GitCommandError`
   * with an `unparseable merge-tree output` detail. Needs git 2.38 or later.
   *
   * Data-first `mergeTree(cwd, base, head)`; data-last `mergeTree(base, head)(cwd)`.
   */
  readonly mergeTree: {
    /**
     * Data-last: the base and head first, then the working directory.
     *
     * **Example** (Run merge tree, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.mergeTree("main", "HEAD")
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      base: string,
      head: string
    ): (self: string) => Effect.Effect<MergeTreeResult, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the base and head in one call.
     *
     * **Example** (Run merge tree in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.mergeTree("/repo", "main", "HEAD")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      base: string,
      head: string
    ): Effect.Effect<MergeTreeResult, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git mv [--force] -- <source> <destination>` — moves or
   * renames a tracked path, updating the index and the working tree
   * together.
   *
   * **Details**
   *
   * Data-first `mv(cwd, source, destination, options)`; data-last `mv(source, destination, options)(cwd)`.
   */
  readonly mv: {
    /**
     * Data-last: the source, destination and options first, then the working directory.
     *
     * **Example** (Run mv, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.mv("a.ts", "b.ts", {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      source: string,
      destination: string,
      options: GitForceOptions
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the source, destination and options in one call.
     *
     * **Example** (Run mv in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.mv("/repo", "a.ts", "b.ts", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      source: string,
      destination: string,
      options: GitForceOptions
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git diff --name-status -z [--relative] [--no-renames] [--find-renames=<n>%] [--diff-filter=<letters>] [<base> | <base>...<head> | <base> <head>] [-- <pathspec>...]`
   * — the changed paths with their status codes. `head` omitted diffs the
   * working tree against `base`; `head` present diffs the merge-base range,
   * or the two trees directly when `twoDot` is set.
   *
   * **Details**
   *
   * `findRenames` is the similarity threshold rename detection uses, a whole
   * percent 1..100; `diffFilter` keeps only the named status letters
   * (`[ACDMRTUXB*]`, lower case excludes them); `pathspec` scopes the diff;
   * `twoDot` emits `<base> <head>` in place of `<base>...<head>`;
   * `noRenames` turns rename detection off, so a move lists as `deleted`
   * plus `added`, and is refused together with `findRenames`. Either
   * option outside its domain, or a pathspec entry git would read as an
   * option, is refused typed before any spawn. Each rename or copy entry
   * carries git's similarity percent as {@link NameStatusEntry}'s `score`.
   * Output the parser cannot read fails as `GitCommandError` with an
   * `unparseable name-status output` detail — never as an invented entry.
   *
   * Data-first `nameStatus(cwd, options)`; data-last `nameStatus(options)(cwd)`.
   */
  readonly nameStatus: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run name status, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.nameStatus({ base: "main" })
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      options: GitNameStatusOptions & { readonly base: string }
    ): (
      self: string
    ) => Effect.Effect<ReadonlyArray<NameStatusEntry>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run name status in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.nameStatus("/repo", { base: "main" })
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: GitNameStatusOptions & { readonly base: string }
    ): Effect.Effect<ReadonlyArray<NameStatusEntry>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git notes --ref=<ref> list` — every note on the notes ref `ref` as a
   * {@link NoteEntry} (note blob id, annotated object id), in git's order.
   *
   * **Details**
   *
   * A notes ref that does not exist answers an empty list, not an error, the
   * same as a ref that holds no notes; pair with `refExists` when the two
   * must be told apart. Output that is not `<oid> <oid>` lines fails closed
   * as `GitCommandError`; an option-like ref is refused typed before any
   * spawn.
   *
   * Data-first `notesList(cwd, ref)`; data-last `notesList(ref)(cwd)`.
   */
  readonly notesList: {
    /**
     * Data-last: the ref first, then the working directory.
     *
     * **Example** (Run notes list, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.notesList("refs/notes/commits")
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      ref: string
    ): (
      self: string
    ) => Effect.Effect<ReadonlyArray<NoteEntry>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the ref in one call.
     *
     * **Example** (Run notes list in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.notesList("/repo", "refs/notes/commits")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      ref: string
    ): Effect.Effect<ReadonlyArray<NoteEntry>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git pull [--rebase] [--ff-only] <remote> [<ref>]` — fetches
   * and integrates.
   *
   * **Details**
   *
   * The two branchable failures are typed: {@link DirtyWorktreeError} when
   * local modifications block the merge before it starts (the tree is
   * untouched — commit or stash first), and {@link MergeConflictError} when
   * the merge stopped on conflicts (markers are in the tree; resolve or
   * abort). `remote` may be a URL; an embedded credential never surfaces in
   * an error value.
   *
   * Data-first `pull(cwd, options)`; data-last `pull(options)(cwd)`.
   */
  readonly pull: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run pull, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.pull({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      options: GitPullOptions & { readonly remote?: string | undefined }
    ): (
      self: string
    ) => Effect.Effect<
      void,
      GitCommandError | NotARepositoryError | UnknownRefError | MergeConflictError | DirtyWorktreeError
    >
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run pull in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.pull("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: GitPullOptions & { readonly remote?: string | undefined }
    ): Effect.Effect<
      void,
      GitCommandError | NotARepositoryError | UnknownRefError | MergeConflictError | DirtyWorktreeError
    >
  }

  /**
   * Mutating: `git push [--force | --force-with-lease] [--tags] [--set-upstream] <remote> [<refspec>]`
   * — updates remote refs.
   *
   * **Details**
   *
   * A rejected push — the remote moved (`fetch first` /
   * `non-fast-forward`), or a `--force-with-lease` lease failure
   * (`stale info`) — fails typed as {@link NonFastForwardError}, the signal
   * a fetch-then-retry fallback branches on. Every other failure stays
   * {@link GitCommandError}. `remote` may be a URL; an embedded credential
   * never surfaces in an error value.
   *
   * Data-first `push(cwd, options)`; data-last `push(options)(cwd)`.
   */
  readonly push: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run push, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.push({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      options: GitPushOptions & { readonly remote?: string | undefined }
    ): (
      self: string
    ) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError | NonFastForwardError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run push in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.push("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: GitPushOptions & { readonly remote?: string | undefined }
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError | NonFastForwardError>
  }

  /**
   * `git cat-file -e <ref>` — whether `ref` resolves to an existing object.
   *
   * **Details**
   *
   * Data-first `refExists(cwd, ref)`; data-last `refExists(ref)(cwd)`.
   */
  readonly refExists: {
    /**
     * Data-last: the ref first, then the working directory.
     *
     * **Example** (Run ref exists, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.refExists("HEAD")
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (ref: string): (self: string) => Effect.Effect<boolean, GitCommandError | NotARepositoryError>
    /**
     * Data-first: the working directory and the ref in one call.
     *
     * **Example** (Run ref exists in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.refExists("/repo", "HEAD")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, ref: string): Effect.Effect<boolean, GitCommandError | NotARepositoryError>
  }

  /**
   * Mutating: `git remote add <name> <url>` — registers a new remote.
   * `url`'s embedded credential (if any) never surfaces in an error value.
   *
   * **Details**
   *
   * Data-first `remoteAdd(cwd, name, url)`; data-last `remoteAdd(name, url)(cwd)`.
   */
  readonly remoteAdd: {
    /**
     * Data-last: the name and url first, then the working directory.
     *
     * **Example** (Run remote add, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.remoteAdd("upstream", "https://example.com/lib.git")
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      name: string,
      url: string
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the name and url in one call.
     *
     * **Example** (Run remote add in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.remoteAdd("/repo", "upstream", "https://example.com/lib.git")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      name: string,
      url: string
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git remote remove <name>` — deletes a remote, its
   * remote-tracking refs and its configuration. A missing remote fails
   * loudly as {@link GitCommandError} — probe with `remoteUrl` first when
   * idempotency is wanted.
   *
   * **Details**
   *
   * Data-first `remoteRemove(cwd, name)`; data-last `remoteRemove(name)(cwd)`.
   */
  readonly remoteRemove: {
    /**
     * Data-last: the name first, then the working directory.
     *
     * **Example** (Run remote remove, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.remoteRemove("upstream")
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (name: string): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the name in one call.
     *
     * **Example** (Run remote remove in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.remoteRemove("/repo", "upstream")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, name: string): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git remote set-url <name> <url>` — rewrites a remote's fetch
   * URL. `url`'s embedded credential (if any) never surfaces in an error
   * value.
   *
   * **Details**
   *
   * Data-first `remoteSetUrl(cwd, name, url)`; data-last `remoteSetUrl(name, url)(cwd)`.
   */
  readonly remoteSetUrl: {
    /**
     * Data-last: the name and url first, then the working directory.
     *
     * **Example** (Run remote set url, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.remoteSetUrl("upstream", "https://example.com/lib.git")
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      name: string,
      url: string
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the name and url in one call.
     *
     * **Example** (Run remote set url in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.remoteSetUrl("/repo", "upstream", "https://example.com/lib.git")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      name: string,
      url: string
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git remote get-url [--push] <remote>` — the trimmed fetch URL (or, with
   * `options.push`, the push URL), or `Option.none` when the remote does not
   * exist.
   *
   * **Details**
   *
   * Data-first `remoteUrl(cwd, options)`; data-last `remoteUrl(options)(cwd)`.
   */
  readonly remoteUrl: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run remote url, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.remoteUrl({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      options: GitRemoteUrlOptions
    ): (self: string) => Effect.Effect<O.Option<string>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run remote url in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.remoteUrl("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: GitRemoteUrlOptions
    ): Effect.Effect<O.Option<string>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: replaces the notes ref `ref` with one parentless commit that
   * holds exactly `notes`, via `git fast-import`, and answers the new commit
   * id.
   *
   * **Details**
   *
   * The notes tree uses `git notes`' own fan-out, so `git notes` and
   * `git log --notes` read it. With a fixed {@link NotesCommit} the commit
   * id depends on the notes alone: rewriting the same notes leaves the ref
   * where it was, whatever it held before. The index and work tree are not
   * touched. A ref outside `refs/notes/`, a malformed or repeated object id,
   * or an identity containing `<`, `>` or a newline is refused typed before
   * any spawn.
   *
   * **Gotchas**
   *
   * The new commit never descends from the old tip, so publishing the ref
   * needs a forced push and fetching it a `+` refspec.
   *
   * Data-first `replaceNotes(cwd, ref, notes, commit)`; data-last `replaceNotes(ref, notes, commit)(cwd)`.
   */
  readonly replaceNotes: {
    /**
     * Data-last: the ref, notes and commit first, then the working directory.
     *
     * **Example** (Run replace notes, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     * import { NotesCommit } from "@beep/git/GitModels"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.replaceNotes("refs/notes/commits", [], NotesCommit.make({ message: "notes", name: "bot", email: "bot@example.com", timestamp: 0 }))
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      ref: string,
      notes: ReadonlyArray<NoteWrite>,
      commit: NotesCommit
    ): (self: string) => Effect.Effect<string, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the ref, notes and commit in one call.
     *
     * **Example** (Run replace notes in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     * import { NotesCommit } from "@beep/git/GitModels"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.replaceNotes("/repo", "refs/notes/commits", [], NotesCommit.make({ message: "notes", name: "bot", email: "bot@example.com", timestamp: 0 }))
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      ref: string,
      notes: ReadonlyArray<NoteWrite>,
      commit: NotesCommit
    ): Effect.Effect<string, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git rev-parse --show-toplevel` — the absolute repository root path, trimmed.
   *
   * **Gotchas**
   *
   * The path is PHYSICAL: git resolves symlinks, so it need not match the
   * spelling the caller reached the repository by (every macOS tmpdir:
   * `/var` → `/private/var`). Bound an upward walk by it with
   * `@beep/walker`'s `Walker.ascendWithin`, never `Walker.ascend`'s
   * lexical `stopAt`. For identity across worktrees, use `commonDir`.
   *
   * **Example** (Run repo root in a repository)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { GitShape } from "@beep/git/Git"
   * import { Git } from "@beep/git/Git"
   *
   * const program = Effect.gen(function* () {
   *   const git: GitShape = yield* Git
   *   return yield* git.repoRoot("/repo")
   * })
   * Effect.isEffect(program) // => true
   * ```
   */
  readonly repoRoot: (self: string) => Effect.Effect<string, GitCommandError | NotARepositoryError | UnknownRefError>

  /**
   * Mutating: `git reset --soft|--mixed|--hard [<ref>]` — moves `HEAD` (and,
   * per `options.mode`, the index and working tree) to `options.ref`
   * (default `HEAD`, i.e. unstage/discard against the current commit).
   *
   * **Details**
   *
   * The restore-before-retry primitive: **a failed reset fails loudly and
   * typed** (`GitCommandError` on any non-zero exit), never a silent no-op —
   * a reset that silently did nothing would hand a retry of a
   * non-idempotent operation the same dirty tree. `mode` defaults to
   * `"mixed"` (git's own default), emitted explicitly in the argv.
   *
   * `mode: "hard"` is destructive and legitimately reached for: after
   * committing through an out-of-band channel (e.g. the GitHub Data API,
   * which writes the commit server-side), `reset --hard origin/<branch>`
   * is how the local tree is synchronized to the commit it never made.
   *
   * Data-first `reset(cwd, options)`; data-last `reset(options)(cwd)`.
   */
  readonly reset: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run reset, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.reset({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      options: GitResetOptions
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run reset in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.reset("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: GitResetOptions
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git restore [--source <ref>] [--staged] [--worktree] -- <paths...>`
   * — restores `paths` from the index, or from `options.source`. The
   * `checkout -- .`-shaped operation: `restore(cwd, ["."], {})` discards all
   * unstaged working-tree changes.
   *
   * **Details**
   *
   * A separate member deliberately, because `checkout`'s option-injection
   * guard refuses `--` and option-like refs by design and stays that way.
   * `restore`'s paths always sit behind a literal `--`, so they are
   * injection-safe by construction; only `options.source` is a guarded ref.
   * With neither `staged` nor `worktree` set, git restores the working tree.
   *
   * Data-first `restore(cwd, paths, options)`; data-last `restore(paths, options)(cwd)`.
   */
  readonly restore: {
    /**
     * Data-last: the paths and options first, then the working directory.
     *
     * **Example** (Run restore, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.restore(["src"], {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      paths: ReadonlyArray<string>,
      options: GitRestoreOptions
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the paths and options in one call.
     *
     * **Example** (Run restore in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.restore("/repo", ["src"], {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      paths: ReadonlyArray<string>,
      options: GitRestoreOptions
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git rev-list [--max-count=<n>] [--first-parent] <ref>` — the commit
   * shas reachable from `ref` (which may be a range, `main..feat`), newest
   * first. A non-integer `options.limit` is refused typed before any spawn.
   *
   * **Details**
   *
   * Data-first `revList(cwd, ref, options)`; data-last `revList(ref, options)(cwd)`.
   */
  readonly revList: {
    /**
     * Data-last: the ref and options first, then the working directory.
     *
     * **Example** (Run rev list, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.revList("HEAD", {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      ref: string,
      options: GitRevListOptions
    ): (self: string) => Effect.Effect<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the ref and options in one call.
     *
     * **Example** (Run rev list in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.revList("/repo", "HEAD", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      ref: string,
      options: GitRevListOptions
    ): Effect.Effect<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git rev-list --count [--first-parent] <range> --` — how many commits
   * `range` selects (`base..head`, one ref, `^a b`), as a non-negative
   * integer.
   *
   * **Details**
   *
   * The answer is decoded fail-closed: anything but one decimal count fails
   * as `GitCommandError` with an `unparseable rev-list count output` detail,
   * never as zero. A range git cannot resolve fails as `UnknownRefError`;
   * an option-like range is refused typed before any spawn.
   *
   * Data-first `revListCount(cwd, range, options)`; data-last `revListCount(range, options)(cwd)`.
   */
  readonly revListCount: {
    /**
     * Data-last: the range and options first, then the working directory.
     *
     * **Example** (Run rev list count, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.revListCount("main..HEAD", {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      range: string,
      options: GitFirstParentOptions
    ): (self: string) => Effect.Effect<number, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the range and options in one call.
     *
     * **Example** (Run rev list count in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.revListCount("/repo", "main..HEAD", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      range: string,
      options: GitFirstParentOptions
    ): Effect.Effect<number, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git rev-parse --verify <ref>` — resolves `ref` to its full object id,
   * trimmed. With any option the argv is
   * `rev-parse --verify [--quiet] --end-of-options <ref>[^{commit}]`:
   * `peel: "commit"` resolves an annotated tag through to its commit, and
   * `quiet` keeps git's unknown-ref diagnostic off stderr. An unknown ref is
   * `UnknownRefError` either way — with `quiet` git signals it as a silent
   * exit 1, which this member alone reads as unknown-ref.
   *
   * **Details**
   *
   * Data-first `revParse(cwd, ref, options)`; data-last `revParse(ref, options)(cwd)`.
   */
  readonly revParse: {
    /**
     * Data-last: the ref and options first, then the working directory.
     *
     * **Example** (Run rev parse, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.revParse("HEAD", {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      ref: string,
      options: GitRevParseOptions
    ): (self: string) => Effect.Effect<string, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the ref and options in one call.
     *
     * **Example** (Run rev parse in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.revParse("/repo", "HEAD", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      ref: string,
      options: GitRevParseOptions
    ): Effect.Effect<string, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git rm [--cached] [-r] [--force] -- <paths...>` — removes
   * `paths` from the index and (without `options.cached`) the working tree.
   * `cached: true` is the unstage-but-keep-file form a submodule removal
   * sequence needs.
   *
   * **Details**
   *
   * Data-first `rm(cwd, paths, options)`; data-last `rm(paths, options)(cwd)`.
   */
  readonly rm: {
    /**
     * Data-last: the paths and options first, then the working directory.
     *
     * **Example** (Run rm, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.rm(["src"], {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      paths: ReadonlyArray<string>,
      options: GitRmOptions
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the paths and options in one call.
     *
     * **Example** (Run rm in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.rm("/repo", ["src"], {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      paths: ReadonlyArray<string>,
      options: GitRmOptions
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git show <ref>:<path>` — the contents of `path` at `ref`, or `Option.none` if absent there.
   *
   * **Details**
   *
   * Data-first `show(cwd, ref, path)`; data-last `show(ref, path)(cwd)`.
   */
  readonly show: {
    /**
     * Data-last: the ref and path first, then the working directory.
     *
     * **Example** (Run show, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.show("HEAD", "src/index.ts")
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      ref: string,
      path: string
    ): (self: string) => Effect.Effect<O.Option<string>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the ref and path in one call.
     *
     * **Example** (Run show in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.show("/repo", "HEAD", "src/index.ts")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      ref: string,
      path: string
    ): Effect.Effect<O.Option<string>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git sparse-checkout set (--cone | --no-cone) <patterns...>`
   * — rewrites which paths are checked out in the working tree to
   * `patterns`, in cone mode or full pattern mode per `options.cone`.
   *
   * **Details**
   *
   * Data-first `sparseCheckoutSet(cwd, patterns, options)`; data-last `sparseCheckoutSet(patterns, options)(cwd)`.
   */
  readonly sparseCheckoutSet: {
    /**
     * Data-last: the patterns and options first, then the working directory.
     *
     * **Example** (Run sparse checkout set, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.sparseCheckoutSet(["docs/*"], { cone: true })
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      patterns: ReadonlyArray<string>,
      options: { readonly cone: boolean }
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the patterns and options in one call.
     *
     * **Example** (Run sparse checkout set in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.sparseCheckoutSet("/repo", ["docs/*"], { cone: true })
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      patterns: ReadonlyArray<string>,
      options: { readonly cone: boolean }
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git diff --name-only -z [--relative] --cached [--no-renames] [--diff-filter=<letters>] [<head>] [-- <pathspec>...]`
   * — the staged paths: the index against `HEAD`, or against `head` when one
   * is named. `diffFilter`, `noRenames` and `pathspec` behave as they do for
   * `changedFiles`, guards included.
   *
   * **Details**
   *
   * Data-first `stagedChanges(cwd, options)`; data-last `stagedChanges(options)(cwd)`.
   */
  readonly stagedChanges: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run staged changes, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.stagedChanges({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      options: GitWorkingDiffOptions
    ): (self: string) => Effect.Effect<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run staged changes in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.stagedChanges("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: GitWorkingDiffOptions
    ): Effect.Effect<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git stash apply [stash@{n}]` — applies a stash entry and
   * keeps it on the stack. Fails exactly like `stashPop`
   * ({@link DirtyWorktreeError} / {@link MergeConflictError} are the
   * branchable shapes).
   *
   * **Details**
   *
   * Data-first `stashApply(cwd, options)`; data-last `stashApply(options)(cwd)`.
   */
  readonly stashApply: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run stash apply, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.stashApply({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: {
      readonly index?: number | undefined
    }): (
      self: string
    ) => Effect.Effect<
      void,
      GitCommandError | NotARepositoryError | UnknownRefError | MergeConflictError | DirtyWorktreeError
    >
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run stash apply in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.stashApply("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: { readonly index?: number | undefined }
    ): Effect.Effect<
      void,
      GitCommandError | NotARepositoryError | UnknownRefError | MergeConflictError | DirtyWorktreeError
    >
  }

  /**
   * Mutating: `git stash drop [stash@{n}]` — deletes a stash entry
   * (`options.index`, default the latest) without applying it.
   *
   * **Details**
   *
   * Data-first `stashDrop(cwd, options)`; data-last `stashDrop(options)(cwd)`.
   */
  readonly stashDrop: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run stash drop, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.stashDrop({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      options: StashIndex
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run stash drop in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.stashDrop("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, options: StashIndex): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git stash list -z --format=%gd%x1f%H%x1f%gs` — every stash entry as a
   * {@link StashEntry} (reflog selector, sha, subject). The entry's
   * position in the returned array IS its current index — `entries[2]` is
   * `stash@{2}` — which is what the index-taking stash methods consume.
   *
   * **Example** (Run stash list in a repository)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { GitShape } from "@beep/git/Git"
   * import { Git } from "@beep/git/Git"
   *
   * const program = Effect.gen(function* () {
   *   const git: GitShape = yield* Git
   *   return yield* git.stashList("/repo")
   * })
   * Effect.isEffect(program) // => true
   * ```
   */
  readonly stashList: (
    self: string
  ) => Effect.Effect<ReadonlyArray<StashEntry>, GitCommandError | NotARepositoryError | UnknownRefError>

  /**
   * Mutating: `git stash pop [stash@{n}]` — applies a stash entry
   * (`options.index`, default the latest) and drops it on success.
   *
   * **Details**
   *
   * The two branchable failures are typed: {@link DirtyWorktreeError} when
   * local changes would be overwritten (the tree is untouched), and
   * {@link MergeConflictError} when the apply stopped on conflicts — in
   * that case the stash entry is KEPT, and the caller owns resolving. A
   * non-integer index is refused typed before any spawn.
   *
   * Data-first `stashPop(cwd, options)`; data-last `stashPop(options)(cwd)`.
   */
  readonly stashPop: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run stash pop, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.stashPop({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: {
      readonly index?: number | undefined
    }): (
      self: string
    ) => Effect.Effect<
      void,
      GitCommandError | NotARepositoryError | UnknownRefError | MergeConflictError | DirtyWorktreeError
    >
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run stash pop in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.stashPop("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: { readonly index?: number | undefined }
    ): Effect.Effect<
      void,
      GitCommandError | NotARepositoryError | UnknownRefError | MergeConflictError | DirtyWorktreeError
    >
  }

  /**
   * Mutating: `git stash push [--include-untracked] [--keep-index] [-m <message>] [-- <paths>...]`
   * — saves the working-tree (and index) state onto the stash stack and
   * resets the tree to `HEAD`; `options.keepIndex` leaves the staged changes
   * in the index and the working tree.
   *
   * **Details**
   *
   * Data-first `stashPush(cwd, options)`; data-last `stashPush(options)(cwd)`.
   */
  readonly stashPush: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run stash push, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.stashPush({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      options: GitStashPushOptions
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run stash push in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.stashPush("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: GitStashPushOptions
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git [--no-optional-locks] status --porcelain -z [--untracked-files=<mode>] [--ignore-submodules=<when>] [--no-renames] [-- <pathspec>...]`
   * — the working tree's porcelain status listing.
   *
   * **Details**
   *
   * `untrackedFiles: "all"` names every file inside an untracked directory
   * where git's default collapses it to one `dir/` entry (`"no"` drops
   * untracked paths); `ignoreSubmodules` picks which submodule changes are
   * hidden; `noRenames` reports a staged rename as a `D` and an `A` entry
   * instead of one `R` entry carrying `origPath`; `noOptionalLocks` is the
   * GLOBAL flag that keeps git from refreshing the index on disk, for a
   * reader polling a tree another process is working in; `pathspec` scopes
   * the report behind `--`, each entry passing the option-like guard. With no
   * option passed the argv is unchanged.
   *
   * Data-first `status(cwd, options)`; data-last `status(options)(cwd)`.
   */
  readonly status: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run status, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.status({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      options: GitStatusOptions
    ): (
      self: string
    ) => Effect.Effect<ReadonlyArray<StatusEntry>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run status in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.status("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: GitStatusOptions
    ): Effect.Effect<ReadonlyArray<StatusEntry>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git submodule absorbgitdirs [-- <paths>...]` — moves each
   * submodule's embedded `.git` directory into the superproject's
   * `.git/modules/` and leaves a gitfile pointer behind.
   *
   * **Details**
   *
   * Data-first `submoduleAbsorbgitdirs(cwd, options)`; data-last `submoduleAbsorbgitdirs(options)(cwd)`.
   */
  readonly submoduleAbsorbgitdirs: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run submodule absorbgitdirs, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.submoduleAbsorbgitdirs({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: {
      readonly paths?: ReadonlyArray<string> | undefined
    }): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run submodule absorbgitdirs in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.submoduleAbsorbgitdirs("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: { readonly paths?: ReadonlyArray<string> | undefined }
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git submodule add [--depth <n>] -- <url> <path>` —
   * registers and initializes a new submodule at `options.path`, cloned
   * from `options.url`, optionally shallow.
   *
   * **Details**
   *
   * Data-first `submoduleAdd(cwd, options)`; data-last `submoduleAdd(options)(cwd)`.
   */
  readonly submoduleAdd: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run submodule add, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.submoduleAdd({ url: "https://example.com/lib.git", path: "vendor/lib" })
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      options: GitSubmoduleAddOptions & { readonly url: string }
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run submodule add in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.submoduleAdd("/repo", { url: "https://example.com/lib.git", path: "vendor/lib" })
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: GitSubmoduleAddOptions & { readonly url: string }
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git submodule deinit [--force] (--all | -- <paths>...)` —
   * unregisters submodules: clears their working trees and removes their
   * `.git/config` registration. Requires either `options.paths` or
   * `options.all: true`; neither is refused typed before any spawn, exactly
   * as git itself would refuse it. `options.force` discards local changes
   * in the submodule working tree.
   *
   * **Details**
   *
   * Data-first `submoduleDeinit(cwd, options)`; data-last `submoduleDeinit(options)(cwd)`.
   */
  readonly submoduleDeinit: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run submodule deinit, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.submoduleDeinit({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      options: GitSubmoduleDeinitOptions & { readonly paths?: ReadonlyArray<string> | undefined }
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run submodule deinit in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.submoduleDeinit("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: GitSubmoduleDeinitOptions & { readonly paths?: ReadonlyArray<string> | undefined }
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git submodule foreach [--quiet] [--recursive] <command>` — runs one
   * shell command string in every checked-out submodule and returns the
   * collected stdout. The command can mutate anything, which is why the
   * method is marked mutating regardless of what it runs; a command
   * beginning with `-` is refused typed before any spawn. Without
   * `options.quiet` git prints `Entering '<path>'` on stdout before each
   * submodule's output; with it the stdout is the command's alone.
   *
   * **Details**
   *
   * Data-first `submoduleForeach(cwd, command, options)`; data-last `submoduleForeach(command, options)(cwd)`.
   */
  readonly submoduleForeach: {
    /**
     * Data-last: the command and options first, then the working directory.
     *
     * **Example** (Run submodule foreach, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.submoduleForeach("git status", {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      command: string,
      options: GitSubmoduleForeachOptions
    ): (self: string) => Effect.Effect<string, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the command and options in one call.
     *
     * **Example** (Run submodule foreach in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.submoduleForeach("/repo", "git status", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      command: string,
      options: GitSubmoduleForeachOptions
    ): Effect.Effect<string, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git submodule init [-- <paths>...]` — registers submodules
   * from `.gitmodules` into `.git/config` (all of them, or only
   * `options.paths`) without cloning or checking anything out.
   *
   * **Details**
   *
   * Data-first `submoduleInit(cwd, options)`; data-last `submoduleInit(options)(cwd)`.
   */
  readonly submoduleInit: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run submodule init, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.submoduleInit({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: {
      readonly paths?: ReadonlyArray<string> | undefined
    }): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run submodule init in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.submoduleInit("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: { readonly paths?: ReadonlyArray<string> | undefined }
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git submodule set-branch (--branch <branch> | --default) -- <path>`
   * — records the branch the submodule tracks in `.gitmodules`, or clears
   * it back to the default when `options.branch` is omitted.
   *
   * **Details**
   *
   * Data-first `submoduleSetBranch(cwd, path, options)`; data-last `submoduleSetBranch(path, options)(cwd)`.
   */
  readonly submoduleSetBranch: {
    /**
     * Data-last: the path and options first, then the working directory.
     *
     * **Example** (Run submodule set branch, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.submoduleSetBranch("vendor/lib", {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      path: string,
      options: GitSubmoduleSetBranchOptions
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the path and options in one call.
     *
     * **Example** (Run submodule set branch in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.submoduleSetBranch("/repo", "vendor/lib", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      path: string,
      options: GitSubmoduleSetBranchOptions
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git submodule set-url -- <path> <url>` — rewrites the
   * submodule's URL in `.gitmodules` and synchronizes it into `.git/config`.
   *
   * **Details**
   *
   * The url never surfaces raw in an error — an embedded `userinfo@`
   * credential is masked in `GitCommandError.args`/`.message` —.
   *
   * Data-first `submoduleSetUrl(cwd, path, url)`; data-last `submoduleSetUrl(path, url)(cwd)`.
   */
  readonly submoduleSetUrl: {
    /**
     * Data-last: the path and url first, then the working directory.
     *
     * **Example** (Run submodule set url, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.submoduleSetUrl("vendor/lib", "https://example.com/lib.git")
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      path: string,
      url: string
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the path and url in one call.
     *
     * **Example** (Run submodule set url in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.submoduleSetUrl("/repo", "vendor/lib", "https://example.com/lib.git")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      path: string,
      url: string
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git submodule status [--recursive] [-- <paths>...]` — one
   * {@link SubmoduleStatusEntry} per registered submodule, decoding git's
   * state prefix (`current` / `uninitialized` / `outOfSync` / `conflict`).
   *
   * **Details**
   *
   * The output is line-based (git offers no `-z` mode here), so a submodule
   * path containing a newline would corrupt the parse — a git-imposed
   * limitation, recorded on the entry class.
   *
   * Data-first `submoduleStatus(cwd, options)`; data-last `submoduleStatus(options)(cwd)`.
   */
  readonly submoduleStatus: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run submodule status, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.submoduleStatus({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      options: GitSubmodulePathsOptions
    ): (
      self: string
    ) => Effect.Effect<ReadonlyArray<SubmoduleStatusEntry>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run submodule status in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.submoduleStatus("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: GitSubmodulePathsOptions
    ): Effect.Effect<ReadonlyArray<SubmoduleStatusEntry>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git submodule sync [--recursive] [-- <paths>...]` — re-copies
   * each submodule's URL from `.gitmodules` into `.git/config` (and the
   * submodule's own `remote.origin.url`), so a `.gitmodules` URL change
   * actually reaches git's live configuration.
   *
   * **Details**
   *
   * Data-first `submoduleSync(cwd, options)`; data-last `submoduleSync(options)(cwd)`.
   */
  readonly submoduleSync: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run submodule sync, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.submoduleSync({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      options: GitSubmodulePathsOptions
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run submodule sync in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.submoduleSync("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: GitSubmodulePathsOptions
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating:
   * `git submodule update [--init] [--checkout] [--remote] [--no-fetch] [--recursive] [--force] [--depth <n>] [-- <paths>...]`
   * — updates registered submodules in the working tree, optionally
   * initializing them (`options.init`), with an optional depth limit and
   * scoped to `options.paths`.
   *
   * **Details**
   *
   * `options.checkout` is the documented override for a
   * `submodule.<name>.update = none` configuration — without it, updating
   * such a submodule silently no-ops (git reports success and checks out
   * nothing). `options.fetch` accepts only the literal `false` (emitting
   * `--no-fetch`): the default already fetches and git has no positive
   * spelling. `options.remote` tracks the remote branch's tip instead of
   * the recorded sha; `options.recursive` descends into nested submodules;
   * `options.force` discards local changes in the submodule working tree.
   *
   * Data-first `submoduleUpdate(cwd, options)`; data-last `submoduleUpdate(options)(cwd)`.
   */
  readonly submoduleUpdate: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run submodule update, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.submoduleUpdate({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      options: GitSubmoduleUpdateOptions
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run submodule update in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.submoduleUpdate("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: GitSubmoduleUpdateOptions
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git tag [--force] [-m <message>] <name> [<ref>]` — creates a
   * lightweight tag at `options.ref` (default `HEAD`), or an annotated one
   * when `options.message` is given. An existing tag fails loudly unless
   * `options.force` is set.
   *
   * **Details**
   *
   * Data-first `tagCreate(cwd, name, options)`; data-last `tagCreate(name, options)(cwd)`.
   */
  readonly tagCreate: {
    /**
     * Data-last: the name and options first, then the working directory.
     *
     * **Example** (Run tag create, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.tagCreate("v1.0.0", {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      name: string,
      options: GitTagCreateOptions
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the name and options in one call.
     *
     * **Example** (Run tag create in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.tagCreate("/repo", "v1.0.0", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      name: string,
      options: GitTagCreateOptions
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git tag --delete <name>` — deletes a local tag.
   *
   * **Details**
   *
   * Data-first `tagDelete(cwd, name)`; data-last `tagDelete(name)(cwd)`.
   */
  readonly tagDelete: {
    /**
     * Data-last: the name first, then the working directory.
     *
     * **Example** (Run tag delete, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.tagDelete("v1.0.0")
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (name: string): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the name in one call.
     *
     * **Example** (Run tag delete in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.tagDelete("/repo", "v1.0.0")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, name: string): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git tag --list [<pattern>]` — tag names, optionally filtered by a
   * shell-glob `options.pattern`.
   *
   * **Details**
   *
   * Data-first `tagList(cwd, options)`; data-last `tagList(options)(cwd)`.
   */
  readonly tagList: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run tag list, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.tagList({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: {
      readonly pattern?: string | undefined
    }): (self: string) => Effect.Effect<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run tag list in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.tagList("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: { readonly pattern?: string | undefined }
    ): Effect.Effect<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git diff --name-only -z [--relative] [--no-renames] [--diff-filter=<letters>] [<head>] [-- <pathspec>...]`
   * — the unstaged working-tree paths: the working tree against the index,
   * or against the commit `head` when one is named (staged and unstaged
   * changes alike, then). `diffFilter`, `noRenames` and `pathspec` behave as
   * they do for `changedFiles`, guards included.
   *
   * **Details**
   *
   * Data-first `unstagedChanges(cwd, options)`; data-last `unstagedChanges(options)(cwd)`.
   */
  readonly unstagedChanges: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run unstaged changes, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.unstagedChanges({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      options: GitWorkingDiffOptions
    ): (self: string) => Effect.Effect<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run unstaged changes in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.unstagedChanges("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: GitWorkingDiffOptions
    ): Effect.Effect<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git ls-files --others --exclude-standard -z [--full-name] [-- <pathspec>...]`
   * — the untracked paths, optionally scoped to `pathspec` (each entry passing
   * the option-like guard).
   *
   * **Details**
   *
   * Data-first `untrackedFiles(cwd, options)`; data-last `untrackedFiles(options)(cwd)`.
   */
  readonly untrackedFiles: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run untracked files, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.untrackedFiles({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      options: GitUntrackedFilesOptions
    ): (self: string) => Effect.Effect<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run untracked files in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.untrackedFiles("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: GitUntrackedFilesOptions
    ): Effect.Effect<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git check-ref-format <ref>`, then `git update-ref <ref> <new> ""`
   * for `{ create: <new> }` or `git update-ref -d <ref> <expected>` for
   * `{ delete: <expected> }` — creates or deletes one ref as a
   * compare-and-swap.
   *
   * **Details**
   *
   * The refname is checked by git's own `check-ref-format` before any ref
   * is written: an invalid name (a space, `..`, a one-level name) is
   * refused as `GitCommandError` of kind `"refused"`. A create fails as
   * `GitCommandError` (kind `"failed"`, git's stderr kept) when the ref
   * already exists, and a delete when the ref no longer points at
   * `expected`; the callers branch on the failure, not on a conflict tag. A
   * value git cannot resolve fails as `GitCommandError`, or as
   * `UnknownRefError` when git's stderr names it an unknown revision. An
   * option-like ref or value is refused typed before any spawn.
   *
   * Data-first `updateRef(cwd, ref, change)`; data-last `updateRef(ref, change)(cwd)`.
   */
  readonly updateRef: {
    /**
     * Data-last: the ref and change first, then the working directory.
     *
     * **Example** (Run update ref, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git, UpdateRefChange } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.updateRef("refs/heads/feature", UpdateRefChange.cases.Create.make({ create: "a".repeat(40) }))
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      ref: string,
      change: UpdateRefChange
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the ref and change in one call.
     *
     * **Example** (Run update ref in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git, UpdateRefChange } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.updateRef("/repo", "refs/heads/feature", UpdateRefChange.cases.Create.make({ create: "a".repeat(40) }))
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      ref: string,
      change: UpdateRefChange
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git for-each-ref --format=%(refname)%00%(upstream) refs/heads/<branch>`
   * — the full upstream refname a local branch tracks
   * (`refs/remotes/origin/main`), or `Option.none` when the branch has no
   * upstream or does not exist.
   *
   * **Details**
   *
   * The answer comes from exactly `refs/heads/<branch>`: for-each-ref also
   * matches the pattern as a path prefix, and a prefix match for another
   * branch (`feat/x` for `feat`) is ignored rather than reported as this
   * branch's upstream. An option-like branch is refused typed before any
   * spawn; a line the parser cannot read fails closed as `GitCommandError`.
   *
   * Data-first `upstream(cwd, branch)`; data-last `upstream(branch)(cwd)`.
   */
  readonly upstream: {
    /**
     * Data-last: the branch first, then the working directory.
     *
     * **Example** (Run upstream, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.upstream("main")
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (branch: string): (self: string) => Effect.Effect<O.Option<string>, GitCommandError | NotARepositoryError>
    /**
     * Data-first: the working directory and the branch in one call.
     *
     * **Example** (Run upstream in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.upstream("/repo", "main")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, branch: string): Effect.Effect<O.Option<string>, GitCommandError | NotARepositoryError>
  }

  /**
   * The union of unstaged, staged and untracked working-tree paths —
   * `git diff --name-only -z [--relative]`, `--cached`, and
   * `git ls-files --others --exclude-standard -z`, deduplicated. Pass
   * `relative: true` for `cwd`-relative diff paths (`ls-files` reports
   * `cwd`-relative paths by default too; when `relative` is `false`,
   * `--full-name` makes it repo-root-relative instead, matching the
   * un-`--relative` diffs). No ref is involved, so it never fails `UnknownRefError`.
   *
   * **Details**
   *
   * Data-first `workingChanges(cwd, options)`; data-last `workingChanges(options)(cwd)`.
   */
  readonly workingChanges: {
    /**
     * Data-last: the options first, then the working directory.
     *
     * **Example** (Run working changes, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.workingChanges({})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: {
      readonly relative?: boolean | undefined
    }): (self: string) => Effect.Effect<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the options in one call.
     *
     * **Example** (Run working changes in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.workingChanges("/repo", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: { readonly relative?: boolean | undefined }
    ): Effect.Effect<ReadonlyArray<string>, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git worktree add [--force] [--detach] [-b <name>] <path> [<ref>]` —
   * creates a linked working tree at `path`, checked out at `options.ref`
   * (or a branch named after `path`'s basename). `options.newBranch`
   * creates that branch at `options.ref` and checks it out; it is refused
   * together with `detach`, and when git would read it as an option.
   *
   * **Details**
   *
   * Data-first `worktreeAdd(cwd, path, options)`; data-last `worktreeAdd(path, options)(cwd)`.
   */
  readonly worktreeAdd: {
    /**
     * Data-last: the path and options first, then the working directory.
     *
     * **Example** (Run worktree add, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.worktreeAdd("../feature", {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      path: string,
      options: GitWorktreeAddOptions
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the path and options in one call.
     *
     * **Example** (Run worktree add in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.worktreeAdd("/repo", "../feature", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      path: string,
      options: GitWorktreeAddOptions
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * `git worktree list --porcelain -z` — every working tree (the main one
   * first) as a {@link WorktreeEntry}; `prunable` reports whether
   * `worktree prune` would remove the entry.
   *
   * **Example** (Run worktree list in a repository)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { GitShape } from "@beep/git/Git"
   * import { Git } from "@beep/git/Git"
   *
   * const program = Effect.gen(function* () {
   *   const git: GitShape = yield* Git
   *   return yield* git.worktreeList("/repo")
   * })
   * Effect.isEffect(program) // => true
   * ```
   */
  readonly worktreeList: (
    self: string
  ) => Effect.Effect<ReadonlyArray<WorktreeEntry>, GitCommandError | NotARepositoryError | UnknownRefError>

  /**
   * Mutating: `git worktree lock [--reason <reason>] <path>` — keeps a
   * linked working tree's registration through `worktree prune` even while
   * its directory is missing. Locking a locked worktree fails loudly.
   *
   * **Details**
   *
   * Data-first `worktreeLock(cwd, path, options)`; data-last `worktreeLock(path, options)(cwd)`.
   */
  readonly worktreeLock: {
    /**
     * Data-last: the path and options first, then the working directory.
     *
     * **Example** (Run worktree lock, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.worktreeLock("../feature", {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      path: string,
      options: GitWorktreeLockOptions
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the path and options in one call.
     *
     * **Example** (Run worktree lock in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.worktreeLock("/repo", "../feature", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      path: string,
      options: GitWorktreeLockOptions
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git worktree prune` — drops the registrations of linked
   * working trees whose directory no longer exists. Directories still on
   * disk are never touched, so it is safe to run after every removal.
   *
   * **Example** (Run worktree prune in a repository)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { GitShape } from "@beep/git/Git"
   * import { Git } from "@beep/git/Git"
   *
   * const program = Effect.gen(function* () {
   *   const git: GitShape = yield* Git
   *   return yield* git.worktreePrune("/repo")
   * })
   * Effect.isEffect(program) // => true
   * ```
   */
  readonly worktreePrune: (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>

  /**
   * Mutating: `git worktree remove [--force] <path>` — removes a linked
   * working tree. A dirty worktree fails loudly unless `options.force` is
   * set.
   *
   * **Details**
   *
   * Data-first `worktreeRemove(cwd, path, options)`; data-last `worktreeRemove(path, options)(cwd)`.
   */
  readonly worktreeRemove: {
    /**
     * Data-last: the path and options first, then the working directory.
     *
     * **Example** (Run worktree remove, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.worktreeRemove("../feature", {})
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      path: string,
      options: GitForceOptions
    ): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the path and options in one call.
     *
     * **Example** (Run worktree remove in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.worktreeRemove("/repo", "../feature", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      path: string,
      options: GitForceOptions
    ): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }

  /**
   * Mutating: `git worktree unlock <path>` — lifts a lock so
   * `worktree prune` may drop the registration again. Unlocking an unlocked
   * worktree fails loudly.
   *
   * **Details**
   *
   * Data-first `worktreeUnlock(cwd, path)`; data-last `worktreeUnlock(path)(cwd)`.
   */
  readonly worktreeUnlock: {
    /**
     * Data-last: the path first, then the working directory.
     *
     * **Example** (Run worktree unlock, working directory given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   const run = git.worktreeUnlock("../feature")
     *   return yield* run("/repo")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (path: string): (self: string) => Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
    /**
     * Data-first: the working directory and the path in one call.
     *
     * **Example** (Run worktree unlock in a repository)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitShape } from "@beep/git/Git"
     * import { Git } from "@beep/git/Git"
     *
     * const program = Effect.gen(function* () {
     *   const git: GitShape = yield* Git
     *   return yield* git.worktreeUnlock("/repo", "../feature")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, path: string): Effect.Effect<void, GitCommandError | NotARepositoryError | UnknownRefError>
  }
}

/**
 * The data-first form of every {@link GitShape} member, which is what a test double writes.
 *
 * **Details**
 *
 * `Git.makeTest` derives each member's data-last form from its stub, so a stub is one plain function of the working
 * directory and the member's other values.
 *
 * @category type-level
 */
export type GitStubs = {
  readonly [K in keyof GitShape]: GitShape[K] extends {
    (...args: infer _DataLastArgs): infer _DataLastResult
    (...args: infer DataFirstArgs): infer DataFirstResult
  }
    ? (...args: DataFirstArgs) => DataFirstResult
    : GitShape[K]
}

/** A stub that dies naming the member it stands in for: no honest default exists for it. */
const notStubbed = (member: string) => (): Effect.Effect<never> =>
  Effect.die(
    NotStubbedError.make({
      message: `Git.makeTest: ${member}() was called but not stubbed — no honest default exists for a test double; pass a \`${member}\` override.`
    })
  )

/** Every member of a test double before any stub is given: each dies naming itself. */
const unstubbed: GitStubs = {
  add: notStubbed("add"),
  branchCreate: notStubbed("branchCreate"),
  branchDelete: notStubbed("branchDelete"),
  branchList: notStubbed("branchList"),
  changedFiles: notStubbed("changedFiles"),
  checkIgnore: notStubbed("checkIgnore"),
  checkout: notStubbed("checkout"),
  clean: notStubbed("clean"),
  commit: notStubbed("commit"),
  commitInfo: notStubbed("commitInfo"),
  commonDir: notStubbed("commonDir"),
  configGet: notStubbed("configGet"),
  configGetAll: notStubbed("configGetAll"),
  configList: notStubbed("configList"),
  configRemoveSection: notStubbed("configRemoveSection"),
  configRenameSection: notStubbed("configRenameSection"),
  configSet: notStubbed("configSet"),
  configUnset: notStubbed("configUnset"),
  currentBranch: notStubbed("currentBranch"),
  defaultBranch: notStubbed("defaultBranch"),
  diffPatch: notStubbed("diffPatch"),
  fetch: notStubbed("fetch"),
  fetchAny: notStubbed("fetchAny"),
  fetchUnshallow: notStubbed("fetchUnshallow"),
  forEachRef: notStubbed("forEachRef"),
  gitDir: notStubbed("gitDir"),
  hashObject: notStubbed("hashObject"),
  isAncestor: notStubbed("isAncestor"),
  isShallow: notStubbed("isShallow"),
  localOnlyCommitCount: notStubbed("localOnlyCommitCount"),
  log: notStubbed("log"),
  lsFiles: notStubbed("lsFiles"),
  lsRemote: notStubbed("lsRemote"),
  lsTree: notStubbed("lsTree"),
  mergeBase: notStubbed("mergeBase"),
  mergeBaseOption: notStubbed("mergeBaseOption"),
  mergeTree: notStubbed("mergeTree"),
  mv: notStubbed("mv"),
  nameStatus: notStubbed("nameStatus"),
  notesList: notStubbed("notesList"),
  pull: notStubbed("pull"),
  push: notStubbed("push"),
  refExists: notStubbed("refExists"),
  remoteAdd: notStubbed("remoteAdd"),
  remoteRemove: notStubbed("remoteRemove"),
  remoteSetUrl: notStubbed("remoteSetUrl"),
  remoteUrl: notStubbed("remoteUrl"),
  replaceNotes: notStubbed("replaceNotes"),
  repoRoot: notStubbed("repoRoot"),
  reset: notStubbed("reset"),
  restore: notStubbed("restore"),
  revList: notStubbed("revList"),
  revListCount: notStubbed("revListCount"),
  revParse: notStubbed("revParse"),
  rm: notStubbed("rm"),
  show: notStubbed("show"),
  sparseCheckoutSet: notStubbed("sparseCheckoutSet"),
  stagedChanges: notStubbed("stagedChanges"),
  stashApply: notStubbed("stashApply"),
  stashDrop: notStubbed("stashDrop"),
  stashList: notStubbed("stashList"),
  stashPop: notStubbed("stashPop"),
  stashPush: notStubbed("stashPush"),
  status: notStubbed("status"),
  submoduleAbsorbgitdirs: notStubbed("submoduleAbsorbgitdirs"),
  submoduleAdd: notStubbed("submoduleAdd"),
  submoduleDeinit: notStubbed("submoduleDeinit"),
  submoduleForeach: notStubbed("submoduleForeach"),
  submoduleInit: notStubbed("submoduleInit"),
  submoduleSetBranch: notStubbed("submoduleSetBranch"),
  submoduleSetUrl: notStubbed("submoduleSetUrl"),
  submoduleStatus: notStubbed("submoduleStatus"),
  submoduleSync: notStubbed("submoduleSync"),
  submoduleUpdate: notStubbed("submoduleUpdate"),
  tagCreate: notStubbed("tagCreate"),
  tagDelete: notStubbed("tagDelete"),
  tagList: notStubbed("tagList"),
  unstagedChanges: notStubbed("unstagedChanges"),
  untrackedFiles: notStubbed("untrackedFiles"),
  updateRef: notStubbed("updateRef"),
  upstream: notStubbed("upstream"),
  workingChanges: notStubbed("workingChanges"),
  worktreeAdd: notStubbed("worktreeAdd"),
  worktreeList: notStubbed("worktreeList"),
  worktreeLock: notStubbed("worktreeLock"),
  worktreePrune: notStubbed("worktreePrune"),
  worktreeRemove: notStubbed("worktreeRemove"),
  worktreeUnlock: notStubbed("worktreeUnlock")
}

/** The stub a test gave for `member`, or the one that dies naming it. */
const stubOf: {
  <K extends keyof GitStubs>(member: K): (overrides: Partial<GitStubs>) => GitStubs[K]
  <K extends keyof GitStubs>(overrides: Partial<GitStubs>, member: K): GitStubs[K]
} = dual(2, <K extends keyof GitStubs>(overrides: Partial<GitStubs>, member: K): GitStubs[K] => {
  const stub = overrides[member]
  return P.isUndefined(stub) ? unstubbed[member] : stub
})

/**
 * Run git in a working directory: read refs, history, the index and the working tree, and change them, each failure
 * typed.
 *
 * **Details**
 *
 * Every member guards its arguments before any spawn (a ref git would read as an option is refused), runs git once
 * and classifies the outcome into the member's typed errors. `Git.layer` builds it over a `ChildProcessSpawner`;
 * `Git.layerTest` stands in for it in tests.
 *
 * **Example** (Read a file at a ref)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { Git } from "@beep/git/Git"
 *
 * const program = Effect.gen(function* () {
 *   const git = yield* Git
 *   return yield* git.show("/repo", "HEAD", "package.json")
 * })
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category services
 */
export class Git extends Context.Service<Git, GitShape>()($I.id("Git")) {
  /**
   * The live members over the given output limit and timeout.
   *
   * **Example** (Build the members with a smaller output limit)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { Git } from "@beep/git/Git"
   * import { GitOptions } from "@beep/git/GitModels"
   *
   * Effect.isEffect(Git.makeWith(GitOptions.make({ maxOutputBytes: 1024 }))) // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeWith = (
    options: GitOptions
  ): Effect.Effect<GitShape, never, ChildProcessSpawner.ChildProcessSpawner> =>
    makeExecution(options).pipe(Effect.map(makeShape))

  /**
   * The live members with the default output limit and timeout.
   *
   * **Example** (Build the default members)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { Git } from "@beep/git/Git"
   *
   * Effect.isEffect(Git.make) // => true
   * ```
   *
   * @category constructors
   */
  static readonly make: Effect.Effect<GitShape, never, ChildProcessSpawner.ChildProcessSpawner> = Git.makeWith(
    GitOptions.make({})
  )

  /**
   * The live service over the given output limit and timeout.
   *
   * **Example** (Compose a layer with a smaller output limit)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { Git } from "@beep/git/Git"
   * import { GitOptions } from "@beep/git/GitModels"
   *
   * Layer.isLayer(Git.layerWith(GitOptions.make({ maxOutputBytes: 1024 }))) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerWith = (options: GitOptions): Layer.Layer<Git, never, ChildProcessSpawner.ChildProcessSpawner> =>
    Layer.effect(Git, Git.makeWith(options))

  /**
   * The live service with the default output limit and timeout.
   *
   * **Example** (Compose the live layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { Git } from "@beep/git/Git"
   *
   * Layer.isLayer(Git.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<Git, never, ChildProcessSpawner.ChildProcessSpawner> = Layer.effect(Git, Git.make)

  /**
   * An in-memory double: stub the members a test exercises, data-first; every other member dies naming itself.
   *
   * **Example** (Stub the repository root)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { Git } from "@beep/git/Git"
   *
   * const git = Git.makeTest({ repoRoot: (cwd) => Effect.succeed(cwd) })
   * Effect.runSync(git.repoRoot("/repo")) // => "/repo"
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides: Partial<GitStubs>): GitShape => {
    const add: GitShape["add"] = dual(3, stubOf(overrides, "add"))
    const branchCreate: GitShape["branchCreate"] = dual(3, stubOf(overrides, "branchCreate"))
    const branchDelete: GitShape["branchDelete"] = dual(3, stubOf(overrides, "branchDelete"))
    const branchList: GitShape["branchList"] = dual(2, stubOf(overrides, "branchList"))
    const changedFiles: GitShape["changedFiles"] = dual(2, stubOf(overrides, "changedFiles"))
    const checkIgnore: GitShape["checkIgnore"] = dual(3, stubOf(overrides, "checkIgnore"))
    const checkout: GitShape["checkout"] = dual(3, stubOf(overrides, "checkout"))
    const clean: GitShape["clean"] = dual(2, stubOf(overrides, "clean"))
    const commit: GitShape["commit"] = dual(3, stubOf(overrides, "commit"))
    const commitInfo: GitShape["commitInfo"] = dual(2, stubOf(overrides, "commitInfo"))
    const commonDir: GitShape["commonDir"] = stubOf(overrides, "commonDir")
    const configGet: GitShape["configGet"] = dual(3, stubOf(overrides, "configGet"))
    const configGetAll: GitShape["configGetAll"] = dual(3, stubOf(overrides, "configGetAll"))
    const configList: GitShape["configList"] = dual(2, stubOf(overrides, "configList"))
    const configRemoveSection: GitShape["configRemoveSection"] = dual(3, stubOf(overrides, "configRemoveSection"))
    const configRenameSection: GitShape["configRenameSection"] = dual(4, stubOf(overrides, "configRenameSection"))
    const configSet: GitShape["configSet"] = dual(4, stubOf(overrides, "configSet"))
    const configUnset: GitShape["configUnset"] = dual(3, stubOf(overrides, "configUnset"))
    const currentBranch: GitShape["currentBranch"] = dual(2, stubOf(overrides, "currentBranch"))
    const defaultBranch: GitShape["defaultBranch"] = dual(2, stubOf(overrides, "defaultBranch"))
    const diffPatch: GitShape["diffPatch"] = dual(2, stubOf(overrides, "diffPatch"))
    const fetch: GitShape["fetch"] = dual(2, stubOf(overrides, "fetch"))
    const fetchAny: GitShape["fetchAny"] = dual(2, stubOf(overrides, "fetchAny"))
    const fetchUnshallow: GitShape["fetchUnshallow"] = dual(2, stubOf(overrides, "fetchUnshallow"))
    const forEachRef: GitShape["forEachRef"] = dual(2, stubOf(overrides, "forEachRef"))
    const gitDir: GitShape["gitDir"] = dual(2, stubOf(overrides, "gitDir"))
    const hashObject: GitShape["hashObject"] = dual(2, stubOf(overrides, "hashObject"))
    const isAncestor: GitShape["isAncestor"] = dual(3, stubOf(overrides, "isAncestor"))
    const isShallow: GitShape["isShallow"] = stubOf(overrides, "isShallow")
    const localOnlyCommitCount: GitShape["localOnlyCommitCount"] = stubOf(overrides, "localOnlyCommitCount")
    const log: GitShape["log"] = dual(2, stubOf(overrides, "log"))
    const lsFiles: GitShape["lsFiles"] = dual(2, stubOf(overrides, "lsFiles"))
    const lsRemote: GitShape["lsRemote"] = dual(3, stubOf(overrides, "lsRemote"))
    const lsTree: GitShape["lsTree"] = dual(3, stubOf(overrides, "lsTree"))
    const mergeBase: GitShape["mergeBase"] = dual(3, stubOf(overrides, "mergeBase"))
    const mergeBaseOption: GitShape["mergeBaseOption"] = dual(3, stubOf(overrides, "mergeBaseOption"))
    const mergeTree: GitShape["mergeTree"] = dual(3, stubOf(overrides, "mergeTree"))
    const mv: GitShape["mv"] = dual(4, stubOf(overrides, "mv"))
    const nameStatus: GitShape["nameStatus"] = dual(2, stubOf(overrides, "nameStatus"))
    const notesList: GitShape["notesList"] = dual(2, stubOf(overrides, "notesList"))
    const pull: GitShape["pull"] = dual(2, stubOf(overrides, "pull"))
    const push: GitShape["push"] = dual(2, stubOf(overrides, "push"))
    const refExists: GitShape["refExists"] = dual(2, stubOf(overrides, "refExists"))
    const remoteAdd: GitShape["remoteAdd"] = dual(3, stubOf(overrides, "remoteAdd"))
    const remoteRemove: GitShape["remoteRemove"] = dual(2, stubOf(overrides, "remoteRemove"))
    const remoteSetUrl: GitShape["remoteSetUrl"] = dual(3, stubOf(overrides, "remoteSetUrl"))
    const remoteUrl: GitShape["remoteUrl"] = dual(2, stubOf(overrides, "remoteUrl"))
    const replaceNotes: GitShape["replaceNotes"] = dual(4, stubOf(overrides, "replaceNotes"))
    const repoRoot: GitShape["repoRoot"] = stubOf(overrides, "repoRoot")
    const reset: GitShape["reset"] = dual(2, stubOf(overrides, "reset"))
    const restore: GitShape["restore"] = dual(3, stubOf(overrides, "restore"))
    const revList: GitShape["revList"] = dual(3, stubOf(overrides, "revList"))
    const revListCount: GitShape["revListCount"] = dual(3, stubOf(overrides, "revListCount"))
    const revParse: GitShape["revParse"] = dual(3, stubOf(overrides, "revParse"))
    const rm: GitShape["rm"] = dual(3, stubOf(overrides, "rm"))
    const show: GitShape["show"] = dual(3, stubOf(overrides, "show"))
    const sparseCheckoutSet: GitShape["sparseCheckoutSet"] = dual(3, stubOf(overrides, "sparseCheckoutSet"))
    const stagedChanges: GitShape["stagedChanges"] = dual(2, stubOf(overrides, "stagedChanges"))
    const stashApply: GitShape["stashApply"] = dual(2, stubOf(overrides, "stashApply"))
    const stashDrop: GitShape["stashDrop"] = dual(2, stubOf(overrides, "stashDrop"))
    const stashList: GitShape["stashList"] = stubOf(overrides, "stashList")
    const stashPop: GitShape["stashPop"] = dual(2, stubOf(overrides, "stashPop"))
    const stashPush: GitShape["stashPush"] = dual(2, stubOf(overrides, "stashPush"))
    const status: GitShape["status"] = dual(2, stubOf(overrides, "status"))
    const submoduleAbsorbgitdirs: GitShape["submoduleAbsorbgitdirs"] = dual(
      2,
      stubOf(overrides, "submoduleAbsorbgitdirs")
    )
    const submoduleAdd: GitShape["submoduleAdd"] = dual(2, stubOf(overrides, "submoduleAdd"))
    const submoduleDeinit: GitShape["submoduleDeinit"] = dual(2, stubOf(overrides, "submoduleDeinit"))
    const submoduleForeach: GitShape["submoduleForeach"] = dual(3, stubOf(overrides, "submoduleForeach"))
    const submoduleInit: GitShape["submoduleInit"] = dual(2, stubOf(overrides, "submoduleInit"))
    const submoduleSetBranch: GitShape["submoduleSetBranch"] = dual(3, stubOf(overrides, "submoduleSetBranch"))
    const submoduleSetUrl: GitShape["submoduleSetUrl"] = dual(3, stubOf(overrides, "submoduleSetUrl"))
    const submoduleStatus: GitShape["submoduleStatus"] = dual(2, stubOf(overrides, "submoduleStatus"))
    const submoduleSync: GitShape["submoduleSync"] = dual(2, stubOf(overrides, "submoduleSync"))
    const submoduleUpdate: GitShape["submoduleUpdate"] = dual(2, stubOf(overrides, "submoduleUpdate"))
    const tagCreate: GitShape["tagCreate"] = dual(3, stubOf(overrides, "tagCreate"))
    const tagDelete: GitShape["tagDelete"] = dual(2, stubOf(overrides, "tagDelete"))
    const tagList: GitShape["tagList"] = dual(2, stubOf(overrides, "tagList"))
    const unstagedChanges: GitShape["unstagedChanges"] = dual(2, stubOf(overrides, "unstagedChanges"))
    const untrackedFiles: GitShape["untrackedFiles"] = dual(2, stubOf(overrides, "untrackedFiles"))
    const updateRef: GitShape["updateRef"] = dual(3, stubOf(overrides, "updateRef"))
    const upstream: GitShape["upstream"] = dual(2, stubOf(overrides, "upstream"))
    const workingChanges: GitShape["workingChanges"] = dual(2, stubOf(overrides, "workingChanges"))
    const worktreeAdd: GitShape["worktreeAdd"] = dual(3, stubOf(overrides, "worktreeAdd"))
    const worktreeList: GitShape["worktreeList"] = stubOf(overrides, "worktreeList")
    const worktreeLock: GitShape["worktreeLock"] = dual(3, stubOf(overrides, "worktreeLock"))
    const worktreePrune: GitShape["worktreePrune"] = stubOf(overrides, "worktreePrune")
    const worktreeRemove: GitShape["worktreeRemove"] = dual(3, stubOf(overrides, "worktreeRemove"))
    const worktreeUnlock: GitShape["worktreeUnlock"] = dual(2, stubOf(overrides, "worktreeUnlock"))
    return {
      add,
      branchCreate,
      branchDelete,
      branchList,
      changedFiles,
      checkIgnore,
      checkout,
      clean,
      commit,
      commitInfo,
      commonDir,
      configGet,
      configGetAll,
      configList,
      configRemoveSection,
      configRenameSection,
      configSet,
      configUnset,
      currentBranch,
      defaultBranch,
      diffPatch,
      fetch,
      fetchAny,
      fetchUnshallow,
      forEachRef,
      gitDir,
      hashObject,
      isAncestor,
      isShallow,
      localOnlyCommitCount,
      log,
      lsFiles,
      lsRemote,
      lsTree,
      mergeBase,
      mergeBaseOption,
      mergeTree,
      mv,
      nameStatus,
      notesList,
      pull,
      push,
      refExists,
      remoteAdd,
      remoteRemove,
      remoteSetUrl,
      remoteUrl,
      replaceNotes,
      repoRoot,
      reset,
      restore,
      revList,
      revListCount,
      revParse,
      rm,
      show,
      sparseCheckoutSet,
      stagedChanges,
      stashApply,
      stashDrop,
      stashList,
      stashPop,
      stashPush,
      status,
      submoduleAbsorbgitdirs,
      submoduleAdd,
      submoduleDeinit,
      submoduleForeach,
      submoduleInit,
      submoduleSetBranch,
      submoduleSetUrl,
      submoduleStatus,
      submoduleSync,
      submoduleUpdate,
      tagCreate,
      tagDelete,
      tagList,
      unstagedChanges,
      untrackedFiles,
      updateRef,
      upstream,
      workingChanges,
      worktreeAdd,
      worktreeList,
      worktreeLock,
      worktreePrune,
      worktreeRemove,
      worktreeUnlock
    }
  }

  /**
   * {@link Git.makeTest} behind a `Layer`.
   *
   * **Example** (Run a program over a test layer)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { Git } from "@beep/git/Git"
   *
   * const program = Effect.gen(function* () {
   *   const git = yield* Git
   *   return yield* git.repoRoot("/repo")
   * })
   * const layer = Git.layerTest({ repoRoot: (cwd) => Effect.succeed(cwd) })
   * Effect.runSync(program.pipe(Effect.provide(layer))) // => "/repo"
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides: Partial<GitStubs>): Layer.Layer<Git> =>
    Layer.sync(Git, () => {
      const shape = Git.makeTest(overrides)
      const add: GitShape["add"] = shape.add
      const branchCreate: GitShape["branchCreate"] = shape.branchCreate
      const branchDelete: GitShape["branchDelete"] = shape.branchDelete
      const branchList: GitShape["branchList"] = shape.branchList
      const changedFiles: GitShape["changedFiles"] = shape.changedFiles
      const checkIgnore: GitShape["checkIgnore"] = shape.checkIgnore
      const checkout: GitShape["checkout"] = shape.checkout
      const clean: GitShape["clean"] = shape.clean
      const commit: GitShape["commit"] = shape.commit
      const commitInfo: GitShape["commitInfo"] = shape.commitInfo
      const commonDir: GitShape["commonDir"] = shape.commonDir
      const configGet: GitShape["configGet"] = shape.configGet
      const configGetAll: GitShape["configGetAll"] = shape.configGetAll
      const configList: GitShape["configList"] = shape.configList
      const configRemoveSection: GitShape["configRemoveSection"] = shape.configRemoveSection
      const configRenameSection: GitShape["configRenameSection"] = shape.configRenameSection
      const configSet: GitShape["configSet"] = shape.configSet
      const configUnset: GitShape["configUnset"] = shape.configUnset
      const currentBranch: GitShape["currentBranch"] = shape.currentBranch
      const defaultBranch: GitShape["defaultBranch"] = shape.defaultBranch
      const diffPatch: GitShape["diffPatch"] = shape.diffPatch
      const fetch: GitShape["fetch"] = shape.fetch
      const fetchAny: GitShape["fetchAny"] = shape.fetchAny
      const fetchUnshallow: GitShape["fetchUnshallow"] = shape.fetchUnshallow
      const forEachRef: GitShape["forEachRef"] = shape.forEachRef
      const gitDir: GitShape["gitDir"] = shape.gitDir
      const hashObject: GitShape["hashObject"] = shape.hashObject
      const isAncestor: GitShape["isAncestor"] = shape.isAncestor
      const isShallow: GitShape["isShallow"] = shape.isShallow
      const localOnlyCommitCount: GitShape["localOnlyCommitCount"] = shape.localOnlyCommitCount
      const log: GitShape["log"] = shape.log
      const lsFiles: GitShape["lsFiles"] = shape.lsFiles
      const lsRemote: GitShape["lsRemote"] = shape.lsRemote
      const lsTree: GitShape["lsTree"] = shape.lsTree
      const mergeBase: GitShape["mergeBase"] = shape.mergeBase
      const mergeBaseOption: GitShape["mergeBaseOption"] = shape.mergeBaseOption
      const mergeTree: GitShape["mergeTree"] = shape.mergeTree
      const mv: GitShape["mv"] = shape.mv
      const nameStatus: GitShape["nameStatus"] = shape.nameStatus
      const notesList: GitShape["notesList"] = shape.notesList
      const pull: GitShape["pull"] = shape.pull
      const push: GitShape["push"] = shape.push
      const refExists: GitShape["refExists"] = shape.refExists
      const remoteAdd: GitShape["remoteAdd"] = shape.remoteAdd
      const remoteRemove: GitShape["remoteRemove"] = shape.remoteRemove
      const remoteSetUrl: GitShape["remoteSetUrl"] = shape.remoteSetUrl
      const remoteUrl: GitShape["remoteUrl"] = shape.remoteUrl
      const replaceNotes: GitShape["replaceNotes"] = shape.replaceNotes
      const repoRoot: GitShape["repoRoot"] = shape.repoRoot
      const reset: GitShape["reset"] = shape.reset
      const restore: GitShape["restore"] = shape.restore
      const revList: GitShape["revList"] = shape.revList
      const revListCount: GitShape["revListCount"] = shape.revListCount
      const revParse: GitShape["revParse"] = shape.revParse
      const rm: GitShape["rm"] = shape.rm
      const show: GitShape["show"] = shape.show
      const sparseCheckoutSet: GitShape["sparseCheckoutSet"] = shape.sparseCheckoutSet
      const stagedChanges: GitShape["stagedChanges"] = shape.stagedChanges
      const stashApply: GitShape["stashApply"] = shape.stashApply
      const stashDrop: GitShape["stashDrop"] = shape.stashDrop
      const stashList: GitShape["stashList"] = shape.stashList
      const stashPop: GitShape["stashPop"] = shape.stashPop
      const stashPush: GitShape["stashPush"] = shape.stashPush
      const status: GitShape["status"] = shape.status
      const submoduleAbsorbgitdirs: GitShape["submoduleAbsorbgitdirs"] = shape.submoduleAbsorbgitdirs
      const submoduleAdd: GitShape["submoduleAdd"] = shape.submoduleAdd
      const submoduleDeinit: GitShape["submoduleDeinit"] = shape.submoduleDeinit
      const submoduleForeach: GitShape["submoduleForeach"] = shape.submoduleForeach
      const submoduleInit: GitShape["submoduleInit"] = shape.submoduleInit
      const submoduleSetBranch: GitShape["submoduleSetBranch"] = shape.submoduleSetBranch
      const submoduleSetUrl: GitShape["submoduleSetUrl"] = shape.submoduleSetUrl
      const submoduleStatus: GitShape["submoduleStatus"] = shape.submoduleStatus
      const submoduleSync: GitShape["submoduleSync"] = shape.submoduleSync
      const submoduleUpdate: GitShape["submoduleUpdate"] = shape.submoduleUpdate
      const tagCreate: GitShape["tagCreate"] = shape.tagCreate
      const tagDelete: GitShape["tagDelete"] = shape.tagDelete
      const tagList: GitShape["tagList"] = shape.tagList
      const unstagedChanges: GitShape["unstagedChanges"] = shape.unstagedChanges
      const untrackedFiles: GitShape["untrackedFiles"] = shape.untrackedFiles
      const updateRef: GitShape["updateRef"] = shape.updateRef
      const upstream: GitShape["upstream"] = shape.upstream
      const workingChanges: GitShape["workingChanges"] = shape.workingChanges
      const worktreeAdd: GitShape["worktreeAdd"] = shape.worktreeAdd
      const worktreeList: GitShape["worktreeList"] = shape.worktreeList
      const worktreeLock: GitShape["worktreeLock"] = shape.worktreeLock
      const worktreePrune: GitShape["worktreePrune"] = shape.worktreePrune
      const worktreeRemove: GitShape["worktreeRemove"] = shape.worktreeRemove
      const worktreeUnlock: GitShape["worktreeUnlock"] = shape.worktreeUnlock
      return Git.of({
        add,
        branchCreate,
        branchDelete,
        branchList,
        changedFiles,
        checkIgnore,
        checkout,
        clean,
        commit,
        commitInfo,
        commonDir,
        configGet,
        configGetAll,
        configList,
        configRemoveSection,
        configRenameSection,
        configSet,
        configUnset,
        currentBranch,
        defaultBranch,
        diffPatch,
        fetch,
        fetchAny,
        fetchUnshallow,
        forEachRef,
        gitDir,
        hashObject,
        isAncestor,
        isShallow,
        localOnlyCommitCount,
        log,
        lsFiles,
        lsRemote,
        lsTree,
        mergeBase,
        mergeBaseOption,
        mergeTree,
        mv,
        nameStatus,
        notesList,
        pull,
        push,
        refExists,
        remoteAdd,
        remoteRemove,
        remoteSetUrl,
        remoteUrl,
        replaceNotes,
        repoRoot,
        reset,
        restore,
        revList,
        revListCount,
        revParse,
        rm,
        show,
        sparseCheckoutSet,
        stagedChanges,
        stashApply,
        stashDrop,
        stashList,
        stashPop,
        stashPush,
        status,
        submoduleAbsorbgitdirs,
        submoduleAdd,
        submoduleDeinit,
        submoduleForeach,
        submoduleInit,
        submoduleSetBranch,
        submoduleSetUrl,
        submoduleStatus,
        submoduleSync,
        submoduleUpdate,
        tagCreate,
        tagDelete,
        tagList,
        unstagedChanges,
        untrackedFiles,
        updateRef,
        upstream,
        workingChanges,
        worktreeAdd,
        worktreeList,
        worktreeLock,
        worktreePrune,
        worktreeRemove,
        worktreeUnlock
      })
    })
}
