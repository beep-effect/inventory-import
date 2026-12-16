/**
 * The W7 members of `@beep/git`: their pure argv, their fail-closed parsers, and the service's `revListCount`,
 * `mergeTree`, `upstream`, `updateRef`, `gitDir` and `diffPatch` against a scripted git, with the flags the older
 * members gained and the test double's data-last forms.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import {
  assertDefined,
  assertFalse,
  assertInclude,
  assertNone,
  assertSome,
  assertSuccess,
  assertTrue,
  assertUndefined,
  deepStrictEqual,
  fail,
  strictEqual
} from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { Git, UpdateRefChange } from "@beep/git/Git"
import { DiffPatchOptions, GitCommand, LogOptions } from "@beep/git/GitCommand"
import { GitCommandError, GitCommandErrorKind, NotARepositoryError, UnknownRefError } from "@beep/git/GitError"
import { MergeTreeResult } from "@beep/git/GitModels"

import { parseLogFor, parseMergeTree, parseRevListCount, parseUpstream } from "../src/internal/parsers.ts"
import type { ScriptResult } from "./fixtures.ts"
import { failureOf } from "./support/results.ts"
import type { GitFailure, Script } from "./support/scriptedGit.ts"
import { cwd, recording, runScripted } from "./support/scriptedGit.ts"

const TREE = Str.repeat(40)("a")

/** Asserts that a parser failed, with a message naming the given words. */
const assertFailureNames = <A>(check: { readonly result: Result.Result<A, string>; readonly words: string }): void =>
  Result.match(check.result, {
    onSuccess: () => fail(`expected a failure naming "${check.words}"`),
    onFailure: (text) => assertInclude(text, check.words)
  })

/** What a program answered, and the argv of every run it made. */
interface Observed<A> {
  readonly value: A
  readonly seen: ReadonlyArray<ReadonlyArray<string>>
}

/** A program run against a scripted git. */
interface Scripted<A, E> {
  readonly program: Effect.Effect<A, E, Git>
  readonly script: Script
}

/** Runs a program against a scripted git and keeps its answer with the argv it spawned. */
const observe = <A, E>(scripted: Scripted<A, E>): Effect.Effect<Observed<A>, E> => {
  const recorded = recording(scripted.script)
  return runScripted(scripted.program, recorded.script).pipe(Effect.map((value) => ({ value, seen: recorded.seen() })))
}

/** Runs a program expected to fail and keeps its failure with the argv it spawned; a success is a defect. */
const observeFailure = <A, E>(scripted: Scripted<A, E>): Effect.Effect<Observed<E>> =>
  observe({ program: scripted.program.pipe(failureOf), script: scripted.script })

/** A script that answers every run with the given stdout and exit 0. */
const ok =
  (stdout: string): Script =>
  (): ScriptResult => ({ stdout })

/** A script that answers every run with empty output and exit 0. */
const silent = ok("")

/** Asserts that a failure is a guard's refusal whose detail names the given words. */
const assertRefused = (refused: { readonly error: unknown; readonly detail: string }): void => {
  assertTrue(GitCommandError.is(refused.error))
  assertTrue(GitCommandErrorKind.is.Refused(refused.error.kind))
  assertInclude(refused.error.detail, refused.detail)
}

/** Asserts that a failure is git's own failure, not a guard's refusal. */
const assertFailed = (error: unknown): void => {
  assertTrue(GitCommandError.is(error))
  assertTrue(GitCommandErrorKind.is.Failed(error.kind))
}

/** The detail of a command failure, or nothing for any other failure. */
const detailOf = (error: unknown): string | undefined => (GitCommandError.is(error) ? error.detail : undefined)

