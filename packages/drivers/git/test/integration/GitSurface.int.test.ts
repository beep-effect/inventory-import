/**
 * The `Git` service's wider surface against a real git binary and filesystem: the read tier over a working tree, the
 * mutating tier over a local library and superproject, `log` over a real history, repository identity across
 * worktrees, and the dirty-axis options, each fixture built once in its own temporary directory.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import {
  assertDefined,
  assertInclude,
  assertNone,
  assertSome,
  assertTrue,
  deepStrictEqual,
  strictEqual
} from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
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
import * as ChildProcess from "effect/process/ChildProcess"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { Git } from "@beep/git/Git"
import { LogOptions } from "@beep/git/GitCommand"
import { GitCommandError, GitCommandErrorKind, NotARepositoryError, UnknownRefError } from "@beep/git/GitError"
import { GitOptions, NameStatusEntry } from "@beep/git/GitModels"

import type { OutputTooLarge } from "../../src/internal/run.ts"
import { runCollected } from "../../src/internal/run.ts"
import { liveGit, runFixtureGit } from "../support/liveGit.ts"
import { failureOf } from "../support/results.ts"
import type { GitFailure } from "../support/scriptedGit.ts"

/** Every failure a live case can end in. */
type LiveFailure = GitFailure | PlatformError.PlatformError | OutputTooLarge

/** What every live case runs over. */
type Live = Git | FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope

/** The machine's git configuration kept out, and the file protocol allowed for the superproject's local clones. */
const surfaceEnv: R.ReadonlyRecord<string, string> = {
  GIT_ALLOW_PROTOCOL: "file",
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_SYSTEM: "/dev/null"
}

/** Since git 2.38 a submodule from a local path must be allowed in the repository's own configuration. */
const GIT_2_38_FILE_SUBMODULE_OPT_IN: ReadonlyArray<string> = ["config", "protocol.file.allow", "always"]

/** The locale and prompt pins the service runs git under, so a raw run reads the same words. */
const servicePins: R.ReadonlyRecord<string, string> = { LC_ALL: "C", GIT_TERMINAL_PROMPT: "0" }

/** The ceiling a raw run is collected under: the service's default. */
const rawCeiling = GitOptions.make({}).maxOutputBytes

/** The first line of git's output: a sha, without the newline git ends it with. */
const firstLine = (output: string): string => pipe(output, Str.split("\n"), A.headNonEmpty)

/** Fails the case when a file is not on disk. */
const assertExists = Effect.fnUntraced(function* (file: string): Effect.fn.Return<void, never, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  yield* fs.stat(file).pipe(Effect.asVoid, Effect.orDie)
})

/** Fixture A: one commit, then a staged rename, a modified file, a staged new file and an untracked one. */
interface FixtureAShape {
  readonly commit1: string
  readonly dir: string
}

class FixtureA extends Context.Service<FixtureA, FixtureAShape>()(
  "@beep/git/test/integration/GitSurface.int.test/FixtureA"
) {}

const FixtureALayer = Layer.effect(
  FixtureA,
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const dir: FixtureAShape["dir"] = yield* fs.makeTempDirectoryScoped({ prefix: "effected-git-surface-a-" })
    const raw = (args: ReadonlyArray<string>) => runFixtureGit(dir, args)

    yield* raw(["-c", "init.defaultBranch=main", "init"])
    yield* raw(["config", "user.email", "git-integration@example.com"])
    yield* raw(["config", "user.name", "Git Integration"])

    yield* fs.writeFileString(path.join(dir, "a.txt"), "one\n")
    yield* fs.makeDirectory(path.join(dir, "sub"), { recursive: true })
    yield* fs.writeFileString(path.join(dir, "sub", "c.txt"), "c\n")
    yield* raw(["add", "-A"])
    yield* raw(["-c", "commit.gpgsign=false", "commit", "-m", "commit1"])
    const raw1 = yield* raw(["rev-parse", "HEAD"])
    const commit1: FixtureAShape["commit1"] = firstLine(raw1)

    yield* raw(["mv", "sub/c.txt", "renamed.txt"])
    yield* fs.writeFileString(path.join(dir, "a.txt"), "two\n")
    yield* fs.writeFileString(path.join(dir, "staged.txt"), "staged\n")
    yield* raw(["add", "staged.txt"])
    yield* fs.writeFileString(path.join(dir, "untracked.txt"), "loose\n")

    return FixtureA.of({ commit1, dir })
  })
)

