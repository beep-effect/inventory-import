/**
 * The `Git` service against a real git binary and filesystem, beyond what the scripted spawner can show: a fixture
 * repository with branched history, a tag and a file well over any pipe buffer, plus a dirty repository, a clone,
 * notes and an ssh stand-in, each built once in its own temporary directory.
 *
 * @packageDocumentation
 */

import { assert, describe, it } from "@effect/vitest"
import { assertInclude, assertNone, assertSome, assertTrue, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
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
import * as ChildProcess from "effect/process/ChildProcess"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { Git } from "@beep/git/Git"
import { GitCommandError, GitCommandErrorKind, NotARepositoryError, UnknownRefError } from "@beep/git/GitError"
import { GitOptions, NoteWrite, NotesCommit } from "@beep/git/GitModels"

import type { OutputTooLarge } from "../../src/internal/run.ts"
import { runCollected } from "../../src/internal/run.ts"
import { isolatedConfigEnv, liveGit, runFixtureGit } from "../support/liveGit.ts"
import { failureOf } from "../support/results.ts"
import type { GitFailure } from "../support/scriptedGit.ts"

/** Every failure a live case can end in. */
type LiveFailure = GitFailure | PlatformError.PlatformError | OutputTooLarge

/** What every live case runs over. */
type Live = Git | FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope

/** The locale and prompt pins the service runs git under, so a raw run reads the same words. */
const servicePins: R.ReadonlyRecord<string, string> = { LC_ALL: "C", GIT_TERMINAL_PROMPT: "0" }

/** A size no pipe buffer holds, so a read of it proves the output is drained while git writes. */
const OVER_ANY_PIPE_BUFFER_BYTES = 1_500_000

/** The ceiling a raw run is collected under: the service's default. */
const rawCeiling = GitOptions.make({}).maxOutputBytes

/** The first line of git's output: a sha, a count or a one-line note, without the newline git ends it with. */
const firstLine = (output: string): string => pipe(output, Str.split("\n"), A.headNonEmpty)

const generateBigText = (size: number): string => {
  const line = "the quick brown fox jumps over the lazy dog\n"
  return pipe(line, Str.repeat(Math.ceil(size / line.length)), Str.slice(0, size))
}

/** The fixture repository: two commits on main, a branch off the first, a tag, and a third commit adding a big file. */
interface RepoFixtureShape {
  readonly bigContent: string
  readonly branchCommit: string
  readonly commit1: string
  readonly commit2: string
  readonly commit3: string
  readonly dir: string
  readonly forkPoint: string
  readonly tag: string
}

class RepoFixture extends Context.Service<RepoFixture, RepoFixtureShape>()(
  "@beep/git/test/integration/Git.int.test/RepoFixture"
) {}

const RepoFixtureLayer = Layer.effect(
  RepoFixture,
  Effect.gen(function* () {
    const git = yield* Git
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const dir: RepoFixtureShape["dir"] = yield* fs.makeTempDirectoryScoped({ prefix: "effected-git-int-" })
    const nonSurfaceGit = (args: ReadonlyArray<string>) => runFixtureGit(dir, args)

    yield* nonSurfaceGit(["-c", "init.defaultBranch=main", "init"])
    yield* nonSurfaceGit(["config", "user.email", "git-integration@example.com"])
    yield* nonSurfaceGit(["config", "user.name", "Git Integration"])

    yield* fs.writeFileString(path.join(dir, "a.txt"), "one\n")
    yield* fs.writeFileString(path.join(dir, "file with space.txt"), "space content\n")
    yield* fs.writeFileString(path.join(dir, "deleted.txt"), "will be deleted\n")
    yield* nonSurfaceGit(["add", "-A"])
    yield* nonSurfaceGit(["-c", "commit.gpgsign=false", "commit", "-m", "commit1"])
    const raw1 = yield* nonSurfaceGit(["rev-parse", "HEAD"])
    const commit1: RepoFixtureShape["commit1"] = firstLine(raw1)

    yield* nonSurfaceGit(["branch", "feature/git"])
    yield* git.checkout(dir, "feature/git", {}).pipe(Effect.orDie)
    yield* fs.writeFileString(path.join(dir, "feature.txt"), "feature content\n")
    yield* nonSurfaceGit(["add", "-A"])
    yield* nonSurfaceGit(["-c", "commit.gpgsign=false", "commit", "-m", "branch commit"])
    const raw2 = yield* nonSurfaceGit(["rev-parse", "HEAD"])
    const branchCommit: RepoFixtureShape["branchCommit"] = firstLine(raw2)

    yield* git.checkout(dir, "main", {}).pipe(Effect.orDie)
    yield* fs.writeFileString(path.join(dir, "a.txt"), "two\n")
    yield* fs.remove(path.join(dir, "deleted.txt"))
    yield* nonSurfaceGit(["add", "-A"])
    yield* nonSurfaceGit(["-c", "commit.gpgsign=false", "commit", "-m", "commit2"])
    const raw3 = yield* nonSurfaceGit(["rev-parse", "HEAD"])
    const commit2: RepoFixtureShape["commit2"] = firstLine(raw3)

    const tag: RepoFixtureShape["tag"] = "v1.0.0"
    yield* nonSurfaceGit(["tag", tag, commit2])

    const bigContent: RepoFixtureShape["bigContent"] = generateBigText(OVER_ANY_PIPE_BUFFER_BYTES)
    yield* fs.writeFileString(path.join(dir, "big.txt"), bigContent)
    yield* nonSurfaceGit(["add", "-A"])
    yield* nonSurfaceGit(["-c", "commit.gpgsign=false", "commit", "-m", "commit3: add big file"])
    const raw4 = yield* nonSurfaceGit(["rev-parse", "HEAD"])
    const commit3: RepoFixtureShape["commit3"] = firstLine(raw4)

    const raw5 = yield* nonSurfaceGit(["merge-base", "main", "feature/git"])
    const forkPoint: RepoFixtureShape["forkPoint"] = firstLine(raw5)

    return RepoFixture.of({ bigContent, branchCommit, commit1, commit2, commit3, dir, forkPoint, tag })
  })
)

/** A repository with a modified, a nested modified, a staged and an untracked file, and `diff.relative` set. */
interface DirtyRepoShape {
  readonly dir: string
}

class DirtyRepo extends Context.Service<DirtyRepo, DirtyRepoShape>()(
  "@beep/git/test/integration/Git.int.test/DirtyRepo"
) {}

const DirtyRepoLayer = Layer.effect(
  DirtyRepo,
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const dir: DirtyRepoShape["dir"] = yield* fs.makeTempDirectoryScoped({ prefix: "effected-git-int-dirty-" })
    const raw = (args: ReadonlyArray<string>) => runFixtureGit(dir, args)
    yield* raw(["-c", "init.defaultBranch=main", "init"])
    yield* raw(["config", "user.email", "git-integration@example.com"])
    yield* raw(["config", "user.name", "Git Integration"])
    yield* raw(["config", "diff.relative", "true"])
    yield* fs.writeFileString(path.join(dir, "tracked.txt"), "one\n")
    yield* fs.makeDirectory(path.join(dir, "pkg"), { recursive: true })
    yield* fs.writeFileString(path.join(dir, "pkg", "mod.txt"), "one\n")
    yield* raw(["add", "-A"])
    yield* raw(["-c", "commit.gpgsign=false", "commit", "-m", "base"])
    yield* fs.writeFileString(path.join(dir, "tracked.txt"), "two\n")
    yield* fs.writeFileString(path.join(dir, "pkg", "mod.txt"), "two\n")
    yield* fs.writeFileString(path.join(dir, "staged.txt"), "new\n")
    yield* raw(["add", "staged.txt"])
    yield* fs.writeFileString(path.join(dir, "untracked.txt"), "loose\n")
    return DirtyRepo.of({ dir })
  })
)

