/**
 * The error contracts of every `Git` member over a scripted git: how a failed run is classified, how each entry
 * parser refuses output it cannot read, and the last branches of the service's own rules.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import {
  assertFailure,
  assertInclude,
  assertSome,
  assertSuccess,
  assertTrue,
  assertUndefined,
  deepStrictEqual,
  strictEqual
} from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { GitShape } from "@beep/git/Git"
import { Git, UpdateRefChange } from "@beep/git/Git"
import { DiffPatchOptions, LogOptions } from "@beep/git/GitCommand"
import {
  DirtyWorktreeError,
  GitCommandError,
  GitCommandErrorKind,
  MergeConflictError,
  NonFastForwardError,
  NotARepositoryError,
  UnknownRefError
} from "@beep/git/GitError"
import { LsFilesEntry, NameStatusEntry, NotesCommit, SubmoduleStatusEntry, WorktreeEntry } from "@beep/git/GitModels"

import type { ScriptResult } from "./fixtures.ts"
import { commandArgs, scripted } from "./fixtures.ts"
import { failureOf } from "./support/results.ts"
import type { GitFailure, Script } from "./support/scriptedGit.ts"
import { cwd, defaultOptions, runOver, runScripted } from "./support/scriptedGit.ts"

/** A script that answers every run with one outcome. */
const answering =
  (outcome: ScriptResult): Script =>
  () =>
    outcome

/** One member called with the arguments a contract case gives it. */
interface Operation {
  readonly name: string
  readonly invoke: (git: GitShape) => Effect.Effect<unknown, GitFailure>
}