it.layer(liveGit(surfaceEnv), { timeout: "30 seconds" })(
  "Git surface read tier against a real git binary and filesystem (fixture A)",
  (it) => {
    it.layer(FixtureALayer, { timeout: "30 seconds" })((it) => {
      it.effect(
        "nameStatus (working-tree form) reports modify, rename and add with typed statuses",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureA> {
          const git = yield* Git
          const fixture = yield* FixtureA
          const entries = yield* git.nameStatus(fixture.dir, { base: "HEAD" })

          const modified = A.findFirst(entries, (entry) => entry.path === "a.txt")
          assertSome(
            O.map(modified, (entry) => entry.status),
            "Modified"
          )

          const renamed = A.findFirst(entries, (entry) => entry.path === "renamed.txt")
          assertSome(
            O.map(renamed, (entry) => entry.status),
            "Renamed"
          )
          assertSome(
            O.flatMap(renamed, (entry) => O.fromUndefinedOr(entry.oldPath)),
            "sub/c.txt"
          )
          assertTrue(
            O.exists(renamed, (entry) => entry.score === 100),
            "git mv with unchanged content is an exact rename: git prints R100"
          )

          const added = A.findFirst(entries, (entry) => entry.path === "staged.txt")
          assertSome(
            O.map(added, (entry) => entry.status),
            "Added"
          )

          assert.isFalse(
            A.some(entries, (entry) => entry.path === "untracked.txt"),
            "untracked.txt never appears in a diff"
          )
        })
      )

      it.effect(
        "the promoted primitives partition the working tree",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureA> {
          const git = yield* Git
          const fixture = yield* FixtureA
          const unstaged = yield* git.unstagedChanges(fixture.dir, {})
          const staged = yield* git.stagedChanges(fixture.dir, {})
          const untracked = yield* git.untrackedFiles(fixture.dir, {})

          assert.include(unstaged, "a.txt")
          assert.include(staged, "staged.txt")
          assert.include(staged, "renamed.txt")
          assert.notInclude(
            staged,
            "sub/c.txt",
            "--name-only reports only a staged rename's NEW path; the pair lives in nameStatus's three-token form"
          )
          deepStrictEqual(untracked, ["untracked.txt"])
        })
      )

      it.effect(
        "status --porcelain reports the same tree with XY codes",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureA> {
          const git = yield* Git
          const fixture = yield* FixtureA
          const entries = yield* git.status(fixture.dir, {})

          const untrackedEntry = A.findFirst(entries, (entry) => entry.path === "untracked.txt")
          assertSome(
            O.map(untrackedEntry, (entry) => [entry.x, entry.y]),
            ["?", "?"]
          )

          const renamedEntry = A.findFirst(entries, (entry) => entry.path === "renamed.txt")
          assertSome(
            O.map(renamedEntry, (entry) => entry.x),
            "R"
          )
          assertSome(
            O.flatMap(renamedEntry, (entry) => O.fromUndefinedOr(entry.origPath)),
            "sub/c.txt"
          )
        })
      )

      it.effect(
        "lsTree with a pathspec narrows to the subtree",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureA> {
          const git = yield* Git
          const fixture = yield* FixtureA
          const entries = yield* git.lsTree(fixture.dir, fixture.commit1, { pathspec: ["sub"] })
          deepStrictEqual(
            A.map(entries, (entry) => entry.path),
            ["sub/c.txt"]
          )
        })
      )

      it.effect(
        "configGet reads what configSet wrote, and -f writes into an explicit file",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureA> {
          const git = yield* Git
          const fixture = yield* FixtureA

          yield* git.configSet(fixture.dir, "test.kit", "yes", {})
          const configGet2 = yield* git.configGet(fixture.dir, "test.kit", {})
          assertSome(configGet2, "yes")
          const configGet3 = yield* git.configGet(fixture.dir, "test.unset", {})
          assertNone(configGet3)

          yield* git.configSet(fixture.dir, "submodule.x.shallow", "true", { file: "modcfg" })
          const written = yield* runFixtureGit(fixture.dir, ["config", "-f", "modcfg", "--get", "submodule.x.shallow"])
          strictEqual(firstLine(written), "true")
        })
      )

      it.effect(
        "nameStatus honors findRenames, diffFilter and a pathspec against the real tree",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureA> {
          const git = yield* Git
          const fixture = yield* FixtureA
          const renames = yield* git.nameStatus(fixture.dir, {
            base: "HEAD",
            findRenames: 50,
            diffFilter: "R",
            pathspec: ["renamed.txt", "sub"]
          })
          assert.deepStrictEqual(
            A.map(renames, (entry) => [entry.status, entry.oldPath, entry.path, entry.score]),
            [["Renamed", "sub/c.txt", "renamed.txt", 100]],
            "only renames, detected at 50%, and only under the paths the rename touches"
          )
          const notRenames = yield* git.nameStatus(fixture.dir, { base: "HEAD", diffFilter: "r", pathspec: ["a.txt"] })
          assert.deepStrictEqual(
            A.map(notRenames, (entry) => [entry.status, entry.path]),
            [["Modified", "a.txt"]],
            "a lower-case filter excludes: everything BUT renames, scoped to a.txt"
          )
        })
      )

      it.effect(
        "remoteUrl is none before a remote exists and some after; push reads the push URL",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureA> {
          const git = yield* Git
          const fixture = yield* FixtureA
          const remoteUrl4 = yield* git.remoteUrl(fixture.dir, {})
          assertNone(remoteUrl4)
          const remoteUrl5 = yield* git.remoteUrl(fixture.dir, { push: true })
          assertNone(remoteUrl5)

          yield* runFixtureGit(fixture.dir, ["remote", "add", "origin", "https://example.com/o/r.git"])
          yield* runFixtureGit(fixture.dir, ["remote", "set-url", "--push", "origin", "git@example.com:o/r.git"])
          const remoteUrl6 = yield* git.remoteUrl(fixture.dir, {})
          assertSome(remoteUrl6, "https://example.com/o/r.git")
          const remoteUrl7 = yield* git.remoteUrl(fixture.dir, { push: true })
          assertSome(remoteUrl7, "git@example.com:o/r.git")
        })
      )

      it.effect(
        "defaultBranch is none until origin/HEAD is set symbolically",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureA> {
          const git = yield* Git
          const fixture = yield* FixtureA
          const defaultBranch8 = yield* git.defaultBranch(fixture.dir, {})
          assertNone(defaultBranch8)

          yield* runFixtureGit(fixture.dir, ["update-ref", "refs/remotes/origin/main", "HEAD"])
          yield* runFixtureGit(fixture.dir, ["symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main"])

          const defaultBranch9 = yield* git.defaultBranch(fixture.dir, {})
          assertSome(defaultBranch9, "main")
        })
      )

      it.effect(
        "currentBranch names the branch, and repoRoot agrees with rev-parse",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureA> {
          const git = yield* Git
          const fixture = yield* FixtureA
          const currentBranch10 = yield* git.currentBranch(fixture.dir, {})
          assertSome(currentBranch10, "main")

          const root = yield* git.repoRoot(fixture.dir)
          const resultFixtureGit = yield* runFixtureGit(fixture.dir, ["rev-parse", "--show-toplevel"])
          strictEqual(root, firstLine(resultFixtureGit))
        })
      )

      it.effect(
        "commitInfo reads HEAD's sha, N signature and exact message",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureA> {
          const git = yield* Git
          const fixture = yield* FixtureA
          const info = yield* git.commitInfo(fixture.dir, {})
          const sha = yield* git.revParse(fixture.dir, "HEAD", {})

          strictEqual(info.sha, sha)
          strictEqual(info.signatureStatus, "N", "the fixture's commits are never signed")
          const expectedMessage = yield* runFixtureGit(fixture.dir, ["log", "-1", "--format=%B"])
          strictEqual(
            info.message,
            expectedMessage,
            "raw %B is byte-identical to the untrimmed message: a trim anywhere in the pipeline breaks this"
          )
        })
      )

      it.effect(
        "commitInfo ignores repository signature banners and preserves the exact message",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureA> {
          const git = yield* Git
          const fixture = yield* FixtureA
          const previous = yield* git.configGet(fixture.dir, "log.showSignature", { scope: "local" })
          const restore = O.match(previous, {
            onSome: (value) => runFixtureGit(fixture.dir, ["config", "--local", "log.showSignature", value]),
            onNone: () => runFixtureGit(fixture.dir, ["config", "--local", "--unset", "log.showSignature"])
          })
          const bannered = Effect.fnUntraced(function* (): Effect.fn.Return<
            void,
            LiveFailure,
            Git | ChildProcessSpawner.ChildProcessSpawner
          > {
            yield* runFixtureGit(fixture.dir, ["config", "--local", "log.showSignature", "true"])
            const info = yield* git.commitInfo(fixture.dir, {})
            const revParse11 = yield* git.revParse(fixture.dir, "HEAD", {})
            strictEqual(info.sha, revParse11)
            strictEqual(info.signatureStatus, "N")
            const unbannered = yield* runFixtureGit(fixture.dir, ["log", "--no-show-signature", "-1", "--format=%B"])
            strictEqual(info.message, unbannered)
          })
          yield* bannered().pipe(Effect.ensuring(restore))
        })
      )

      it.effect(
        "commitInfo returns a typed failure when a tree ref selects no commit",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureA> {
          const git = yield* Git
          const fixture = yield* FixtureA
          const ref = "HEAD^{tree}"
          const resultFixtureGit13 = yield* runFixtureGit(fixture.dir, [
            "log",
            "--no-show-signature",
            "-1",
            "--format=%H%x00%G?%x00%B",
            ref
          ])
          strictEqual(resultFixtureGit13, "")
          const error = yield* failureOf(git.commitInfo(fixture.dir, { ref }))
          assertTrue(GitCommandError.is(error))
          assertTrue(GitCommandErrorKind.is.Failed(error.kind))
          deepStrictEqual(error.args, ["log", "--no-show-signature", "-1", "--format=%H%x00%G?%x00%B", ref])
          strictEqual(error.cwd, fixture.dir)
          assertInclude(error.detail, "unparseable commitInfo output")
        })
      )
    })
  }
)