describe("GitCommand W7 argv", () => {
  it("builds the new members", () => {
    deepStrictEqual(GitCommand.revListCount("a..b").command.args, [
      "rev-list",
      "--count",
      "--end-of-options",
      "a..b",
      "--"
    ])
    deepStrictEqual(pipe("a..b", GitCommand.revListCount({ firstParent: true })).command.args, [
      "rev-list",
      "--count",
      "--first-parent",
      "--end-of-options",
      "a..b",
      "--"
    ])
    deepStrictEqual(pipe("main", GitCommand.mergeTree("HEAD")).command.args, [
      "merge-tree",
      "--write-tree",
      "-z",
      "--name-only",
      "--end-of-options",
      "main",
      "HEAD"
    ])
    deepStrictEqual(GitCommand.upstream("feat").command.args, [
      "for-each-ref",
      "--format=%(refname)%00%(upstream)",
      "--end-of-options",
      "refs/heads/feat"
    ])
    deepStrictEqual(GitCommand.checkRefFormat("refs/x/y").command.args, ["check-ref-format", "refs/x/y"])
    deepStrictEqual(GitCommand.updateRef("refs/x/y", { create: "HEAD" }).command.args, [
      "update-ref",
      "--end-of-options",
      "refs/x/y",
      "HEAD",
      ""
    ])
    deepStrictEqual(pipe("refs/x/y", GitCommand.updateRef({ delete: "abc" })).command.args, [
      "update-ref",
      "-d",
      "--end-of-options",
      "refs/x/y",
      "abc"
    ])
    deepStrictEqual(GitCommand.gitDir().command.args, ["rev-parse", "--path-format=absolute", "--git-dir"])
    deepStrictEqual(GitCommand.gitDir("HEAD").command.args, [
      "rev-parse",
      "--path-format=absolute",
      "--git-path",
      "HEAD"
    ])
    deepStrictEqual(GitCommand.diffPatch().command.args, ["diff", "--no-color", "--no-ext-diff", "--"])
    deepStrictEqual(
      GitCommand.diffPatch(
        DiffPatchOptions.make({
          base: "a",
          head: "b",
          cached: true,
          binary: true,
          unified: 3,
          findRenames: 50,
          pathspec: ["src"]
        })
      ).command.args,
      [
        "diff",
        "--no-color",
        "--no-ext-diff",
        "--binary",
        "--unified=3",
        "--find-renames=50%",
        "--cached",
        "--end-of-options",
        "a",
        "b",
        "--",
        "src"
      ]
    )
    deepStrictEqual(GitCommand.diffPatch(DiffPatchOptions.make({ base: "a", noRenames: true })).command.args, [
      "diff",
      "--no-color",
      "--no-ext-diff",
      "--no-renames",
      "--end-of-options",
      "a",
      "--"
    ])
    deepStrictEqual(GitCommand.diffPatch(DiffPatchOptions.make({ noIndex: ["/dev/null", "f"] })).command.args, [
      "diff",
      "--no-color",
      "--no-ext-diff",
      "--no-index",
      "--",
      "/dev/null",
      "f"
    ])
  })

  it("extends the existing members without changing their default argv", () => {
    deepStrictEqual(GitCommand.fetch("origin", { ref: "main" }).command.args, ["fetch", "origin", "main"])
    deepStrictEqual(GitCommand.fetch("origin").command.args, ["fetch", "origin"])
    deepStrictEqual(GitCommand.fetch("origin", { ref: "x", noTags: true, noWriteFetchHead: true }).command.args, [
      "fetch",
      "--no-tags",
      "--no-write-fetch-head",
      "origin",
      "x"
    ])
    deepStrictEqual(GitCommand.add(["a"]).command.args, ["add", "--", "a"])
    deepStrictEqual(GitCommand.add(["a"], { force: true }).command.args, ["add", "--force", "--", "a"])
    deepStrictEqual(GitCommand.checkIgnore(["a"], { noIndex: true }).command.args, [
      "check-ignore",
      "--no-index",
      "-z",
      "--stdin"
    ])
    deepStrictEqual(GitCommand.stashPush({ message: "m", keepIndex: true }).command.args, [
      "stash",
      "push",
      "--keep-index",
      "-m",
      "m"
    ])
    deepStrictEqual(GitCommand.branchList({ remotes: true, contains: "abc" }).command.args, [
      "branch",
      "--list",
      "--remotes",
      "--contains",
      "abc",
      "--format=%(HEAD)%00%(refname:short)%00%(objectname)"
    ])
    deepStrictEqual(GitCommand.submoduleForeach("pwd", { quiet: true }).command.args, [
      "submodule",
      "foreach",
      "--quiet",
      "pwd"
    ])
    deepStrictEqual(pipe("pwd", GitCommand.submoduleForeach({ recursive: true, quiet: true })).command.args, [
      "submodule",
      "foreach",
      "--quiet",
      "--recursive",
      "pwd"
    ])
    deepStrictEqual(GitCommand.worktreeAdd("p", { ref: "r", newBranch: "b" }).command.args, [
      "worktree",
      "add",
      "-b",
      "b",
      "p",
      "r"
    ])
    deepStrictEqual(GitCommand.nameStatus("a", { head: "b", noRenames: true }).command.args, [
      "diff",
      "--name-status",
      "-z",
      "--no-relative",
      "--no-renames",
      "a...b"
    ])
    deepStrictEqual(GitCommand.commit("m", { noGpgSign: true }).command.args, ["commit", "--no-gpg-sign", "-m", "m"])
    deepStrictEqual(pipe("m", GitCommand.commit({ noGpgSign: true })).command.args, [
      "commit",
      "--no-gpg-sign",
      "-m",
      "m"
    ])
    deepStrictEqual(
      GitCommand.log(
        LogOptions.make({
          paths: ["p"],
          limit: 2,
          revisions: ["a..b"],
          noMerges: true,
          reverse: true,
          since: "21.days",
          omitPaths: true,
          includeBody: true
        })
      ).command.args,
      [
        "log",
        "--no-show-signature",
        "-z",
        "--format=%x00%H%x00%aI%x00%cI%x00%an%x00%ae%x00%s%x00%b",
        "--max-count=2",
        "--no-merges",
        "--reverse",
        "--since=21.days",
        "--end-of-options",
        "a..b",
        "--",
        "p"
      ]
    )
  })
})

