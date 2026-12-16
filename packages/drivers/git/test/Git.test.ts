/**
 * The `Git` service against a scripted spawner: what each member spawns, how it reads git's output, how every failure
 * is classified, refused before a spawn, bounded or timed out, and the environment every spawn is given.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import {
  assertExitFailure,
  assertFalse,
  assertInclude,
  assertInstanceOf,
  assertNone,
  assertSome,
  assertTrue,
  assertUndefined,
  deepStrictEqual,
  strictEqual
} from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as PlatformError from "effect/PlatformError"
import type * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Tracer from "effect/Tracer"
import type * as ChildProcess from "effect/process/ChildProcess"
import * as TestClock from "effect/testing/TestClock"

import type { GitShape } from "@beep/git/Git"
import { Git } from "@beep/git/Git"
import {
  DirtyWorktreeError,
  GitCommandError,
  GitCommandErrorKind,
  MergeConflictError,
  NonFastForwardError,
  NotARepositoryError,
  UnknownRefError
} from "@beep/git/GitError"
import {
  BranchEntry,
  ConfigListEntry,
  GitOptions,
  LsFilesEntry,
  LsRemoteEntry,
  LsTreeEntry,
  NameStatusEntry,
  RefEntry,
  StashEntry,
  StatusEntry,
  SubmoduleStatusEntry,
  WorktreeEntry
} from "@beep/git/GitModels"
import { providedBy } from "@beep/layer-tests/ProvidedBy"

import { $I } from "../src/internal/identity.ts"
import type { ScriptResult } from "./fixtures.ts"
import { scripted, spawnNotFound } from "./fixtures.ts"
import { failureOf } from "./support/results.ts"
import type { GitFailure, Recorded, Script } from "./support/scriptedGit.ts"
import {
  cwd,
  defaultOptions,
  emptyConfig,
  isSshProbe,
  recording,
  runOver,
  runScripted,
  withoutSshProbe
} from "./support/scriptedGit.ts"

/** Whether an argv starts with the given git subcommand. */
const startsWithWord =
  (word: string) =>
  (args: ReadonlyArray<string>): boolean =>
    pipe(A.head(args), O.contains(word))

/** A spawn failure other than a missing executable, each kind built by its own case's constructor. */
const DeniedSpawn = S.TaggedUnion({
  PermissionDenied: { description: S.String, method: S.String, module: S.String }
}).pipe($I.annotate("DeniedSpawn", { description: "A scripted spawn the platform refused permission for." }))

/** A script that answers every run with success, for the cases that must be refused before any spawn. */
const neverSpawn: Script = (): ScriptResult => ({ exit: 0 })

/** A script for a case whose guard must refuse before git runs: any spawn fails the case. */
const spawnRefused: Script = () => assert.fail("spawned — an option guard did not fire")

/** A program that runs one member against the service. */
const viaGit = <A, E>(invoke: (git: GitShape) => Effect.Effect<A, E>): Effect.Effect<A, E, Git> =>
  Effect.flatMap(Git, invoke)

/** Whether a failure is a git command refused before it ran. */
const isRefusal = (failure: GitFailure): boolean =>
  GitCommandError.is(failure) && GitCommandErrorKind.is.Refused(failure.kind)

/** A guard against a git options value. */
const isGitOptions = S.is(GitOptions)

/** A script that answers every run with success and records it, for a guard that must refuse before any spawn. */
const spawnWatch = (): Recorded => recording(() => ({ exit: 0 }))

/** One spawn a recording spawner saw: its argv and the options it was started with. */
interface SeenSpawn {
  readonly args: ReadonlyArray<string>
  readonly options: ChildProcess.StandardCommand["options"]
}

/** What a spawn-environment case sets: the ambient environment, what the ssh probes answer, and the member it runs. */
interface SpawnCase {
  readonly env: R.ReadonlyRecord<string, string>
  readonly probedSshCommand: O.Option<string>
  readonly probedSshVariant: O.Option<string>
  readonly network: boolean
}

/** A network member run with nothing set: no ambient variable, and both ssh probes unanswered. */
const plainNetworkCase: SpawnCase = {
  env: {},
  probedSshCommand: O.none(),
  probedSshVariant: O.none(),
  network: true
}

/** Whether a spawn's argv names the given word at the given place. */
const wordAt =
  (place: { readonly index: number; readonly word: string }) =>
  (spawn: SeenSpawn): boolean =>
    pipe(
      spawn.args,
      A.get(place.index),
      O.exists((found) => found === place.word)
    )