/** Fixture B: a library repository with a tag, and an empty superproject that allows file submodules. */
interface FixtureBShape {
  readonly libDir: string
  readonly libTagSha: string
  readonly superDir: string
  readonly vendoredSubmoduleDir: string
}

class FixtureB extends Context.Service<FixtureB, FixtureBShape>()(
  "@beep/git/test/integration/GitSurface.int.test/FixtureB"
) {}

const FixtureBLayer = Layer.effect(
  FixtureB,
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const libDir: FixtureBShape["libDir"] = yield* fs.makeTempDirectoryScoped({ prefix: "effected-git-surface-lib-" })
    const superDir: FixtureBShape["superDir"] = yield* fs.makeTempDirectoryScoped({
      prefix: "effected-git-surface-super-"
    })

    const rawLib = (args: ReadonlyArray<string>) => runFixtureGit(libDir, args)
    const rawSuper = (args: ReadonlyArray<string>) => runFixtureGit(superDir, args)

    yield* rawLib(["-c", "init.defaultBranch=main", "init"])
    yield* rawLib(["config", "user.email", "git-integration@example.com"])
    yield* rawLib(["config", "user.name", "Git Integration"])
    yield* fs.writeFileString(path.join(libDir, "lib.txt"), "library\n")
    yield* rawLib(["add", "-A"])
    yield* rawLib(["-c", "commit.gpgsign=false", "commit", "-m", "lib commit"])
    yield* rawLib(["tag", "v1.0.0"])
    const rawLib14 = yield* rawLib(["rev-parse", "v1.0.0"])
    const libTagSha: FixtureBShape["libTagSha"] = firstLine(rawLib14)

    yield* rawSuper(["-c", "init.defaultBranch=main", "init"])
    yield* rawSuper(["config", "user.email", "git-integration@example.com"])
    yield* rawSuper(["config", "user.name", "Git Integration"])
    yield* rawSuper(GIT_2_38_FILE_SUBMODULE_OPT_IN)

    const vendoredSubmoduleDir: FixtureBShape["vendoredSubmoduleDir"] = path.join(superDir, "vendor", "lib")
    return FixtureB.of({ libDir, libTagSha, superDir, vendoredSubmoduleDir })
  })
)

/** A clone of the superproject once the vendored library is committed in it. */
interface SuperCloneShape {
  readonly dir: string
}

class SuperClone extends Context.Service<SuperClone, SuperCloneShape>()(
  "@beep/git/test/integration/GitSurface.int.test/SuperClone"
) {}

const SuperCloneLayer = Layer.effect(
  SuperClone,
  Effect.gen(function* () {
    const fixture = yield* FixtureB
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    yield* runFixtureGit(fixture.superDir, ["-c", "commit.gpgsign=false", "commit", "-m", "vendor lib"])
    const dir: SuperCloneShape["dir"] = yield* fs.makeTempDirectoryScoped({ prefix: "effected-git-surface-clone-" })
    yield* runFixtureGit(path.dirname(dir), ["clone", fixture.superDir, dir])
    yield* runFixtureGit(dir, GIT_2_38_FILE_SUBMODULE_OPT_IN)
    return SuperClone.of({ dir })
  })
)

