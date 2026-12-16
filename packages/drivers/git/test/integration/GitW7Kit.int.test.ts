/**
 * The W7 kit of the `Git` service against a real git binary and filesystem: rev-list counts, merge-tree, upstream
 * resolution, ref updates, the git dir, patches, log walks and the smaller options, over one repository with a
 * conflicting and a clean branch and a clone of it.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import { assertNone, assertSome, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { Git, UpdateRefChange } from "@beep/git/Git"
import { DiffPatchOptions, LogOptions } from "@beep/git/GitCommand"
import { GitCommandError, GitCommandErrorKind, UnknownRefError } from "@beep/git/GitError"
import { MergeTreeResult } from "@beep/git/GitModels"

import { liveGit, runFixtureGit } from "../support/liveGit.ts"
import { failureOf } from "../support/results.ts"
import type { GitFailure } from "../support/scriptedGit.ts"

/** Every failure a live case can end in. */
type LiveFailure = GitFailure | PlatformError.PlatformError

/** What every live case runs over. */
type Live = Git | W7Fixture | FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope

/** The machine's git configuration kept out, local clones allowed, and one identity for every commit. */
const w7Env: R.ReadonlyRecord<string, string> = {
  GIT_ALLOW_PROTOCOL: "file",
  GIT_AUTHOR_EMAIL: "git-integration@example.com",
  GIT_AUTHOR_NAME: "Git Integration",
  GIT_COMMITTER_EMAIL: "git-integration@example.com",
  GIT_COMMITTER_NAME: "Git Integration",
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_SYSTEM: "/dev/null"
}

/** The first line of git's output: a sha, without the newline git ends it with. */
const firstLine = (output: string): string => pipe(output, Str.split("\n"), A.headNonEmpty)

/** Whether a failure is a git command failure of the given kind. */
const failedAs =
  (kind: GitCommandErrorKind) =>
  (error: unknown): boolean =>
    GitCommandError.is(error) && error.kind === kind

/**
 * A repository whose main has one commit past the base, a branch that conflicts with it, a clean branch, an
 * `origin` that is itself with main's upstream set, a `feat/x` branch, and a clone of it.
 */
interface W7FixtureShape {
  readonly baseSha: string
  readonly clone: string
  readonly dir: string
  readonly mainSha: string
  readonly root: string
}

class W7Fixture extends Context.Service<W7Fixture, W7FixtureShape>()(
  "@beep/git/test/integration/GitW7Kit.int.test/W7Fixture"
) {}

const W7FixtureLayer = Layer.effect(
  W7Fixture,
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const root: W7FixtureShape["root"] = yield* fs.makeTempDirectoryScoped({ prefix: "effected-git-w7-" })
    const dir: W7FixtureShape["dir"] = path.join(root, "repo")
    const clone: W7FixtureShape["clone"] = path.join(root, "clone")
    yield* fs.makeDirectory(dir)
    const raw = (args: ReadonlyArray<string>) => runFixtureGit(dir, args)
    yield* raw(["-c", "init.defaultBranch=main", "init"])
    yield* raw(["config", "commit.gpgsign", "false"])
    yield* fs.writeFileString(path.join(dir, "a.txt"), "base\n")
    yield* fs.writeFileString(path.join(dir, ".gitignore"), "*.log\n")
    yield* fs.writeFileString(path.join(dir, "keep.log"), "tracked\n")
    yield* raw(["add", "a.txt", ".gitignore"])
    yield* raw(["add", "--force", "keep.log"])
    yield* raw(["commit", "-m", "base", "-m", "the base body"])
    const observedRevision = yield* raw(["rev-parse", "HEAD"])
    const baseSha: W7FixtureShape["baseSha"] = firstLine(observedRevision)
    yield* raw(["branch", "conflict"])
    yield* raw(["branch", "clean"])
    yield* fs.writeFileString(path.join(dir, "a.txt"), "main\n")
    yield* fs.writeFileString(path.join(dir, "b.txt"), "b\n")
    yield* raw(["add", "a.txt", "b.txt"])
    yield* raw(["commit", "-m", "main change"])
    const observedRevision2 = yield* raw(["rev-parse", "HEAD"])
    const mainSha: W7FixtureShape["mainSha"] = firstLine(observedRevision2)
    yield* raw(["checkout", "-q", "conflict"])
    yield* fs.writeFileString(path.join(dir, "a.txt"), "conflict\n")
    yield* raw(["commit", "-am", "conflicting change"])
    yield* raw(["checkout", "-q", "clean"])
    yield* fs.writeFileString(path.join(dir, "c.txt"), "c\n")
    yield* raw(["add", "c.txt"])
    yield* raw(["commit", "-m", "clean change"])
    yield* raw(["checkout", "-q", "main"])
    yield* raw(["remote", "add", "origin", dir])
    yield* raw(["update-ref", "refs/remotes/origin/main", mainSha])
    yield* raw(["config", "branch.main.remote", "origin"])
    yield* raw(["config", "branch.main.merge", "refs/heads/main"])
    yield* raw(["branch", "feat/x"])
    yield* runFixtureGit(root, ["clone", "-q", "--no-local", dir, clone])
    return W7Fixture.of({ baseSha, clone, dir, mainSha, root })
  })
)