describe("Git", () => {
  it.effect(
    "keeps public method spans without private helper child spans",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
      const spans = MutableRef.make<ReadonlyArray<string>>([])
      const tracer = Tracer.make({
        span(options) {
          const span = new Tracer.NativeSpan(options)
          MutableRef.update(spans, A.append(span.name))
          return span
        }
      })
      const program = Effect.gen(function* () {
        const git = yield* Git
        yield* git.configSet(cwd, "a.b", "value", {})
        yield* git.configGetAll(cwd, "a.b", {})
        yield* git.untrackedFiles(cwd, {})
        yield* git.lsRemote(cwd, "ssh://git@example.invalid/x.git", {})
      })
      yield* runScripted(program, () => ({ stdout: "", exit: 0 })).pipe(Effect.withTracer(tracer))
      deepStrictEqual(MutableRef.get(spans), [
        "Git.configSet",
        "Git.configGetAll",
        "Git.untrackedFiles",
        "Git.lsRemote"
      ])
    })
  )

  describe("show", () => {
    it.effect(
      "returns Option.some(contents) on a successful run — happy path",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.show(cwd, "HEAD", "package.json"))
        const result = yield* runScripted(program, () => ({ stdout: '{ "name": "pkg" }\n', exit: 0 }))
        deepStrictEqual(result, O.some('{ "name": "pkg" }\n'))
      })
    )

    it.effect(
      "absent-at-ref degrades to Option.none, never an error",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.show(cwd, "HEAD", "missing.txt"))
        const result = yield* runScripted(program, () => ({
          stderr: "fatal: path 'missing.txt' does not exist in 'HEAD'\n",
          exit: 128
        }))
        deepStrictEqual(result, O.none())
      })
    )

    it.effect(
      "classifies the first fatal path diagnostic after warnings",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const diagnostics = [
          "fatal: path 'missing.txt' does not exist in 'HEAD'\n",
          "fatal: path 'unknown revision' exists on disk, but not in 'HEAD'\n",
          "fatal: path 'prefix\nnot a git repository' does not exist in 'HEAD'\n"
        ]
        const program = Effect.flatMap(Git, (git) => git.show(cwd, "HEAD", "missing.txt"))
        const results = yield* Effect.forEach(
          diagnostics,
          (diagnostic) =>
            runScripted(program, () => ({
              stderr: `warning: core.fsyncObjectFiles is deprecated\n${diagnostic}`,
              exit: 128
            })),
          { concurrency: 1 }
        )
        deepStrictEqual(results, [O.none(), O.none(), O.none()])
      })
    )

    it.effect(
      "keeps an invalid ref whose later lines imitate a missing path as an error",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const stderr =
          "warning: configuration warning\nfatal: invalid object name 'missing\nfatal: path 'spoof' does not exist in 'HEAD''\n"
        const program = Effect.flatMap(Git, (git) => git.show(cwd, "missing", "a.txt"))
        const failure = yield* runScripted(program, () => ({ stderr, exit: 128 })).pipe(failureOf)
        assert.instanceOf(failure, UnknownRefError)
      })
    )
  })

  describe("lsTree", () => {
    it.effect(
      "parses -z NUL-split entries, including a path with a space and a path with a newline",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.lsTree(cwd, "HEAD", {}))
        const entries = A.join(
          [
            "100644 blob e69de29bb2d1d6434b8b29ae775ad8c2e48c5391\tfile with space.txt",
            "100644 blob 3f786850e387550fdab836ed7e6dc881de23001b\tline\none.txt"
          ],
          "\0"
        )
        const result = yield* runScripted(program, () => ({ stdout: `${entries}\0`, exit: 0 }))
        deepStrictEqual(result, [
          LsTreeEntry.make({
            mode: "100644",
            type: "blob",
            oid: "e69de29bb2d1d6434b8b29ae775ad8c2e48c5391",
            path: "file with space.txt"
          }),
          LsTreeEntry.make({
            mode: "100644",
            type: "blob",
            oid: "3f786850e387550fdab836ed7e6dc881de23001b",
            path: "line\none.txt"
          })
        ])
      })
    )
  })

  describe("refExists", () => {
    it.effect(
      "is true on a successful run",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.refExists(cwd, "HEAD"))
        const result = yield* runScripted(program, () => ({ exit: 0 }))
        assertTrue(result)
      })
    )

    it.effect(
      "is false on a non-zero exit with empty stderr",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.refExists(cwd, "nonexistent"))
        const result = yield* runScripted(program, () => ({ exit: 1 }))
        assertFalse(result)
      })
    )

    it.effect(
      "is false when git classifies the ref as unknown (Not a valid object name), never a defect",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.refExists(cwd, "feature-xyz"))
        const result = yield* runScripted(program, () => ({
          stderr: "fatal: Not a valid object name feature-xyz\n",
          exit: 128
        }))
        assertFalse(result)
      })
    )
  })

  describe("mergeBase", () => {
    it.effect(
      "returns the trimmed SHA — the 0.7.0 string shape, pinned against regression",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.mergeBase(cwd, "main", "feat/git"))
        const result = yield* runScripted(program, () => ({ stdout: "abc123\n", exit: 0 }))
        strictEqual(result, "abc123")
      })
    )

    it.effect(
      "no common ancestor (silent exit 1) fails LOUDLY on mergeBase — absence is exceptional here",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.mergeBase(cwd, "main", "orphan"))
        const failure = yield* runScripted(program, () => ({ exit: 1 })).pipe(failureOf)
        assert.instanceOf(
          failure,
          GitCommandError,
          "installed consumers such as @savvy-web/silk-effects .trim() the string, so mergeBase never grows an Option"
        )
        strictEqual(failure.exitCode, 1)
      })
    )
  })

  describe("mergeBaseOption", () => {
    it.effect(
      "returns Option.some of the trimmed SHA",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.mergeBaseOption(cwd, "main", "feat/git"))
        const result = yield* runScripted(program, () => ({ stdout: "abc123\n", exit: 0 }))
        deepStrictEqual(result, O.some("abc123"))
      })
    )

    it.effect(
      "no common ancestor (silent exit 1) is the probe's Option.none, never an error",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.mergeBaseOption(cwd, "main", "orphan"))
        const result = yield* runScripted(program, () => ({ exit: 1 }))
        assert.deepStrictEqual(
          result,
          O.none(),
          "disjoint histories (an orphan branch, a grafted CI clone) exit 1 silently in git 2.54: a legitimate answer"
        )
      })
    )

    it.effect(
      "a NOISY exit 1 stays a loud GitCommandError — only the silent shape means disjoint",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.mergeBaseOption(cwd, "main", "feat/git"))
        const failure = yield* runScripted(program, () => ({
          stderr: "error: something else went wrong\n",
          exit: 1
        })).pipe(failureOf)
        assert.instanceOf(failure, GitCommandError)
      })
    )

    it.effect(
      "an unknown ref stays UnknownRefError on the probe — only ancestor absence degrades",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.mergeBaseOption(cwd, "main", "nonexistent"))
        const failure = yield* runScripted(program, () => ({
          stderr: "fatal: Not a valid object name nonexistent\n",
          exit: 128
        })).pipe(failureOf)
        assert.instanceOf(failure, UnknownRefError)
      })
    )
  })

  describe("isAncestor", () => {
    it.effect(
      "exit 0 answers true and spawns `merge-base --is-ancestor <ancestor> <descendant>`",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const recorded = recording(() => ({ exit: 0 }))
        const program = Effect.flatMap(Git, (git) => git.isAncestor(cwd, "main", "feat/git"))
        const result = yield* runScripted(program, recorded.script)
        assertTrue(result)
        const mergeBase = A.findFirst(recorded.seen(), startsWithWord("merge-base"))
        deepStrictEqual(mergeBase, O.some(["merge-base", "--is-ancestor", "main", "feat/git"]))
      })
    )

    it.effect(
      "a non-ancestor (silent exit 1) answers false, never an error",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.isAncestor(cwd, "feat/git", "main"))
        const result1 = yield* runScripted(program, () => ({ exit: 1 }))
        assertFalse(result1)
      })
    )

    it.effect(
      "a NOISY exit 1 stays a loud GitCommandError — only the silent shape means non-ancestor",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.isAncestor(cwd, "main", "feat/git"))
        const failure = yield* runScripted(program, () => ({
          stderr: "error: something else went wrong\n",
          exit: 1
        })).pipe(failureOf)
        assert.instanceOf(failure, GitCommandError)
      })
    )

    it.effect(
      "an unknown object stays UnknownRefError — the caller decides what a shallow clone means",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.isAncestor(cwd, "deadbeef", "main"))
        const failure = yield* runScripted(program, () => ({
          stderr: "fatal: Not a valid object name deadbeef\n",
          exit: 128
        })).pipe(failureOf)
        assert.instanceOf(failure, UnknownRefError)
      })
    )

    it.effect(
      "an option-like ref is refused before spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.isAncestor(cwd, "--all", "main"))
        const failure = yield* runScripted(program, () => ({ exit: 0 })).pipe(failureOf)
        assert.instanceOf(failure, GitCommandError)
        assertTrue(GitCommandErrorKind.is.Refused(failure.kind))
      })
    )
  })

  describe("worktreePrune", () => {
    it.effect(
      "spawns `worktree prune` and answers void on exit 0",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const recorded = recording(() => ({ exit: 0 }))
        const program = Effect.flatMap(Git, (git) => git.worktreePrune(cwd))
        yield* runScripted(program, recorded.script)
        const prune = A.findFirst(recorded.seen(), startsWithWord("worktree"))
        deepStrictEqual(prune, O.some(["worktree", "prune"]))
      })
    )

    it.effect(
      "a non-zero exit is a GitCommandError carrying stderr",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.worktreePrune(cwd))
        const failure = yield* runScripted(program, () => ({ stderr: "fatal: prune failed\n", exit: 1 })).pipe(
          failureOf
        )
        assert.instanceOf(failure, GitCommandError)
      })
    )
  })

  describe("worktreeLock / worktreeUnlock", () => {
    it.effect(
      "spawns `worktree lock --reason` and `worktree unlock`, data-first and data-last",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const recorded = recording(() => ({ exit: 0 }))
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.worktreeLock(cwd, "../wt", { reason: "fenced" })
          yield* git.worktreeLock("../wt", {})(cwd)
          yield* git.worktreeUnlock(cwd, "../wt")
          return yield* git.worktreeUnlock("../wt")(cwd)
        })
        yield* runScripted(program, recorded.script)
        const worktreeRuns = A.filter(recorded.seen(), startsWithWord("worktree"))
        deepStrictEqual(worktreeRuns, [
          ["worktree", "lock", "--reason", "fenced", "../wt"],
          ["worktree", "lock", "../wt"],
          ["worktree", "unlock", "../wt"],
          ["worktree", "unlock", "../wt"]
        ])
      })
    )

    it.effect(
      "refuses an option-like path before spawning and fails on a non-zero exit",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.worktreeLock(cwd, "../wt", {}))
        const failure = yield* runScripted(program, () => ({
          stderr: "fatal: '../wt' is already locked\n",
          exit: 128
        })).pipe(failureOf)
        assert.instanceOf(failure, GitCommandError)
        const optionLike = Effect.flatMap(Git, (git) => git.worktreeUnlock(cwd, "--force"))
        const refused = yield* runScripted(optionLike, () => ({ exit: 0 })).pipe(failureOf)
        assert.instanceOf(refused, GitCommandError)
      })
    )
  })

  describe("revParse", () => {
    it.effect(
      "returns the trimmed SHA",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.revParse(cwd, "HEAD", {}))
        const result = yield* runScripted(program, () => ({ stdout: "def456\n", exit: 0 }))
        strictEqual(result, "def456")
      })
    )
  })

  describe("changedFiles", () => {
    it.effect(
      "parses -z NUL-split paths",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.changedFiles(cwd, { base: "main", head: "feat/git" }))
        const result = yield* runScripted(program, () => ({ stdout: "a.ts\0b.ts\0", exit: 0 }))
        deepStrictEqual(result, ["a.ts", "b.ts"])
      })
    )
  })

  describe("workingChanges", () => {
    const scriptWorkingTree =
      (byKind: { readonly unstaged: string; readonly staged: string; readonly untracked: string }): Script =>
      (args) => {
        if (startsWithWord("ls-files")(args)) return { stdout: byKind.untracked, exit: 0 }
        if (A.contains(args, "--cached")) return { stdout: byKind.staged, exit: 0 }
        return { stdout: byKind.unstaged, exit: 0 }
      }

    it.effect(
      "unions unstaged, staged and untracked paths, deduplicated",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.workingChanges(cwd, { relative: true }))
        const result = yield* runScripted(
          program,
          scriptWorkingTree({
            unstaged: "shared.ts\0unstaged.ts\0",
            staged: "shared.ts\0staged.ts\0",
            untracked: "untracked.ts\0"
          })
        )
        const sorted = A.sort(result, Order.String)
        assert.deepStrictEqual(
          sorted,
          ["shared.ts", "staged.ts", "unstaged.ts", "untracked.ts"],
          "shared.ts is in both the unstaged and staged runs; the union dedupes it to a single entry"
        )
      })
    )

    const argvOf = Effect.fn("argvOf")(function* (options: { readonly relative: boolean }): Effect.fn.Return<
      {
        readonly diffs: ReadonlyArray<ReadonlyArray<string>>
        readonly lsFiles: ReadonlyArray<ReadonlyArray<string>>
      },
      GitFailure
    > {
      const recorded = recording(() => ({ stdout: "", exit: 0 }))
      const program = Effect.flatMap(Git, (git) => git.workingChanges(cwd, options))
      yield* runScripted(program, recorded.script)
      const seen = recorded.seen()
      return {
        diffs: A.filter(seen, startsWithWord("diff")),
        lsFiles: A.filter(seen, startsWithWord("ls-files"))
      }
    })

    it.effect(
      "relative:true — BOTH diffs carry --relative and ls-files is cwd-relative (no --relative, no --full-name)",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const { diffs, lsFiles } = yield* argvOf({ relative: true })
        strictEqual(diffs.length, 2)
        const allRelative = A.every(diffs, A.contains("--relative"))
        const noneNoRelative = A.every(diffs, (args) => !A.contains(args, "--no-relative"))
        assert.isTrue(allRelative, "all three sources share the cwd-relative base: --relative on the diffs")
        assertTrue(noneNoRelative)
        strictEqual(lsFiles.length, 1)
        const lsFilesArgs = A.head(lsFiles)
        const lsFilesRelative = O.exists(lsFilesArgs, A.contains("--relative"))
        const lsFilesFullName = O.exists(lsFilesArgs, A.contains("--full-name"))
        assert.isFalse(lsFilesRelative, "plain ls-files is already cwd-relative by default")
        assertFalse(lsFilesFullName)
      })
    )

    it.effect(
      "relative:false — BOTH diffs carry an explicit --no-relative and ls-files gets --full-name (all three repo-root-relative)",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const { diffs, lsFiles } = yield* argvOf({ relative: false })
        strictEqual(diffs.length, 2)
        const allNoRelative = A.every(diffs, A.contains("--no-relative"))
        const noneRelative = A.every(diffs, (args) => !A.contains(args, "--relative"))
        assert.isTrue(
          allNoRelative,
          "an explicit --no-relative keeps an inherited diff.relative=true from making the diffs cwd-relative"
        )
        assertTrue(noneRelative)
        strictEqual(lsFiles.length, 1)
        const lsFilesFullName = pipe(A.head(lsFiles), O.exists(A.contains("--full-name")))
        assert.isTrue(
          lsFilesFullName,
          "--full-name puts ls-files on the shared repo-root base; it is otherwise cwd-relative"
        )
      })
    )

    it.effect(
      "surfaces NotARepositoryError when cwd is not a repository",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.workingChanges(cwd, {}))
        const failure = yield* runScripted(program, () => ({
          stderr: "fatal: not a git repository (or any of the parent directories): .git\n",
          exit: 128
        })).pipe(failureOf)
        assert.instanceOf(failure, NotARepositoryError)
      })
    )
  })

  describe("checkout", () => {
    it.effect(
      "returns void on a successful run",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.checkout(cwd, "feat/git", {}))
        const result = yield* runScripted(program, () => ({ exit: 0 }))
        assert.isUndefined(result)
      })
    )
  })

  describe("classification taxonomy", () => {
    it.effect(
      "stderr 'not a git repository' yields NotARepositoryError",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.revParse(cwd, "HEAD", {}))
        const failure = yield* runScripted(program, () => ({
          stderr: "fatal: not a git repository (or any of the parent directories): .git\n",
          exit: 128
        })).pipe(failureOf)
        assert.instanceOf(failure, NotARepositoryError)
      })
    )

    it.effect(
      "stderr 'unknown revision' yields UnknownRefError",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.revParse(cwd, "nonexistent", {}))
        const failure = yield* runScripted(program, () => ({
          stderr: "fatal: ambiguous argument 'nonexistent': unknown revision or path not in the working tree.\n",
          exit: 128
        })).pipe(failureOf)
        assert.instanceOf(failure, UnknownRefError)
      })
    )

    it.effect(
      "stderr 'bad revision' yields UnknownRefError",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.mergeBase(cwd, "main", "nonexistent"))
        const failure = yield* runScripted(program, () => ({
          stderr: "fatal: bad revision 'nonexistent'\n",
          exit: 128
        })).pipe(failureOf)
        assert.instanceOf(failure, UnknownRefError)
      })
    )

    it.effect(
      "stderr 'Not a valid object name' yields UnknownRefError",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.revParse(cwd, "nonexistent", {}))
        const failure = yield* runScripted(program, () => ({
          stderr: "fatal: Not a valid object name nonexistent\n",
          exit: 128
        })).pipe(failureOf)
        assert.instanceOf(failure, UnknownRefError)
      })
    )

    it.effect(
      "stderr 'invalid object name' yields UnknownRefError",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.mergeBase(cwd, "main", "nonexistent"))
        const failure = yield* runScripted(program, () => ({
          stderr: "fatal: invalid object name 'nonexistent'.\n",
          exit: 128
        })).pipe(failureOf)
        assert.instanceOf(failure, UnknownRefError)
      })
    )

    it.effect(
      "an unrecognized failure falls through to GitCommandError with exitCode/stderr intact",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.revParse(cwd, "HEAD", {}))
        const failure = yield* runScripted(program, () => ({
          stderr: "fatal: something unrecognized went wrong\n",
          exit: 2
        })).pipe(failureOf)
        assert.instanceOf(failure, GitCommandError)
        assertTrue(GitCommandErrorKind.is.Failed(failure.kind))
        strictEqual(failure.exitCode, 2)
        strictEqual(failure.stderr, "fatal: something unrecognized went wrong\n")
      })
    )

    it.effect(
      "a spawn-level PlatformError is absorbed into GitCommandError, never leaked raw",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.revParse(cwd, "HEAD", {}))
        const failure = yield* runScripted(program, () => spawnNotFound).pipe(failureOf)
        assert.instanceOf(failure, GitCommandError)
        strictEqual(failure.detail, "git is not installed (or the working directory does not exist)")
      })
    )

    it.effect(
      "a non-NotFound spawn failure keeps the underlying diagnostic in detail",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.revParse(cwd, "HEAD", {}))
        const denied = PlatformError.systemError(
          DeniedSpawn.cases.PermissionDenied.make({
            module: "ChildProcess",
            method: "spawn",
            description: "EACCES on git binary"
          })
        )
        const failure = yield* runScripted(program, () => denied).pipe(failureOf)
        assert.instanceOf(failure, GitCommandError)
        const detail = O.fromUndefinedOr(failure.detail)
        const namesTheReason = O.exists(detail, Str.startsWith("spawn failed: PermissionDenied:"))
        const keepsTheDiagnostic = O.exists(detail, Str.includes("EACCES on git binary"))
        assertTrue(namesTheReason)
        assertTrue(keepsTheDiagnostic)
      })
    )

    it.effect(
      "a run that never completes fails with GitCommandError after the 30s ceiling",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.revParse(cwd, "HEAD", {}))
        const fiberAwaitingVirtualClock = yield* runScripted(program, () => ({ hang: true })).pipe(
          failureOf,
          Effect.forkChild
        )
        yield* TestClock.adjust("31 seconds")
        const failure = yield* Fiber.join(fiberAwaitingVirtualClock)
        assert.instanceOf(failure, GitCommandError)
        strictEqual(failure.detail, "timed out after 30s")
      })
    )
  })

  describe("option-injection guard", () => {
    it.effect(
      "refusal diagnostics preserve JSON escaping and redact sensitive values before spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const value = '-"quoted"\\slash\ttab\nline\r\b'
        const recorded = recording(neverSpawn)
        const checkout = Effect.flatMap(Git, (git) => git.checkout(cwd, value, {}))
        const refused = yield* runScripted(checkout, recorded.script).pipe(failureOf)
        assert.instanceOf(refused, GitCommandError)
        assertTrue(GitCommandErrorKind.is.Refused(refused.kind))
        deepStrictEqual(refused.args, [value])
        strictEqual(
          refused.detail,
          'refused a ref argument git would parse as an option: "-\\"quoted\\"\\\\slash\\ttab\\nline\\r\\b"'
        )
        const configSet = Effect.flatMap(Git, (git) => git.configSet(cwd, "core.key", value, {}))
        const sensitive = yield* runScripted(configSet, recorded.script).pipe(failureOf)
        assert.instanceOf(sensitive, GitCommandError)
        assertTrue(GitCommandErrorKind.is.Refused(sensitive.kind))
        deepStrictEqual(sensitive.args, ["<redacted>"])
        strictEqual(sensitive.detail, "refused a sensitive argument git would parse as an option (value redacted)")
        deepStrictEqual(recorded.seen(), [])
      })
    )

    it.effect(
      "checkout refuses a ref git would parse as an option, before spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const recorded = recording(neverSpawn)
        const program = Effect.flatMap(Git, (git) => git.checkout(cwd, "-b", {}))
        const failure = yield* runScripted(program, recorded.script).pipe(failureOf)
        assert.instanceOf(failure, GitCommandError)
        const saysWhy = pipe(O.fromUndefinedOr(failure.detail), O.exists(Str.includes("parse as an option")))
        assertTrue(saysWhy)
        deepStrictEqual(failure.args, ["-b"])
        deepStrictEqual(recorded.seen(), [])
      })
    )

    it.effect(
      "show refuses an option-like ref before spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const recorded = recording(neverSpawn)
        const program = Effect.flatMap(Git, (git) => git.show(cwd, "--help", "package.json"))
        const failure = yield* runScripted(program, recorded.script).pipe(failureOf)
        assert.instanceOf(failure, GitCommandError)
        const saysWhy = pipe(O.fromUndefinedOr(failure.detail), O.exists(Str.includes("parse as an option")))
        assertTrue(saysWhy)
        deepStrictEqual(recorded.seen(), [])
      })
    )

    it.effect(
      "mergeBase guards BOTH refs — the second alone is refused too",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const recorded = recording(neverSpawn)
        const program = Effect.flatMap(Git, (git) => git.mergeBase(cwd, "main", "--fork-point"))
        const failure = yield* runScripted(program, recorded.script).pipe(failureOf)
        assert.instanceOf(failure, GitCommandError)
        deepStrictEqual(failure.args, ["--fork-point"])
        deepStrictEqual(recorded.seen(), [])
      })
    )

    it.effect(
      "changedFiles guards base and head",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const recorded = recording(neverSpawn)
        const program = Effect.flatMap(Git, (git) => git.changedFiles(cwd, { base: "-Otrust", head: "HEAD" }))
        const failure = yield* runScripted(program, recorded.script).pipe(failureOf)
        assert.instanceOf(failure, GitCommandError)
        deepStrictEqual(recorded.seen(), [])
      })
    )

    it.effect(
      "a dash INSIDE a ref is fine — only a leading dash is refused",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.revParse(cwd, "feat/point-in-time", {}))
        const sha = yield* runScripted(program, () => ({ stdout: Str.repeat(40)("a"), exit: 0 }))
        strictEqual(sha, Str.repeat(40)("a"))
      })
    )

    it.effect(
      "a guard rejection carries kind 'refused' and never spawns a process",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const recorded = recording(() => ({ exit: 0 }))
        const program = Effect.flatMap(Git, (git) => git.checkout(cwd, "-b", {}))
        const failure = yield* runScripted(program, recorded.script).pipe(failureOf)
        deepStrictEqual(recorded.seen(), [])
        assert.instanceOf(failure, GitCommandError)
        assertTrue(GitCommandErrorKind.is.Refused(failure.kind))
      })
    )
  })

  describe("nameStatus", () => {
    it.effect(
      "parses plain, scored-rename and copy entries from -z output",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const output = A.join(
          [
            "M",
            "a.txt",
            "D",
            "b.txt",
            "R100",
            "old name.txt",
            "new\nname.txt",
            "C75",
            "src.txt",
            "copy.txt",
            "A",
            "staged.txt"
          ],
          "\0"
        )
        const recorded = recording(() => ({ stdout: `${output}\0`, exit: 0 }))
        const program = Effect.flatMap(Git, (git) => git.nameStatus(cwd, { base: "abc123" }))
        const result = yield* runScripted(program, recorded.script)
        deepStrictEqual(recorded.seen(), [["diff", "--name-status", "-z", "--no-relative", "abc123"]])
        deepStrictEqual(result, [
          NameStatusEntry.make({ status: "Modified", path: "a.txt" }),
          NameStatusEntry.make({ status: "Deleted", path: "b.txt" }),
          NameStatusEntry.make({ status: "Renamed", path: "new\nname.txt", oldPath: "old name.txt", score: 100 }),
          NameStatusEntry.make({ status: "Copied", path: "copy.txt", oldPath: "src.txt", score: 75 }),
          NameStatusEntry.make({ status: "Added", path: "staged.txt" })
        ])
      })
    )

    it.effect(
      "builds the base...head form when head is present",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const recorded = recording(() => ({ stdout: "", exit: 0 }))
        const program = Effect.flatMap(Git, (git) => git.nameStatus(cwd, { base: "main", head: "feat/x" }))
        const result = yield* runScripted(program, recorded.script)
        deepStrictEqual(recorded.seen(), [["diff", "--name-status", "-z", "--no-relative", "main...feat/x"]])
        deepStrictEqual(result, [])
      })
    )

    it.effect(
      "guards both refs against option-like values without spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const recorded = recording(() => ({ exit: 0 }))
        const program = Effect.flatMap(Git, (git) => git.nameStatus(cwd, { base: "main", head: "--output=/tmp/x" }))
        const failure = yield* runScripted(program, recorded.script).pipe(failureOf)
        assert.instanceOf(failure, GitCommandError)
        deepStrictEqual(recorded.seen(), [])
      })
    )

    it.effect(
      "an unknown base surfaces as UnknownRefError labeled with the range",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.flatMap(Git, (git) => git.nameStatus(cwd, { base: "nope", head: "HEAD" }))
        const failure = yield* runScripted(program, () => ({
          stderr: "fatal: bad revision 'nope...HEAD'\n",
          exit: 128
        })).pipe(failureOf)
        assert.instanceOf(failure, UnknownRefError)
        strictEqual(failure.ref, "nope...HEAD")
      })
    )
  })
})