it.layer(FixtureBLayer.pipe(Layer.provideMerge(liveGit(surfaceEnv))), { timeout: "30 seconds" })(
  "Git surface mutating tier against a local file:// library and superproject (fixture B)",
  (it) => {
    it.effect(
      "submoduleAdd vendors the library and add stages the result",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureB> {
        const git = yield* Git
        const fixture = yield* FixtureB
        const localPathCloneIgnoresDepth = { url: fixture.libDir, path: "vendor/lib" }
        yield* git.submoduleAdd(fixture.superDir, localPathCloneIgnoresDepth)
        const path = yield* Path.Path
        yield* assertExists(path.join(fixture.vendoredSubmoduleDir, "lib.txt"))

        yield* git.add(fixture.superDir, [".gitmodules", "vendor/lib"], {})
        const entries = yield* git.status(fixture.superDir, {})

        const gitmodules = A.findFirst(entries, (entry) => entry.path === ".gitmodules")
        assertSome(
          O.map(gitmodules, (entry) => entry.x),
          "A"
        )

        const vendorLib = A.findFirst(entries, (entry) => entry.path === "vendor/lib")
        assertSome(
          O.map(vendorLib, (entry) => entry.x),
          "A"
        )
      }),
      20_000
    )

    it.effect(
      "fetch tag + checkout --detach pins the submodule, currentBranch reads none",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureB> {
        const git = yield* Git
        const fixture = yield* FixtureB
        yield* git.fetch(fixture.vendoredSubmoduleDir, { ref: "v1.0.0", tag: true })
        yield* git.checkout(fixture.vendoredSubmoduleDir, "FETCH_HEAD", { detach: true })

        const currentBranch15 = yield* git.currentBranch(fixture.vendoredSubmoduleDir, {})
        assertNone(currentBranch15)
        const revParse16 = yield* git.revParse(fixture.vendoredSubmoduleDir, "HEAD", {})
        strictEqual(revParse16, fixture.libTagSha)
      })
    )

    it.effect(
      "fetch of a tag the remote does not have fails typed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureB> {
        const git = yield* Git
        const fixture = yield* FixtureB
        const error = yield* failureOf(git.fetch(fixture.vendoredSubmoduleDir, { ref: "v9.9.9", tag: true }))
        assertTrue(UnknownRefError.is(error))
      })
    )

    it.effect(
      "sparseCheckoutSet --no-cone narrows the submodule's tree",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureB> {
        const git = yield* Git
        const fixture = yield* FixtureB
        yield* git.sparseCheckoutSet(fixture.vendoredSubmoduleDir, ["src"], { cone: false })
        const configGet17 = yield* git.configGet(fixture.vendoredSubmoduleDir, "core.sparseCheckout", {})
        assertSome(configGet17, "true")
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const libGone = yield* fs.stat(path.join(fixture.vendoredSubmoduleDir, "lib.txt")).pipe(Effect.isFailure)
        assertTrue(
          libGone,
          "the narrowing is real, not just configured: root lib.txt sits outside the src pattern and leaves the tree"
        )
      })
    )

    it.layer(SuperCloneLayer, { timeout: "30 seconds" })("a fresh clone", (it) => {
      it.effect(
        "a fresh clone materializes the submodule via submoduleUpdate --init",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | SuperClone> {
          const git = yield* Git
          const clone = yield* SuperClone
          yield* git.submoduleUpdate(clone.dir, { init: true, paths: ["vendor/lib"] })
          const path = yield* Path.Path
          yield* assertExists(path.join(clone.dir, "vendor", "lib", "lib.txt"))
        }),
        20_000
      )
    })
  }
)

/** Fixture C: a rename, an off-pathspec commit and a conflicted merge, an unborn repository and a plain directory. */
interface FixtureCShape {
  readonly dir: string
  readonly emptyDir: string
  readonly notRepoDir: string
}

class FixtureC extends Context.Service<FixtureC, FixtureCShape>()(
  "@beep/git/test/integration/GitSurface.int.test/FixtureC"
) {}

const FixtureCLayer = Layer.effect(
  FixtureC,
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const dir: FixtureCShape["dir"] = yield* fs.makeTempDirectoryScoped({ prefix: "effected-git-log-c-" })
    const emptyDir: FixtureCShape["emptyDir"] = yield* fs.makeTempDirectoryScoped({
      prefix: "effected-git-log-empty-"
    })

    const raw = (args: ReadonlyArray<string>) => runFixtureGit(dir, args)
    const commit = (message: string) => raw(["-c", "commit.gpgsign=false", "commit", "-m", message])

    yield* raw(["-c", "init.defaultBranch=main", "init"])
    yield* raw(["config", "user.email", "log-integration@example.com"])
    yield* raw(["config", "user.name", "Log Integration"])

    yield* fs.makeDirectory(path.join(dir, "tracked"), { recursive: true })
    yield* fs.writeFileString(path.join(dir, "tracked", "old.txt"), "one\n")
    yield* fs.writeFileString(path.join(dir, "other.txt"), "other\n")
    yield* fs.writeFileString(path.join(dir, "a name.txt"), "spaced\n")
    yield* raw(["add", "-A"])
    yield* commit("c1")

    yield* raw(["mv", "tracked/old.txt", "tracked/new.txt"])
    yield* commit("c2")
    const raw18 = yield* raw(["rev-parse", "HEAD"])
    const branchPoint = firstLine(raw18)

    yield* fs.writeFileString(path.join(dir, "other.txt"), "other again\n")
    yield* raw(["add", "-A"])
    yield* commit("c3")

    yield* fs.writeFileString(path.join(dir, "tracked", "new.txt"), "main\n")
    yield* raw(["add", "-A"])
    yield* commit("c4")

    yield* raw(["checkout", "-b", "side", branchPoint])
    yield* fs.writeFileString(path.join(dir, "tracked", "new.txt"), "side\n")
    yield* raw(["add", "-A"])
    yield* commit("side")

    yield* raw(["checkout", "main"])
    const conflictingMerge = ChildProcess.setCwd(
      ChildProcess.make("git", ["merge", "side"], { env: servicePins, extendEnv: true }),
      dir
    )
    yield* runCollected(conflictingMerge, rawCeiling).pipe(Effect.orDie)
    yield* fs.writeFileString(path.join(dir, "tracked", "new.txt"), "resolved\n")
    yield* raw(["add", "-A"])
    yield* commit("merge side")

    yield* runFixtureGit(emptyDir, ["-c", "init.defaultBranch=main", "init"])
    const notRepoDir: FixtureCShape["notRepoDir"] = yield* fs.makeTempDirectoryScoped({
      prefix: "effected-git-log-not-repo-"
    })
    return FixtureC.of({ dir, emptyDir, notRepoDir })
  })
)