it.layer(liveGit(w7Env), { timeout: "60 seconds" })("Git W7 kit against a real git binary and filesystem", (it) => {
  it.layer(W7FixtureLayer, { timeout: "60 seconds" })((it) => {
    it.effect(
      "revListCount counts a range and types an unknown one",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live> {
        const git = yield* Git
        const fixture = yield* W7Fixture
        const observedRevListCount = yield* git.revListCount(fixture.dir, `${fixture.baseSha}..main`, {})
        strictEqual(observedRevListCount, 1)
        const observedRevListCount2 = yield* git.revListCount(fixture.dir, "main", { firstParent: true })
        strictEqual(observedRevListCount2, 2)
        const error = yield* failureOf(git.revListCount(fixture.dir, "nope..main", {}))
        assertTrue(UnknownRefError.is(error))
      })
    )

    it.effect(
      "mergeTree answers clean, conflicted and unresolved without touching the checkout",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live> {
        const git = yield* Git
        const fixture = yield* W7Fixture
        const clean = yield* git.mergeTree(fixture.dir, "main", "clean")
        assertTrue(MergeTreeResult.guards.Clean(clean))
        const conflicted = yield* git.mergeTree(fixture.dir, "main", "conflict")
        assertTrue(MergeTreeResult.guards.Conflicted(conflicted))
        deepStrictEqual(conflicted.paths, ["a.txt"])
        assertTrue(A.some(conflicted.messages, (message) => Str.startsWith("CONFLICT (content)")(message)))
        const error = yield* failureOf(git.mergeTree(fixture.dir, "main", "nope"))
        assertTrue(UnknownRefError.is(error))
        const observedValue = yield* runFixtureGit(fixture.dir, ["rev-parse", "HEAD"])
        strictEqual(firstLine(observedValue), fixture.mainSha)
      })
    )

    it.effect(
      "upstream maps branch.<b>.merge through the remote's fetch refspec to the exact branch, never a prefix match",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live> {
        const git = yield* Git
        const fixture = yield* W7Fixture
        const observedUpstream = yield* git.upstream(fixture.dir, "main")
        assertSome(observedUpstream, "refs/remotes/origin/main")
        const observedUpstream2 = yield* git.upstream(fixture.dir, "conflict")
        assertNone(observedUpstream2)
        const observedUpstream3 = yield* git.upstream(fixture.dir, "feat")
        assertNone(observedUpstream3)
        const observedUpstream4 = yield* git.upstream(fixture.dir, "missing")
        assertNone(observedUpstream4)
      })
    )

    it.effect(
      "updateRef creates, refuses a second create and a bad name, and deletes only on a match",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live> {
        const git = yield* Git
        const fixture = yield* W7Fixture
        yield* git.updateRef(
          fixture.dir,
          "refs/archive/lane",
          UpdateRefChange.cases.Create.make({ create: fixture.mainSha })
        )
        const observedRefExists = yield* git.refExists(fixture.dir, "refs/archive/lane")
        assertTrue(observedRefExists)
        const again = yield* failureOf(
          git.updateRef(
            fixture.dir,
            "refs/archive/lane",
            UpdateRefChange.cases.Create.make({ create: fixture.baseSha })
          )
        )
        assertTrue(again.pipe(failedAs(GitCommandErrorKind.Enum.Failed)))
        const wrong = yield* failureOf(
          git.updateRef(
            fixture.dir,
            "refs/archive/lane",
            UpdateRefChange.cases.Delete.make({ delete: fixture.baseSha })
          )
        )
        assertTrue(wrong.pipe(failedAs(GitCommandErrorKind.Enum.Failed)))
        const observedRefExists2 = yield* git.refExists(fixture.dir, "refs/archive/lane")
        assertTrue(observedRefExists2)
        const invalid = yield* failureOf(
          git.updateRef(fixture.dir, "refs/archive/a b", UpdateRefChange.cases.Create.make({ create: fixture.mainSha }))
        )
        assertTrue(invalid.pipe(failedAs(GitCommandErrorKind.Enum.Refused)))
        yield* git.updateRef(
          fixture.dir,
          "refs/archive/lane",
          UpdateRefChange.cases.Delete.make({ delete: fixture.mainSha })
        )
        const observedRefExists3 = yield* git.refExists(fixture.dir, "refs/archive/lane")
        assert.isFalse(observedRefExists3)
      })
    )

    it.effect(
      "gitDir answers the absolute git dir and git's own git-path",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live> {
        const git = yield* Git
        const fixture = yield* W7Fixture
        const path = yield* Path.Path
        const gitDir = yield* git.gitDir(fixture.dir, {})
        assertTrue(path.isAbsolute(gitDir))
        strictEqual(path.basename(gitDir), ".git")
        const observedGitDir = yield* git.gitDir(fixture.dir, { path: "info/attributes" })
        strictEqual(observedGitDir, path.join(gitDir, "info", "attributes"))
      })
    )

    it.effect(
      "diffPatch renders revision, worktree and no-index patches",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live> {
        const git = yield* Git
        const fixture = yield* W7Fixture
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const ranged = yield* git.diffPatch(
          fixture.dir,
          DiffPatchOptions.make({ base: fixture.baseSha, head: "main", unified: 0, pathspec: ["b.txt"] })
        )
        assert.include(ranged, "+++ b/b.txt")
        assert.notInclude(ranged, "a.txt")
        const observedDiffPatch = yield* git.diffPatch(fixture.dir, DiffPatchOptions.make({ base: "HEAD" }))
        strictEqual(observedDiffPatch, "")
        const outside = path.join(fixture.root, "loose.txt")
        yield* fs.writeFileString(outside, "loose\n")
        const added = yield* git.diffPatch(
          fixture.root,
          DiffPatchOptions.make({ noIndex: ["/dev/null", outside], binary: true })
        )
        assert.include(added, "new file mode")
        const observedDiffPatch2 = yield* git.diffPatch(
          fixture.root,
          DiffPatchOptions.make({ noIndex: [outside, outside] })
        )
        strictEqual(observedDiffPatch2, "")
        const missing = yield* failureOf(
          git.diffPatch(fixture.root, DiffPatchOptions.make({ noIndex: [path.join(fixture.root, "absent"), outside] }))
        )
        assertTrue(missing.pipe(failedAs(GitCommandErrorKind.Enum.Failed)))
      })
    )

    it.effect(
      "log walks from revisions, reverses, omits paths and reads bodies",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live> {
        const git = yield* Git
        const fixture = yield* W7Fixture
        const entries = yield* git.log(
          fixture.dir,
          LogOptions.make({ revisions: ["main"], reverse: true, omitPaths: true, includeBody: true })
        )
        deepStrictEqual(
          A.map(entries, (entry) => entry.subject),
          ["base", "main change"]
        )
        const oldest = A.head(entries).pipe(O.getOrThrow)
        strictEqual(oldest.body, "the base body\n")
        deepStrictEqual(oldest.paths, [])
        const ranged = yield* git.log(
          fixture.dir,
          LogOptions.make({ revisions: [`${fixture.baseSha}..conflict`], noMerges: true })
        )
        deepStrictEqual(
          A.map(ranged, (entry) => entry.paths),
          [["a.txt"]]
        )
        const error = yield* failureOf(git.log(fixture.dir, LogOptions.make({ revisions: ["nope"] })))
        assertTrue(UnknownRefError.is(error))
      })
    )

    it.effect(
      "checkIgnore noIndex, add force, stashPush keepIndex and commit noGpgSign behave as git does",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live> {
        const git = yield* Git
        const fixture = yield* W7Fixture
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const observedCheckIgnore = yield* git.checkIgnore(fixture.dir, ["keep.log"], {})
        deepStrictEqual(observedCheckIgnore, [])
        const observedCheckIgnore2 = yield* git.checkIgnore(fixture.dir, ["keep.log"], { noIndex: true })
        deepStrictEqual(observedCheckIgnore2, ["keep.log"])
        yield* fs.writeFileString(path.join(fixture.dir, "new.log"), "ignored\n")
        const refused = yield* failureOf(git.add(fixture.dir, ["new.log"], {}))
        assertTrue(GitCommandError.is(refused))
        yield* git.add(fixture.dir, ["new.log"], { force: true })
        yield* fs.writeFileString(path.join(fixture.dir, "b.txt"), "unstaged\n")
        yield* git.stashPush(fixture.dir, { keepIndex: true, message: "w7" })
        const observedStagedChanges = yield* git.stagedChanges(fixture.dir, {})
        deepStrictEqual(observedStagedChanges, ["new.log"])
        const observedUnstagedChanges = yield* git.unstagedChanges(fixture.dir, {})
        deepStrictEqual(observedUnstagedChanges, [])
        yield* runFixtureGit(fixture.dir, ["config", "commit.gpgsign", "true"])
        yield* git.commit(fixture.dir, "force-added log", { noGpgSign: true })
        yield* runFixtureGit(fixture.dir, ["config", "commit.gpgsign", "false"])
        const gitResult20 = yield* git.commitInfo(fixture.dir, {})
        strictEqual(gitResult20.signatureStatus, "N")
      })
    )

    it.effect(
      "branchList contains, worktreeAdd newBranch and submoduleForeach quiet",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live> {
        const git = yield* Git
        const fixture = yield* W7Fixture
        const path = yield* Path.Path
        const containing = yield* git.branchList(fixture.dir, { contains: "conflict" })
        deepStrictEqual(
          A.map(containing, (entry) => entry.name),
          ["conflict"]
        )
        const lane = path.join(fixture.root, "lane")
        yield* git.worktreeAdd(fixture.dir, lane, { ref: fixture.baseSha, newBranch: "feat/lane" })
        const observedCurrentBranch = yield* git.currentBranch(lane, {})
        assertSome(observedCurrentBranch, "feat/lane")
        const observedSubmoduleForeach = yield* git.submoduleForeach(fixture.dir, "pwd", { quiet: true })
        strictEqual(observedSubmoduleForeach, "")
      })
    )

    it.effect(
      "fetch without a ref refreshes the configured refspecs and leaves FETCH_HEAD alone on request",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live> {
        const git = yield* Git
        const fixture = yield* W7Fixture
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        yield* runFixtureGit(fixture.dir, ["branch", "late"])
        yield* git.fetch(fixture.clone, { prune: true, noTags: true })
        const observedRefExists4 = yield* git.refExists(fixture.clone, "refs/remotes/origin/late")
        assertTrue(observedRefExists4)
        const fetchHead = path.join(fixture.clone, ".git", "FETCH_HEAD")
        yield* fs.remove(fetchHead)
        yield* git.fetch(fixture.clone, { ref: fixture.baseSha, noWriteFetchHead: true })
        const observedValue2 = yield* fs.exists(fetchHead)
        assert.isFalse(observedValue2)
      })
    )
  })
})