/** A clone of the fixture repository, for a case that moves HEAD. */
interface CloneRepoShape {
  readonly dir: string
}

class CloneRepo extends Context.Service<CloneRepo, CloneRepoShape>()(
  "@beep/git/test/integration/Git.int.test/CloneRepo"
) {}

const CloneRepoLayer = Layer.effect(
  CloneRepo,
  Effect.gen(function* () {
    const fixture = yield* RepoFixture
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const dir: CloneRepoShape["dir"] = yield* fs.makeTempDirectoryScoped({ prefix: "effected-git-int-clone-" })
    yield* runFixtureGit(path.dirname(dir), ["clone", fixture.dir, dir])
    return CloneRepo.of({ dir })
  })
)

/** A stand-in for ssh, named `ssh` so git treats it as OpenSSH, that writes its argv to a log and fails. */
interface SshStandInShape {
  readonly argvLog: string
  readonly dir: string
  readonly program: string
}

class SshStandIn extends Context.Service<SshStandIn, SshStandInShape>()(
  "@beep/git/test/integration/Git.int.test/SshStandIn"
) {}

const SshStandInLayer = Layer.effect(
  SshStandIn,
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const dir: SshStandInShape["dir"] = yield* fs.makeTempDirectoryScoped({ prefix: "effected-git-ssh-" })
    const argvLog: SshStandInShape["argvLog"] = path.join(dir, "argv.txt")
    const program: SshStandInShape["program"] = path.join(dir, "ssh")
    yield* fs.writeFileString(program, `#!/bin/sh\nprintf '%s\\n' "$@" >> "${argvLog}"\nexit 1\n`, { mode: 0o755 })
    return SshStandIn.of({ argvLog, dir, program })
  })
)