it.layer(liveGit(surfaceEnv), { timeout: "30 seconds" })(
  "Git.log over a real history: a rename, an off-pathspec commit, a merge",
  (it) => {
    it.layer(FixtureCLayer, { timeout: "60 seconds" })((it) => {
      it.effect(
        "--follow walks a real rename; the same query without it stops at the rename",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureC> {
          const git = yield* Git
          const fixture = yield* FixtureC
          const followed = yield* git.log(fixture.dir, LogOptions.make({ paths: ["tracked/new.txt"], follow: true }))
          const unfollowed = yield* git.log(fixture.dir, LogOptions.make({ paths: ["tracked/new.txt"] }))

          assert.include(
            A.flatMap(followed, (entry) => entry.paths),
            "tracked/old.txt",
            "--follow reaches back past c2's rename to c1, where the blob was still tracked/old.txt"
          )
          assert.notInclude(
            A.flatMap(unfollowed, (entry) => entry.paths),
            "tracked/old.txt",
            "unfollowed history begins at the rename; --follow drops merges (git 2.54), so only contents discriminate"
          )
          const merged = A.findFirst(unfollowed, (entry) => A.isReadonlyArrayEmpty(entry.paths)).pipe(O.getOrThrow)
          assert.isFalse(
            A.some(followed, (entry) => entry.sha === merged.sha),
            "the merge, present unfollowed, is gone under --follow"
          )
        })
      )

      it.effect(
        "log ignores repository signature banners without changing history",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureC> {
          const git = yield* Git
          const fixture = yield* FixtureC
          const expected = yield* git.log(fixture.dir, LogOptions.make({}))
          const previous = yield* git.configGet(fixture.dir, "log.showSignature", { scope: "local" })
          const restore = O.match(previous, {
            onSome: (value) => runFixtureGit(fixture.dir, ["config", "--local", "log.showSignature", value]),
            onNone: () => runFixtureGit(fixture.dir, ["config", "--local", "--unset", "log.showSignature"])
          })
          const bannered = Effect.fnUntraced(function* (): Effect.fn.Return<
            void,
            LiveFailure,
            Git | ChildProcessSpawner.ChildProcessSpawner
          > {
            yield* runFixtureGit(fixture.dir, ["config", "--local", "log.showSignature", "true"])
            const log19 = yield* git.log(fixture.dir, LogOptions.make({}))
            deepStrictEqual(log19, expected)
          })
          yield* bannered().pipe(Effect.ensuring(restore))
        })
      )

      it.effect(
        "a pathspec scopes the walk — an off-pathspec commit never appears",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureC> {
          const git = yield* Git
          const fixture = yield* FixtureC
          const scoped = yield* git.log(fixture.dir, LogOptions.make({ paths: ["other.txt"] }))
          const everything = yield* git.log(fixture.dir, LogOptions.make({}))

          assertTrue(scoped.length < everything.length)
          deepStrictEqual(
            A.map(scoped, (entry) => entry.paths),
            A.map(scoped, () => ["other.txt"]),
            "every scoped entry touched other.txt and nothing else"
          )
          assert.include(
            A.flatMap(everything, (entry) => entry.paths),
            "tracked/new.txt",
            "the control: c2's rename IS in the unscoped walk, so the absence above is scoping, not an empty query"
          )
        })
      )

      it.effect(
        "firstParentDiffMerges is what gives a merge commit any paths at all",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureC> {
          const git = yield* Git
          const fixture = yield* FixtureC
          const plain = yield* git.log(fixture.dir, LogOptions.make({ paths: ["tracked/new.txt"], limit: 1 }))
          const firstParent = yield* git.log(
            fixture.dir,
            LogOptions.make({ paths: ["tracked/new.txt"], limit: 1, firstParentDiffMerges: true })
          )
          const plainHead = A.head(plain)
          const firstParentHead = A.head(firstParent)

          deepStrictEqual(
            O.map(plainHead, (entry) => entry.sha),
            O.map(firstParentHead, (entry) => entry.sha),
            "the same commit both times: the merge"
          )
          assertSome(
            O.map(plainHead, (entry) => entry.paths),
            []
          )
          assertSome(
            O.map(firstParentHead, (entry) => entry.paths),
            ["tracked/new.txt"]
          )
        })
      )

      it.effect(
        "entries arrive newest-first with real, ordered, decoded dates",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureC> {
          const git = yield* Git
          const fixture = yield* FixtureC
          const entries = yield* git.log(fixture.dir, LogOptions.make({}))
          assertTrue(entries.length >= 5)
          const olders = A.drop(entries, 1)
          const pairs = A.zip(entries, olders)
          assertTrue(
            A.every(pairs, ([newer, older]) => DateTime.isGreaterThanOrEqualTo(newer.committedAt, older.committedAt))
          )
          assertSome(A.head(entries).pipe(O.map((entry) => entry.authorEmail)), "log-integration@example.com")
        })
      )

      it.effect(
        "limit caps the walk, and limit 0 is the empty listing",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureC> {
          const git = yield* Git
          const fixture = yield* FixtureC
          const capped = yield* git.log(fixture.dir, LogOptions.make({ limit: 2 }))
          strictEqual(capped.length, 2)
          const log20 = yield* git.log(fixture.dir, LogOptions.make({ limit: 0 }))
          deepStrictEqual(log20, [])
        })
      )

      it.effect(
        "a path with a space comes back raw, never C-quoted",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureC> {
          const git = yield* Git
          const fixture = yield* FixtureC
          const entries = yield* git.log(fixture.dir, LogOptions.make({ paths: ["a name.txt"], follow: true }))
          assertSome(A.last(entries).pipe(O.map((entry) => entry.paths)), ["a name.txt"])
        })
      )

      it.effect(
        "an unborn HEAD is the empty listing against real git, not a failure",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureC> {
          const git = yield* Git
          const fixture = yield* FixtureC
          const log21 = yield* git.log(fixture.emptyDir, LogOptions.make({}))
          deepStrictEqual(log21, [])
        })
      )

      it.effect(
        "a directory that is not a repository still fails NotARepositoryError",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureC> {
          const git = yield* Git
          const fixture = yield* FixtureC
          const error = yield* failureOf(git.log(fixture.notRepoDir, LogOptions.make({})))
          assertTrue(NotARepositoryError.is(error))
        })
      )
    })
  }
)

/** A checkout with a subdirectory, a linked worktree, a symlink to it, two bare repositories and a plain directory. */
interface CommonDirFixtureShape {
  readonly bare: string
  readonly linked: string
  readonly main: string
  readonly outside: string
  readonly spaced: string
  readonly worktree: string
}

class CommonDirFixture extends Context.Service<CommonDirFixture, CommonDirFixtureShape>()(
  "@beep/git/test/integration/GitSurface.int.test/CommonDirFixture"
) {}

const CommonDirLayer = Layer.effect(
  CommonDirFixture,
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const base = yield* fs.makeTempDirectoryScoped({ prefix: "effected-git-common-dir-" })
    const main: CommonDirFixtureShape["main"] = path.join(base, "main")
    const worktree: CommonDirFixtureShape["worktree"] = path.join(base, "worktree")
    const linked: CommonDirFixtureShape["linked"] = path.join(base, "linked")
    const bare: CommonDirFixtureShape["bare"] = path.join(base, "bare.git")
    const spaced: CommonDirFixtureShape["spaced"] = path.join(base, "spaced.git ")
    const outside: CommonDirFixtureShape["outside"] = path.join(base, "outside")
    yield* fs.makeDirectory(path.join(main, "sub"), { recursive: true })
    yield* fs.makeDirectory(outside)

    yield* runFixtureGit(main, ["-c", "init.defaultBranch=main", "init"])
    yield* runFixtureGit(main, [
      "-c",
      "user.email=git-integration@example.com",
      "-c",
      "user.name=Git Integration",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "--allow-empty",
      "-m",
      "init"
    ])
    yield* runFixtureGit(main, ["worktree", "add", "-b", "side", worktree])
    yield* runFixtureGit(base, ["init", "--bare", bare])
    yield* runFixtureGit(base, ["init", "--bare", spaced])

    yield* fs.symlink(main, linked)
    return CommonDirFixture.of({ bare, linked, main, outside, spaced, worktree })
  })
)