describe("Git", () => {
  describe("nameStatus options (G5)", () => {
    it.effect(
      "renders findRenames, diffFilter and pathspec in git's argv order",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) =>
          git.nameStatus(cwd, {
            base: "main",
            head: "HEAD",
            findRenames: 50,
            diffFilter: "ACMR",
            pathspec: ["src", "docs/a b.md"]
          })
        )
        const result = yield* runScripted(program, (args) => {
          deepStrictEqual(args, [
            "diff",
            "--name-status",
            "-z",
            "--no-relative",
            "--find-renames=50%",
            "--diff-filter=ACMR",
            "main...HEAD",
            "--",
            "src",
            "docs/a b.md"
          ])
          return { stdout: "R050\0src/a.ts\0src/b.ts\0", exit: 0 }
        })
        deepStrictEqual(
          result,
          [NameStatusEntry.make({ status: "Renamed", oldPath: "src/a.ts", path: "src/b.ts", score: 50 })],
          "R050 decodes to 50: leading zeros are git's padding, not part of the score"
        )
      })
    )

    it.effect(
      "accepts git's lower-case excluding filter letters and the `*` all-or-none flag",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) => git.nameStatus(cwd, { base: "HEAD", diffFilter: "dr*" }))
        const result = yield* runScripted(program, (args) => {
          deepStrictEqual(args, ["diff", "--name-status", "-z", "--no-relative", "--diff-filter=dr*", "HEAD"])
          return { stdout: "", exit: 0 }
        })
        deepStrictEqual(result, [])
      })
    )

    for (const findRenames of [0, 101, 50.5, Number.NaN]) {
      it.effect(
        `refuses findRenames ${findRenames} before spawning`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void> {
          const program = viaGit((git) => git.nameStatus(cwd, { base: "HEAD", findRenames }))
          const failure = yield* program.pipe(runScripted(spawnRefused), failureOf)
          assertTrue(GitCommandError.is(failure))
          assertTrue(GitCommandErrorKind.is.Refused(failure.kind))
          assertInclude(failure.detail, "rename score")
        })
      )
    }

    for (const diffFilter of ["", "Q", "A-M", "ACMR "]) {
      it.effect(
        `refuses diffFilter "${diffFilter}" before spawning`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void> {
          const program = viaGit((git) => git.nameStatus(cwd, { base: "HEAD", diffFilter }))
          const failure = yield* program.pipe(runScripted(spawnRefused), failureOf)
          assertTrue(GitCommandError.is(failure))
          assertTrue(GitCommandErrorKind.is.Refused(failure.kind))
          assertInclude(failure.detail, "diff filter")
        })
      )
    }

    it.effect(
      "refuses an option-like pathspec entry through the shared guard",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const program = viaGit((git) => git.nameStatus(cwd, { base: "HEAD", pathspec: ["src", "--output=/tmp/x"] }))
        const failure = yield* program.pipe(runScripted(spawnRefused), failureOf)
        assertTrue(GitCommandError.is(failure))
        assertTrue(GitCommandErrorKind.is.Refused(failure.kind))
        deepStrictEqual(failure.args, ["--output=/tmp/x"])
      })
    )

    it.effect(
      "fails closed on output the parser cannot read, carrying the redacted argv",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const program = viaGit((git) => git.nameStatus(cwd, { base: "HEAD" }))
        const lineDelimitedListing = "M\tsrc/a.ts\n"
        const failure = yield* program.pipe(
          runScripted(() => ({ stdout: lineDelimitedListing, exit: 0 })),
          failureOf
        )
        assertTrue(GitCommandError.is(failure))
        assertTrue(GitCommandErrorKind.is.Failed(failure.kind))
        deepStrictEqual(failure.args, ["diff", "--name-status", "-z", "--no-relative", "HEAD"])
        assertInclude(failure.detail, "unparseable name-status output: ")
        assertInclude(failure.detail, "NUL terminator")
      })
    )
  })

  describe("dirty-axis options (G7)", () => {
    it.effect(
      "changedFiles renders every option in order and still NUL-splits",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) =>
          git.changedFiles(cwd, {
            base: "main",
            head: "HEAD",
            diffFilter: "ACMR",
            noRenames: true,
            ignoreSubmodules: "none",
            twoDot: true,
            pathspec: ["src", "docs/a b.md"]
          })
        )
        const result = yield* runScripted(program, (args) => {
          deepStrictEqual(args, [
            "diff",
            "--name-only",
            "-z",
            "--no-relative",
            "--no-renames",
            "--diff-filter=ACMR",
            "--ignore-submodules=none",
            "main",
            "HEAD",
            "--",
            "src",
            "docs/a b.md"
          ])
          return { stdout: "src/a.ts\0docs/a b.md\0", exit: 0 }
        })
        deepStrictEqual(result, ["src/a.ts", "docs/a b.md"])
      })
    )

    it.effect(
      "changedFiles without the new options spawns the argv it always did",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) => git.changedFiles(cwd, { base: "main", head: "HEAD" }))
        yield* runScripted(program, (args) => {
          deepStrictEqual(args, ["diff", "--name-only", "-z", "--no-relative", "main...HEAD"])
          return { stdout: "", exit: 0 }
        })
      })
    )

    it.effect(
      "changedFiles refuses a bad diffFilter and an option-like pathspec through the shared guards",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const badFilter = viaGit((git) => git.changedFiles(cwd, { base: "main", head: "HEAD", diffFilter: "Q" }))
        const filter = yield* badFilter.pipe(runScripted(spawnRefused), failureOf)
        assertTrue(GitCommandError.is(filter))
        assertTrue(GitCommandErrorKind.is.Refused(filter.kind))
        assertInclude(filter.detail, "diff filter")
        const badPathspec = viaGit((git) =>
          git.changedFiles(cwd, { base: "main", head: "HEAD", pathspec: ["--output=/tmp/x"] })
        )
        const pathspec = yield* badPathspec.pipe(runScripted(spawnRefused), failureOf)
        assertTrue(GitCommandError.is(pathspec))
        assertTrue(GitCommandErrorKind.is.Refused(pathspec.kind))
        deepStrictEqual(pathspec.args, ["--output=/tmp/x"])
      })
    )

    it.effect(
      "unstagedChanges and stagedChanges render head, the flags and the pathspec",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const recorded = recording(() => ({ stdout: "", exit: 0 }))
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.unstagedChanges(cwd, { head: "HEAD", diffFilter: "ACMR", pathspec: ["src"] })
          yield* git.stagedChanges(cwd, { noRenames: true, diffFilter: "A", relative: true })
          yield* git.untrackedFiles(cwd, { pathspec: ["pkg"] })
        })
        yield* runScripted(program, recorded.script)
        deepStrictEqual(recorded.seen(), [
          ["diff", "--name-only", "-z", "--no-relative", "--diff-filter=ACMR", "HEAD", "--", "src"],
          ["diff", "--name-only", "-z", "--relative", "--cached", "--no-renames", "--diff-filter=A"],
          ["ls-files", "--others", "--exclude-standard", "-z", "--full-name", "--", "pkg"]
        ])
      })
    )

    it.effect(
      "the working-tree trio refuses an option-like head or pathspec entry before spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const programs = [
          viaGit((git) => git.unstagedChanges(cwd, { head: "--output=/tmp/x" })),
          viaGit((git) => git.stagedChanges(cwd, { pathspec: ["-z"] })),
          viaGit((git) => git.untrackedFiles(cwd, { pathspec: ["--", "-x"] })),
          viaGit((git) => git.stagedChanges(cwd, { diffFilter: "A-M" }))
        ]
        for (const program of programs) {
          const failure = yield* program.pipe(runScripted(spawnRefused), failureOf)
          assertTrue(failure.pipe(isRefusal))
        }
      })
    )

    it.effect(
      "workingChanges still unions the three primitives with no extra flags",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const recorded = recording(() => ({ stdout: "", exit: 0 }))
        yield* runScripted(
          viaGit((git) => git.workingChanges(cwd, {})),
          recorded.script
        )
        deepStrictEqual(recorded.seen(), [
          ["diff", "--name-only", "-z", "--no-relative"],
          ["diff", "--name-only", "-z", "--no-relative", "--cached"],
          ["ls-files", "--others", "--exclude-standard", "-z", "--full-name"]
        ])
      })
    )

    it.effect(
      "status renders the global --no-optional-locks first and every status flag after -z",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) =>
          git.status(cwd, {
            noOptionalLocks: true,
            untrackedFiles: "all",
            ignoreSubmodules: "none",
            noRenames: true,
            pathspec: ["packages"]
          })
        )
        const result = yield* runScripted(program, (args) => {
          deepStrictEqual(args, [
            "--no-optional-locks",
            "status",
            "--porcelain",
            "-z",
            "--untracked-files=all",
            "--ignore-submodules=none",
            "--no-renames",
            "--",
            "packages"
          ])
          return { stdout: "D  packages/old.ts\0A  packages/new.ts\0?? packages/loose/inner.txt\0", exit: 0 }
        })
        deepStrictEqual(
          result,
          [
            StatusEntry.make({ x: "D", y: " ", path: "packages/old.ts" }),
            StatusEntry.make({ x: "A", y: " ", path: "packages/new.ts" }),
            StatusEntry.make({ x: "?", y: "?", path: "packages/loose/inner.txt" })
          ],
          "under --no-renames a staged rename arrives as D + A, two ordinary records"
        )
      })
    )

    it.effect(
      "status answers the data-last form and refuses an option-like pathspec entry",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const dataLast = Effect.flatMap(Git, (git) => git.status({ untrackedFiles: "no" })(cwd))
        const result = yield* runScripted(dataLast, (args) => {
          deepStrictEqual(args, ["status", "--porcelain", "-z", "--untracked-files=no"])
          return { stdout: "", exit: 0 }
        })
        deepStrictEqual(result, [])
        const badPathspec = viaGit((git) => git.status(cwd, { pathspec: ["-x"] }))
        const failure = yield* badPathspec.pipe(runScripted(spawnRefused), failureOf)
        assertTrue(failure.pipe(isRefusal))
      })
    )

    it.effect(
      "nameStatus twoDot emits the plain pair, and names it in the unknown-ref error",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const plainPair = viaGit((git) => git.nameStatus(cwd, { base: "main", head: "HEAD", twoDot: true }))
        yield* runScripted(plainPair, (args) => {
          deepStrictEqual(args, ["diff", "--name-status", "-z", "--no-relative", "main", "HEAD"])
          return { stdout: "", exit: 0 }
        })
        const unknownHead = viaGit((git) => git.nameStatus(cwd, { base: "main", head: "nope", twoDot: true }))
        const failure = yield* unknownHead.pipe(
          runScripted(() => ({ stderr: "fatal: bad revision 'nope'\n", exit: 128 })),
          failureOf
        )
        assertTrue(UnknownRefError.is(failure))
        strictEqual(failure.ref, "main..nope")
      })
    )

    it.effect(
      "lsTree fullTree places --full-tree before the ref",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const entry = "100644 blob e69de29bb2d1d6434b8b29ae775ad8c2e48c5391\tpackages/a.md"
        const program = viaGit((git) => git.lsTree(cwd, "HEAD", { fullTree: true, pathspec: ["packages"] }))
        const result = yield* runScripted(program, (args) => {
          deepStrictEqual(args, ["ls-tree", "-r", "-z", "--full-tree", "HEAD", "--", "packages"])
          return { stdout: `${entry}\0`, exit: 0 }
        })
        const firstPath = A.head(result).pipe(O.map((first) => first.path))
        assertSome(firstPath, "packages/a.md")
      })
    )

    it.effect(
      "currentBranch show-current runs branch --show-current and reads an empty line as none",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const detachedProgram = viaGit((git) => git.currentBranch(cwd, { mode: "show-current" }))
        const detached = yield* runScripted(detachedProgram, (args) => {
          deepStrictEqual(args, ["branch", "--show-current"])
          return { stdout: "\n", exit: 0 }
        })
        assertNone(detached)
        const attachedProgram = Effect.flatMap(Git, (git) => git.currentBranch({ mode: "show-current" })(cwd))
        const attached = yield* runScripted(attachedProgram, () => ({ stdout: "main\n", exit: 0 }))
        assertSome(attached, "main")
      })
    )
  })

  describe("revParse options (G10)", () => {
    it.effect(
      "without options the argv is the unchanged two-flag form",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) => git.revParse(cwd, "HEAD", {}))
        const result = yield* runScripted(program, (args) => {
          deepStrictEqual(args, ["rev-parse", "--verify", "HEAD"])
          return { stdout: "abc123\n", exit: 0 }
        })
        strictEqual(result, "abc123")
      })
    )

    it.effect(
      "peel and quiet render `--quiet --end-of-options <ref>^{commit}`, in both call forms",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const recorded = recording(() => ({ stdout: "abc123\n", exit: 0 }))
        const program = Effect.gen(function* () {
          const git = yield* Git
          const first = yield* git.revParse(cwd, "v1.0.0", { peel: "commit", quiet: true })
          const second = yield* git.revParse("v1.0.0", { peel: "commit" })(cwd)
          return [first, second]
        })
        const result = yield* runScripted(program, recorded.script)
        deepStrictEqual(result, ["abc123", "abc123"])
        deepStrictEqual(recorded.seen(), [
          ["rev-parse", "--verify", "--quiet", "--end-of-options", "v1.0.0^{commit}"],
          ["rev-parse", "--verify", "--end-of-options", "v1.0.0^{commit}"]
        ])
      })
    )

    it.effect(
      "quiet: git's silent exit 1 is UnknownRefError for this member",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const program = viaGit((git) => git.revParse(cwd, "nope", { quiet: true }))
        const failure = yield* program.pipe(
          runScripted(() => ({ exit: 1 })),
          failureOf
        )
        assertTrue(UnknownRefError.is(failure))
        strictEqual(failure.ref, "nope")
      })
    )

    it.effect(
      "`Needed a single revision` (the --verify wording) is UnknownRefError too",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const program = viaGit((git) => git.revParse(cwd, "nope", {}))
        const failure = yield* program.pipe(
          runScripted(() => ({ stderr: "fatal: Needed a single revision\n", exit: 128 })),
          failureOf
        )
        assertTrue(UnknownRefError.is(failure))
      })
    )

    it.effect(
      "a noisy exit 1 stays GitCommandError — only the silent shape degrades",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const program = viaGit((git) => git.revParse(cwd, "HEAD", { quiet: true }))
        const failure = yield* program.pipe(
          runScripted(() => ({ stderr: "error: something else\n", exit: 1 })),
          failureOf
        )
        assertTrue(GitCommandError.is(failure))
      })
    )
  })

  describe("small member options (G10)", () => {
    it.effect(
      "remoteUrl push reads `remote get-url --push <remote>`",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) => git.remoteUrl(cwd, { remote: "upstream", push: true }))
        const result = yield* runScripted(program, (args) => {
          deepStrictEqual(args, ["remote", "get-url", "--push", "upstream"])
          return { stdout: "git@example.com:o/r.git\n", exit: 0 }
        })
        assertSome(result, "git@example.com:o/r.git")
      })
    )

    it.effect(
      "fetch prune places --prune before the remote; fetchAny carries it into both attempts",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const recorded = recording((args) =>
          A.contains(args, "tag") ? { stderr: "fatal: couldn't find remote ref v1.0.0\n", exit: 128 } : { exit: 0 }
        )
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.fetch(cwd, { ref: "main", prune: true, depth: 1 })
          yield* git.fetchAny(cwd, { ref: "v1.0.0", prune: true })
        })
        yield* runScripted(program, recorded.script)
        deepStrictEqual(recorded.seen(), [
          ["fetch", "--depth", "1", "--prune", "origin", "main"],
          ["fetch", "--prune", "origin", "tag", "v1.0.0"],
          ["fetch", "--prune", "origin", "v1.0.0"]
        ])
      })
    )

    it.effect(
      "commit only and noVerify ride between the existing flags and --author",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) =>
          git.commit(cwd, "msg", { allowEmpty: true, only: true, noVerify: true, author: "A <a@b.c>" })
        )
        yield* runScripted(program, (args) => {
          deepStrictEqual(args, ["commit", "--allow-empty", "--only", "--no-verify", "--author=A <a@b.c>", "-m", "msg"])
          return { exit: 0 }
        })
      })
    )
  })

  describe("bounded output and timeout (G6)", () => {
    const bounded = GitOptions.make({ maxOutputBytes: 16 })

    /** The service over a script, built with the given options. */
    const boundedBy = (options: GitOptions) => (script: Script) => ({
      spawner: scripted(withoutSshProbe(script)),
      provider: emptyConfig,
      options
    })

    it("GitOptions defaults to 16 MiB per stream and 30 s; the ceiling must be a positive integer", () => {
      const defaults = GitOptions.make({})
      strictEqual(defaults.maxOutputBytes, 16 * 1024 * 1024)
      const thirtySeconds = Duration.seconds(30)
      assertTrue(defaults.timeout.pipe(Duration.equals(thirtySeconds)))
      assertFalse(isGitOptions({ maxOutputBytes: 0, timeout: Duration.seconds(1) }))
      assertFalse(isGitOptions({ maxOutputBytes: 1.5, timeout: Duration.seconds(1) }))
      assertTrue(isGitOptions({ maxOutputBytes: 1, timeout: Duration.seconds(1) }))
    })

    it.effect(
      "stdout past the ceiling fails kind truncated, naming the stream and the limit",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const program = viaGit((git) => git.revParse(cwd, "HEAD", {}))
        const parts = boundedBy(bounded)(() => ({ stdout: Str.repeat(1024)("a"), exit: 0 }))
        const failure = yield* program.pipe(runOver(parts), failureOf)
        assertTrue(GitCommandError.is(failure))
        assertTrue(GitCommandErrorKind.is.Truncated(failure.kind))
        assertUndefined(failure.exitCode)
        deepStrictEqual(failure.args, ["rev-parse", "--verify", "HEAD"])
        assertInclude(failure.detail, "stdout")
        assertInclude(failure.detail, "16 byte")
        strictEqual(
          failure.message,
          "git rev-parse --verify HEAD in /repo: stdout exceeded the 16 byte output limit (maxOutputBytes)"
        )
      })
    )

    it.effect(
      "stderr is bounded separately and named when it is the one that overflows",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const program = viaGit((git) => git.revParse(cwd, "HEAD", {}))
        const parts = boundedBy(bounded)(() => ({ stdout: "abc\n", stderr: Str.repeat(1024)("e"), exit: 128 }))
        const failure = yield* program.pipe(runOver(parts), failureOf)
        assertTrue(GitCommandError.is(failure))
        assertTrue(GitCommandErrorKind.is.Truncated(failure.kind))
        assertInclude(failure.detail, "stderr")
      })
    )

    it.effect(
      "output exactly at the ceiling is collected; the default layer takes the 16 MiB default",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) => git.revParse(cwd, "HEAD", {}))
        const atCeiling = boundedBy(bounded)(() => ({ stdout: Str.repeat(16)("a"), exit: 0 }))
        const resultWith = yield* runOver(program, atCeiling)
        strictEqual(resultWith, Str.repeat(16)("a"))
        const result2 = yield* runScripted(program, () => ({ stdout: Str.repeat(1024)("a"), exit: 0 }))
        strictEqual(result2, Str.repeat(1024)("a"))
      })
    )

    it.effect(
      "the timeout option replaces the 30 s ceiling and renders in the detail",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const program = viaGit((git) => git.revParse(cwd, "HEAD", {}))
        const parts = boundedBy(GitOptions.make({ timeout: Duration.seconds(5) }))(() => ({ hang: true }))
        const fiber = yield* program.pipe(runOver(parts), failureOf, Effect.forkChild)
        yield* TestClock.adjust("6 seconds")
        const failure = yield* Fiber.join(fiber)
        assertTrue(GitCommandError.is(failure))
        assertTrue(GitCommandErrorKind.is.Failed(failure.kind))
        strictEqual(failure.detail, "timed out after 5s")
      })
    )

    it.effect(
      "Git.makeWith builds the same bounded service as layerWith, provided without a layer",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const program = Git.use((git) => git.repoRoot(cwd)).pipe(
          Effect.provideServiceEffect(Git, Git.makeWith(bounded))
        )
        const spawner = Layer.mergeAll(
          scripted(() => ({ stdout: `${Str.repeat(64)("/repo")}\n`, exit: 0 })),
          ConfigProvider.layer(emptyConfig)
        )
        const failure = yield* failureOf(program.pipe(providedBy(spawner)))
        assertTrue(GitCommandError.is(failure))
        assertTrue(GitCommandErrorKind.is.Truncated(failure.kind))
      })
    )
  })

  describe("working-tree primitives (promoted)", () => {
    it.effect(
      "unstagedChanges runs the bare name-only diff and NUL-splits",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) => git.unstagedChanges(cwd, {}))
        const result = yield* runScripted(program, (args) => {
          deepStrictEqual(args, ["diff", "--name-only", "-z", "--no-relative"])
          return { stdout: "a.txt\0b with space.txt\0", exit: 0 }
        })
        deepStrictEqual(result, ["a.txt", "b with space.txt"])
      })
    )

    it.effect(
      "stagedChanges passes --cached",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) => git.stagedChanges(cwd, { relative: true }))
        const result = yield* runScripted(program, (args) => {
          deepStrictEqual(args, ["diff", "--name-only", "-z", "--relative", "--cached"])
          return { stdout: "staged.txt\0", exit: 0 }
        })
        deepStrictEqual(result, ["staged.txt"])
      })
    )

    it.effect(
      "untrackedFiles runs ls-files with --full-name when not relative",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) => git.untrackedFiles(cwd, {}))
        const result = yield* runScripted(program, (args) => {
          deepStrictEqual(args, ["ls-files", "--others", "--exclude-standard", "-z", "--full-name"])
          return { stdout: "new.txt\0", exit: 0 }
        })
        deepStrictEqual(result, ["new.txt"])
      })
    )
  })

  describe("lsTree pathspec", () => {
    it.effect(
      "appends the pathspec behind -- and still parses entries",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) => git.lsTree(cwd, "HEAD", { pathspec: [".changeset"] }))
        const entry = "100644 blob e69de29bb2d1d6434b8b29ae775ad8c2e48c5391\t.changeset/a.md"
        const result = yield* runScripted(program, (args) => {
          deepStrictEqual(args, ["ls-tree", "-r", "-z", "HEAD", "--", ".changeset"])
          return { stdout: `${entry}\0`, exit: 0 }
        })
        const paths = A.map(result, (found) => found.path)
        deepStrictEqual(paths, [".changeset/a.md"])
      })
    )
  })

  describe("defaultBranch", () => {
    it.effect(
      "strips the remote prefix from the symbolic-ref answer",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) => git.defaultBranch(cwd, {}))
        const result = yield* runScripted(program, (args) => {
          deepStrictEqual(args, ["symbolic-ref", "--quiet", "--short", "refs/remotes/origin/HEAD"])
          return { stdout: "origin/main\n", exit: 0 }
        })
        assertSome(result, "main")
      })
    )

    it.effect(
      "an unset origin/HEAD (exit 1, silent) degrades to Option.none",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) => git.defaultBranch(cwd, {}))
        const result = yield* runScripted(program, () => ({ exit: 1 }))
        assertNone(result)
      })
    )

    it.effect(
      "exit 1 WITH stderr is still a failure, not none",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const program = viaGit((git) => git.defaultBranch(cwd, {}))
        const exit = yield* program.pipe(
          runScripted(() => ({ stderr: "fatal: something else\n", exit: 1 })),
          Effect.exit
        )
        assertExitFailure(exit, exit.pipe(Exit.getCause, O.getOrThrow))
      })
    )
  })

  describe("currentBranch", () => {
    it.effect(
      "returns the branch name",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) => git.currentBranch(cwd, {}))
        const result = yield* runScripted(program, (args) => {
          deepStrictEqual(args, ["rev-parse", "--abbrev-ref", "HEAD"])
          return { stdout: "feat/git-updates\n", exit: 0 }
        })
        assertSome(result, "feat/git-updates")
      })
    )

    it.effect(
      "a detached HEAD (literal 'HEAD' answer) degrades to Option.none",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) => git.currentBranch(cwd, {}))
        const result = yield* runScripted(program, () => ({ stdout: "HEAD\n", exit: 0 }))
        assertNone(result)
      })
    )
  })

  describe("make", () => {
    it.effect(
      "builds the same live service as the layer, provided without a layer",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Git.use((git) => git.repoRoot(cwd)).pipe(Effect.provideServiceEffect(Git, Git.make))
        const spawner = Layer.mergeAll(
          scripted(() => ({ stdout: "/repo\n", exit: 0 })),
          ConfigProvider.layer(emptyConfig)
        )
        const result = yield* program.pipe(providedBy(spawner))
        strictEqual(result, "/repo")
      })
    )
  })

  describe("repoRoot", () => {
    it.effect(
      "returns the trimmed toplevel path",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) => git.repoRoot(cwd))
        const result = yield* runScripted(program, (args) => {
          deepStrictEqual(args, ["rev-parse", "--show-toplevel"])
          return { stdout: "/repo\n", exit: 0 }
        })
        strictEqual(result, "/repo")
      })
    )
  })

  it.effect(
    "numeric guards retain omitted, signed-zero and large integral depths and refuse every invalid boundary",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
      const accepted = [O.none(), O.some(-0), O.some(0), O.some(1), O.some(9007199254740992), O.some(1e30)]
      for (const depth of accepted) {
        const depthOption = O.match(depth, { onNone: () => ({}), onSome: (value) => ({ depth: value }) })
        const program = viaGit((git) => git.fetch(cwd, { ref: "main", ...depthOption }))
        const expected = O.match(depth, {
          onNone: () => ["fetch", "origin", "main"],
          onSome: (value) => ["fetch", "--depth", String(value), "origin", "main"]
        })
        yield* runScripted(program, (args) => {
          deepStrictEqual(args, expected)
          return { exit: 0 }
        })
      }
      const refused = [-1, -Number.MIN_VALUE, 0.5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]
      for (const depth of refused) {
        const program = viaGit((git) => git.fetch(cwd, { ref: "main", depth }))
        const failure = yield* program.pipe(
          runScripted(() => assert.fail("invalid depth spawned")),
          failureOf
        )
        assertTrue(GitCommandError.is(failure))
        assertTrue(GitCommandErrorKind.is.Refused(failure.kind))
        deepStrictEqual(failure.args, [String(depth)])
        strictEqual(failure.cwd, cwd)
        strictEqual(failure.stderr, "")
        strictEqual(failure.detail, `refused a fetch depth: expected a non-negative integer, received ${depth}`)
      }
    })
  )

  describe("commonDir", () => {
    it.effect(
      "removes exactly the final LF while preserving pathname CR and embedded LF",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) => git.commonDir(cwd))
        for (const path of ["/repo/.git\r", "/repo\npart/.git", "/repo/.git\n", "/repo\rpart/.git"]) {
          const result3 = yield* runScripted(program, () => ({ stdout: `${path}\n`, exit: 0 }))
          strictEqual(result3, path)
          const stdout = Str.endsWith("\n")(path) ? `${path}\n` : path
          const result4 = yield* runScripted(program, () => ({ stdout, exit: 0 }))
          strictEqual(result4, path)
        }
      })
    )

    it.effect(
      "returns the trimmed absolute common directory",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) => git.commonDir(cwd))
        const result = yield* runScripted(program, (args) => {
          deepStrictEqual(args, ["rev-parse", "--path-format=absolute", "--git-common-dir"])
          return { stdout: "/repo/.git\n", exit: 0 }
        })
        strictEqual(result, "/repo/.git")
      })
    )

    it.effect(
      "keeps trailing whitespace that belongs to the path",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) => git.commonDir(cwd))
        const result = yield* runScripted(program, () => ({ stdout: "/repos/bare.git \n", exit: 0 }))
        strictEqual(
          result,
          "/repos/bare.git ",
          "only git's terminating newline is removed: a path is an identity, and a directory name may end in whitespace"
        )
      })
    )

    it.effect(
      "fails typed when git echoes --path-format back (git older than 2.31)",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const program = viaGit((git) => git.commonDir(cwd))
        const failure = yield* program.pipe(
          runScripted(() => ({ stdout: "--path-format=absolute\n.git\n", exit: 0 })),
          failureOf
        )
        assertTrue(GitCommandError.is(failure))
        assertTrue(
          GitCommandErrorKind.is.Failed(failure.kind),
          "git before 2.31 echoes --path-format, answers the relative form and exits 0: never an identity"
        )
        assertInclude(failure.detail, "2.31")
      })
    )

    it.effect(
      "surfaces NotARepositoryError when cwd is not a repository",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const program = viaGit((git) => git.commonDir(cwd))
        const failure = yield* program.pipe(
          runScripted(() => ({
            stderr: "fatal: not a git repository (or any of the parent directories): .git\n",
            exit: 128
          })),
          failureOf
        )
        assertTrue(NotARepositoryError.is(failure))
      })
    )
  })

  describe("configGet", () => {
    it.effect(
      "returns the trimmed value",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) => git.configGet(cwd, "user.signingkey", {}))
        const result = yield* runScripted(program, (args) => {
          deepStrictEqual(args, ["config", "--get", "user.signingkey"])
          return { stdout: "ABC123\n", exit: 0 }
        })
        assertSome(result, "ABC123")
      })
    )

    it.effect(
      "an unset key (exit 1, silent) degrades to Option.none",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) => git.configGet(cwd, "user.signingkey", {}))
        const result = yield* runScripted(program, () => ({ exit: 1 }))
        assertNone(result)
      })
    )

    it.effect(
      "guards an option-like key without spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const recorded = recording(() => ({ exit: 0 }))
        const program = viaGit((git) => git.configGet(cwd, "--global", {}))
        const exit = yield* program.pipe(runScripted(recorded.script), Effect.exit)
        assertExitFailure(exit, exit.pipe(Exit.getCause, O.getOrThrow))
        assertTrue(A.isReadonlyArrayEmpty(recorded.seen()))
      })
    )
  })

  describe("remoteUrl", () => {
    it.effect(
      "returns the trimmed URL",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) => git.remoteUrl(cwd, {}))
        const result = yield* runScripted(program, (args) => {
          deepStrictEqual(args, ["remote", "get-url", "origin"])
          return { stdout: "git@github.com:o/r.git\n", exit: 0 }
        })
        assertSome(result, "git@github.com:o/r.git")
      })
    )

    it.effect(
      "a missing remote degrades to Option.none",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) => git.remoteUrl(cwd, { remote: "upstream" }))
        const result = yield* runScripted(program, () => ({ stderr: "error: No such remote 'upstream'\n", exit: 2 }))
        assertNone(result)
      })
    )
  })

  describe("commitInfo", () => {
    const unparseable = [
      { name: "empty output", ref: "HEAD", stdout: "" },
      { name: "a tree ref selecting no commit", ref: "HEAD^{tree}", stdout: "" },
      { name: "a missing first separator", ref: "HEAD", stdout: "sha" },
      { name: "a missing second separator", ref: "HEAD", stdout: "sha\0N" },
      { name: "an invalid signature verdict", ref: "HEAD", stdout: "sha\0invalid\0message\n" },
      { name: "an empty signature verdict", ref: "HEAD", stdout: "sha\0\0message\n" }
    ]
    for (const { name, ref, stdout } of unparseable) {
      it.effect(
        `returns a typed failed GitCommandError for ${name}`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void> {
          const program = viaGit((git) => git.commitInfo(cwd, { ref }))
          const error = yield* program.pipe(
            runScripted(() => ({ stdout, exit: 0 })),
            failureOf
          )
          assertTrue(GitCommandError.is(error))
          assertTrue(GitCommandErrorKind.is.Failed(error.kind))
          deepStrictEqual(error.args, ["log", "--no-show-signature", "-1", "--format=%H%x00%G?%x00%B", ref])
          strictEqual(error.cwd, cwd)
          strictEqual(error.stderr, "")
          assertInclude(error.detail, "unparseable commitInfo output")
        })
      )
    }

    it.effect(
      "splits the NUL-separated format and keeps the message untrimmed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) => git.commitInfo(cwd, {}))
        const sha = "f78d2940dca62faf93051f94c54d5c7c24d465a8"
        const result = yield* runScripted(program, (args) => {
          deepStrictEqual(args, ["log", "--no-show-signature", "-1", "--format=%H%x00%G?%x00%B", "HEAD"])
          return { stdout: `${sha}\0N\0feat: second commit\n\nbody line\n\n`, exit: 0 }
        })
        strictEqual(result.sha, sha)
        strictEqual(result.signatureStatus, "N")
        strictEqual(result.message, "feat: second commit\n\nbody line\n\n")
      })
    )

    it.effect(
      "passes an explicit ref through, guarded",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const recorded = recording(() => ({ exit: 0 }))
        const program = viaGit((git) => git.commitInfo(cwd, { ref: "--all" }))
        const exit = yield* program.pipe(runScripted(recorded.script), Effect.exit)
        assertExitFailure(exit, exit.pipe(Exit.getCause, O.getOrThrow))
        assertTrue(A.isReadonlyArrayEmpty(recorded.seen()))
      })
    )
  })

  describe("status", () => {
    it.effect(
      "parses XY codes, paths and the inverted rename order",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) => git.status(cwd, {}))
        const output = A.join(
          ["M  a.txt", "D  b.txt", "R  renamed.txt", "sub/c.txt", "A  staged.txt", "?? untracked.txt"],
          "\0"
        )
        const result = yield* runScripted(program, (args) => {
          deepStrictEqual(args, ["status", "--porcelain", "-z"])
          return { stdout: `${output}\0`, exit: 0 }
        })
        deepStrictEqual(
          result,
          [
            StatusEntry.make({ x: "M", y: " ", path: "a.txt" }),
            StatusEntry.make({ x: "D", y: " ", path: "b.txt" }),
            StatusEntry.make({ x: "R", y: " ", path: "renamed.txt", origPath: "sub/c.txt" }),
            StatusEntry.make({ x: "A", y: " ", path: "staged.txt" }),
            StatusEntry.make({ x: "?", y: "?", path: "untracked.txt" })
          ],
          "porcelain -z orders an R entry NEW path first, then ORIGINAL"
        )
      })
    )

    it.effect(
      "a clean tree is an empty array",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) => git.status(cwd, {}))
        const result = yield* runScripted(program, () => ({ stdout: "", exit: 0 }))
        deepStrictEqual(result, [])
      })
    )
  })

  describe("StatusEntry porcelain rendering (#289)", () => {
    const modified = StatusEntry.make({ x: "M", y: " ", path: "a.txt" })
    const renamed = StatusEntry.make({ x: "R", y: " ", path: "renamed.txt", origPath: "sub/c.txt" })
    const untracked = StatusEntry.make({ x: "?", y: "?", path: "untracked.txt" })
    const entries = [modified, renamed, untracked]

    it("toLine renders `XY <path>` — a rename emits the NEW path by default", () => {
      strictEqual(modified.toLine({}), "M  a.txt")
      strictEqual(renamed.toLine({}), "R  renamed.txt", "the kit's rename convention renders the entry's CURRENT path")
      strictEqual(untracked.toLine({}), "?? untracked.txt")
    })

    it("renames: 'arrow' opts into git's own non-`-z` `orig -> new` form", () => {
      strictEqual(renamed.toLine({ renames: "Arrow" }), "R  sub/c.txt -> renamed.txt")
      strictEqual(modified.toLine({ renames: "Arrow" }), "M  a.txt", "non-rename entries are unaffected by the option")
    })

    it("format joins one line per entry with no trailing newline; an empty array is the empty string", () => {
      strictEqual(StatusEntry.format(entries, {}), "M  a.txt\nR  renamed.txt\n?? untracked.txt")
      strictEqual(
        StatusEntry.format(entries, { renames: "Arrow" }),
        "M  a.txt\nR  sub/c.txt -> renamed.txt\n?? untracked.txt"
      )
      strictEqual(StatusEntry.format([], {}), "")
    })

    it.effect(
      "format round-trips what parseStatus decoded",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = viaGit((git) => git.status(cwd, {}))
        const output = A.join(["M  a.txt", "R  renamed.txt", "sub/c.txt"], "\0")
        const parsed = yield* runScripted(program, () => ({ stdout: `${output}\0`, exit: 0 }))
        strictEqual(StatusEntry.format(parsed, {}), "M  a.txt\nR  renamed.txt")
      })
    )
  })
})