describe("W7 parsers", () => {
  it("reads rev-list counts fail-closed", () => {
    assertSuccess(parseRevListCount("7\n"), 7)
    assertFailureNames({ result: parseRevListCount(""), words: "expected one decimal count" })
    assertFailureNames({ result: parseRevListCount("-1"), words: "expected one decimal count" })
  })

  it("reads merge-tree answers fail-closed", () => {
    assertSuccess(parseMergeTree(`${TREE}\u0000`, false), MergeTreeResult.cases.Clean.make({ tree: TREE }))
    const conflicted = `${TREE}\u0000a b.txt\u0000\u00001\u0000a b.txt\u0000Auto-merging\u0000Auto-merging a b.txt\n\u00001\u0000a b.txt\u0000CONFLICT (contents)\u0000CONFLICT (content): Merge conflict in a b.txt\n\u0000`
    assertSuccess(
      pipe(conflicted, parseMergeTree(true)),
      MergeTreeResult.cases.Conflicted.make({
        tree: TREE,
        paths: ["a b.txt"],
        messages: ["Auto-merging a b.txt", "CONFLICT (content): Merge conflict in a b.txt"]
      })
    )
    assertFailureNames({ result: parseMergeTree("nottree\u0000", false), words: "tree object id" })
    assertFailureNames({ result: parseMergeTree(`${TREE}\u0000extra\u0000`, false), words: "more than its tree" })
    assertFailureNames({
      result: parseMergeTree(`${TREE}\u0000a\u0000`, true),
      words: "no end to its conflicted paths"
    })
    assertFailureNames({
      result: parseMergeTree(`${TREE}\u0000a\u0000\u0000x\u0000`, true),
      words: "without a path count"
    })
    assertFailureNames({
      result: parseMergeTree(`${TREE}\u0000a\u0000\u00002\u0000a\u0000`, true),
      words: "fewer fields"
    })
    assertFailureNames({ result: parseMergeTree(TREE, false), words: "NUL terminator" })
  })

  it("reads exactly the named branch's upstream", () => {
    const output = "refs/heads/feat/x\u0000refs/remotes/origin/feat/x\nrefs/heads/main\u0000\n"
    const prefixOnly = parseUpstream(output, "refs/heads/feat")
    const noUpstream = pipe(output, parseUpstream("refs/heads/main"))
    const exact = parseUpstream(output, "refs/heads/feat/x")
    assertSuccess(prefixOnly, O.none())
    assertSuccess(noUpstream, O.none())
    assertSuccess(exact, O.some("refs/remotes/origin/feat/x"))
    assertFailureNames({ result: parseUpstream("refs/heads/main\n", "refs/heads/main"), words: "no NUL separator" })
  })

  it("reads log bodies only when asked, and fails a short body record", () => {
    const header = "\u0000abc\u00002026-01-01T00:00:00Z\u00002026-01-01T00:00:00Z\u0000Ada\u0000ada@example.com\u0000s"
    const [entry] = Result.getOrThrow(
      parseLogFor({ nameStatus: false, includeBody: true })(`${header}\u0000b\n\u0000\nx.txt\u0000`)
    )
    assertDefined(entry)
    strictEqual(entry.body, "b\n")
    deepStrictEqual(entry.paths, ["x.txt"])
    assertFailureNames({ result: parseLogFor({ nameStatus: true, includeBody: true })(header), words: "fewer fields" })
    const [plain] = Result.getOrThrow(parseLogFor({ nameStatus: false, includeBody: false })(`${header}\u0000`))
    assertDefined(plain)
    assertUndefined(plain.body)
  })
})