it.layer(liveGit(surfaceEnv), { timeout: "30 seconds" })(
  "Git surface — repository identity across worktrees (commonDir)",
  (it) => {
    it.layer(CommonDirLayer, { timeout: "30 seconds" })((it) => {
      it.effect(
        "answers one realpath'd directory from the checkout, a subdirectory, a worktree and a symlink",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | CommonDirFixture> {
          const git = yield* Git
          const fixture = yield* CommonDirFixture
          const fs = yield* FileSystem.FileSystem
          const path = yield* Path.Path
          const expected = yield* fs.realPath(path.join(fixture.main, ".git"))
          yield* Effect.forEach(
            [
              fixture.main,
              path.join(fixture.main, "sub"),
              fixture.worktree,
              fixture.linked,
              path.join(fixture.linked, "sub")
            ],
            (cwd) =>
              git
                .commonDir(cwd)
                .pipe(
                  Effect.map((commonDir22) =>
                    strictEqual(
                      commonDir22,
                      expected,
                      `${cwd}: the unresolved tmpdir (macOS /var -> /private/var) and the linked symlink (Linux) answer the realpath`
                    )
                  )
                ),
            { concurrency: 1, discard: true }
          )
        })
      )

      it.effect(
        "answers the repository directory itself for a bare repository",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | CommonDirFixture> {
          const git = yield* Git
          const fixture = yield* CommonDirFixture
          const fs = yield* FileSystem.FileSystem
          const commonDir23 = yield* git.commonDir(fixture.bare)
          const realPath43 = yield* fs.realPath(fixture.bare)
          strictEqual(commonDir23, realPath43)
        })
      )

      it.effect(
        "keeps a trailing space that belongs to the repository path",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | CommonDirFixture> {
          const git = yield* Git
          const fixture = yield* CommonDirFixture
          const fs = yield* FileSystem.FileSystem
          const answer = yield* git.commonDir(fixture.spaced)
          const realPath24 = yield* fs.realPath(fixture.spaced)
          strictEqual(answer, realPath24)
          assertTrue(Str.endsWith(" ")(answer))
        })
      )

      it.effect(
        "fails NotARepositoryError outside any repository",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | CommonDirFixture> {
          const git = yield* Git
          const fixture = yield* CommonDirFixture
          const failure = yield* failureOf(git.commonDir(fixture.outside))
          assert.instanceOf(failure, NotARepositoryError)
        })
      )

      it.effect(
        "worktreeList reports prunable once a linked worktree's directory is gone",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | CommonDirFixture> {
          const git = yield* Git
          const fixture = yield* CommonDirFixture
          const fs = yield* FileSystem.FileSystem
          const before = yield* git.worktreeList(fixture.main)
          deepStrictEqual(
            A.map(before, (entry) => entry.prunable),
            [false, false]
          )
          yield* fs.remove(fixture.worktree, { recursive: true })
          const after = yield* git.worktreeList(fixture.main)
          deepStrictEqual(
            A.map(after, (entry) => entry.prunable),
            [false, true]
          )
          assertSome(A.get(after, 1).pipe(O.flatMap((entry) => O.fromUndefinedOr(entry.branch))), "refs/heads/side")
        })
      )
    })
  }
)

/** Fixture D: a seed commit, a side branch, a commit that renames, deletes, modifies and adds, and a dirty tree. */
interface FixtureDShape {
  readonly c1Sha: string
  readonly c2Sha: string
  readonly dir: string
}

class FixtureD extends Context.Service<FixtureD, FixtureDShape>()(
  "@beep/git/test/integration/GitSurface.int.test/FixtureD"
) {}

const FixtureDLayer = Layer.effect(
  FixtureD,
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const dir: FixtureDShape["dir"] = yield* fs.makeTempDirectoryScoped({ prefix: "effected-git-dirty-d-" })

    const raw = (args: ReadonlyArray<string>) => runFixtureGit(dir, args)
    const commit = (message: string) => raw(["-c", "commit.gpgsign=false", "commit", "-m", message])

    yield* raw(["-c", "init.defaultBranch=main", "init"])
    yield* raw(["config", "user.email", "dirty-integration@example.com"])
    yield* raw(["config", "user.name", "Dirty Integration"])

    yield* fs.makeDirectory(path.join(dir, "src"), { recursive: true })
    yield* fs.makeDirectory(path.join(dir, "docs"), { recursive: true })
    yield* fs.writeFileString(path.join(dir, "src", "keep.ts"), "keep\n")
    yield* fs.writeFileString(path.join(dir, "src", "old.ts"), "one\n")
    yield* fs.writeFileString(path.join(dir, "docs", "gone.md"), "gone\n")
    yield* fs.writeFileString(path.join(dir, "README.md"), "readme\n")
    yield* fs.writeFileString(path.join(dir, "other.txt"), "other\n")
    yield* fs.writeFileString(path.join(dir, "a name.txt"), "spaced\n")
    yield* raw(["add", "-A"])
    yield* commit("c1: seed")
    const raw25 = yield* raw(["rev-parse", "HEAD"])
    const c1Sha: FixtureDShape["c1Sha"] = firstLine(raw25)

    yield* raw(["checkout", "-q", "-b", "side"])
    yield* fs.writeFileString(path.join(dir, "other.txt"), "side\n")
    yield* raw(["add", "-A"])
    yield* commit("side: other")
    yield* raw(["checkout", "-q", "main"])

    yield* raw(["mv", "src/old.ts", "src/new.ts"])
    yield* raw(["rm", "-q", "docs/gone.md"])
    yield* fs.writeFileString(path.join(dir, "README.md"), "readme two\n")
    yield* fs.writeFileString(path.join(dir, "src", "added.ts"), "added\n")
    yield* raw(["add", "-A"])
    yield* commit("c2: rename, delete, modify, add")
    const raw26 = yield* raw(["rev-parse", "HEAD"])
    const c2Sha: FixtureDShape["c2Sha"] = firstLine(raw26)

    yield* raw(["mv", "src/keep.ts", "src/kept.ts"])
    yield* fs.writeFileString(path.join(dir, "README.md"), "readme three\n")
    yield* fs.makeDirectory(path.join(dir, "loose"), { recursive: true })
    yield* fs.writeFileString(path.join(dir, "loose", "inner.txt"), "loose\n")
    return FixtureD.of({ c1Sha, c2Sha, dir })
  })
)