const operations: ReadonlyArray<Operation> = [
  { name: "show", invoke: (git) => git.show(cwd, "HEAD", "file") },
  { name: "lsTree", invoke: (git) => git.lsTree(cwd, "HEAD", {}) },
  { name: "refExists", invoke: (git) => git.refExists(cwd, "HEAD") },
  { name: "mergeBase", invoke: (git) => git.mergeBase(cwd, "a", "b") },
  { name: "mergeBaseOption", invoke: (git) => git.mergeBaseOption(cwd, "a", "b") },
  { name: "isAncestor", invoke: (git) => git.isAncestor(cwd, "a", "b") },
  { name: "changedFiles", invoke: (git) => git.changedFiles(cwd, { base: "a", head: "b" }) },
  { name: "workingChanges", invoke: (git) => git.workingChanges(cwd, {}) },
  { name: "unstagedChanges", invoke: (git) => git.unstagedChanges(cwd, {}) },
  { name: "stagedChanges", invoke: (git) => git.stagedChanges(cwd, {}) },
  { name: "nameStatus", invoke: (git) => git.nameStatus(cwd, { base: "a", head: "b" }) },
  { name: "revParse", invoke: (git) => git.revParse(cwd, "HEAD", {}) },
  { name: "checkout", invoke: (git) => git.checkout(cwd, "HEAD", {}) },
  { name: "reset", invoke: (git) => git.reset(cwd, {}) },
  { name: "clean", invoke: (git) => git.clean(cwd, {}) },
  { name: "restore", invoke: (git) => git.restore(cwd, ["file"], {}) },
  { name: "branchCreate", invoke: (git) => git.branchCreate(cwd, "feature", {}) },
  { name: "branchDelete", invoke: (git) => git.branchDelete(cwd, "feature", {}) },
  { name: "isShallow", invoke: (git) => git.isShallow(cwd) },
  { name: "fetchUnshallow", invoke: (git) => git.fetchUnshallow(cwd, {}) },
  { name: "fetch", invoke: (git) => git.fetch(cwd, { ref: "main" }) },
  { name: "submoduleUpdate", invoke: (git) => git.submoduleUpdate(cwd, {}) },
  { name: "submoduleAdd", invoke: (git) => git.submoduleAdd(cwd, { url: "https://example.test/lib", path: "lib" }) },
  { name: "sparseCheckoutSet", invoke: (git) => git.sparseCheckoutSet(cwd, ["src"], { cone: true }) },
  { name: "configSet", invoke: (git) => git.configSet(cwd, "a.b", "value", {}) },
  { name: "add", invoke: (git) => git.add(cwd, ["file"], {}) },
  { name: "defaultBranch", invoke: (git) => git.defaultBranch(cwd, {}) },
  { name: "currentBranch", invoke: (git) => git.currentBranch(cwd, {}) },
  { name: "repoRoot", invoke: (git) => git.repoRoot(cwd) },
  { name: "configGet", invoke: (git) => git.configGet(cwd, "a.b", {}) },
  { name: "remoteUrl", invoke: (git) => git.remoteUrl(cwd, { remote: "origin" }) },
  { name: "commitInfo", invoke: (git) => git.commitInfo(cwd, {}) },
  { name: "status", invoke: (git) => git.status(cwd, {}) },
  { name: "submoduleStatus", invoke: (git) => git.submoduleStatus(cwd, {}) },
  { name: "submoduleInit", invoke: (git) => git.submoduleInit(cwd, {}) },
  { name: "submoduleDeinit", invoke: (git) => git.submoduleDeinit(cwd, { all: true }) },
  { name: "submoduleSync", invoke: (git) => git.submoduleSync(cwd, {}) },
  { name: "submoduleSetUrl", invoke: (git) => git.submoduleSetUrl(cwd, "lib", "https://example.test/lib") },
  { name: "submoduleSetBranch", invoke: (git) => git.submoduleSetBranch(cwd, "lib", {}) },
  { name: "submoduleAbsorbgitdirs", invoke: (git) => git.submoduleAbsorbgitdirs(cwd, {}) },
  { name: "submoduleForeach", invoke: (git) => git.submoduleForeach(cwd, "pwd", {}) },
  { name: "lsRemote", invoke: (git) => git.lsRemote(cwd, "origin", {}) },
  { name: "remoteAdd", invoke: (git) => git.remoteAdd(cwd, "origin", "https://example.test/repo") },
  { name: "remoteRemove", invoke: (git) => git.remoteRemove(cwd, "origin") },
  { name: "remoteSetUrl", invoke: (git) => git.remoteSetUrl(cwd, "origin", "https://example.test/repo") },
  { name: "stashPush", invoke: (git) => git.stashPush(cwd, {}) },
  { name: "stashPop", invoke: (git) => git.stashPop(cwd, {}) },
  { name: "stashApply", invoke: (git) => git.stashApply(cwd, {}) },
  { name: "stashDrop", invoke: (git) => git.stashDrop(cwd, {}) },
  { name: "stashList", invoke: (git) => git.stashList(cwd) },
  { name: "branchList", invoke: (git) => git.branchList(cwd, {}) },
  { name: "tagCreate", invoke: (git) => git.tagCreate(cwd, "v1", {}) },
  { name: "tagDelete", invoke: (git) => git.tagDelete(cwd, "v1") },
  { name: "tagList", invoke: (git) => git.tagList(cwd, {}) },
  { name: "forEachRef", invoke: (git) => git.forEachRef(cwd, {}) },
  { name: "revList", invoke: (git) => git.revList(cwd, "HEAD", {}) },
  { name: "commit", invoke: (git) => git.commit(cwd, "message", {}) },
  { name: "push", invoke: (git) => git.push(cwd, {}) },
  { name: "pull", invoke: (git) => git.pull(cwd, {}) },
  { name: "configList", invoke: (git) => git.configList(cwd, {}) },
  { name: "configGetAll", invoke: (git) => git.configGetAll(cwd, "a.b", {}) },
  { name: "configUnset", invoke: (git) => git.configUnset(cwd, "a.b", {}) },
  { name: "configRemoveSection", invoke: (git) => git.configRemoveSection(cwd, "a", {}) },
  { name: "configRenameSection", invoke: (git) => git.configRenameSection(cwd, "a", "b", {}) },
  { name: "rm", invoke: (git) => git.rm(cwd, ["file"], {}) },
  { name: "mv", invoke: (git) => git.mv(cwd, "a", "b", {}) },
  { name: "checkIgnore", invoke: (git) => git.checkIgnore(cwd, ["file"], {}) },
  { name: "worktreeAdd", invoke: (git) => git.worktreeAdd(cwd, "/other", {}) },
  { name: "worktreeList", invoke: (git) => git.worktreeList(cwd) },
  { name: "worktreeRemove", invoke: (git) => git.worktreeRemove(cwd, "/other", {}) },
  { name: "worktreePrune", invoke: (git) => git.worktreePrune(cwd) },
  { name: "worktreeLock", invoke: (git) => git.worktreeLock(cwd, "/other", {}) },
  { name: "worktreeUnlock", invoke: (git) => git.worktreeUnlock(cwd, "/other") },
  { name: "lsFiles", invoke: (git) => git.lsFiles(cwd, {}) },
  { name: "revListCount", invoke: (git) => git.revListCount(cwd, "main..HEAD", {}) },
  { name: "localOnlyCommitCount", invoke: (git) => git.localOnlyCommitCount(cwd) },
  { name: "mergeTree", invoke: (git) => git.mergeTree(cwd, "main", "HEAD") },
  {
    name: "updateRef",
    invoke: (git) => git.updateRef(cwd, "refs/archive/x", UpdateRefChange.cases.Create.make({ create: "HEAD" }))
  },
  { name: "diffPatch", invoke: (git) => git.diffPatch(cwd, DiffPatchOptions.make({ base: "main" })) },
  { name: "notesList", invoke: (git) => git.notesList(cwd, "refs/notes/history") },
  {
    name: "replaceNotes",
    invoke: (git) =>
      git.replaceNotes(
        cwd,
        "refs/notes/history",
        [],
        NotesCommit.make({ message: "notes", name: "bot", email: "bot@example.com", timestamp: 0 })
      )
  }
]

