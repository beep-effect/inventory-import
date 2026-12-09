/**
 * A rule run on a small repository written to a real temporary folder (decision T8): the files a test names, a root
 * package.json with workspaces unless the test writes its own, the Repo service pointed at one of its folders, a
 * fixed host for a check's widths (`testHost`), and a recorder of check runs that records nothing.
 * A test builds its repository per case, so its services are built here, for that case, and not once per file.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { UnknownValue } from "@beep/schema/Wire"

import type { RepoError } from "../../src/Cli.errors.ts"
import { Repo } from "../../src/Repo.service.ts"
import { Stream } from "../../src/Report.schema.ts"
import { CacheEnvironment, CacheInputs, MachineFile, TokenReading } from "../../src/commands/Cache/TurboCache.schema.ts"
import { TurboCache } from "../../src/commands/Cache/TurboCache.service.ts"
import { CheckRecorder } from "../../src/commands/Check/CheckRecorder.service.ts"
import { HostReadings } from "../../src/commands/Check/HostBudget.schema.ts"
import { HostBudget } from "../../src/commands/Check/HostBudget.service.ts"
import { ProcessMeter } from "../../src/commands/Check/ProcessMeter.service.ts"
import { ProcessTable } from "../../src/commands/Check/ProcessTable.service.ts"

/**
 * The host every test's check runs on, whatever machine runs the test: four CPUs, 16 GiB, no variable and no budget
 * file, so a turbo run is two tasks at once with one vitest worker each. A test of the widths provides its own.
 */
export const testHost = HostReadings.make({
  turboVariable: O.none(),
  vitestVariable: O.none(),
  file: O.none(),
  cpus: 4,
  memoryBytes: 16 * 1024 ** 3
})

/**
 * The cache every test's turbo run is planned with: CI's, so the runner adds nothing and reads nothing of the host. A
 * test of the cache's plan provides its own.
 */
export const testCache = TurboCache.layerOf({
  inputs: CacheInputs.make({
    environment: CacheEnvironment.make({
      ci: true,
      turboCache: O.none(),
      turboCacheDir: O.none(),
      api: O.none(),
      team: O.none(),
      token: O.none(),
      home: O.none(),
      configHome: O.none()
    }),
    machine: MachineFile.cases.Absent.make({ file: O.none() }),
    args: [],
    pins: [],
    reading: TokenReading.cases.NotAsked.make({})
  }),
  reading: TokenReading.cases.NotAsked.make({})
})

/** File contents by path from the repository's root. */
export type Tree = Readonly<Record<string, string>>

/** JSON text for a file in a tree, written before any Effect runs: a value a test gives is always JSON. */
/** A law's ledger file, for a test of a law that has one: a law with none has "", which no test writes. */
export const ledgerOf = (spec: { readonly ledger: O.Option<string> }): string => O.getOrElse(spec.ledger, () => "")

export const json = (value: unknown): string => UnknownValue.FromJson.encodeUnknownResult(value).pipe(Result.getOrThrow)

/** What a rule may ask for: the repository, and a process of its own. */
type Rule<A, E, R> = Effect.Effect<A, E, R>
/** The result of running an Effect in the temporary repository. */
export type TreeResult<A, E, R> = Effect.Effect<
  A,
  E | RepoError,
  Exclude<
    Exclude<
      R,
      Repo | HostBudget | TurboCache | CheckRecorder | ProcessMeter | ProcessTable | NodeServices.NodeServices
    >,
    Scope.Scope
  >
>

/**
 * Runs `rule` in a repository holding `tree`, started in `cwd` (a path from its root; the root by default). A rule may
 * start a process of its own too.
 */