describe("Git", () => {
  describe("working-tree restore tier (#193)", () => {
    it.effect(
      "reset defaults to an explicit --mixed with no ref",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.reset(cwd, {})
        })
        yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, ["reset", "--mixed"])
          return { exit: 0 }
        })
      })
    )

    it.effect(
      "reset --hard to a ref composes mode and ref",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.reset(cwd, { mode: "hard", ref: "abc123" })
        })
        yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, ["reset", "--hard", "abc123"])
          return { exit: 0 }
        })
      })
    )

    it.effect(
      "a failed reset fails LOUDLY as GitCommandError — never a silent no-op",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.reset(cwd, { mode: "hard" })
        })
        const failure = yield* program.pipe(
          runScripted(() => ({ stderr: "fatal: bad boom\n", exit: 128 })),
          failureOf
        )
        assert.instanceOf(failure, GitCommandError)
        if (GitCommandError.is(failure)) {
          assert.strictEqual(
            failure.kind,
            GitCommandErrorKind.Enum.Failed,
            "a silently skipped reset would hand a retry of a non-idempotent operation the same dirty tree"
          )
          assert.strictEqual(failure.exitCode, 128)
        }
      })
    )

    it.effect(
      "reset refuses an option-like ref before spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const spawns = spawnWatch()
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.reset(cwd, { ref: "--hard" })
        })
        const failure = yield* program.pipe(runScripted(spawns.script), failureOf)
        assert.instanceOf(failure, GitCommandError)
        if (GitCommandError.is(failure)) {
          assert.strictEqual(failure.kind, GitCommandErrorKind.Enum.Refused)
        }
        assert.deepStrictEqual(spawns.seen(), [])
      })
    )

    it.effect(
      "clean composes --force, -d, -x and a -- pathspec",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.clean(cwd, { directories: true, ignored: true, paths: ["dist"] })
        })
        yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, ["clean", "--force", "-d", "-x", "--", "dist"])
          return { exit: 0 }
        })
      })
    )

    it.effect(
      "a failed clean fails LOUDLY as GitCommandError",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.clean(cwd, { directories: true })
        })
        const failure = yield* program.pipe(
          runScripted(() => ({ stderr: "fatal: cannot clean\n", exit: 1 })),
          failureOf
        )
        assert.instanceOf(failure, GitCommandError)
        if (GitCommandError.is(failure)) {
          assert.strictEqual(failure.kind, GitCommandErrorKind.Enum.Failed)
        }
      })
    )

    it.effect(
      "restore puts paths behind a literal -- (the `checkout -- .` shape)",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.restore(cwd, ["."], {})
        })
        yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, ["restore", "--", "."])
          return { exit: 0 }
        })
      })
    )

    it.effect(
      "restore composes --source/--staged/--worktree, guarding the source ref pre-spawn",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.restore(cwd, ["a.txt"], { source: "HEAD~1", staged: true, worktree: true })
        })
        yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, ["restore", "--source", "HEAD~1", "--staged", "--worktree", "--", "a.txt"])
          return { exit: 0 }
        })
        const spawns = spawnWatch()
        const guarded = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.restore(cwd, ["a.txt"], { source: "--staged" })
        })
        const failure = yield* guarded.pipe(runScripted(spawns.script), failureOf)
        assert.instanceOf(failure, GitCommandError)
        if (GitCommandError.is(failure)) {
          assert.strictEqual(failure.kind, GitCommandErrorKind.Enum.Refused)
        }
        assert.deepStrictEqual(spawns.seen(), [])
      })
    )
  })

  describe("branch tier (#193)", () => {
    it.effect(
      "branchCreate builds `git branch <name> <start>` by default",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.branchCreate(cwd, "feat/x", { startPoint: "origin/main" })
        })
        yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, ["branch", "feat/x", "origin/main"])
          return { exit: 0 }
        })
      })
    )

    it.effect(
      "branchCreate with checkout builds `git checkout -b <name> <start>`",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.branchCreate(cwd, "feat/x", { startPoint: "origin/main", checkout: true })
        })
        yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, ["checkout", "-b", "feat/x", "origin/main"])
          return { exit: 0 }
        })
      })
    )

    it.effect(
      "branchCreate with force emits checkout -B (with checkout) or branch -f (without)",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const invocations = spawnWatch()
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.branchCreate(cwd, "release/next", { startPoint: "origin/main", checkout: true, force: true })
          yield* git.branchCreate(cwd, "release/next", { startPoint: "origin/main", force: true })
        })
        yield* runScripted(program, invocations.script)
        assert.deepStrictEqual(invocations.seen(), [
          ["checkout", "-B", "release/next", "origin/main"],
          ["branch", "-f", "release/next", "origin/main"]
        ])
      })
    )

    it.effect(
      "branchCreate with force keeps the option-injection guard — no spawn on an option-like name",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const spawns = spawnWatch()
        const guarded = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.branchCreate(cwd, "-B", { checkout: true, force: true })
        })
        const failure = yield* guarded.pipe(runScripted(spawns.script), failureOf)
        assert.instanceOf(failure, GitCommandError)
        if (GitCommandError.is(failure)) {
          assert.strictEqual(failure.kind, GitCommandErrorKind.Enum.Refused)
        }
        assert.deepStrictEqual(spawns.seen(), [])
      })
    )

    it.effect(
      "branchCreate guards BOTH the name and the start point pre-spawn",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const spawns = spawnWatch()
        const badName = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.branchCreate(cwd, "-b", {})
        })
        const nameFailure = yield* badName.pipe(runScripted(spawns.script), failureOf)
        assert.instanceOf(nameFailure, GitCommandError)
        const badStart = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.branchCreate(cwd, "feat/x", { startPoint: "--track" })
        })
        const startFailure = yield* badStart.pipe(runScripted(spawns.script), failureOf)
        assert.instanceOf(startFailure, GitCommandError)
        if (GitCommandError.is(startFailure)) {
          assert.strictEqual(startFailure.kind, GitCommandErrorKind.Enum.Refused)
        }
        assert.deepStrictEqual(spawns.seen(), [])
      })
    )

    it.effect(
      "branchDelete builds -d by default, -D when forced, guarding the name",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const invocations = spawnWatch()
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.branchDelete(cwd, "feat/x", {})
          yield* git.branchDelete(cwd, "feat/x", { force: true })
        })
        yield* runScripted(program, invocations.script)
        assert.deepStrictEqual(invocations.seen(), [
          ["branch", "-d", "feat/x"],
          ["branch", "-D", "feat/x"]
        ])
        const spawns = spawnWatch()
        const guarded = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.branchDelete(cwd, "-D", {})
        })
        const failure = yield* guarded.pipe(runScripted(spawns.script), failureOf)
        assert.instanceOf(failure, GitCommandError)
        assert.deepStrictEqual(spawns.seen(), [])
      })
    )

    it.effect(
      "an unmerged branch under plain -d fails typed as GitCommandError",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.branchDelete(cwd, "feat/x", {})
        })
        const failure = yield* program.pipe(
          runScripted(() => ({ stderr: "error: the branch 'feat/x' is not fully merged\n", exit: 1 })),
          failureOf
        )
        assert.instanceOf(failure, GitCommandError)
        if (GitCommandError.is(failure)) {
          assert.strictEqual(failure.kind, GitCommandErrorKind.Enum.Failed)
        }
      })
    )
  })

  describe("shallow tier (#193)", () => {
    it.effect(
      "isShallow parses `true` and `false` stdout into a boolean",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.isShallow(cwd)
        })
        const shallow = yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, ["rev-parse", "--is-shallow-repository"])
          return { stdout: "true\n", exit: 0 }
        })
        assert.isTrue(shallow)
        const complete = yield* runScripted(program, () => ({ stdout: "false\n", exit: 0 }))
        assert.isFalse(complete)
      })
    )

    it.effect(
      "localOnlyCommitCount decodes one count and fails closed on anything else",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.localOnlyCommitCount(cwd)
        })
        const count = yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, ["rev-list", "--count", "--all", "--not", "--remotes", "--"])
          return { stdout: "3\n", exit: 0 }
        })
        assert.strictEqual(count, 3)
        const garbled = yield* program.pipe(
          runScripted(() => ({ stdout: "three\n", exit: 0 })),
          failureOf
        )
        assert.isTrue(GitCommandError.is(garbled))
      })
    )

    it.effect(
      "fetchUnshallow builds `git fetch --unshallow <remote>`",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.fetchUnshallow(cwd, { remote: "upstream" })
        })
        yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, ["fetch", "--unshallow", "upstream"])
          return { exit: 0 }
        })
      })
    )

    it.effect(
      "fetchUnshallow in a NON-shallow repo fails typed — the caller guards with isShallow",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.fetchUnshallow(cwd, {})
        })
        const failure = yield* program.pipe(
          runScripted(() => ({
            stderr: "fatal: --unshallow on a complete repository does not make sense\n",
            exit: 128
          })),
          failureOf
        )
        assert.instanceOf(failure, GitCommandError)
        if (GitCommandError.is(failure)) {
          assert.strictEqual(
            failure.kind,
            GitCommandErrorKind.Enum.Failed,
            "git rejects --unshallow on a complete repository and this method does not tolerate it: pair isShallow first"
          )
          assert.strictEqual(failure.exitCode, 128)
        }
      })
    )

    it.effect(
      "fetchUnshallow persists only the REDACTED remote through classify (#86)",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.fetchUnshallow(cwd, { remote: "https://x:ghp_secret@github.com/a/r.git" })
        })
        const failure = yield* program.pipe(
          runScripted(() => ({ stderr: "fatal: nope\n", exit: 128 })),
          failureOf
        )
        assert.instanceOf(failure, GitCommandError)
        if (GitCommandError.is(failure)) {
          assert.deepStrictEqual(failure.args, ["fetch", "--unshallow", "https://<redacted>@github.com/a/r.git"])
          assert.notInclude(failure.message, "ghp_secret")
        }
      })
    )

    it.effect(
      "fetchUnshallow refuses an option-like remote before spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const spawns = spawnWatch()
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.fetchUnshallow(cwd, { remote: "--upload-pack=evil" })
        })
        const failure = yield* program.pipe(runScripted(spawns.script), failureOf)
        assert.instanceOf(failure, GitCommandError)
        if (GitCommandError.is(failure)) {
          assert.strictEqual(failure.kind, GitCommandErrorKind.Enum.Refused)
        }
        assert.deepStrictEqual(spawns.seen(), [])
      })
    )
  })

  describe("mutating tier", () => {
    it.effect(
      "checkout --detach passes the flag through",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.checkout(cwd, "FETCH_HEAD", { detach: true })
        })
        yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, ["checkout", "--detach", "FETCH_HEAD"])
          return { exit: 0 }
        })
      })
    )

    it.effect(
      "fetch composes depth, remote, tag keyword and ref — both guarded",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.fetch(cwd, { ref: "v1.0.0", depth: 1, tag: true })
        })
        yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, ["fetch", "--depth", "1", "origin", "tag", "v1.0.0"])
          return { exit: 0 }
        })
      })
    )

    it.effect(
      "fetch with a bare branch ref emits the plain form — the post-commit-sync spelling",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.fetch(cwd, { ref: "main" })
        })
        yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, ["fetch", "origin", "main"])
          return { exit: 0 }
        })
      })
    )

    it.effect(
      "fetch passes a full +src:dst refspec through verbatim — the single-branch-clone spelling",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.fetch(cwd, { ref: "+refs/heads/b:refs/remotes/origin/b" })
        })
        yield* runScripted(program, (args) => {
          assert.deepStrictEqual(
            args,
            ["fetch", "origin", "+refs/heads/b:refs/remotes/origin/b"],
            "in actions/checkout's single-branch clone only a refspec creates the tracking ref; the guard admits a leading +"
          )
          return { exit: 0 }
        })
      })
    )

    it.effect(
      "fetch unshallow: true emits --unshallow before the remote",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.fetch(cwd, { ref: "main", unshallow: true })
        })
        yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, ["fetch", "--unshallow", "origin", "main"])
          return { exit: 0 }
        })
      })
    )

    it.effect(
      "fetch refuses unshallow combined with depth before any spawn — git rejects the pair",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const spawns = spawnWatch()
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.fetch(cwd, { ref: "main", depth: 1, unshallow: true })
        })
        const failure = yield* program.pipe(runScripted(spawns.script), failureOf)
        assert.instanceOf(failure, GitCommandError)
        if (GitCommandError.is(failure)) {
          assert.strictEqual(failure.kind, GitCommandErrorKind.Enum.Refused)
        }
        assert.deepStrictEqual(spawns.seen(), [])
      })
    )

    it.effect(
      "fetch of a ref the remote does not have fails typed as UnknownRefError",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.fetch(cwd, { ref: "v9.9.9", tag: true })
        })
        const failure = yield* program.pipe(
          runScripted(() => ({ stderr: "fatal: couldn't find remote ref refs/tags/v9.9.9\n", exit: 128 })),
          failureOf
        )
        assert.isTrue(UnknownRefError.is(failure))
      })
    )

    it.effect(
      "fetchAny stops at a successful tag-form fetch — one spawn, depth and remote composed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const invocations = spawnWatch()
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.fetchAny(cwd, { ref: "v1.0.0", depth: 1 })
        })
        yield* runScripted(program, invocations.script)
        assert.deepStrictEqual(invocations.seen(), [["fetch", "--depth", "1", "origin", "tag", "v1.0.0"]])
      })
    )

    it.effect(
      "fetchAny falls back to the plain form on UnknownRefError — options reach both invocations",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const invocations = recording((args) =>
          A.contains(args, "tag")
            ? { stderr: "fatal: couldn't find remote ref refs/tags/v1.0.0\n", exit: 128 }
            : { exit: 0 }
        )
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.fetchAny(cwd, { ref: "v1.0.0", remote: "upstream", depth: 1 })
        })
        yield* runScripted(program, invocations.script)
        assert.deepStrictEqual(invocations.seen(), [
          ["fetch", "--depth", "1", "upstream", "tag", "v1.0.0"],
          ["fetch", "--depth", "1", "upstream", "v1.0.0"]
        ])
      })
    )

    it.effect(
      "fetchAny falls back on an unclassified GitCommandError from the tag form too",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const invocations = recording((args) =>
          A.contains(args, "tag") ? { stderr: "error: some unclassified transport failure\n", exit: 128 } : { exit: 0 }
        )
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.fetchAny(cwd, { ref: "main" })
        })
        yield* runScripted(program, invocations.script)
        const seen = invocations.seen()
        assert.strictEqual(seen.length, 2)
        assert.deepStrictEqual(A.get(seen, 1), O.some(["fetch", "origin", "main"]))
      })
    )

    it.effect(
      "fetchAny surfaces the PLAIN fetch's error when both attempts fail",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.fetchAny(cwd, { ref: "v9.9.9" })
        })
        const error = yield* program.pipe(
          runScripted((args) =>
            A.contains(args, "tag")
              ? { stderr: "fatal: tag-attempt failed\n", exit: 128 }
              : { stderr: "fatal: plain-attempt failed\n", exit: 128 }
          ),
          failureOf
        )
        assert.instanceOf(error, GitCommandError)
        if (GitCommandError.is(error)) {
          assert.include(
            error.stderr,
            "plain-attempt failed",
            "the plain attempt's failure surfaces; the tag attempt's is discarded"
          )
          assert.isFalse(A.contains(error.args, "tag"))
        }
      })
    )

    it.effect(
      "fetchAny propagates NotARepositoryError from the tag attempt without a second spawn",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const spawns = recording(() => ({
          stderr: "fatal: not a git repository (or any of the parent directories): .git\n",
          exit: 128
        }))
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.fetchAny(cwd, { ref: "v1.0.0" })
        })
        const failure = yield* program.pipe(runScripted(spawns.script), failureOf)
        const seen = spawns.seen()
        assert.isTrue(A.isReadonlyArrayNonEmpty(seen))
        assert.deepStrictEqual(A.drop(seen, 1), [])
        assert.isTrue(NotARepositoryError.is(failure))
      })
    )

    it.effect(
      "fetchAny refuses an option-like REF without spawning either attempt",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const spawns = spawnWatch()
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.fetchAny(cwd, { ref: "--tags" })
        })
        yield* program.pipe(runScripted(spawns.script), failureOf)
        assert.deepStrictEqual(spawns.seen(), [])
      })
    )

    it.effect(
      "fetchAny short-circuits a refused ref to a single refused error, not a double rejection",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.fetchAny(cwd, { ref: "--tags" })
        })
        const error = yield* program.pipe(
          runScripted(() => ({ exit: 0 })),
          failureOf
        )
        assert.instanceOf(error, GitCommandError)
        if (GitCommandError.is(error)) {
          assert.strictEqual(
            error.kind,
            GitCommandErrorKind.Enum.Refused,
            "a refused ref skips the tag-then-plain fallback, whose plain form would reject it a second time"
          )
          assert.deepStrictEqual(error.args, ["--tags"])
        }
      })
    )

    it.effect(
      "submoduleUpdate composes init, depth and paths behind --",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.submoduleUpdate(cwd, { init: true, depth: 1, paths: [".repos/effect"] })
        })
        yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, ["submodule", "update", "--init", "--depth", "1", "--", ".repos/effect"])
          return { exit: 0 }
        })
      })
    )

    it.effect(
      "submoduleUpdate checkout: true emits --checkout — the update=none silent-no-op override",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.submoduleUpdate(cwd, { init: true, checkout: true, paths: ["V/vend"] })
        })
        yield* runScripted(program, (args) => {
          assert.deepStrictEqual(
            args,
            ["submodule", "update", "--init", "--checkout", "--", "V/vend"],
            "under update = none an --init update without --checkout skips the submodule yet reports success (git 2.54)"
          )
          return { exit: 0 }
        })
      })
    )

    it.effect(
      "submoduleUpdate emits the widened flag family in a pinned order, --no-fetch only on fetch: false",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.submoduleUpdate(cwd, {
            init: true,
            checkout: true,
            remote: true,
            fetch: false,
            recursive: true,
            force: true,
            depth: 1,
            paths: [".repos/effect"]
          })
        })
        yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, [
            "submodule",
            "update",
            "--init",
            "--checkout",
            "--remote",
            "--no-fetch",
            "--recursive",
            "--force",
            "--depth",
            "1",
            "--",
            ".repos/effect"
          ])
          return { exit: 0 }
        })
      })
    )

    it.effect(
      "submoduleAdd places url and path behind --",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.submoduleAdd(cwd, { url: "https://example.com/r.git", path: ".repos/r", depth: 1 })
        })
        yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, [
            "submodule",
            "add",
            "--depth",
            "1",
            "--",
            "https://example.com/r.git",
            ".repos/r"
          ])
          return { exit: 0 }
        })
      })
    )

    it.effect(
      "submoduleUpdate and submoduleAdd refuse a non-natural depth before any spawn",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const spawns = spawnWatch()
        const updateProgram = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.submoduleUpdate(cwd, { depth: Number.NaN })
        })
        const updateFailure = yield* updateProgram.pipe(runScripted(spawns.script), failureOf)
        assert.instanceOf(updateFailure, GitCommandError)
        if (GitCommandError.is(updateFailure)) {
          assert.strictEqual(updateFailure.kind, GitCommandErrorKind.Enum.Refused)
        }
        const addProgram = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.submoduleAdd(cwd, { url: "https://example.com/r.git", path: ".repos/r", depth: 1.5 })
        })
        const addFailure = yield* addProgram.pipe(runScripted(spawns.script), failureOf)
        assert.instanceOf(addFailure, GitCommandError)
        if (GitCommandError.is(addFailure)) {
          assert.strictEqual(addFailure.kind, GitCommandErrorKind.Enum.Refused)
        }
        assert.deepStrictEqual(spawns.seen(), [])
      })
    )

    it.effect(
      "sparseCheckoutSet is explicit about the cone flag and guards patterns",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.sparseCheckoutSet(cwd, ["packages/effect", "migration"], { cone: false })
        })
        yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, ["sparse-checkout", "set", "--no-cone", "packages/effect", "migration"])
          return { exit: 0 }
        })
      })
    )

    it.effect(
      "sparseCheckoutSet refuses an option-like pattern without spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const spawns = spawnWatch()
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.sparseCheckoutSet(cwd, ["--cone-mode=evil"], { cone: false })
        })
        yield* program.pipe(runScripted(spawns.script), failureOf)
        assert.deepStrictEqual(spawns.seen(), [])
      })
    )

    it.effect(
      "configSet writes into an explicit file and guards key, value and file",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.configSet(cwd, "submodule.a.shallow", "true", { file: ".gitmodules" })
        })
        yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, ["config", "-f", ".gitmodules", "submodule.a.shallow", "true"])
          return { exit: 0 }
        })
      })
    )

    it.effect(
      "configSet refuses an option-like VALUE without spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const spawns = spawnWatch()
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.configSet(cwd, "alias.x", "--exec=evil", {})
        })
        yield* program.pipe(runScripted(spawns.script), failureOf)
        assert.deepStrictEqual(spawns.seen(), [])
      })
    )

    it.effect(
      "configUnset refuses an option-like VALUE without spawning and redacts it",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const spawns = spawnWatch()
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.configUnset(cwd, "remote.origin.fetch", { value: "--exec=evil" })
        })
        const failure = yield* program.pipe(runScripted(spawns.script), failureOf)
        assert.instanceOf(failure, GitCommandError)
        if (GitCommandError.is(failure)) {
          assert.deepStrictEqual(failure.args, ["<redacted>"])
        }
        assert.deepStrictEqual(spawns.seen(), [])
      })
    )

    it.effect(
      "configSet refuses an option-like KEY without spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const spawns = spawnWatch()
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.configSet(cwd, "--global", "true", {})
        })
        yield* program.pipe(runScripted(spawns.script), failureOf)
        assert.deepStrictEqual(spawns.seen(), [])
      })
    )

    it.effect(
      "configSet refuses an option-like FILE without spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const spawns = spawnWatch()
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.configSet(cwd, "alias.x", "true", { file: "--blob=evil" })
        })
        yield* program.pipe(runScripted(spawns.script), failureOf)
        assert.deepStrictEqual(spawns.seen(), [])
      })
    )

    it.effect(
      "fetch refuses an option-like REMOTE without spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const spawns = spawnWatch()
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.fetch(cwd, { ref: "main", remote: "--upload-pack=evil" })
        })
        yield* program.pipe(runScripted(spawns.script), failureOf)
        assert.deepStrictEqual(spawns.seen(), [])
      })
    )

    it.effect(
      "fetch refuses an option-like REF without spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const spawns = spawnWatch()
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.fetch(cwd, { ref: "--tags" })
        })
        yield* program.pipe(runScripted(spawns.script), failureOf)
        assert.deepStrictEqual(spawns.seen(), [])
      })
    )

    it.effect(
      "fetch refuses a NaN depth before any spawn",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const spawns = spawnWatch()
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.fetch(cwd, { ref: "main", depth: Number.NaN })
        })
        const failure = yield* program.pipe(runScripted(spawns.script), failureOf)
        assert.deepStrictEqual(spawns.seen(), [])
        assert.instanceOf(failure, GitCommandError)
        if (GitCommandError.is(failure)) {
          assert.strictEqual(failure.kind, GitCommandErrorKind.Enum.Refused)
          const detail = O.fromUndefinedOr(failure.detail)
          assert.isTrue(detail.pipe(O.exists(Str.includes("non-negative integer"))))
        }
      })
    )

    it.effect(
      "fetch refuses a fractional depth before any spawn",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const spawns = spawnWatch()
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.fetch(cwd, { ref: "main", depth: 1.5 })
        })
        const failure = yield* program.pipe(runScripted(spawns.script), failureOf)
        assert.deepStrictEqual(spawns.seen(), [])
        assert.instanceOf(failure, GitCommandError)
        if (GitCommandError.is(failure)) {
          assert.strictEqual(failure.kind, GitCommandErrorKind.Enum.Refused)
        }
      })
    )

    it.effect(
      "add stages paths behind -- so option-like paths are inert",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.add(cwd, [".gitmodules", "-weird-but-legal-behind-dashdash"], {})
        })
        yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, ["add", "--", ".gitmodules", "-weird-but-legal-behind-dashdash"])
          return { exit: 0 }
        })
      })
    )
  })

  describe("submodule tier", () => {
    it.effect(
      "submoduleStatus decodes every state prefix, the describe suffix and a path with spaces",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const sha = Str.repeat(40)("a")
        const output = A.join(
          [
            ` ${sha} .repos/effect (effect@4.0.0-beta.101)`,
            `-${sha} vendor/uninitialized`,
            `+${sha} vendor/out of sync (v1.0-2-gabcdef)`,
            `U${sha} vendor/conflicted`,
            ""
          ],
          "\n"
        )
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.submoduleStatus(cwd, {})
        })
        const entries = yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, ["submodule", "status"])
          return { stdout: output, exit: 0 }
        })
        assert.deepStrictEqual(entries, [
          SubmoduleStatusEntry.make({
            state: "Current",
            sha,
            path: ".repos/effect",
            describe: "effect@4.0.0-beta.101"
          }),
          SubmoduleStatusEntry.make({ state: "Uninitialized", sha, path: "vendor/uninitialized" }),
          SubmoduleStatusEntry.make({
            state: "OutOfSync",
            sha,
            path: "vendor/out of sync",
            describe: "v1.0-2-gabcdef"
          }),
          SubmoduleStatusEntry.make({ state: "Conflict", sha, path: "vendor/conflicted" })
        ])
      })
    )

    it.effect(
      "submoduleInit passes its pathspec behind --",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.submoduleInit(cwd, { paths: [".repos/effect"] })
        })
        yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, ["submodule", "init", "--", ".repos/effect"])
          return { exit: 0 }
        })
      })
    )

    it.effect(
      "submoduleDeinit with neither paths nor all is refused typed, before any spawn",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const spawns = spawnWatch()
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.submoduleDeinit(cwd, {})
        })
        const failure = yield* program.pipe(runScripted(spawns.script), failureOf)
        assert.instanceOf(failure, GitCommandError)
        if (GitCommandError.is(failure)) {
          assert.strictEqual(failure.kind, GitCommandErrorKind.Enum.Refused)
          const detail = O.fromUndefinedOr(failure.detail)
          assert.isTrue(detail.pipe(O.exists(Str.includes("paths or all"))))
        }
        assert.deepStrictEqual(spawns.seen(), [])
      })
    )

    it.effect(
      "submoduleDeinit --all --force builds the flag form",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.submoduleDeinit(cwd, { all: true, force: true })
        })
        yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, ["submodule", "deinit", "--force", "--all"])
          return { exit: 0 }
        })
      })
    )

    it.effect(
      "submoduleSync classifies not-a-repository typed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.submoduleSync(cwd, {})
        })
        const failure = yield* program.pipe(
          runScripted(() => ({ stderr: "fatal: not a git repository\n", exit: 128 })),
          failureOf
        )
        assert.instanceOf(failure, NotARepositoryError)
      })
    )

    it.effect(
      "a failing submoduleSetUrl persists ONLY the redacted url in args and message",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const secret = "https://x-access-token:ghp_secret@github.com/a/r.git"
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.submoduleSetUrl(cwd, ".repos/r", secret)
        })
        const failure = yield* program.pipe(
          runScripted((args) => {
            assert.include(args, secret, "the SPAWNED argv carries the real url: git needs it")
            return { stderr: "fatal: no submodule mapping found\n", exit: 1 }
          }),
          failureOf
        )
        assert.instanceOf(failure, GitCommandError)
        if (GitCommandError.is(failure)) {
          const rendered = A.join(failure.args, " ")
          assert.notInclude(rendered, "ghp_secret")
          assert.include(rendered, "https://<redacted>@github.com/a/r.git")
          assert.notInclude(failure.message, "ghp_secret")
          assert.include(failure.message, "<redacted>")
        }
      })
    )

    it.effect(
      "a failing configSet persists <redacted> for the value in args and message",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.configSet(cwd, "http.extraheader", "AUTHORIZATION: bearer tok123", {})
        })
        const failure = yield* program.pipe(
          runScripted(() => ({ stderr: "error: cannot write\n", exit: 255 })),
          failureOf
        )
        assert.instanceOf(failure, GitCommandError)
        if (GitCommandError.is(failure)) {
          assert.notInclude(A.join(failure.args, " "), "tok123")
          assert.deepStrictEqual(failure.args, ["config", "http.extraheader", "<redacted>"])
          assert.notInclude(failure.message, "tok123")
        }
      })
    )

    it.effect(
      "a REFUSED option-like configSet value is reported redacted too",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const spawns = spawnWatch()
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.configSet(cwd, "alias.x", "--secret-looking-value", {})
        })
        const failure = yield* program.pipe(runScripted(spawns.script), failureOf)
        assert.instanceOf(failure, GitCommandError)
        if (GitCommandError.is(failure)) {
          assert.strictEqual(failure.kind, GitCommandErrorKind.Enum.Refused)
          assert.deepStrictEqual(failure.args, ["<redacted>"])
          const detail = O.fromUndefinedOr(failure.detail)
          assert.isFalse(detail.pipe(O.exists(Str.includes("--secret-looking-value"))))
        }
        assert.deepStrictEqual(spawns.seen(), [])
      })
    )

    it.effect(
      "submoduleSetBranch refuses an option-like branch before spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const spawns = spawnWatch()
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.submoduleSetBranch(cwd, ".repos/r", { branch: "-b" })
        })
        const failure = yield* program.pipe(runScripted(spawns.script), failureOf)
        assert.instanceOf(failure, GitCommandError)
        if (GitCommandError.is(failure)) {
          assert.strictEqual(failure.kind, GitCommandErrorKind.Enum.Refused)
        }
        assert.deepStrictEqual(spawns.seen(), [])
      })
    )

    it.effect(
      "submoduleSetBranch with no branch clears to --default",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.submoduleSetBranch(cwd, ".repos/r", {})
        })
        yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, ["submodule", "set-branch", "--default", "--", ".repos/r"])
          return { exit: 0 }
        })
      })
    )

    it.effect(
      "submoduleAbsorbgitdirs runs bare or scoped",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.submoduleAbsorbgitdirs(cwd, { paths: [".repos/r"] })
        })
        yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, ["submodule", "absorbgitdirs", "--", ".repos/r"])
          return { exit: 0 }
        })
      })
    )

    it.effect(
      "submoduleForeach returns the collected stdout",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.submoduleForeach(cwd, "git rev-parse HEAD", { recursive: true })
        })
        const output = yield* runScripted(program, (args) => {
          assert.deepStrictEqual(args, ["submodule", "foreach", "--recursive", "git rev-parse HEAD"])
          return { stdout: "Entering '.repos/effect'\nabc123\n", exit: 0 }
        })
        assert.strictEqual(output, "Entering '.repos/effect'\nabc123\n")
      })
    )

    it.effect(
      "submoduleForeach refuses an option-like command before spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const spawns = spawnWatch()
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.submoduleForeach(cwd, "--recursive", {})
        })
        const failure = yield* program.pipe(runScripted(spawns.script), failureOf)
        assert.instanceOf(failure, GitCommandError)
        if (GitCommandError.is(failure)) {
          assert.strictEqual(failure.kind, GitCommandErrorKind.Enum.Refused)
        }
        assert.deepStrictEqual(spawns.seen(), [])
      })
    )

    it.effect(
      "an unrecognized submodule failure falls through to GitCommandError with exit and stderr",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.submoduleDeinit(cwd, { paths: [".repos/r"] })
        })
        const failure = yield* program.pipe(
          runScripted(() => ({ stderr: "error: the following file has local modifications\n", exit: 1 })),
          failureOf
        )
        assert.instanceOf(failure, GitCommandError)
        if (GitCommandError.is(failure)) {
          assert.strictEqual(failure.kind, GitCommandErrorKind.Enum.Failed)
          assert.strictEqual(failure.exitCode, 1)
          assert.include(failure.stderr, "local modifications")
        }
      })
    )
  })
})