/** A configuration naming the stand-in as the caller's own `GIT_SSH_COMMAND`. */
const SshConfig = Layer.effect(
  ConfigProvider.ConfigProvider,
  Effect.gen(function* () {
    const standIn = yield* SshStandIn
    return ConfigProvider.fromEnvRecord({ GIT_SSH_COMMAND: standIn.program })
  })
)

/** A fresh `Git` service that reads the stand-in from its configuration, beside the stand-in. */
const SshGitLayer = Layer.fresh(Git.layer).pipe(Layer.provide(SshConfig), Layer.provideMerge(SshStandInLayer))

it.layer(RepoFixtureLayer.pipe(Layer.provideMerge(liveGit(isolatedConfigEnv))), { timeout: "30 seconds" })(
  "Git against a real git binary and filesystem, beyond the scripted spawner",
  (it) => {
    it.effect(
      "show at both commits: changed content differs",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | RepoFixture> {
        const git = yield* Git
        const fixture = yield* RepoFixture
        const atCommit1 = yield* git.show(fixture.dir, fixture.commit1, "a.txt")
        const atCommit2 = yield* git.show(fixture.dir, fixture.commit2, "a.txt")
        assertSome(atCommit1, "one\n")
        assertSome(atCommit2, "two\n")
        assert.notDeepEqual(atCommit1, atCommit2)
      })
    )

    it.effect(
      "show of a file deleted at the later ref resolves Option.none",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | RepoFixture> {
        const git = yield* Git
        const fixture = yield* RepoFixture
        const beforeDeletion = yield* git.show(fixture.dir, fixture.commit1, "deleted.txt")
        const afterDeletion = yield* git.show(fixture.dir, fixture.commit2, "deleted.txt")
        assertSome(beforeDeletion, "will be deleted\n")
        assertNone(afterDeletion)
      })
    )

    it.effect(
      "show of the index resolves Option.none for a path removed from it or never added",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | RepoFixture> {
        const git = yield* Git
        const fixture = yield* RepoFixture
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const tracked = yield* git.show(fixture.dir, "", "a.txt")
        const removed = yield* git.show(fixture.dir, "", "deleted.txt")
        assertSome(tracked, "two\n")
        assertNone(removed)
        const onDisk = path.join(fixture.dir, "untracked.txt")
        yield* Effect.acquireUseRelease(
          fs.writeFileString(onDisk, "present on disk but not in the index\n"),
          () => git.show(fixture.dir, "", "untracked.txt").pipe(Effect.map(assertNone)),
          () => fs.remove(onDisk).pipe(Effect.orDie)
        )
      })
    )

    it.effect(
      "show recognizes missing paths after Git configuration warnings",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | RepoFixture> {
        const git = yield* Git
        const fixture = yield* RepoFixture
        const command = ChildProcess.setCwd(
          ChildProcess.make("git", ["show", `${fixture.commit1}:missing.txt`], { env: servicePins, extendEnv: true }),
          fixture.dir
        )
        const warned = Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          LiveFailure,
          Git | ChildProcessSpawner.ChildProcessSpawner
        > {
          const raw = yield* runCollected(command, rawCeiling)
          strictEqual(raw.exitCode, 128)
          assertTrue(Str.startsWith("warning: core.fsyncObjectFiles is deprecated")(raw.stderr))
          assertTrue(Str.includes("\nfatal: path 'missing.txt' does not exist in")(raw.stderr))
          yield* Effect.forEach(
            ["missing.txt", "unknown revision", "prefix\nnot a git repository"],
            (path) => git.show(fixture.dir, fixture.commit1, path).pipe(Effect.map(assertNone)),
            { concurrency: 1, discard: true }
          )
        })
        yield* Effect.acquireUseRelease(
          runFixtureGit(fixture.dir, ["config", "--local", "core.fsyncObjectFiles", "true"]),
          warned,
          () => runFixtureGit(fixture.dir, ["config", "--local", "--unset", "core.fsyncObjectFiles"])
        )
      })
    )

    it.effect(
      "show keeps diagnostic-like missing filenames in the absent-at-ref case",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | RepoFixture> {
        const git = yield* Git
        const fixture = yield* RepoFixture
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        yield* Effect.forEach(
          A.make(
            "not a git repository",
            "unknown revision",
            "bad revision",
            "Not a valid object name",
            "invalid object name",
            "couldn't find remote ref",
            "prefix\nnot a git repository"
          ),
          (file) => git.show(fixture.dir, fixture.commit1, file).pipe(Effect.map(assertNone)),
          { concurrency: 1, discard: true }
        )
        const onDisk = path.join(fixture.dir, "unknown revision")
        yield* Effect.acquireUseRelease(
          fs.writeFileString(onDisk, "present on disk but not committed\n"),
          () => git.show(fixture.dir, fixture.commit1, "unknown revision").pipe(Effect.map(assertNone)),
          () => fs.remove(onDisk).pipe(Effect.orDie)
        )
      })
    )

    it.effect(
      "show does not turn an invalid ref containing absence wording into a missing file",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | RepoFixture> {
        const git = yield* Git
        const fixture = yield* RepoFixture
        const failures = yield* Effect.forEach(
          ["does not exist in", "missing\nfatal: path 'spoof' does not exist in 'HEAD'"],
          (ref) => git.show(fixture.dir, ref, "a.txt").pipe(failureOf),
          { concurrency: 1 }
        )
        assertTrue(A.every(failures, UnknownRefError.is))
      })
    )

    it.effect(
      "lsTree includes the space-path entry",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | RepoFixture> {
        const git = yield* Git
        const fixture = yield* RepoFixture
        const entries = yield* git.lsTree(fixture.dir, fixture.commit1, {})
        const spaced = A.findFirst(entries, (entry) => entry.path === "file with space.txt")
        assertSome(
          O.map(spaced, (entry) => entry.type),
          "blob"
        )
        assertTrue(spaced.pipe(O.exists((entry) => /^[0-9a-f]{40}$/.test(entry.oid))))
      })
    )

    it.effect(
      "refExists: true for the tag, false for a bogus ref",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | RepoFixture> {
        const git = yield* Git
        const fixture = yield* RepoFixture
        const refExists6 = yield* git.refExists(fixture.dir, "v1.0.0")
        assertTrue(refExists6)
        const refExists7 = yield* git.refExists(fixture.dir, "no-such-branch")
        assert.isFalse(refExists7, "a real nonexistent branch resolves Success(false), never a defect")
      })
    )

    it.effect(
      "mergeBase on branched history equals the fork-point SHA captured during setup",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | RepoFixture> {
        const git = yield* Git
        const fixture = yield* RepoFixture
        const base = yield* git.mergeBase(fixture.dir, "main", "feature/git")
        strictEqual(base, fixture.forkPoint)
        strictEqual(base, fixture.commit1)
        const probeSiblingWrapsSameSha = yield* git.mergeBaseOption(fixture.dir, "main", "feature/git")
        assertSome(probeSiblingWrapsSameSha, fixture.forkPoint)
      })
    )

    it.effect(
      "isAncestor reads reachability from the exit code: fork point yes, branch tip into main no",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | RepoFixture> {
        const git = yield* Git
        const fixture = yield* RepoFixture
        const isAncestor8 = yield* git.isAncestor(fixture.dir, fixture.commit1, fixture.branchCommit)
        assertTrue(isAncestor8)
        const isAncestor9 = yield* git.isAncestor(fixture.dir, fixture.commit1, "main")
        assertTrue(isAncestor9)
        const commitIsItsOwnAncestor = yield* git.isAncestor(fixture.dir, fixture.commit2, fixture.commit2)
        assertTrue(commitIsItsOwnAncestor)
        const isAncestor11 = yield* git.isAncestor(fixture.dir, fixture.branchCommit, "main")
        assert.isFalse(isAncestor11)
        const isAncestor12 = yield* git.isAncestor(fixture.dir, fixture.commit2, "feature/git")
        assert.isFalse(isAncestor12)
        const unknown = yield* failureOf(git.isAncestor(fixture.dir, Str.repeat(40)("0"), "main"))
        assert.instanceOf(unknown, UnknownRefError)
      })
    )

    it.effect(
      "worktreePrune drops the registration of a linked worktree whose directory was removed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | RepoFixture> {
        const git = yield* Git
        const fixture = yield* RepoFixture
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const parent = yield* fs.makeTempDirectoryScoped({ prefix: "effected-git-prune-" })
        const linked = path.join(parent, "linked")
        yield* git.worktreeAdd(fixture.dir, linked, { ref: fixture.commit1, detach: true })
        const realLinked = yield* fs.realPath(linked)
        const before = yield* git.worktreeList(fixture.dir)
        assertTrue(A.some(before, (entry) => entry.path === realLinked))
        yield* fs.remove(linked, { recursive: true })
        yield* git.worktreePrune(fixture.dir)
        const after = yield* git.worktreeList(fixture.dir)
        assert.isFalse(A.some(after, (entry) => entry.path === realLinked))
      })
    )

    it.effect(
      "worktreeLock keeps a missing worktree's registration through prune until worktreeUnlock",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | RepoFixture> {
        const git = yield* Git
        const fixture = yield* RepoFixture
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const parent = yield* fs.makeTempDirectoryScoped({ prefix: "effected-git-lock-" })
        const linked = path.join(parent, "linked")
        yield* git.worktreeAdd(fixture.dir, linked, { ref: fixture.commit1, detach: true })
        const realLinked = yield* fs.realPath(linked)
        yield* git.worktreeLock(fixture.dir, linked, { reason: "fenced" })
        yield* fs.rename(linked, `${linked}.aside`)
        yield* git.worktreePrune(fixture.dir)
        const locked = yield* git.worktreeList(fixture.dir)
        const lockedEntry = A.findFirst(locked, (entry) => entry.path === realLinked)
        assertSome(
          O.flatMap(lockedEntry, (entry) => O.fromUndefinedOr(entry.locked)),
          "fenced"
        )
        yield* git.worktreeUnlock(fixture.dir, linked)
        yield* git.worktreePrune(fixture.dir)
        const after = yield* git.worktreeList(fixture.dir)
        assert.isFalse(A.some(after, (entry) => entry.path === realLinked))
      })
    )

    it.effect(
      "changedFiles across the two commits names exactly the changed and deleted files",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | RepoFixture> {
        const git = yield* Git
        const fixture = yield* RepoFixture
        const changed = yield* git.changedFiles(fixture.dir, { base: fixture.commit1, head: fixture.commit2 })
        assert.deepStrictEqual(A.sort(changed, Str.Order), ["a.txt", "deleted.txt"])
      })
    )

    it.effect(
      "revParse of the tag resolves a 40-char SHA equal to commit2",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | RepoFixture> {
        const git = yield* Git
        const fixture = yield* RepoFixture
        const resolved = yield* git.revParse(fixture.dir, "v1.0.0", {})
        assert.match(resolved, /^[0-9a-f]{40}$/)
        strictEqual(resolved, fixture.commit2)
      })
    )

    it.effect(
      "show round-trips a file well over pipe-buffer size — content fidelity, not the concurrency guard",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | RepoFixture> {
        const git = yield* Git
        const fixture = yield* RepoFixture
        const shown = yield* git.show(fixture.dir, fixture.commit3, "big.txt")
        assertSome(shown, fixture.bigContent)
        const content = shown.value
        strictEqual(content.length, fixture.bigContent.length)
        strictEqual(Str.slice(0, 200)(content), Str.slice(0, 200)(fixture.bigContent))
        strictEqual(Str.slice(-200)(content), Str.slice(-200)(fixture.bigContent))
        strictEqual(
          content,
          fixture.bigContent,
          "stdout is index 0 of runCollected's Effect.all, so even a sequential collector drains this one-stream read"
        )
      }),
      10_000
    )

    it.effect(
      "show of big.txt under a 64 KiB maxOutputBytes fails kind truncated without deadlocking; the default succeeds",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | RepoFixture> {
        const fixture = yield* RepoFixture
        const bounded = yield* Git.makeWith(GitOptions.make({ maxOutputBytes: 64 * 1024 }))
        const failure = yield* failureOf(bounded.show(fixture.dir, fixture.commit3, "big.txt"))
        assertTrue(GitCommandError.is(failure))
        assertTrue(
          GitCommandErrorKind.is.Truncated(failure.kind),
          "past the ceiling the collector kills the child and fails typed, never deadlocking on a half-drained pipe"
        )
        assertInclude(failure.detail, "stdout")
        assertInclude(failure.detail, `${64 * 1024} byte`)
        const git = yield* Git
        const show13 = yield* git.show(fixture.dir, fixture.commit3, "big.txt")
        assertSome(show13, fixture.bigContent)
      }),
      10_000
    )

    it.effect(
      "revParse: quiet and plain forms both classify a real nonexistent ref as UnknownRefError",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | RepoFixture> {
        const git = yield* Git
        const fixture = yield* RepoFixture
        const quiet = yield* failureOf(git.revParse(fixture.dir, "refs/heads/does-not-exist", { quiet: true }))
        assertTrue(UnknownRefError.is(quiet))
        strictEqual(quiet.ref, "refs/heads/does-not-exist")
        const loud = yield* failureOf(git.revParse(fixture.dir, "refs/heads/does-not-exist", {}))
        assert.instanceOf(loud, UnknownRefError)
        const tagPeeledToCommit = yield* git.revParse(fixture.dir, fixture.tag, { peel: "commit", quiet: true })
        strictEqual(tagPeeledToCommit, fixture.commit2)
      })
    )

    it.effect(
      "runCollected drains stdout and stderr concurrently under simultaneous backpressure on both pipes",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live> {
        const result = yield* runCollected(
          ChildProcess.make("sh", [
            "-c",
            "head -c 2000000 /dev/zero | tr '\\0' 'e' >&2; head -c 2000000 /dev/zero | tr '\\0' 'o'"
          ]),
          rawCeiling
        )
        strictEqual(
          result.exitCode,
          0,
          "stderr fills first while a sequential collector would wait on stdout: only concurrent draining completes"
        )
        strictEqual(result.stdout.length, 2_000_000)
        strictEqual(result.stderr.length, 2_000_000)
        assertSome(pipe(result.stdout, Str.charAt(0)), "o")
        assertSome(pipe(result.stderr, Str.charAt(0)), "e")
      }),
      15_000
    )

    it.layer(DirtyRepoLayer, { timeout: "30 seconds" })("workingChanges, in its own dirty repository", (it) => {
      it.effect(
        "relative:true reports cwd-relative paths from the repo root (--relative honored)",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | DirtyRepo> {
          const git = yield* Git
          const dirty = yield* DirtyRepo
          const changed = yield* git.workingChanges(dirty.dir, { relative: true })
          assert.deepStrictEqual(A.sort(changed, Str.Order), [
            "pkg/mod.txt",
            "staged.txt",
            "tracked.txt",
            "untracked.txt"
          ])
        })
      )

      it.effect(
        "relative:false from a NESTED cwd stays repo-root-relative despite diff.relative=true (--no-relative overrides the config)",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | DirtyRepo> {
          const git = yield* Git
          const dirty = yield* DirtyRepo
          const path = yield* Path.Path
          const changed = yield* git.workingChanges(path.join(dirty.dir, "pkg"), { relative: false })
          assert.deepStrictEqual(
            A.sort(changed, Str.Order),
            ["pkg/mod.txt", "staged.txt", "tracked.txt"],
            "--no-relative keeps the diffs repo-wide and repo-root-spelled from pkg/, where an inherited diff.relative would leave a lone mod.txt; untracked.txt is absent because ls-files is cwd-scoped"
          )
        })
      )
    })

    it.layer(CloneRepoLayer, { timeout: "30 seconds" })("checkout, in its own clone", (it) => {
      it.effect(
        "checkout moves HEAD, verified via revParse",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | RepoFixture | CloneRepo> {
          const git = yield* Git
          const fixture = yield* RepoFixture
          const clone = yield* CloneRepo
          const before = yield* git.revParse(clone.dir, "HEAD", {})
          strictEqual(before, fixture.commit3, "a fresh clone checks out the default branch, main, at commit3")

          yield* git.checkout(clone.dir, fixture.branchCommit, {})

          const after = yield* git.revParse(clone.dir, "HEAD", {})
          strictEqual(after, fixture.branchCommit)
          assert.notStrictEqual(after, before)
        })
      )
    })

    describe("notes reads, in their own repository", () => {
      it.effect(
        "notesList is empty for a missing ref and hashObject matches the stored note blob",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live> {
          const git = yield* Git
          const fs = yield* FileSystem.FileSystem
          const dir = yield* fs.makeTempDirectoryScoped({ prefix: "effected-git-int-notes-" })
          const raw = (args: ReadonlyArray<string>) => runFixtureGit(dir, args)
          yield* raw(["-c", "init.defaultBranch=main", "init"])
          yield* raw(["config", "user.email", "git-integration@example.com"])
          yield* raw(["config", "user.name", "Git Integration"])
          yield* raw(["-c", "commit.gpgsign=false", "commit", "--allow-empty", "-m", "saving"])
          const head = yield* raw(["rev-parse", "HEAD"])
          const commit = firstLine(head)

          const before = yield* git.notesList(dir, "refs/notes/history")
          assert.deepStrictEqual(before, [])
          const published = yield* git.refExists(dir, "refs/notes/history")
          assert.isFalse(published)

          const body = "chore(repo): checkpoint work\n\nBody line.\n"
          yield* raw(["notes", "--ref=refs/notes/history", "add", "-m", "chore(repo): checkpoint work\n\nBody line."])
          const after = yield* git.notesList(dir, "refs/notes/history")
          const expected = yield* git.hashObject(dir, body)
          assert.deepStrictEqual(
            A.map(after, (entry) => [entry.note, entry.object]),
            [[expected, commit]]
          )
        })
      )
    })

    describe("replaceNotes, in its own repository", () => {
      it.effect(
        "matches git notes' own fan-out tree, is shown by git log, and is reproducible",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live> {
          const git = yield* Git
          const fs = yield* FileSystem.FileSystem
          const dir = yield* fs.makeTempDirectoryScoped({ prefix: "effected-git-int-replace-notes-" })
          const raw = (args: ReadonlyArray<string>) => runFixtureGit(dir, args)
          yield* raw(["-c", "init.defaultBranch=main", "init"])
          yield* raw(["config", "user.email", "git-integration@example.com"])
          yield* raw(["config", "user.name", "Git Integration"])
          const notesPastFanOut = 300
          yield* Effect.forEach(
            A.range(1, notesPastFanOut),
            (index) => raw(["-c", "commit.gpgsign=false", "commit", "--allow-empty", "-q", "-m", `c${index}`]),
            { concurrency: 1, discard: true }
          )
          const listed = yield* raw(["rev-list", "main"])
          const commits = pipe(listed, Str.split("\n"), A.filter(Str.isNonEmpty))
          const notes = A.map(commits, (object) => NoteWrite.make({ object, body: `fix: note for ${object}\n` }))
          yield* Effect.forEach(
            notes,
            (note) => raw(["notes", "--ref=refs/notes/reference", "add", "-m", firstLine(note.body), note.object]),
            { concurrency: 1, discard: true }
          )
          const metadata = NotesCommit.make({
            message: "notes: project the map",
            name: "beep history notes",
            email: "noreply@beep-effect.com",
            timestamp: 1793923200
          })

          const first = yield* git.replaceNotes(dir, "refs/notes/history", notes, metadata)
          const tree = yield* git.revParse(dir, "refs/notes/history^{tree}", {})
          const reference = yield* git.revParse(dir, "refs/notes/reference^{tree}", {})
          strictEqual(tree, reference)
          const topLevel = yield* raw(["ls-tree", "refs/notes/history"])
          assertTrue(
            Str.startsWith("040000 tree")(topLevel),
            "past the fan-out point git notes splits the tree into ab/cdef… directories"
          )

          const second = yield* git.replaceNotes(dir, "refs/notes/history", A.reverse(notes), metadata)
          yield* raw(["update-ref", "refs/notes/history", "refs/notes/reference"])
          const third = yield* git.replaceNotes(dir, "refs/notes/history", notes, metadata)
          strictEqual(second, first, "a second run lands on the same commit")
          strictEqual(third, first, "a run over a ref that held something else lands on the same commit")
          const parents = yield* raw(["rev-list", "--count", "refs/notes/history"])
          strictEqual(firstLine(parents), "1")

          const head = pipe(listed, Str.split("\n"), A.headNonEmpty)
          const shown = yield* raw(["log", "-1", "--notes=history", "--format=%N", head])
          strictEqual(shown, `fix: note for ${head}\n\n`)
          const listedNotes = yield* git.notesList(dir, "refs/notes/history")
          strictEqual(listedNotes.length, notesPastFanOut)
        })
      )
    })

    describe("an empty directory is not a repository", () => {
      it.effect(
        "revParse fails with NotARepositoryError",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live> {
          const git = yield* Git
          const fs = yield* FileSystem.FileSystem
          const emptyDir = yield* fs.makeTempDirectoryScoped({ prefix: "effected-git-int-empty-" })
          const failure = yield* failureOf(git.revParse(emptyDir, "HEAD", {}))
          assert.instanceOf(failure, NotARepositoryError)
        })
      )

      it.effect(
        "refExists fails with NotARepositoryError, never silently false",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live> {
          const git = yield* Git
          const fs = yield* FileSystem.FileSystem
          const emptyDir = yield* fs.makeTempDirectoryScoped({ prefix: "effected-git-int-empty-" })
          const failure = yield* failureOf(git.refExists(emptyDir, "HEAD"))
          assert.instanceOf(failure, NotARepositoryError)
        })
      )
    })

    it.layer(SshGitLayer, { timeout: "30 seconds" })("ssh pins reach a real git invocation (#670)", (it) => {
      it.effect(
        "appends BatchMode to the caller's own GIT_SSH_COMMAND",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, LiveFailure, Live | SshStandIn> {
          const git = yield* Git
          const standIn = yield* SshStandIn
          const failedLsRemoteViaStandIn = yield* Effect.isFailure(
            git.lsRemote(standIn.dir, "ssh://git@example.invalid/repo.git", {})
          )
          assertTrue(failedLsRemoteViaStandIn)
          const fs = yield* FileSystem.FileSystem
          const recorded = yield* fs.readFileString(standIn.argvLog, "utf8")
          const argv = pipe(recorded, Str.split("\n"), A.filter(Str.isNonEmpty))
          const pinned = A.some(
            argv,
            (token, index) => token === "-o" && A.get(argv, index + 1).pipe(O.contains("BatchMode=yes"))
          )
          assertTrue(
            pinned,
            `the mock proves the pin is computed; the stand-in is named ssh because only an OpenSSH basename gets it, and a REAL git must hand "-o BatchMode=yes" to ssh, got: ${A.join(argv, " ")}`
          )
        })
      )
    })
  }
)