export const inTree: {
  <A, E, R>(rule: Rule<A, E, R>, cwd?: string): (tree: Tree) => TreeResult<A, E, R>
  <A, E, R>(tree: Tree, rule: Rule<A, E, R>, cwd?: string): TreeResult<A, E, R>
} = dual(
  (args) => !Effect.isEffect(args[0]),
  Effect.fnUntraced(function* <A, E, R>(
    tree: Tree,
    rule: Rule<A, E, R>,
    cwd = "."
  ): Effect.fn.Return<
    A,
    E | RepoError,
    | Scope.Scope
    | Exclude<
        R,
        Repo | HostBudget | TurboCache | CheckRecorder | ProcessMeter | ProcessTable | NodeServices.NodeServices
      >
  > {
    const platform = yield* Layer.build(NodeServices.layer)
    const fs = Context.get(platform, FileSystem.FileSystem)
    const path = Context.get(platform, Path.Path)
    const root = yield* fs.makeTempDirectoryScoped({ prefix: "repo-cli-" }).pipe(Effect.orDie)
    const files = { "package.json": json({ name: "root", workspaces: ["packages/*"] }), ...tree }
    yield* Effect.forEach(
      R.toEntries(files),
      ([file, content]) =>
        fs
          .makeDirectory(path.dirname(path.join(root, file)), { recursive: true })
          .pipe(Effect.andThen(fs.writeFileString(path.join(root, file), content)), Effect.orDie),
      { concurrency: 1, discard: true }
    )
    const repository = yield* Layer.build(
      Repo.layer({ cwd: path.join(root, cwd) }).pipe(Layer.provide(Digest.layerWebCrypto))
    ).pipe(Effect.provideContext(platform))
    const host = yield* Layer.build(HostBudget.layerOf(testHost))
    const cache = yield* Layer.build(testCache)
    // A command that records runs as it is and prints no record line: the recorder's own tests give it a folder.
    const recorder = yield* Layer.build(CheckRecorder.layerNone)
    // A meter that measures nothing, and a process table over a /proc the tree does not have: no test reads the host's.
    const processes = yield* Layer.build(
      Layer.mergeAll(ProcessMeter.layerNone, ProcessTable.layerAt({ procRoot: path.join(root, ".no-proc"), self: 1 }))
    ).pipe(Effect.provideContext(platform))
    return yield* Effect.provideContext(rule, Context.mergeAll(platform, repository, host, cache, recorder, processes))
  }, Effect.scoped)
)

/** Replaces the process runner for a case while preserving the temporary repository's other services. */
export const repoRunLayer = (
  run: (...input: Parameters<Repo["Service"]["run"]>) => ReturnType<Repo["Service"]["run"]>
) =>
  Repo.pipe(
    Effect.map((repo) =>
      Repo.of({
        ...repo,
        run: dual((args) => P.isString(args[0]), run)
      })
    ),
    Layer.effect(Repo)
  )

/** The word a test writes before a line for the stream it goes to. */
export const streamWord: (to: Stream) => string = Stream.match({ Out: () => "out", Err: () => "err" })

/** A report's lines as plain text, each with the stream it goes to. */
export const printed = (report: { readonly lines: ReadonlyArray<{ readonly to: Stream; readonly text: string }> }) =>
  A.map(report.lines, (line) => `${streamWord(line.to)}: ${line.text}`)

/**
 * Makes the repository a git repository whose `main` holds everything written so far, and moves to a branch of its
 * own, as a ban's ledger is compared with where the branch left main: what a test writes after this is its change.
 */
export const onMain = Effect.fn("onMain")(function* (): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  yield* repo.run("git", ["init", "-q", "-b", "main"])
  yield* repo.run("git", ["add", "--all"])
  yield* repo.run("git", [
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.test",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-q",
    "--allow-empty",
    "-m",
    "main"
  ])
  // Work goes on a branch of its own, as a pull request's does.
  yield* repo.run("git", ["checkout", "-q", "-b", "work"])
})

/** Run a fixture with its initial files committed on main. */
export const inGitTree: typeof inTree = dual(
  (args) => !Effect.isEffect(args[0]),
  <A, E, R>(tree: Tree, rule: Rule<A, E, R>, cwd = ".") => inTree(tree, Effect.andThen(onMain(), rule), cwd)
)