describe("Git — remaining tiers (round 2)", () => {
  /** Runs a call a pre-spawn guard must refuse, proving no git run got through, and gives back its failure. */
  const refusedBeforeSpawn = Effect.fnUntraced(function* (
    program: Effect.Effect<void, GitFailure, Git>
  ): Effect.fn.Return<GitFailure, void> {
    const spawns = recording(() => ({ exit: 0 }))
    const failure = yield* program.pipe(runScripted(spawns.script), failureOf)
    deepStrictEqual(spawns.seen(), [], "spawned — the pre-spawn guard did not fire")
    return failure
  })

  const STASH_FIELD_SEPARATOR = "\u001f"

  describe("lsRemote", () => {
    it.effect(
      "parses sha<TAB>refname lines, peeled ^{} entries included",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.lsRemote(cwd, "origin", { tags: true })
        })
        const sha = "9d41fb9d5825a52a6ab6d3232a8c7a111920bf94"
        const peeled = "ac28891d7c72307eb31c5bbe6c5e35ae4a7788c9"
        const output = A.join(
          [`${sha}\trefs/tags/effect@4.0.0-beta.101`, `${peeled}\trefs/tags/v1`, `${sha}\trefs/tags/v1^{}`, ""],
          "\n"
        )
        const result = yield* runScripted(program, () => ({ stdout: output, exit: 0 }))
        deepStrictEqual(result, [
          LsRemoteEntry.make({ sha, ref: "refs/tags/effect@4.0.0-beta.101" }),
          LsRemoteEntry.make({ sha: peeled, ref: "refs/tags/v1" }),
          LsRemoteEntry.make({ sha, ref: "refs/tags/v1^{}" })
        ])
      })
    )

    it("nearMatches surfaces a monorepo-prefixed tag for a bare wanted ref, and nothing else", () => {
      const entries = [
        LsRemoteEntry.make({ sha: Str.repeat(40)("a"), ref: "refs/tags/effect@4.0.0-beta.101" }),
        LsRemoteEntry.make({ sha: Str.repeat(40)("b"), ref: "refs/tags/4.0.0-beta.101-rc" }),
        LsRemoteEntry.make({ sha: Str.repeat(40)("c"), ref: "refs/heads/main" })
      ]
      const matches = LsRemoteEntry.nearMatches(entries, "4.0.0-beta.101")
      deepStrictEqual(
        A.map(matches, (entry) => entry.ref),
        ["refs/tags/effect@4.0.0-beta.101"],
        "the caller wanted 4.0.0-beta.101, the remote advertises effect@4.0.0-beta.101: a near miss behind a separator"
      )
      const exactEntries = [LsRemoteEntry.make({ sha: Str.repeat(40)("d"), ref: "refs/tags/v1" })]
      const exact = LsRemoteEntry.nearMatches(exactEntries, "v1")
      deepStrictEqual(exact, [], "an exact match is a MATCH, not a near miss")
    })

    it("shortName strips ref prefixes and the ^{} peel suffix", () => {
      strictEqual(LsRemoteEntry.shortName("refs/tags/v1^{}"), "v1")
      strictEqual(LsRemoteEntry.shortName("refs/heads/feat/x"), "feat/x")
      strictEqual(LsRemoteEntry.shortName("HEAD"), "HEAD")
    })

    it.effect(
      "an unreachable remote stays a plain GitCommandError — no dedicated type",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.lsRemote(cwd, "https://127.0.0.1:1/nope.git", {})
        })
        const failure = yield* program.pipe(
          runScripted(() => ({
            stderr: "fatal: unable to access 'https://127.0.0.1:1/nope.git/': Failed to connect\n",
            exit: 128
          })),
          failureOf
        )
        assertInstanceOf(failure, GitCommandError)
      })
    )

    it.effect(
      "a failing lsRemote persists only the REDACTED remote in the error argv",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.lsRemote(cwd, "https://user:tok@example.com/r.git", {})
        })
        const failure = yield* program.pipe(
          runScripted(() => ({ stderr: "fatal: boom\n", exit: 128 })),
          failureOf
        )
        assertInstanceOf(failure, GitCommandError)
        deepStrictEqual(failure.args, ["ls-remote", "https://<redacted>@example.com/r.git"])
        assertFalse(Str.includes("user:tok")(failure.message))
      })
    )

    it.effect(
      "guards the remote and every pattern before spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.lsRemote(cwd, "origin", { patterns: ["--upload-pack=evil"] })
        })
        const failure = yield* refusedBeforeSpawn(program)
        assertInstanceOf(failure, GitCommandError)
        assertTrue(GitCommandErrorKind.is.Refused(failure.kind))
      })
    )
  })

  describe("remote management", () => {
    it.effect(
      "remoteAdd persists a redacted url on failure",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.remoteAdd(cwd, "up", "https://user:tok@example.com/r.git")
        })
        const failure = yield* program.pipe(
          runScripted(() => ({ stderr: "error: remote up already exists\n", exit: 3 })),
          failureOf
        )
        assertInstanceOf(failure, GitCommandError)
        deepStrictEqual(failure.args, ["remote", "add", "up", "https://<redacted>@example.com/r.git"])
      })
    )

    it.effect(
      "remoteRemove of a missing remote fails loudly — not an absence degrade",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.remoteRemove(cwd, "nope")
        })
        const failure = yield* program.pipe(
          runScripted(() => ({ stderr: "error: No such remote: 'nope'\n", exit: 2 })),
          failureOf
        )
        assertInstanceOf(failure, GitCommandError)
      })
    )

    it.effect(
      "remoteSetUrl guards the name before spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.remoteSetUrl(cwd, "--push", "https://example.com/r.git")
        })
        const failure = yield* refusedBeforeSpawn(program)
        assertInstanceOf(failure, GitCommandError)
        assertTrue(GitCommandErrorKind.is.Refused(failure.kind))
      })
    )
  })

  describe("stash", () => {
    it.effect(
      "stashList parses NUL-terminated unit-separated records",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.stashList(cwd)
        })
        const output =
          `stash@{0}${STASH_FIELD_SEPARATOR}9082ed4f3a84eac9fe9f84f1792959f4e6704642${STASH_FIELD_SEPARATOR}WIP on main: 9d41fb9 one\0` +
          `stash@{1}${STASH_FIELD_SEPARATOR}a5ba0f23294307d84952fdec58bd058d3c8d068c${STASH_FIELD_SEPARATOR}On main: first msg\0`
        const result = yield* runScripted(program, () => ({ stdout: output, exit: 0 }))
        deepStrictEqual(result, [
          StashEntry.make({
            ref: "stash@{0}",
            sha: "9082ed4f3a84eac9fe9f84f1792959f4e6704642",
            message: "WIP on main: 9d41fb9 one"
          }),
          StashEntry.make({
            ref: "stash@{1}",
            sha: "a5ba0f23294307d84952fdec58bd058d3c8d068c",
            message: "On main: first msg"
          })
        ])
      })
    )

    it.effect(
      "stashPop maps the dirty-worktree refusal to DirtyWorktreeError",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.stashPop(cwd, {})
        })
        const failure = yield* program.pipe(
          runScripted(() => ({
            stderr:
              "error: Your local changes to the following files would be overwritten by merge:\n\tg.txt\nPlease commit your changes or stash them before you merge.\nAborting\n",
            exit: 1
          })),
          failureOf
        )
        assertInstanceOf(failure, DirtyWorktreeError)
      })
    )

    it.effect(
      "stashApply maps a STDOUT conflict report to MergeConflictError",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.stashApply(cwd, { index: 0 })
        })
        const failure = yield* program.pipe(
          runScripted(() => ({
            stdout: "Auto-merging f.txt\nCONFLICT (content): Merge conflict in f.txt\n",
            stderr: "",
            exit: 1
          })),
          failureOf
        )
        assertInstanceOf(
          failure,
          MergeConflictError,
          "git's merge machinery reports conflicts on stdout, so the classification reads stdout, not just stderr"
        )
      })
    )

    it.effect(
      "a NaN stash index is refused before any spawn",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.stashPop(cwd, { index: Number.NaN })
        })
        const failure = yield* refusedBeforeSpawn(program)
        assertInstanceOf(failure, GitCommandError)
        assertTrue(GitCommandErrorKind.is.Refused(failure.kind))
        assertInclude(failure.detail, "non-negative integer")
      })
    )

    it.effect(
      "a fractional stash index is refused before any spawn",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.stashDrop(cwd, { index: 1.5 })
        })
        const failure = yield* refusedBeforeSpawn(program)
        assertInstanceOf(failure, GitCommandError)
      })
    )

    it.effect(
      "popping an empty stash stays a loud GitCommandError",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.stashPop(cwd, {})
        })
        const failure = yield* program.pipe(
          runScripted(() => ({ stderr: "No stash entries found.\n", exit: 1 })),
          failureOf
        )
        assertInstanceOf(failure, GitCommandError)
      })
    )
  })

  describe("refs tier", () => {
    it.effect(
      "branchList decodes the HEAD marker and NUL-separated fields",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.branchList(cwd, {})
        })
        const sha = "9d41fb9d5825a52a6ab6d3232a8c7a111920bf94"
        const output = `*\0main\0${sha}\n \0other\0${sha}\n`
        const result = yield* runScripted(program, () => ({ stdout: output, exit: 0 }))
        deepStrictEqual(result, [
          BranchEntry.make({ name: "main", sha, current: true }),
          BranchEntry.make({ name: "other", sha, current: false })
        ])
      })
    )

    it.effect(
      "forEachRef decodes the fixed refname/sha/objecttype triple",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.forEachRef(cwd, { patterns: ["refs/tags"] })
        })
        const output = A.join(
          [`refs/tags/v1\0${Str.repeat(40)("a")}\0tag`, `refs/tags/v2\0${Str.repeat(40)("b")}\0commit`],
          "\n"
        )
        const result = yield* runScripted(program, () => ({ stdout: `${output}\n`, exit: 0 }))
        deepStrictEqual(result, [
          RefEntry.make({ ref: "refs/tags/v1", sha: Str.repeat(40)("a"), objectType: "tag" }),
          RefEntry.make({ ref: "refs/tags/v2", sha: Str.repeat(40)("b"), objectType: "commit" })
        ])
      })
    )

    it.effect(
      "revList returns the sha lines; a NaN limit is refused pre-spawn",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure | void> {
        const listing = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.revList(cwd, "HEAD", { limit: 2, firstParent: true })
        })
        const result = yield* runScripted(listing, () => ({
          stdout: `${Str.repeat(40)("a")}\n${Str.repeat(40)("b")}\n`,
          exit: 0
        }))
        deepStrictEqual(result, [Str.repeat(40)("a"), Str.repeat(40)("b")])
        const guarded = Effect.gen(function* () {
          const git = yield* Git
          yield* git.revList(cwd, "HEAD", { limit: Number.NaN })
        })
        const failure = yield* refusedBeforeSpawn(guarded)
        assertInstanceOf(failure, GitCommandError)
        assertTrue(GitCommandErrorKind.is.Refused(failure.kind))
      })
    )

    it.effect(
      "tagCreate guards the name and the start ref before spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.tagCreate(cwd, "v1", { ref: "--annotate" })
        })
        const failure = yield* refusedBeforeSpawn(program)
        assertInstanceOf(failure, GitCommandError)
        assertTrue(GitCommandErrorKind.is.Refused(failure.kind))
      })
    )

    it.effect(
      "tagList splits names on newlines",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.tagList(cwd, { pattern: "v*" })
        })
        const result = yield* runScripted(program, () => ({ stdout: "v1\nv2\n", exit: 0 }))
        deepStrictEqual(result, ["v1", "v2"])
      })
    )
  })

  describe("history tier", () => {
    it.effect(
      "push maps the fetch-first rejection to NonFastForwardError, refspec attached",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.push(cwd, { refspec: "main" })
        })
        const failure = yield* program.pipe(
          runScripted(() => ({
            stderr:
              "To /up\n ! [rejected]        main -> main (fetch first)\nerror: failed to push some refs to '/up'\n",
            exit: 1
          })),
          failureOf
        )
        assertInstanceOf(failure, NonFastForwardError)
        strictEqual(failure.refspec, "main")
      })
    )

    it.effect(
      "push maps a --force-with-lease stale-info rejection to NonFastForwardError too",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.push(cwd, { refspec: "main:lease-target", forceWithLease: true })
        })
        const failure = yield* program.pipe(
          runScripted(() => ({
            stderr: "To /up\n ! [rejected]        main -> lease-target (stale info)\nerror: failed to push some refs\n",
            exit: 1
          })),
          failureOf
        )
        assertInstanceOf(failure, NonFastForwardError)
      })
    )

    it.effect(
      "a push failure WITHOUT the rejection line stays GitCommandError",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.push(cwd, { refspec: "main" })
        })
        const failure = yield* program.pipe(
          runScripted(() => ({ stderr: "fatal: unable to access remote: connection refused\n", exit: 128 })),
          failureOf
        )
        assertInstanceOf(failure, GitCommandError)
      })
    )

    it.effect(
      "a failing push persists only the REDACTED remote URL",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.push(cwd, { remote: "https://x:tok@github.com/a/r.git", refspec: "main" })
        })
        const failure = yield* program.pipe(
          runScripted(() => ({ stderr: "fatal: boom\n", exit: 128 })),
          failureOf
        )
        assertInstanceOf(failure, GitCommandError)
        deepStrictEqual(failure.args, ["push", "https://<redacted>@github.com/a/r.git", "main"])
        assertFalse(Str.includes("x:tok")(failure.message))
      })
    )

    it.effect(
      "pull maps a merge-machinery STDOUT conflict to MergeConflictError",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.pull(cwd, { ref: "main" })
        })
        const failure = yield* program.pipe(
          runScripted(() => ({
            stdout:
              "Auto-merging f.txt\nCONFLICT (content): Merge conflict in f.txt\nAutomatic merge failed; fix conflicts and then commit the result.\n",
            stderr: "From /up\n * branch            main       -> FETCH_HEAD\n",
            exit: 1
          })),
          failureOf
        )
        assertInstanceOf(failure, MergeConflictError)
      })
    )

    it.effect(
      "a rebase-mode pull's could-not-apply lands on stderr and still classifies as conflict",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.pull(cwd, { ref: "main", rebase: true })
        })
        const failure = yield* program.pipe(
          runScripted(() => ({
            stderr: "Rebasing (1/1)error: could not apply 06b4752... r2\nCould not apply 06b4752...\n",
            exit: 1
          })),
          failureOf
        )
        assertInstanceOf(failure, MergeConflictError)
      })
    )

    it.effect(
      "pull maps the pre-merge dirty refusal to DirtyWorktreeError",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.pull(cwd, { ref: "main" })
        })
        const failure = yield* program.pipe(
          runScripted(() => ({
            stdout: "Updating 9d41fb9..733772c\n",
            stderr:
              "error: Your local changes to the following files would be overwritten by merge:\n\tf.txt\nPlease commit your changes or stash them before you merge.\nAborting\n",
            exit: 1
          })),
          failureOf
        )
        assertInstanceOf(failure, DirtyWorktreeError)
      })
    )

    it.effect(
      "the merge rows are GATED: checkout with conflict-shaped stderr stays GitCommandError",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.checkout(cwd, "main", {})
        })
        const failure = yield* program.pipe(
          runScripted(() => ({
            stderr: "error: Your local changes to the following files would be overwritten by checkout:\n",
            exit: 1
          })),
          failureOf
        )
        assertInstanceOf(
          failure,
          GitCommandError,
          "zero churn: only push, pull, stashPop and stashApply carry the merge classifications"
        )
      })
    )

    it.effect(
      "commit failure (nothing to commit) stays a loud GitCommandError",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.commit(cwd, "msg", {})
        })
        const failure = yield* program.pipe(
          runScripted(() => ({ stdout: "nothing to commit, working tree clean\n", exit: 1 })),
          failureOf
        )
        assertInstanceOf(failure, GitCommandError)
      })
    )
  })

  describe("config tier", () => {
    it.effect(
      "configList parses NUL records with first-newline key/value split — multi-line values survive",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.configList(cwd, { file: ".cfg" })
        })
        const output = "a.b\none\0a.b\ntwo\0x.y\nline1\nline2\0shorthand.flag\0"
        const result = yield* runScripted(program, () => ({ stdout: output, exit: 0 }))
        deepStrictEqual(
          result,
          [
            ConfigListEntry.make({ key: "a.b", value: "one" }),
            ConfigListEntry.make({ key: "a.b", value: "two" }),
            ConfigListEntry.make({ key: "x.y", value: "line1\nline2" }),
            ConfigListEntry.make({ key: "shorthand.flag", value: "" })
          ],
          'a valueless key is git\'s boolean-true shorthand, listed with value ""'
        )
      })
    )

    it.effect(
      "configGetAll returns every value in order, and degrades an unset key to []",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const listing = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.configGetAll(cwd, "a.b", {})
        })
        const values = yield* runScripted(listing, () => ({ stdout: "one\0two\0", exit: 0 }))
        deepStrictEqual(values, ["one", "two"])
        const unset = yield* runScripted(listing, () => ({ exit: 1 }))
        deepStrictEqual(unset, [])
      })
    )

    it.effect(
      "configGetAll preserves a single explicitly empty value",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const listing = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.configGetAll(cwd, "a.b", {})
        })
        const values = yield* runScripted(listing, () => ({ stdout: "\0", exit: 0 }))
        deepStrictEqual(values, [""])
      })
    )

    it.effect(
      "configGetAll preserves empty values and their positions among nonempty values",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const listing = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.configGetAll(cwd, "a.b", {})
        })
        const values = yield* runScripted(listing, () => ({ stdout: "\0one\0\0", exit: 0 }))
        deepStrictEqual(values, ["", "one", ""])
      })
    )

    it.effect(
      "configUnset of a never-set key fails loudly (git exits 5, silently)",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.configUnset(cwd, "missing.key", {})
        })
        const failure = yield* program.pipe(
          runScripted(() => ({ exit: 5 })),
          failureOf
        )
        assertInstanceOf(failure, GitCommandError)
        strictEqual(failure.exitCode, 5)
      })
    )

    it.effect(
      "configRemoveSection targets the live config, or an explicit file via -f",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const live = Effect.gen(function* () {
          const git = yield* Git
          yield* git.configRemoveSection(cwd, "submodule.vendored", {})
        })
        yield* runScripted(live, (args) => {
          deepStrictEqual(args, ["config", "--remove-section", "submodule.vendored"])
          return { exit: 0 }
        })
        const filed = Effect.gen(function* () {
          const git = yield* Git
          yield* git.configRemoveSection(cwd, "submodule.vendored", { file: ".gitmodules" })
        })
        yield* runScripted(filed, (args) => {
          deepStrictEqual(args, ["config", "-f", ".gitmodules", "--remove-section", "submodule.vendored"])
          return { exit: 0 }
        })
      })
    )

    it.effect(
      "configRemoveSection of a missing section fails loudly (git exits 128)",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.configRemoveSection(cwd, "submodule.phantom", {})
        })
        const failure = yield* program.pipe(
          runScripted(() => ({ stderr: "fatal: no such section: submodule.phantom\n", exit: 128 })),
          failureOf
        )
        assertInstanceOf(failure, GitCommandError)
        strictEqual(failure.exitCode, 128)
      })
    )

    it.effect(
      "configRenameSection emits --rename-section old-then-new, optionally into a file",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.configRenameSection(cwd, "submodule.old", "submodule.new", { file: ".gitmodules" })
        })
        yield* runScripted(program, (args) => {
          deepStrictEqual(args, ["config", "-f", ".gitmodules", "--rename-section", "submodule.old", "submodule.new"])
          return { exit: 0 }
        })
      })
    )

    it.effect(
      "configRemoveSection and configRenameSection refuse option-like positionals before any spawn",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const removeProgram = Effect.gen(function* () {
          const git = yield* Git
          yield* git.configRemoveSection(cwd, "--global", {})
        })
        const removeFailure = yield* refusedBeforeSpawn(removeProgram)
        assertInstanceOf(removeFailure, GitCommandError)
        assertTrue(GitCommandErrorKind.is.Refused(removeFailure.kind))
        const renameProgram = Effect.gen(function* () {
          const git = yield* Git
          yield* git.configRenameSection(cwd, "submodule.old", "--global", {})
        })
        const renameFailure = yield* refusedBeforeSpawn(renameProgram)
        assertInstanceOf(renameFailure, GitCommandError)
        assertTrue(GitCommandErrorKind.is.Refused(renameFailure.kind))
        const fileProgram = Effect.gen(function* () {
          const git = yield* Git
          yield* git.configRemoveSection(cwd, "submodule.old", { file: "--system" })
        })
        const fileFailure = yield* refusedBeforeSpawn(fileProgram)
        assertInstanceOf(fileFailure, GitCommandError)
        assertTrue(GitCommandErrorKind.is.Refused(fileFailure.kind))
      })
    )
  })

  describe("misc tier", () => {
    it.effect(
      "checkIgnore returns the ignored subset and degrades none-ignored to []",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.checkIgnore(cwd, ["ig.txt", "vis.txt"], {})
        })
        const some = yield* runScripted(program, () => ({ stdout: "ig.txt\0", exit: 0 }))
        deepStrictEqual(some, ["ig.txt"])
        const none = yield* runScripted(program, () => ({ exit: 1 }))
        deepStrictEqual(none, [])
      })
    )

    it.effect(
      "worktreeList parses porcelain -z blocks: attached, detached, bare and locked",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.worktreeList(cwd)
        })
        const sha = "9d41fb9d5825a52a6ab6d3232a8c7a111920bf94"
        const output =
          `worktree /repo\0HEAD ${sha}\0branch refs/heads/main\0\0` +
          `worktree /wt2\0HEAD ${sha}\0detached\0\0` +
          `worktree /bare\0bare\0\0` +
          `worktree /locked\0HEAD ${sha}\0detached\0locked reason text\0\0`
        const result = yield* runScripted(program, () => ({ stdout: output, exit: 0 }))
        deepStrictEqual(result, [
          WorktreeEntry.make({
            path: "/repo",
            head: sha,
            branch: "refs/heads/main",
            detached: false,
            bare: false,
            prunable: false
          }),
          WorktreeEntry.make({ path: "/wt2", head: sha, detached: true, bare: false, prunable: false }),
          WorktreeEntry.make({ path: "/bare", detached: false, bare: true, prunable: false }),
          WorktreeEntry.make({
            path: "/locked",
            head: sha,
            detached: true,
            bare: false,
            locked: "reason text",
            prunable: false
          })
        ])
      })
    )

    it.effect(
      "worktreeAdd guards path and ref before spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.worktreeAdd(cwd, "--force-move", {})
        })
        const failure = yield* refusedBeforeSpawn(program)
        assertInstanceOf(failure, GitCommandError)
        assertTrue(GitCommandErrorKind.is.Refused(failure.kind))
      })
    )

    it.effect(
      "lsFiles parses index entries — the staged gitlink a HEAD-side read misses",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.lsFiles(cwd, { pathspec: [".repos/effect"] })
        })
        const gitlink = "3a65aa2fd529914855a65806f87d44f8cb158079"
        const blob = "78981922613b2afb6025042ff6bd878ac1994e85"
        const output = `100644 ${blob} 0\tfile with space.txt\0` + `160000 ${gitlink} 0\t.repos/effect\0`
        const result = yield* runScripted(program, () => ({ stdout: output, exit: 0 }))
        deepStrictEqual(result, [
          LsFilesEntry.make({ mode: "100644", oid: blob, stage: 0, path: "file with space.txt" }),
          LsFilesEntry.make({ mode: "160000", oid: gitlink, stage: 0, path: ".repos/effect" })
        ])
      })
    )

    it.effect(
      "lsFiles preserves a path containing a newline (the -z rule)",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const program = Effect.gen(function* () {
          const git = yield* Git
          return yield* git.lsFiles(cwd, {})
        })
        const blob = "78981922613b2afb6025042ff6bd878ac1994e85"
        const result = yield* runScripted(program, () => ({ stdout: `100644 ${blob} 0\tline\none.txt\0`, exit: 0 }))
        deepStrictEqual(result, [LsFilesEntry.make({ mode: "100644", oid: blob, stage: 0, path: "line\none.txt" })])
      })
    )
  })

  describe("spawn environment (#647, #670)", () => {
    /** What a spawn-environment case reads back: every spawn, and the member's own run after the probes. */
    interface Spawned {
      readonly seen: ReadonlyArray<SeenSpawn>
      readonly env: ChildProcess.StandardCommand["options"]["env"]
      readonly options: ChildProcess.StandardCommand["options"]
    }

    /** Runs one member over a recording spawner that answers the ssh probes as the case says. */
    const spawned = Effect.fnUntraced(function* (
      spawnCase: SpawnCase
    ): Effect.fn.Return<Spawned, GitFailure | Cause.NoSuchElementError> {
      const seen = MutableRef.make<ReadonlyArray<SeenSpawn>>([])
      const answerFor = (key: string): O.Option<string> =>
        key === "core.sshCommand"
          ? spawnCase.probedSshCommand
          : key === "ssh.variant"
            ? spawnCase.probedSshVariant
            : O.none()
      const spawner = scripted((args, options) => {
        MutableRef.update(seen, A.append({ args, options }))
        if (!isSshProbe(args)) return { stdout: "abc123\n" }
        const answer = pipe(args, A.get(2), O.flatMap(answerFor))
        return O.match(answer, {
          onNone: () => ({ stdout: "\n", exit: 1 }),
          onSome: (value) => ({ stdout: `${value}\n` })
        })
      })
      const member = Effect.gen(function* () {
        const git = yield* Git
        if (spawnCase.network) {
          yield* git.lsRemote(cwd, "ssh://git@example.invalid/x.git", {})
        } else {
          yield* git.revParse(cwd, "HEAD", {})
        }
      })
      yield* runOver(member, {
        spawner,
        provider: ConfigProvider.fromEnvRecord(spawnCase.env),
        options: defaultOptions
      })
      const all = MutableRef.get(seen)
      const lastSpawn = A.last(all)
      const memberInvocationAfterProbes = yield* Effect.fromOption(lastSpawn)
      return { seen: all, env: memberInvocationAfterProbes.options.env, options: memberInvocationAfterProbes.options }
    })

    /** A member that never reaches a remote. */
    const localCase: SpawnCase = { ...plainNetworkCase, network: false }

    /** A network member run under the given ambient variables. */
    const withEnv = (env: R.ReadonlyRecord<string, string>): SpawnCase => ({ ...plainNetworkCase, env })

    it.effect(
      "pins the classification, prompt and askpass keys on every spawn",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure | Cause.NoSuchElementError> {
        const { env } = yield* spawned(localCase)
        strictEqual(env?.LC_ALL, "C")
        strictEqual(env?.GIT_TERMINAL_PROMPT, "0")
        strictEqual(
          env?.GIT_ASKPASS,
          "",
          "git 2.55: an EMPTY GIT_ASKPASS also stops core.askPass and SSH_ASKPASS; GIT_TERMINAL_PROMPT=0 closes neither"
        )
        strictEqual(env?.SSH_ASKPASS_REQUIRE, "never")
      })
    )

    it.effect(
      "keeps extendEnv true so the pins merge with the parent environment",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure | Cause.NoSuchElementError> {
        const { options } = yield* spawned(localCase)
        strictEqual(
          options.extendEnv,
          true,
          "without extendEnv the pinned env would REPLACE the environment and git would lose PATH, HOME and SSH_AUTH_SOCK"
        )
      })
    )

    it.effect(
      "leaves a non-network member alone: no ssh pin, and no probe spawned for it",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure | Cause.NoSuchElementError> {
        const { seen, env } = yield* spawned(localCase)
        assertUndefined(env?.GIT_SSH_COMMAND)
        assertFalse(
          A.some(seen, (spawn) => isSshProbe(spawn.args)),
          "a member that never invokes ssh must not pay the config read"
        )
      })
    )

    it.effect(
      "pins BatchMode when neither the environment nor git config names an ssh command",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure | Cause.NoSuchElementError> {
        const { seen, env } = yield* spawned(plainNetworkCase)
        strictEqual(
          env?.GIT_SSH_COMMAND,
          "ssh -o BatchMode=yes",
          "only -o BatchMode=yes stops ssh reading a passphrase or host-key answer from /dev/tty; no askpass pin reaches it"
        )
        assertTrue(A.some(seen, (spawn) => isSshProbe(spawn.args)))
      })
    )

    it.effect(
      "preserves a caller's GIT_SSH_COMMAND and appends BatchMode to it",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure | Cause.NoSuchElementError> {
        const { seen, env } = yield* spawned(withEnv({ GIT_SSH_COMMAND: "ssh -i /keys/id_ed25519 -p 2222" }))
        strictEqual(
          env?.GIT_SSH_COMMAND,
          "ssh -i /keys/id_ed25519 -p 2222 -o BatchMode=yes",
          "a hard pin would discard a working ssh configuration and make a passphrase prompt an unreachable remote"
        )
        assertFalse(
          A.some(seen, wordAt({ index: 2, word: "core.sshCommand" })),
          "git resolves the environment variable ahead of core.sshCommand, so it settles the COMMAND and that probe is skipped"
        )
        assertTrue(
          A.some(seen, wordAt({ index: 2, word: "ssh.variant" })),
          "the ssh.variant probe still runs: the variant decides the argument grammar, not which command runs"
        )
      })
    )

    it.effect(
      "resolves core.sshCommand when the environment names none, and appends to THAT",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure | Cause.NoSuchElementError> {
        const { env } = yield* spawned({
          ...plainNetworkCase,
          probedSshCommand: O.some("ssh -i /keys/deploy_key -o IdentitiesOnly=yes")
        })
        strictEqual(
          env?.GIT_SSH_COMMAND,
          "ssh -i /keys/deploy_key -o IdentitiesOnly=yes -o BatchMode=yes",
          "GIT_SSH_COMMAND outranks core.sshCommand, so pinning a bare ssh would drop the configured deploy key"
        )
      })
    )

    it.effect(
      "declines to touch an ssh command that is not OpenSSH",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure | Cause.NoSuchElementError> {
        const { env } = yield* spawned(withEnv({ GIT_SSH_COMMAND: "plink -i C:\\keys\\id.ppk" }))
        // plink has no -o KEY=VALUE form (its switch is -batch), so appending would break a working PuTTY setup.
        assertUndefined(env?.GIT_SSH_COMMAND)
      })
    )

    it.effect(
      "declines when the caller already decides BatchMode for themselves",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure | Cause.NoSuchElementError> {
        const { env } = yield* spawned(withEnv({ GIT_SSH_COMMAND: "ssh -o BatchMode=no" }))
        // OpenSSH 10.3 takes the FIRST value of a repeated option (ssh -G), so an appended BatchMode=yes would be inert.
        assertUndefined(env?.GIT_SSH_COMMAND)
      })
    )

    it.effect(
      "pins a quoted ssh path containing spaces — the program is read quote-aware",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure | Cause.NoSuchElementError> {
        const { env } = yield* spawned(withEnv({ GIT_SSH_COMMAND: '"/opt/my tools/ssh" -i /keys/id' }))
        strictEqual(
          env?.GIT_SSH_COMMAND,
          '"/opt/my tools/ssh" -i /keys/id -o BatchMode=yes',
          'git 2.55 shell-interprets GIT_SSH_COMMAND; a whitespace split would read "/opt/my and skip the pin'
        )
      })
    )

    it.effect(
      "pins despite an incidental mention of BatchMode that decides nothing",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure | Cause.NoSuchElementError> {
        const { env } = yield* spawned(withEnv({ GIT_SSH_COMMAND: "ssh -F /tmp/BatchMode" }))
        strictEqual(
          env?.GIT_SSH_COMMAND,
          "ssh -F /tmp/BatchMode -o BatchMode=yes",
          "-F /tmp/BatchMode names a config file; reading the bare word as a decision would skip the pin"
        )
      })
    )

    it.effect(
      "treats a blank GIT_SSH_COMMAND as absent rather than appending to nothing",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure | Cause.NoSuchElementError> {
        const { env } = yield* spawned(withEnv({ GIT_SSH_COMMAND: "   " }))
        strictEqual(env?.GIT_SSH_COMMAND, "ssh -o BatchMode=yes")
      })
    )

    it.effect(
      "declines to pin when GIT_SSH is the deciding rung, rather than displacing it",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure | Cause.NoSuchElementError> {
        const { env } = yield* spawned(withEnv({ GIT_SSH: "/opt/corp/ssh-wrapper" }))
        // git 2.55 ranks GIT_SSH_COMMAND > core.sshCommand > GIT_SSH > ssh; GIT_SSH takes no args, a pin would replace it.
        assertUndefined(env?.GIT_SSH_COMMAND)
        strictEqual(env?.GIT_TERMINAL_PROMPT, "0", "the rest of the non-interactive pins still apply to that caller")
      })
    )

    it.effect(
      "prefers core.sshCommand over GIT_SSH, the way git does",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure | Cause.NoSuchElementError> {
        const { env } = yield* spawned({
          ...plainNetworkCase,
          env: { GIT_SSH: "/opt/corp/ssh-wrapper" },
          probedSshCommand: O.some("ssh -i /keys/deploy_key")
        })
        strictEqual(env?.GIT_SSH_COMMAND, "ssh -i /keys/deploy_key -o BatchMode=yes")
      })
    )

    it.effect(
      "declines when ssh.variant tells git the command is not OpenSSH",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure | Cause.NoSuchElementError> {
        const { env } = yield* spawned({
          ...plainNetworkCase,
          env: { GIT_SSH_COMMAND: "ssh" },
          probedSshVariant: O.some("plink")
        })
        // git 2.55 invokes a program named ssh with plink's -P under ssh.variant=plink, so an append would corrupt it.
        assertUndefined(env?.GIT_SSH_COMMAND)
      })
    )

    it.effect(
      "declines when GIT_SSH_VARIANT says the same from the environment",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure | Cause.NoSuchElementError> {
        const { env } = yield* spawned(withEnv({ GIT_SSH_COMMAND: "ssh", GIT_SSH_VARIANT: "tortoiseplink" }))
        assertUndefined(env?.GIT_SSH_COMMAND)
      })
    )

    it.effect(
      "still pins under ssh.variant=auto, which just means 'infer from the basename'",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure | Cause.NoSuchElementError> {
        const { env } = yield* spawned({
          ...plainNetworkCase,
          env: { GIT_SSH_COMMAND: "ssh -p 2222" },
          probedSshVariant: O.some("auto")
        })
        strictEqual(env?.GIT_SSH_COMMAND, "ssh -p 2222 -o BatchMode=yes")
      })
    )

    it.effect(
      "recognizes a Windows ssh.exe path written with backslashes",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure | Cause.NoSuchElementError> {
        const { env } = yield* spawned(withEnv({ GIT_SSH_COMMAND: "C:\\Windows\\System32\\OpenSSH\\ssh.exe" }))
        strictEqual(env?.GIT_SSH_COMMAND, "C:\\Windows\\System32\\OpenSSH\\ssh.exe -o BatchMode=yes")
      })
    )

    it.effect(
      "degrades a failing ConfigProvider to absent rather than escaping the layer",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure | Cause.NoSuchElementError> {
        const failing = ConfigProvider.make(() =>
          Effect.fail(new ConfigProvider.SourceError({ message: "provider unavailable" }))
        )
        const captured = MutableRef.make<O.Option<ChildProcess.StandardCommand["options"]>>(O.none())
        const spawner = scripted((args, options) => {
          MutableRef.set(captured, O.some(options))
          return isSshProbe(args) ? { exit: 1 } : { stdout: "abc123\n" }
        })
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.lsRemote(cwd, "ssh://git@example.invalid/x.git", {})
        })
        yield* runOver(program, { spawner, provider: failing, options: defaultOptions })
        const lastOptions = MutableRef.get(captured)
        const options = yield* Effect.fromOption(lastOptions)
        strictEqual(
          options.env?.GIT_SSH_COMMAND,
          "ssh -o BatchMode=yes",
          "Config.option covers absent input only, so the layer's Effect.catch answers a failing load with the safe pin"
        )
      })
    )

    const NETWORK_MEMBERS: ReadonlyArray<{
      readonly name: string
      readonly call: (git: GitShape) => Effect.Effect<void, GitFailure>
    }> = [
      { name: "lsRemote", call: (git) => git.lsRemote(cwd, "ssh://git@example.invalid/x.git", {}).pipe(Effect.asVoid) },
      { name: "fetch", call: (git) => git.fetch(cwd, { ref: "main", remote: "origin" }) },
      { name: "fetchUnshallow", call: (git) => git.fetchUnshallow(cwd, { remote: "origin" }) },
      { name: "push", call: (git) => git.push(cwd, { remote: "origin", refspec: "main" }) },
      { name: "pull", call: (git) => git.pull(cwd, { remote: "origin", ref: "main" }) },
      {
        name: "submoduleAdd",
        call: (git) => git.submoduleAdd(cwd, { url: "ssh://git@example.invalid/m.git", path: "m" })
      },
      { name: "submoduleUpdate", call: (git) => git.submoduleUpdate(cwd, { init: true }) }
    ]

    for (const member of NETWORK_MEMBERS) {
      it.effect(
        `${member.name} resolves the ssh pin — it reaches a remote`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError> {
          const seen = MutableRef.make<ReadonlyArray<SeenSpawn>>([])
          const spawner = scripted((args, options) => {
            MutableRef.update(seen, A.append({ args, options }))
            return isSshProbe(args) ? { exit: 1 } : {}
          })
          const program = Effect.flatMap(Git, member.call)
          yield* runOver(program, { spawner, provider: emptyConfig, options: defaultOptions }).pipe(Effect.ignoreCause)
          const spawns = MutableRef.get(seen)
          const memberRun = A.findFirst(spawns, (spawn) => !isSshProbe(spawn.args))
          const invocation = yield* Effect.fromOption(memberRun)
          strictEqual(
            invocation.options.env?.GIT_SSH_COMMAND,
            "ssh -o BatchMode=yes",
            `${member.name} must route through runForNetwork; its argv-only tests cannot see a vanished probe`
          )
        })
      )
    }

    it.effect(
      "resolves each repository's current SSH config per network call on one service",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const version = MutableRef.make(1)
        const probes = MutableRef.make(0)
        const network = MutableRef.make<
          ReadonlyArray<{ readonly cwd: string | undefined; readonly ssh: string | undefined }>
        >([])
        const isLsRemote = (args: ReadonlyArray<string>): boolean =>
          pipe(
            A.head(args),
            O.exists((verb) => verb === "ls-remote")
          )
        const spawner = scripted((args, options) => {
          if (isSshProbe(args)) {
            MutableRef.increment(probes)
            return wordAt({ index: 2, word: "core.sshCommand" })({ args, options })
              ? { stdout: `ssh -i ${options.cwd}/key-${MutableRef.get(version)}\n` }
              : { exit: 1 }
          }
          if (isLsRemote(args)) {
            const ssh = options.env?.GIT_SSH_COMMAND
            const plain = Redacted.isRedacted(ssh) ? Redacted.value(ssh) : ssh
            MutableRef.update(network, A.append({ cwd: options.cwd, ssh: plain }))
            return { stdout: "abc\trefs/heads/main\n" }
          }
          return { stdout: "abc\n" }
        })
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.lsRemote("/repo/a", "ssh://git@example.invalid/a.git", {})
          yield* git.lsRemote("/repo/b", "ssh://git@example.invalid/b.git", {})
          yield* Effect.sync(() => MutableRef.set(version, 2))
          yield* git.lsRemote("/repo/a", "ssh://git@example.invalid/a.git", {})
          yield* git.revParse("/repo/a", "HEAD", {})
        })
        yield* runOver(program, { spawner, provider: emptyConfig, options: defaultOptions })
        deepStrictEqual(MutableRef.get(network), [
          { cwd: "/repo/a", ssh: "ssh -i /repo/a/key-1 -o BatchMode=yes" },
          { cwd: "/repo/b", ssh: "ssh -i /repo/b/key-1 -o BatchMode=yes" },
          { cwd: "/repo/a", ssh: "ssh -i /repo/a/key-2 -o BatchMode=yes" }
        ])
        strictEqual(MutableRef.get(probes), 6)
      })
    )

    it.effect(
      "reads the ambient environment ONCE, at layer construction",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
        const reads = MutableRef.make(0)
        const counting = ConfigProvider.make((path) =>
          Effect.sync(() => {
            const key = pipe(
              path,
              A.map((segment) => `${segment}`),
              A.join(".")
            )
            if (Str.includes("GIT_SSH_COMMAND")(key)) MutableRef.increment(reads)
            return undefined
          })
        )
        const program = Effect.gen(function* () {
          const git = yield* Git
          yield* git.lsRemote(cwd, "ssh://git@example.invalid/x.git", {})
          yield* git.lsRemote(cwd, "ssh://git@example.invalid/x.git", {})
        })
        yield* runOver(program, {
          spawner: scripted(withoutSshProbe(() => ({ stdout: "abc123\n" }))),
          provider: counting,
          options: defaultOptions
        })
        strictEqual(
          MutableRef.get(reads),
          1,
          "the environment read belongs to the instance: two network members both enter resolveSshEnv yet read it once"
        )
      })
    )
  })
})