describe("Git W7 members", () => {
  it.effect(
    "revListCount counts, fails closed and maps unknown ranges",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
      const counted = yield* observe({
        program: Effect.flatMap(Git, (git) => git.revListCount(cwd, "a..b", { firstParent: true })),
        script: ok("3\n")
      })
      strictEqual(counted.value, 3)
      deepStrictEqual(counted.seen, [["rev-list", "--count", "--first-parent", "--end-of-options", "a..b", "--"]])
      const unparseable = yield* observeFailure({
        program: Effect.flatMap(Git, (git) => pipe(cwd, git.revListCount("a..b", {}))),
        script: ok("x")
      })
      assertInclude(detailOf(unparseable.value), "rev-list count")
      const unknown = yield* observeFailure({
        program: Effect.flatMap(Git, (git) => git.revListCount(cwd, "nope..HEAD", {})),
        script: () => ({ exit: 128, stderr: "fatal: bad revision 'nope..HEAD'" })
      })
      assertTrue(UnknownRefError.is(unknown.value))
      const refused = yield* observeFailure({
        program: Effect.flatMap(Git, (git) => git.revListCount(cwd, "--all", {})),
        script: silent
      })
      assertRefused({ error: refused.value, detail: "option" })
      deepStrictEqual(refused.seen, [])
    })
  )

  it.effect(
    "mergeTree answers clean, conflicted and unresolved revisions",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
      const clean = yield* observe({
        program: Effect.flatMap(Git, (git) => git.mergeTree(cwd, "main", "HEAD")),
        script: ok(`${TREE}\u0000`)
      })
      assertTrue(MergeTreeResult.guards.Clean(clean.value))
      const conflicted = yield* observe({
        program: Effect.flatMap(Git, (git) => pipe(cwd, git.mergeTree("main", "HEAD"))),
        script: () => ({ exit: 1, stdout: `${TREE}\u0000f\u0000\u0000` })
      })
      deepStrictEqual(
        conflicted.value,
        MergeTreeResult.cases.Conflicted.make({ tree: TREE, paths: ["f"], messages: [] })
      )
      const unresolved = yield* observeFailure({
        program: Effect.flatMap(Git, (git) => git.mergeTree(cwd, "main", "nope")),
        script: () => ({ exit: 1, stderr: "merge-tree: nope - not something we can merge\n" })
      })
      assertTrue(UnknownRefError.is(unresolved.value))
      const noisy = yield* observeFailure({
        program: Effect.flatMap(Git, (git) => git.mergeTree(cwd, "main", "HEAD")),
        script: () => ({ exit: 1, stderr: "warning: something else" })
      })
      assertFailed(noisy.value)
      const garbled = yield* observeFailure({
        program: Effect.flatMap(Git, (git) => git.mergeTree(cwd, "main", "HEAD")),
        script: ok("garbage")
      })
      assertInclude(detailOf(garbled.value), "merge-tree")
    })
  )

  it.effect(
    "upstream reads the exact branch and keeps its defensive defect",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure | O.Option<string>> {
      const found = yield* observe({
        program: Effect.flatMap(Git, (git) => git.upstream(cwd, "main")),
        script: ok("refs/heads/main\u0000refs/remotes/origin/main\n")
      })
      assertSome(found.value, "refs/remotes/origin/main")
      const garbled = yield* observeFailure({
        program: Effect.flatMap(Git, (git) => pipe(cwd, git.upstream("main"))),
        script: ok("refs/heads/main\n")
      })
      assertTrue(GitCommandError.is(garbled.value))
      const notRepo = yield* observeFailure({
        program: Effect.flatMap(Git, (git) => git.upstream(cwd, "main")),
        script: () => ({ exit: 128, stderr: "fatal: not a git repository" })
      })
      assertTrue(NotARepositoryError.is(notRepo.value))
      const failed = yield* observeFailure({
        program: Effect.flatMap(Git, (git) => git.upstream(cwd, "main")),
        script: () => ({ exit: 128, stderr: "fatal: other" })
      })
      assertTrue(GitCommandError.is(failed.value))
      const cause = yield* Git.pipe(
        Effect.flatMap((git) => git.upstream(cwd, "main")),
        runScripted(() => ({ exit: 128, stderr: "unknown revision" })),
        Effect.sandbox,
        failureOf
      )
      assertTrue(cause.pipe(Cause.hasDies))
      assertFalse(cause.pipe(Cause.hasFails))
      assertInclude(Cause.pretty(cause), "Git.upstream: unexpected classification UnknownRef")
    })
  )

  it.effect(
    "updateRef guards the name with check-ref-format before writing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
      const created = yield* observe({
        program: Effect.flatMap(Git, (git) =>
          git.updateRef(cwd, "refs/archive/x", UpdateRefChange.cases.Create.make({ create: "abc" }))
        ),
        script: silent
      })
      deepStrictEqual(created.seen, [
        ["check-ref-format", "refs/archive/x"],
        ["update-ref", "--end-of-options", "refs/archive/x", "abc", ""]
      ])
      const deleted = yield* observe({
        program: Effect.flatMap(Git, (git) =>
          pipe(cwd, git.updateRef("refs/heads/b", UpdateRefChange.cases.Delete.make({ delete: "abc" })))
        ),
        script: silent
      })
      deepStrictEqual(A.get(deleted.seen, 1), O.some(["update-ref", "-d", "--end-of-options", "refs/heads/b", "abc"]))
      const invalid = yield* observeFailure({
        program: Effect.flatMap(Git, (git) =>
          git.updateRef(cwd, "refs/a b", UpdateRefChange.cases.Create.make({ create: "abc" }))
        ),
        script: () => ({ exit: 1 })
      })
      assertRefused({ error: invalid.value, detail: "well-formed" })
      deepStrictEqual(invalid.seen, [["check-ref-format", "refs/a b"]])
      const casFailed = yield* observeFailure({
        program: Effect.flatMap(Git, (git) =>
          git.updateRef(cwd, "refs/archive/x", UpdateRefChange.cases.Create.make({ create: "abc" }))
        ),
        script: (args) =>
          A.head(args).pipe(O.contains("check-ref-format"))
            ? { stdout: "" }
            : { exit: 128, stderr: "fatal: reference already exists" }
      })
      assertFailed(casFailed.value)
      const optionLike = yield* observeFailure({
        program: Effect.flatMap(Git, (git) =>
          git.updateRef(cwd, "refs/archive/x", UpdateRefChange.cases.Delete.make({ delete: "-d" }))
        ),
        script: silent
      })
      assertRefused({ error: optionLike.value, detail: "option" })
    })
  )

  it.effect(
    "gitDir answers the git dir or a git path and keeps commonDir's guards",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure | string> {
      const dir = yield* observe({
        program: Effect.flatMap(Git, (git) => git.gitDir(cwd, {})),
        script: ok("/repo/.git\n")
      })
      strictEqual(dir.value, "/repo/.git")
      const path = yield* observe({
        program: Effect.flatMap(Git, (git) => pipe(cwd, git.gitDir({ path: "info/attributes" }))),
        script: ok("/repo/.git/info/attributes \n")
      })
      strictEqual(path.value, "/repo/.git/info/attributes ")
      const old = yield* observeFailure({
        program: Effect.flatMap(Git, (git) => git.gitDir(cwd, { path: "HEAD" })),
        script: ok("--path-format=absolute\n.git/HEAD\n")
      })
      assertInclude(detailOf(old.value), "unparseable git-path output")
      const refused = yield* observeFailure({
        program: Effect.flatMap(Git, (git) => git.gitDir(cwd, { path: "-x" })),
        script: silent
      })
      assertRefused({ error: refused.value, detail: "option" })
      const cause = yield* Git.pipe(
        Effect.flatMap((git) => git.gitDir(cwd, {})),
        runScripted(() => ({ exit: 128, stderr: "unknown revision" })),
        Effect.sandbox,
        failureOf
      )
      assertTrue(cause.pipe(Cause.hasDies))
      assertFalse(cause.pipe(Cause.hasFails))
      assertInclude(Cause.pretty(cause), "Git.gitDir: unexpected classification UnknownRef")
    })
  )

  it.effect(
    "diffPatch renders patches, treats a silent no-index exit 1 as data, and refuses bad combinations",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
      const worktree = yield* observe({
        program: Effect.flatMap(Git, (git) => git.diffPatch(cwd, DiffPatchOptions.make({}))),
        script: ok("patch\n")
      })
      strictEqual(worktree.value, "patch\n")
      const ranged = yield* observe({
        program: Effect.flatMap(Git, (git) =>
          pipe(cwd, git.diffPatch(DiffPatchOptions.make({ base: "a", head: "b" })))
        ),
        script: ok("p")
      })
      deepStrictEqual(ranged.seen, [["diff", "--no-color", "--no-ext-diff", "--end-of-options", "a", "b", "--"]])
      const differs = yield* observe({
        program: Effect.flatMap(Git, (git) =>
          git.diffPatch(cwd, DiffPatchOptions.make({ noIndex: ["/dev/null", "f"] }))
        ),
        script: () => ({ exit: 1, stdout: "new file" })
      })
      strictEqual(differs.value, "new file")
      const same = yield* observe({
        program: Effect.flatMap(Git, (git) => git.diffPatch(cwd, DiffPatchOptions.make({ noIndex: ["f", "f"] }))),
        script: silent
      })
      strictEqual(same.value, "")
      const missing = yield* observeFailure({
        program: Effect.flatMap(Git, (git) => git.diffPatch(cwd, DiffPatchOptions.make({ noIndex: ["missing", "f"] }))),
        script: () => ({ exit: 1, stderr: "error: Could not access 'missing'" })
      })
      assertFailed(missing.value)
      const unknown = yield* observeFailure({
        program: Effect.flatMap(Git, (git) => git.diffPatch(cwd, DiffPatchOptions.make({ base: "nope" }))),
        script: () => ({ exit: 128, stderr: "fatal: bad revision 'nope'" })
      })
      assertTrue(UnknownRefError.is(unknown.value))
      const refusals: ReadonlyArray<{ readonly options: DiffPatchOptions; readonly detail: string }> = [
        { options: DiffPatchOptions.make({ head: "b" }), detail: "needs a base" },
        {
          options: DiffPatchOptions.make({ base: "a", noRenames: true, findRenames: 50 }),
          detail: "noRenames with findRenames"
        },
        { options: DiffPatchOptions.make({ noIndex: ["a", "b"], base: "x" }), detail: "noIndex" },
        { options: DiffPatchOptions.make({ noIndex: ["a", "b"], cached: true }), detail: "noIndex" },
        { options: DiffPatchOptions.make({ noIndex: ["a", "b"], pathspec: ["p"] }), detail: "noIndex" },
        { options: DiffPatchOptions.make({ unified: -1 }), detail: "unified" },
        { options: DiffPatchOptions.make({ findRenames: 0 }), detail: "rename score" },
        { options: DiffPatchOptions.make({ pathspec: ["-x"] }), detail: "option" }
      ]
      yield* Effect.forEach(
        refusals,
        Effect.fnUntraced(function* (refusal: {
          readonly options: DiffPatchOptions
          readonly detail: string
        }): Effect.fn.Return<void> {
          const refused = yield* observeFailure({
            program: Effect.flatMap(Git, (git) => git.diffPatch(cwd, refusal.options)),
            script: silent
          })
          assertRefused({ error: refused.value, detail: refusal.detail })
          deepStrictEqual(refused.seen, [])
        }),
        { concurrency: 1 }
      )
    })
  )
})