/**
 * Builds the checkout of a pull request's run once `main` has merged the branch too, from the branch `onMain` leaves:
 * `main` moves on with what `mainMovesOn` writes, the branch, cut before it, commits what `branchWrites` writes,
 * GitHub's merge of the branch into that `main` is made and checked out, and then `main` merges the branch as well.
 * HEAD so has two merge bases with `main`: the `main` its merge was made on, on main's first-parent line, and the
 * branch's last commit, the newer, which `git merge-base` alone would take, counting main's own change as the
 * branch's. With `branchOlder` the branch's commit is dated before main's, so git lists main's base first: a check
 * that takes either end of the list, and not the base on main's line, passes one order and fails the other.
 */
export const mergedTwice = Effect.fn("mergedTwice")(function* <E, R>(input: {
  readonly mainMovesOn: Effect.Effect<void, E, R>
  readonly branchWrites: Effect.Effect<void, E, R>
  readonly branchOlder?: boolean
}): Effect.fn.Return<void, E | RepoError, R | Repo> {
  const repo = yield* Repo
  const git = (args: ReadonlyArray<string>) => repo.run("git", args)
  const as = (at: string) => ({
    env: {
      GIT_AUTHOR_NAME: "Test",
      GIT_AUTHOR_EMAIL: "test@example.test",
      GIT_COMMITTER_NAME: "Test",
      GIT_COMMITTER_EMAIL: "test@example.test",
      GIT_AUTHOR_DATE: at,
      GIT_COMMITTER_DATE: at
    }
  })
  const commit = (at: string) =>
    Effect.andThen(
      git(["add", "--all"]),
      repo.run("git", ["-c", "commit.gpgsign=false", "commit", "-q", "-m", at], as(at))
    )
  const mergeWork = (at: string) =>
    repo.run("git", ["-c", "commit.gpgsign=false", "merge", "-q", "--no-ff", "-m", at, "work"], as(at))
  yield* git(["checkout", "-q", "main"])
  yield* input.mainMovesOn
  yield* commit("2099-01-01T12:30:00Z")
  yield* git(["checkout", "-q", "work"])
  yield* input.branchWrites
  yield* commit(input.branchOlder === true ? "2099-01-01T12:10:00Z" : "2099-01-01T12:48:00Z")
  // The merge the pull request's run checks out.
  yield* git(["checkout", "-q", "--detach", "main"])
  yield* mergeWork("2099-01-01T12:49:00Z")
  const pull = yield* git(["rev-parse", "HEAD"])
  // Main merges the branch before the run checks out, so main holds the branch's last commit too.
  yield* git(["checkout", "-q", "main"])
  yield* mergeWork("2099-01-01T12:51:00Z")
  yield* git(["checkout", "-q", "--detach", Str.trim(pull.stdout)])
})

/** Commits everything in the tree on the branch HEAD is on, with a test's name and no signature. */
export const committed = Effect.fn("committed")(function* (message: string): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  yield* repo.run("git", ["add", "--all"])
  yield* repo.run("git", [
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.test",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-q",
    "--allow-empty",
    "-m",
    message
  ])
})

/**
 * Builds the checkout of a merge group's run from the branch `onMain` leaves: the group queued ahead commits what
 * `earlier` writes on top of the `main` it left, which `main` does not hold yet; HEAD then moves to a branch named by
 * `branch` from that commit's hash, as GitHub names a group's branch for the commit it built the group on, and this
 * pull request's change, what `ours` writes, is committed there. Gives back the earlier group's commit.
 */
export const queuedBehind = Effect.fn("queuedBehind")(function* <E, R>(input: {
  readonly earlier: Effect.Effect<void, E, R>
  readonly ours: Effect.Effect<void, E, R>
  readonly branch: (earlier: string) => string
}): Effect.fn.Return<string, E | RepoError, R | Repo> {
  const repo = yield* Repo
  yield* input.earlier
  yield* committed("the group queued ahead")
  const ahead = yield* repo.run("git", ["rev-parse", "HEAD"])
  const earlier = Str.trim(ahead.stdout)
  yield* repo.run("git", ["checkout", "-q", "-b", input.branch(earlier)])
  yield* input.ours
  yield* committed("this pull request")
  return earlier
})