/** The two classifications a fatal stderr takes, each with the error it must give. */
const fatalClassifications = [
  { stderr: "fatal: not a git repository", is: NotARepositoryError.is },
  { stderr: "fatal: unrelated failure", is: GitCommandError.is }
] as const

describe("Git service error contracts", () => {
  for (const { invoke, name } of operations) {
    it.effect(
      `${name}: classifies repository and command failures`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        for (const { is, stderr } of fatalClassifications) {
          const result = yield* Git.pipe(
            Effect.flatMap(invoke),
            runScripted(answering({ stderr, exit: 128 })),
            Effect.result
          )
          const failure = Result.getFailure(result)
          assertTrue(failure.pipe(O.exists(is)))
        }
      })
    )
    it.effect(
      `${name}: maps unknown revisions`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const result = yield* Git.pipe(
          Effect.flatMap(invoke),
          runScripted(answering({ stderr: "fatal: unknown revision", exit: 128 })),
          Effect.result
        )
        if (name === "refExists") {
          assertSuccess(result, false)
        } else {
          const failure = Result.getFailure(result)
          assertTrue(O.exists(failure, UnknownRefError.is))
        }
      })
    )
  }

  it.effect(
    "renders all public diagnostic messages and optional details",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      strictEqual(NotARepositoryError.make({ cwd }).message, "not a git repository: /repo")
      strictEqual(UnknownRefError.make({ cwd, ref: "HEAD" }).message, "unknown ref 'HEAD' in /repo")
      strictEqual(
        MergeConflictError.make({ cwd }).message,
        "merge conflict in /repo: fix conflicts (or abort) before continuing"
      )
      strictEqual(
        DirtyWorktreeError.make({ cwd }).message,
        "local changes would be overwritten in /repo: commit or stash them first"
      )
      assert.match(NonFastForwardError.make({ cwd }).message, /non-fast-forward/)
      assert.match(NonFastForwardError.make({ cwd, refspec: "main" }).message, /main/)
      assert.match(
        GitCommandError.make({ cwd, kind: GitCommandErrorKind.Enum.Failed, args: ["status"], stderr: "oops" }).message,
        /exit \?/
      )
      assert.match(
        GitCommandError.make({ cwd, kind: GitCommandErrorKind.Enum.Failed, args: [], stderr: "", detail: "reason" })
          .message,
        /reason/
      )
    })
  )

  it.effect(
    "commonDir retains the defensive unknown-ref defect",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, string> {
      const cause = yield* Git.pipe(
        Effect.flatMap((git) => git.commonDir(cwd)),
        runScripted(answering({ exit: 128, stderr: "unknown revision" })),
        Effect.sandbox,
        failureOf
      )
      assertTrue(cause.pipe(Cause.hasDies))
      const rendered = Cause.pretty(cause)
      assertInclude(rendered, "Git.commonDir: unexpected classification UnknownRef")
    })
  )
})

/** What a fail-closed parse refusal is checked against: the run's result, the parser's name and its reason. */
interface Unparseable {
  readonly result: Result.Result<unknown, GitFailure>
  readonly what: string
  readonly reason: RegExp
}