describe("Git W7 extensions", () => {
  it.effect(
    "fetch takes no ref, the two quiet flags, and refuses a tag without a ref",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
      const all = yield* observe({
        program: Effect.flatMap(Git, (git) => git.fetch(cwd, { prune: true })),
        script: silent
      })
      deepStrictEqual(A.head(all.seen), O.some(["fetch", "--prune", "origin"]))
      const pinned = yield* observe({
        program: Effect.flatMap(Git, (git) =>
          git.fetch(cwd, { ref: "abc", noTags: true, noWriteFetchHead: true, remote: "upstream" })
        ),
        script: silent
      })
      deepStrictEqual(A.head(pinned.seen), O.some(["fetch", "--no-tags", "--no-write-fetch-head", "upstream", "abc"]))
      const tagless = yield* observeFailure({
        program: Effect.flatMap(Git, (git) => git.fetch(cwd, { tag: true })),
        script: silent
      })
      assertRefused({ error: tagless.value, detail: "needs a ref" })
      const missing = yield* observeFailure({
        program: Effect.flatMap(Git, (git) => git.fetch(cwd, {})),
        script: () => ({ exit: 128, stderr: "fatal: couldn't find remote ref" })
      })
      assertTrue(UnknownRefError.is(missing.value))
      strictEqual(missing.value.ref, "(configured refspecs)")
    })
  )

  it.effect(
    "log walks from revisions, omits paths, reads bodies, and types an unknown revision",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
      const header =
        "\u0000abc\u00002026-01-01T00:00:00Z\u00002026-01-01T00:00:00Z\u0000Ada\u0000ada@example.com\u0000s"
      const listed = yield* observe({
        program: Effect.flatMap(Git, (git) =>
          git.log(cwd, LogOptions.make({ revisions: ["a..b"], omitPaths: true, includeBody: true, since: "1.day" }))
        ),
        script: ok(`${header}\u0000body\n\u0000`)
      })
      deepStrictEqual(
        A.map(listed.value, (entry) => entry.body),
        ["body\n"]
      )
      assertTrue(A.contains(A.flatten(listed.seen), "--since=1.day"))
      const unknown = yield* observeFailure({
        program: Effect.flatMap(Git, (git) => git.log(cwd, LogOptions.make({ revisions: ["nope", "^main"] }))),
        script: () => ({ exit: 128, stderr: "fatal: bad revision 'nope'" })
      })
      assertTrue(UnknownRefError.is(unknown.value))
      strictEqual(unknown.value.ref, "nope ^main")
      const fromHead = yield* observe({
        program: Effect.flatMap(Git, (git) => git.log(cwd, LogOptions.make({}))),
        script: () => ({ exit: 128, stderr: "fatal: bad revision 'HEAD'" })
      })
      deepStrictEqual(fromHead.value, [])
      const contradictory = yield* observeFailure({
        program: Effect.flatMap(Git, (git) => git.log(cwd, LogOptions.make({ omitPaths: true, nameStatus: true }))),
        script: silent
      })
      assertRefused({ error: contradictory.value, detail: "omitting paths" })
      const optionLike = yield* observeFailure({
        program: Effect.flatMap(Git, (git) => git.log(cwd, LogOptions.make({ revisions: ["--all"] }))),
        script: silent
      })
      assertRefused({ error: optionLike.value, detail: "option" })
    })
  )

  it.effect(
    "nameStatus, add, checkIgnore, stashPush, commit, submoduleForeach and branchList render their new flags",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
      const program = Effect.gen(function* () {
        const git = yield* Git
        yield* git.nameStatus(cwd, { base: "a", head: "b", noRenames: true, twoDot: true })
        yield* git.add(cwd, ["f"], { force: true })
        yield* pipe(cwd, git.add(["g"], {}))
        yield* git.checkIgnore(cwd, ["f"], { noIndex: true })
        yield* pipe(cwd, git.checkIgnore(["g"], {}))
        yield* git.stashPush(cwd, { keepIndex: true, includeUntracked: true })
        yield* git.commit(cwd, "m", { noGpgSign: true })
        yield* git.submoduleForeach(cwd, "pwd", { quiet: true, recursive: true })
        yield* git.branchList(cwd, { remotes: true, contains: "abc" })
      })
      const flagged = yield* observe({ program, script: silent })
      deepStrictEqual(flagged.seen, [
        ["diff", "--name-status", "-z", "--no-relative", "--no-renames", "a", "b"],
        ["add", "--force", "--", "f"],
        ["add", "--", "g"],
        ["check-ignore", "--no-index", "-z", "--stdin"],
        ["check-ignore", "-z", "--stdin"],
        ["stash", "push", "--include-untracked", "--keep-index"],
        ["commit", "--no-gpg-sign", "-m", "m"],
        ["submodule", "foreach", "--quiet", "--recursive", "pwd"],
        ["branch", "--list", "--remotes", "--contains", "abc", "--format=%(HEAD)%00%(refname:short)%00%(objectname)"]
      ])
      const renames = yield* observeFailure({
        program: Effect.flatMap(Git, (git) => git.nameStatus(cwd, { base: "a", noRenames: true, findRenames: 50 })),
        script: silent
      })
      assertRefused({ error: renames.value, detail: "noRenames with findRenames" })
      const contains = yield* observeFailure({
        program: Effect.flatMap(Git, (git) => git.branchList(cwd, { contains: "-x" })),
        script: silent
      })
      assertRefused({ error: contains.value, detail: "option" })
      const unknown = yield* observeFailure({
        program: Effect.flatMap(Git, (git) => git.branchList(cwd, { contains: "nope" })),
        script: () => ({ exit: 129, stderr: "error: malformed object name nope; unknown revision" })
      })
      assertTrue(UnknownRefError.is(unknown.value))
      strictEqual(unknown.value.ref, "nope")
    })
  )

  it.effect(
    "worktreeAdd creates a branch and refuses one in a detached worktree",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
      const added = yield* observe({
        program: Effect.flatMap(Git, (git) => git.worktreeAdd(cwd, "../lane", { ref: "abc", newBranch: "feat/lane" })),
        script: silent
      })
      deepStrictEqual(A.head(added.seen), O.some(["worktree", "add", "-b", "feat/lane", "../lane", "abc"]))
      const detached = yield* observeFailure({
        program: Effect.flatMap(Git, (git) =>
          git.worktreeAdd(cwd, "../lane", { detach: true, newBranch: "feat/lane" })
        ),
        script: silent
      })
      assertRefused({ error: detached.value, detail: "detached" })
      const optionLike = yield* observeFailure({
        program: Effect.flatMap(Git, (git) => git.worktreeAdd(cwd, "../lane", { newBranch: "-f" })),
        script: silent
      })
      assertRefused({ error: optionLike.value, detail: "option" })
    })
  )

  it.effect(
    "the test double dispatches the new members data-last too",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitFailure> {
      const double = Git.makeTest({
        revListCount: () => Effect.succeed(2),
        upstream: () => Effect.succeedNone,
        gitDir: (stubCwd) => Effect.succeed(`${stubCwd}/.git`),
        diffPatch: () => Effect.succeed(""),
        add: () => Effect.void,
        checkIgnore: (_cwd, paths) => Effect.succeed(paths)
      })
      const observedRevListCount = yield* pipe(cwd, double.revListCount("a..b", {}))
      strictEqual(observedRevListCount, 2)
      const observedUpstream = yield* pipe(cwd, double.upstream("main"))
      assertNone(observedUpstream)
      const observedGitDir = yield* pipe(cwd, double.gitDir({}))
      strictEqual(observedGitDir, "/repo/.git")
      const observedDiffPatch = yield* pipe(cwd, double.diffPatch(DiffPatchOptions.make({ base: "a" })))
      strictEqual(observedDiffPatch, "")
      yield* pipe(cwd, double.add(["f"], { force: true }))
      const observedCheckIgnore = yield* pipe(cwd, double.checkIgnore(["f"], { noIndex: true }))
      deepStrictEqual(observedCheckIgnore, ["f"])
      const observedCheckIgnore2 = yield* double.checkIgnore(cwd, [], {})
      assertTrue(A.isArray(observedCheckIgnore2))
    })
  )
})