it.layer(liveGit(surfaceEnv), { timeout: "30 seconds" })(
  "Git surface — dirty-axis options and log name-status (fixture D)",
  (it) => {
    it.layer(FixtureDLayer, { timeout: "60 seconds" })((it) => {
      it.effect(
        "status --untracked-files=all names the file inside an untracked directory; the default collapses it",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureD> {
          const git = yield* Git
          const fixture = yield* FixtureD
          const status27 = yield* git.status(fixture.dir, {})
          const collapsed = A.map(status27, (entry) => entry.path)
          assert.include(collapsed, "loose/")
          assert.notInclude(collapsed, "loose/inner.txt")
          const status28 = yield* git.status(fixture.dir, { untrackedFiles: "all" })
          const expanded = A.map(status28, (entry) => entry.path)
          assert.include(expanded, "loose/inner.txt")
          assert.notInclude(expanded, "loose/")
          const status29 = yield* git.status(fixture.dir, { untrackedFiles: "no" })
          const none = A.map(status29, (entry) => entry.path)
          assert.notInclude(none, "loose/")
          assert.notInclude(none, "loose/inner.txt")
        })
      )

      it.effect(
        "status --no-renames turns the staged rename into D + A, where the default reports one R",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureD> {
          const git = yield* Git
          const fixture = yield* FixtureD
          const renamed = yield* git.status(fixture.dir, { pathspec: ["src"] })
          assert.deepStrictEqual(
            A.map(renamed, (entry) => [entry.x, entry.path, entry.origPath]),
            [["R", "src/kept.ts", "src/keep.ts"]]
          )
          const split = yield* git.status(fixture.dir, { noRenames: true, pathspec: ["src"] })
          assert.deepStrictEqual(
            A.map(split, (entry) => [entry.x, entry.path]),
            [
              ["D", "src/keep.ts"],
              ["A", "src/kept.ts"]
            ]
          )
        })
      )

      it.effect(
        "status accepts the global --no-optional-locks and --ignore-submodules against real git",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureD> {
          const git = yield* Git
          const fixture = yield* FixtureD
          const plain = yield* git.status(fixture.dir, {})
          const locked = yield* git.status(fixture.dir, { noOptionalLocks: true, ignoreSubmodules: "none" })
          deepStrictEqual(locked, plain)
        })
      )

      it.effect(
        "changedFiles diffFilter and noRenames select the deleted paths; pathspec scopes the range",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureD> {
          const git = yield* Git
          const fixture = yield* FixtureD
          const deleted = yield* git.changedFiles(fixture.dir, {
            base: fixture.c1Sha,
            head: fixture.c2Sha,
            diffFilter: "D"
          })
          deepStrictEqual(
            deleted,
            ["docs/gone.md"],
            "with rename detection on the moved file is R, so only the true deletion is D"
          )
          const split = yield* git.changedFiles(fixture.dir, {
            base: fixture.c1Sha,
            head: fixture.c2Sha,
            diffFilter: "D",
            noRenames: true
          })
          deepStrictEqual(
            A.sort(split, Str.Order),
            ["docs/gone.md", "src/old.ts"],
            "with rename detection off the moved file's OLD path is a deletion too"
          )
          const scoped = yield* git.changedFiles(fixture.dir, {
            base: fixture.c1Sha,
            head: fixture.c2Sha,
            pathspec: ["src"]
          })
          deepStrictEqual(A.sort(scoped, Str.Order), ["src/added.ts", "src/new.ts"])
        })
      )

      it.effect(
        "changedFiles and nameStatus twoDot compare the trees directly, where ... compares against the merge base",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureD> {
          const git = yield* Git
          const fixture = yield* FixtureD
          const mergeBase = yield* git.changedFiles(fixture.dir, { base: "side", head: "main" })
          assert.notInclude(
            mergeBase,
            "other.txt",
            "side...main is main's changes since the fork point; other.txt is side's own edit, so absent"
          )
          const trees = yield* git.changedFiles(fixture.dir, { base: "side", head: "main", twoDot: true })
          assert.include(trees, "other.txt", "side main compares the trees, which differ on other.txt as well")
          const statuses = yield* git.nameStatus(fixture.dir, { base: "side", head: "main", twoDot: true })
          assert.include(
            A.map(statuses, (entry) => entry.path),
            "other.txt"
          )
          const nameStatus30 = yield* git.nameStatus(fixture.dir, { base: "side", head: "main" })
          assert.notInclude(
            A.map(nameStatus30, (entry) => entry.path),
            "other.txt"
          )
        })
      )

      it.effect(
        "the working-tree trio honors pathspec, diffFilter, noRenames and head against the real tree",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureD> {
          const git = yield* Git
          const fixture = yield* FixtureD
          const unstagedChanges31 = yield* git.unstagedChanges(fixture.dir, {})
          deepStrictEqual(unstagedChanges31, ["README.md"])
          const unstagedChanges32 = yield* git.unstagedChanges(fixture.dir, { pathspec: ["src"] })
          deepStrictEqual(unstagedChanges32, [])
          const sinceC1 = yield* git.unstagedChanges(fixture.dir, {
            head: fixture.c1Sha,
            pathspec: ["src"],
            noRenames: true
          })
          deepStrictEqual(
            A.sort(sinceC1, Str.Order),
            ["src/added.ts", "src/keep.ts", "src/kept.ts", "src/new.ts", "src/old.ts"],
            "against c1 the working tree carries every change since, staged or not, under the pathspec"
          )
          const stagedChanges33 = yield* git.stagedChanges(fixture.dir, { diffFilter: "A", noRenames: true })
          deepStrictEqual(stagedChanges33, ["src/kept.ts"])
          const stagedChanges34 = yield* git.stagedChanges(fixture.dir, { diffFilter: "A" })
          deepStrictEqual(stagedChanges34, [])
          const untrackedFiles35 = yield* git.untrackedFiles(fixture.dir, { pathspec: ["loose"] })
          deepStrictEqual(untrackedFiles35, ["loose/inner.txt"])
          const untrackedFiles36 = yield* git.untrackedFiles(fixture.dir, { pathspec: ["src"] })
          deepStrictEqual(untrackedFiles36, [])
        })
      )

      it.effect(
        "a working-tree diff against a missing head fails UnknownRefError naming that head",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureD> {
          const git = yield* Git
          const fixture = yield* FixtureD
          const errors = yield* Effect.forEach(
            [git.unstagedChanges, git.stagedChanges],
            (diff) => failureOf(diff(fixture.dir, { head: "no-such-ref" })),
            { concurrency: 1 }
          )
          deepStrictEqual(
            A.map(errors, (error) => (UnknownRefError.is(error) ? O.some(error.ref) : O.none())),
            [O.some("no-such-ref"), O.some("no-such-ref")]
          )
        })
      )

      it.effect(
        "log --name-status types c2's rename, delete, modify and add, with the subject and derived paths",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureD> {
          const git = yield* Git
          const fixture = yield* FixtureD
          const log37 = yield* git.log(fixture.dir, LogOptions.make({ nameStatus: true, limit: 1 }))
          const c2 = A.head(log37).pipe(O.getOrThrow)
          strictEqual(c2.sha, fixture.c2Sha)
          strictEqual(c2.subject, "c2: rename, delete, modify, add")
          const changes = c2.changes
          assertDefined(changes)
          const byPath = (path: string) => A.findFirst(changes, (change) => change.path === path).pipe(O.getOrThrow)
          deepStrictEqual(
            byPath("src/new.ts"),
            NameStatusEntry.make({ status: "Renamed", oldPath: "src/old.ts", path: "src/new.ts", score: 100 })
          )
          deepStrictEqual(
            A.map(["docs/gone.md", "README.md", "src/added.ts"], (path) => byPath(path).status),
            ["Deleted", "Modified", "Added"]
          )
          const sortedPaths = A.sort(c2.paths, Str.Order)
          deepStrictEqual(sortedPaths, ["README.md", "docs/gone.md", "src/added.ts", "src/new.ts"])
          const log38 = yield* git.log(fixture.dir, LogOptions.make({ limit: 1 }))
          const nameOnly = A.head(log38).pipe(O.getOrThrow)
          strictEqual(nameOnly.subject, "c2: rename, delete, modify, add")
          assert.isUndefined(nameOnly.changes, "the same commit through --name-only: subject present, changes absent")
          deepStrictEqual(A.sort(nameOnly.paths, Str.Order), sortedPaths)
        })
      )

      it.effect(
        "log diffFilter=DR with findRenames and quotePath false keeps only the delete and the rename",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureD> {
          const git = yield* Git
          const fixture = yield* FixtureD
          const entries = yield* git.log(
            fixture.dir,
            LogOptions.make({ nameStatus: true, diffFilter: "DR", findRenames: 50, quotePath: false })
          )
          deepStrictEqual(
            A.map(entries, (entry) => entry.sha),
            [fixture.c2Sha],
            "c1 has no deletion or rename, so git drops it from the filtered walk entirely"
          )
          const filteredChanges = A.head(entries).pipe(O.getOrThrow).changes
          assertDefined(filteredChanges)
          assert.deepStrictEqual(
            A.map(filteredChanges, (change) => [change.status, change.oldPath, change.path]),
            [
              ["Deleted", undefined, "docs/gone.md"],
              ["Renamed", "src/old.ts", "src/new.ts"]
            ]
          )
          const seed = yield* git.log(fixture.dir, LogOptions.make({ nameStatus: true, paths: ["a name.txt"] }))
          deepStrictEqual(
            A.head(seed).pipe(O.getOrThrow).changes,
            [NameStatusEntry.make({ status: "Added", path: "a name.txt" })],
            "c1's seed, through the unfiltered walk, carries the spaced path raw"
          )
        })
      )

      it.effect(
        "log noRenames lists a move's source as a deletion and noWalk lists exactly the given commits",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureD> {
          const git = yield* Git
          const fixture = yield* FixtureD
          const deletions = yield* git.log(
            fixture.dir,
            LogOptions.make({ diffFilter: "D", noRenames: true, quotePath: false })
          )
          assert.deepStrictEqual(
            A.map(deletions, (entry) => [entry.sha, A.sort(entry.paths, Str.Order)]),
            [[fixture.c2Sha, ["docs/gone.md", "src/old.ts"]]],
            "with rename detection off, c2's move of src/old.ts reads as a deletion of its source"
          )
          const walked = yield* git.log(fixture.dir, LogOptions.make({ nameStatus: true, findRenames: 50 }))
          const listed = yield* git.log(
            fixture.dir,
            LogOptions.make({
              nameStatus: true,
              findRenames: 50,
              noWalk: true,
              revisions: [fixture.c1Sha, fixture.c2Sha]
            })
          )
          deepStrictEqual(
            A.map(listed, (entry) => entry.sha),
            [fixture.c1Sha, fixture.c2Sha],
            "noWalk lists the given commits in the given order, older first here, and no ancestor of either"
          )
          const walkedOldestFirst = A.reverse(walked)
          deepStrictEqual(
            A.map(listed, (entry) => entry.changes),
            A.map(walkedOldestFirst, (entry) => entry.changes),
            "each listed commit carries the changes the walk gives it"
          )
          const single = yield* git.log(
            fixture.dir,
            LogOptions.make({ nameStatus: true, noWalk: true, revisions: [fixture.c2Sha] })
          )
          deepStrictEqual(
            A.map(single, (entry) => entry.sha),
            [fixture.c2Sha]
          )
        })
      )

      it.effect(
        "lsTree fullTree lists the whole tree from a subdirectory cwd; currentBranch show-current agrees with abbrev-ref",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | FixtureD> {
          const git = yield* Git
          const fixture = yield* FixtureD
          const path = yield* Path.Path
          const sub = path.join(fixture.dir, "src")
          const lsTree39 = yield* git.lsTree(sub, fixture.c2Sha, {})
          const scoped = A.map(lsTree39, (entry) => entry.path)
          assert.notInclude(scoped, "README.md")
          const lsTree40 = yield* git.lsTree(sub, fixture.c2Sha, { fullTree: true })
          const whole = A.map(lsTree40, (entry) => entry.path)
          assert.include(whole, "README.md")
          assert.include(whole, "src/new.ts")
          const currentBranch41 = yield* git.currentBranch(fixture.dir, { mode: "show-current" })
          assertSome(currentBranch41, "main")
          const currentBranch42 = yield* git.currentBranch(fixture.dir, {})
          assertSome(currentBranch42, "main")
        })
      )
    })
  }
)