/** The `GitCommandError` a run failed with; a case asserting a refusal fails when the run did not fail so. */
const commandFailureOf = (result: Result.Result<unknown, GitFailure>): GitCommandError =>
  pipe(result, Result.getFailure, O.filter(GitCommandError.is), O.getOrThrow)

/** The detail of a `GitCommandError`; a case reading one fails when it has none. */
const detailOf = (failure: GitCommandError): string => pipe(failure.detail, O.fromUndefinedOr, O.getOrThrow)

const assertUnparseable = (refusal: Unparseable): void => {
  const failure = commandFailureOf(refusal.result)
  assert.isTrue(
    GitCommandErrorKind.is.Failed(failure.kind),
    "every entry parser shares the fail-closed contract: kind Failed"
  )
  assertUndefined(failure.exitCode)
  strictEqual(failure.cwd, cwd)
  const detail = detailOf(failure)
  assert.isTrue(
    Str.startsWith(`unparseable ${refusal.what} output: `)(detail),
    `detail should open "unparseable ${refusal.what} output: ", got ${detail}`
  )
  assert.match(detail, refusal.reason)
}

describe("Git parser edge contracts", () => {
  it.effect(
    "refuses truncated or non -z name-status and rename tokens instead of inventing plausible entries",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
      const git = Effect.flatMap(Git, (git) => git.nameStatus(cwd, { base: "HEAD" }))
      for (const truncatedOrLineDelimited of ["Q", "R", "R\0old", "M"]) {
        const pipe1 = yield* runScripted(git, answering({ stdout: truncatedOrLineDelimited })).pipe(Effect.result)
        assertUnparseable({ result: pipe1, what: "name-status", reason: /NUL terminator/ })
      }
      const shortOfPathTokens = yield* runScripted(git, answering({ stdout: "M\0" })).pipe(Effect.result)
      assertUnparseable({ result: shortOfPathTokens, what: "name-status", reason: /fewer path tokens/ })
      const renameShortOfNewPath = yield* runScripted(git, answering({ stdout: "R100\0old\0" })).pipe(Effect.result)
      assertUnparseable({ result: renameShortOfNewPath, what: "name-status", reason: /fewer path/ })
      const codeGitNeverEmits = yield* runScripted(git, answering({ stdout: "Q\0file\0" })).pipe(Effect.result)
      assertUnparseable({ result: codeGitNeverEmits, what: "name-status", reason: /"Q"/ })
      const emptyListing = yield* runScripted(git, answering({ stdout: "" }))
      deepStrictEqual(emptyListing, [])
      const wellFormedUnchanged = yield* runScripted(git, answering({ stdout: "M\0file\0" }))
      deepStrictEqual(wellFormedUnchanged, [NameStatusEntry.make({ status: "Modified", path: "file" })])
      const scorelessRename = yield* runScripted(git, answering({ stdout: "R\0old\0new\0" }))
      deepStrictEqual(scorelessRename, [NameStatusEntry.make({ status: "Renamed", oldPath: "old", path: "new" })])
      const status = Effect.flatMap(Git, (git) => git.status(cwd, {}))
      const pipe8 = yield* runScripted(status, answering({ stdout: "R  new" })).pipe(Effect.result)
      assertUnparseable({ result: pipe8, what: "status", reason: /NUL terminator/ })
      const pipe9 = yield* runScripted(status, answering({ stdout: "R  new\0" })).pipe(Effect.result)
      assertUnparseable({ result: pipe9, what: "status", reason: /no original path/ })
      const pipe10 = yield* runScripted(status, answering({ stdout: "M\0" })).pipe(Effect.result)
      assertUnparseable({ result: pipe10, what: "status", reason: /XY <path>/ })
      const pipe11 = yield* runScripted(status, answering({ stdout: "ZZ file\0" })).pipe(Effect.result)
      assertUnparseable({ result: pipe11, what: "status", reason: /porcelain does not/ })
    })
  )

  it.effect(
    "refuses a blank worktree record that opens no block",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const worktrees = Effect.flatMap(Git, (git) => git.worktreeList(cwd))
      const secondBlankAfterBlock = yield* runScripted(
        worktrees,
        answering({ stdout: "worktree /repo\0bare\0\0\0" })
      ).pipe(Effect.result)
      assertUnparseable({
        result: secondBlankAfterBlock,
        what: "worktree list",
        reason: /no `worktree <path>` line: ""/
      })
    })
  )

  it.effect(
    "quotes a long offending record truncated, JSON-escaped",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const long = Str.repeat(200)("x")
      const result = yield* Git.pipe(
        Effect.flatMap((git) => git.lsTree(cwd, "HEAD", {})),
        runScripted(answering({ stdout: `${long}\0` })),
        Effect.result
      )
      assertUnparseable({ result, what: "ls-tree", reason: /"x{80}…"/ })
      const detail = result.pipe(commandFailureOf, detailOf)
      assert.isBelow(detail.length, 200)
    })
  )

  it.effect(
    "refuses tree and index records missing header fields; unterminated config values still parse",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
      const tree = Effect.flatMap(Git, (git) => git.lsTree(cwd, "HEAD", {}))
      const pipe13 = yield* runScripted(tree, answering({ stdout: "100644\tfile\0" })).pipe(Effect.result)
      assertUnparseable({ result: pipe13, what: "ls-tree", reason: /<oid>/ })
      const pipe14 = yield* runScripted(tree, answering({ stdout: "100644 blob abc file\0" })).pipe(Effect.result)
      assertUnparseable({ result: pipe14, what: "ls-tree", reason: /tab|<path>/ })
      const pipe15 = yield* runScripted(tree, answering({ stdout: "100644 thing abc\tfile\0" })).pipe(Effect.result)
      assertUnparseable({ result: pipe15, what: "ls-tree", reason: /"100644 thing abc\\tfile"/ })
      const pipe16 = yield* runScripted(tree, answering({ stdout: "100644 blob abc\tfile" })).pipe(Effect.result)
      assertUnparseable({ result: pipe16, what: "ls-tree", reason: /NUL/ })
      const files = Effect.flatMap(Git, (git) => git.lsFiles(cwd, {}))
      const pipe17 = yield* runScripted(files, answering({ stdout: "100644\tfile\0" })).pipe(Effect.result)
      assertUnparseable({ result: pipe17, what: "ls-files", reason: /<stage>/ })
      const pipe18 = yield* runScripted(files, answering({ stdout: "100644 abc 7\tfile\0" })).pipe(Effect.result)
      assertUnparseable({ result: pipe18, what: "ls-files", reason: /<stage>/ })
      const pipe19 = yield* runScripted(files, answering({ stdout: "100644 abc x\tfile\0" })).pipe(Effect.result)
      assertUnparseable({ result: pipe19, what: "ls-files", reason: /<stage>/ })
      const result20 = yield* runScripted(files, answering({ stdout: "100644 abc 3\tfile\0" }))
      deepStrictEqual(result20, [LsFilesEntry.make({ mode: "100644", oid: "abc", stage: 3, path: "file" })])
      const result21 = yield* Git.pipe(
        Effect.flatMap((git) => git.configGetAll(cwd, "a.b", {})),
        runScripted(answering({ stdout: "value" }))
      )
      deepStrictEqual(
        result21,
        ["value"],
        "configGetAll is a value list, not an entry parser: it keeps its total contract"
      )
    })
  )

  it.effect(
    "accepts CRLF and sha-only submodule listings",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
      const entries = yield* Git.pipe(
        Effect.flatMap((git) => git.submoduleStatus(cwd, {})),
        runScripted(answering({ stdout: "abcdef\r\n" }))
      )
      deepStrictEqual(entries, [SubmoduleStatusEntry.make({ state: "Current", sha: "abcdef", path: "" })])
    })
  )

  it.effect(
    "retains empty and reasoned lock annotations, reads prunable as a flag, ignores unknown attributes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
      const entries = yield* Git.pipe(
        Effect.flatMap((git) => git.worktreeList(cwd)),
        runScripted(
          answering({
            stdout: "worktree /a\0locked\0prunable\0\0worktree /b\0locked reason\0prunable stale\0unknown attribute\0\0"
          })
        )
      )
      deepStrictEqual(
        entries,
        [
          WorktreeEntry.make({ path: "/a", bare: false, detached: false, locked: "", prunable: true }),
          WorktreeEntry.make({ path: "/b", bare: false, detached: false, locked: "reason", prunable: true })
        ],
        "prunable is a boolean: the reason text git appends is dropped"
      )
    })
  )

  it.effect(
    "refuses worktree output without its block terminator, its worktree line, or its trailing NUL",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
      const list = Effect.flatMap(Git, (git) => git.worktreeList(cwd))
      const pipe22 = yield* runScripted(list, answering({ stdout: "worktree /a\0bare\0" })).pipe(Effect.result)
      assertUnparseable({ result: pipe22, what: "worktree list", reason: /not terminated/ })
      const pipe23 = yield* runScripted(list, answering({ stdout: "HEAD abc\0detached\0\0" })).pipe(Effect.result)
      assertUnparseable({ result: pipe23, what: "worktree list", reason: /no `worktree <path>` line/ })
      const pipe24 = yield* runScripted(list, answering({ stdout: "worktree /a\0bare" })).pipe(Effect.result)
      assertUnparseable({ result: pipe24, what: "worktree list", reason: /NUL terminator/ })
      const result25 = yield* runScripted(list, answering({ stdout: "" }))
      deepStrictEqual(result25, [])
    })
  )

  it.effect(
    "reports every truncated log header as a parse failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      for (const text of ["\0", "\0sha\0", "\0sha\0date\0", "\0sha\0date\0date\0"]) {
        const result = yield* Git.pipe(
          Effect.flatMap((git) => git.log(cwd, LogOptions.make({}))),
          runScripted(answering({ stdout: text })),
          Effect.result
        )
        const failure = pipe(result, Result.getFailure, O.getOrThrow)
        assert.match(failure.message, /fewer fields/)
      }
    })
  )

  it.effect(
    "keeps non-origin symbolic default branches and commonDir failures",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
      const result26 = yield* Git.pipe(
        Effect.flatMap((git) => git.defaultBranch(cwd, {})),
        runScripted(answering({ stdout: "main\n" }))
      )
      assertSome(result26, "main")
      const result = yield* Git.pipe(
        Effect.flatMap((git) => git.commonDir(cwd)),
        runScripted(answering({ exit: 2, stderr: "failure" })),
        Effect.result
      )
      const failure = Result.getFailure(result)
      assertTrue(O.exists(failure, GitCommandError.is))
    })
  )

  it.effect(
    "successful stash restoration and submodule changes return void",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
      const program = Effect.gen(function* () {
        const git = yield* Git
        yield* git.stashPop(cwd, {})
        yield* git.stashApply(cwd, {})
        yield* git.submoduleSync(cwd, {})
        yield* git.submoduleSetUrl(cwd, "lib", "url")
        yield* git.configGetAll(cwd, "a.b", { file: "/config" })
        yield* git.configUnset(cwd, "a.b", { file: "/config" })
        yield* git.worktreeAdd(cwd, "/other", { ref: "HEAD" })
      })
      const result = yield* runScripted(program, answering({ stdout: "" }))
      assertUndefined(result)
    })
  )
})

describe("Git final branch contracts", () => {
  it.effect(
    "names the single base revision in a working-tree diff failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const result = yield* Git.pipe(
        Effect.flatMap((git) => git.nameStatus(cwd, { base: "base" })),
        runScripted(answering({ exit: 128, stderr: "unknown revision" })),
        Effect.result
      )
      assertFailure(result, UnknownRefError.make({ cwd, ref: "base" }))
    })
  )

  it.effect(
    "declines to rewrite an unterminated quoted SSH command",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
      const observed = MutableRef.make(false)
      const recordingSpawner = Layer.effect(
        ChildProcessSpawner.ChildProcessSpawner,
        Effect.gen(function* () {
          const original = yield* ChildProcessSpawner.ChildProcessSpawner
          return ChildProcessSpawner.make((command) => {
            if (ChildProcess.isStandardCommand(command)) {
              const verb = pipe(commandArgs(command), A.head)
              if (O.exists(verb, (word) => word === "ls-remote")) {
                MutableRef.set(observed, true)
                assertUndefined(command.options.env?.["GIT_SSH_COMMAND"])
              }
            }
            return original.spawn(command)
          })
        })
      ).pipe(Layer.provide(scripted(() => ({ stdout: "", exit: 0 }))))
      yield* Git.pipe(
        Effect.flatMap((git) => git.lsRemote(cwd, "origin", {})),
        runOver({
          spawner: recordingSpawner,
          provider: ConfigProvider.fromEnvRecord({ GIT_SSH_COMMAND: '"/opt/my tools/ssh' }),
          options: defaultOptions
        })
      )
      assertTrue(observed.pipe(MutableRef.get))
    })
  )
})
