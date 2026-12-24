/**
 * `patches prove`: each patch's test fails without that patch (Patching a dependency).
 *
 * **Details**
 *
 * The test passes on what is installed: that is the patches workspace's own `test`. Here the same test is run from
 * a copy that holds the package with **that one patch left out and every other patch of the package applied**,
 * where node resolves that copy first, and it has to fail there with a failed test, not with a file that does not
 * load. Leaving out all of a package's patches at once would show nothing about any one of them: a patch could
 * name another's test, or its test could rest on an earlier patch, and read as needed for ever.
 *
 * A test may meet the package through another that imports it: the prover's engine through the library that calls it.
 * That other package is copied beside it as it is installed, since the installed one would find the installed engine,
 * with every patch in it, and the test would pass whichever patch was left out.
 *
 * A later patch that changes the same lines does not apply without the one it was written on. It is then left out
 * too, and the test is run a second time with only that later patch out, where it has to pass: so the failure is
 * this patch's and not the later one's.
 *
 * A test that passes without its patch says the library fixed the defect, or that the test never tested the patch:
 * either way the patch is no longer shown to be needed.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { patchHeader, patchPreparation } from "./Patches.schema.ts"
import { ImportingManifest, TestRun, patchesFolder } from "./Patches.schema.ts"
import type { PatchFile, PatchSet } from "./PatchesRead.task.ts"
import { firstLine, gitApply, headerOf, installedAt, isKeptFile, readPatches, unpack } from "./PatchesRead.task.ts"

const patch = S.String.pipe(S.annotateKey({ description: "The patch file, from the root" }))
const test = S.String.pipe(S.annotateKey({ description: "Its test, from the root" }))
const onTop = S.Array(S.String).pipe(
  S.annotateKey({ description: "The later patches that do not apply without this one, by file name" })
)

/**
 * A patch's test, run without the patch
 *
 * **Details**
 *
 * What `patches prove` finds for each patch: its test fails without it, passes without it, fails for a later
 * patch's sake, or did not run.
 *
 * @see {@link PatchesProveFinding.Encoded} for the input alternatives including `Proved.Encoded` and `Held.Encoded`
 * @category models
 */
export const PatchesProveFinding = S.TaggedUnion({
  Proved: {
    patch,
    failed: S.Int.pipe(S.annotateKey({ description: "How many of its tests failed without the patch" })),
    onTop
  },
  Held: { patches: S.Int.pipe(S.annotateKey({ description: "How many patches were proved needed" })) },
  PassesWithout: { patch, test },
  NotItsOwn: {
    patch,
    test,
    onTop,
    said: S.String.pipe(S.annotateKey({ description: "The control run's test failure" }))
  },
  DidNotRun: { patch, test, said: S.String.pipe(S.annotateKey({ description: "What the run said" })) },
  Unread: { folder: S.String.pipe(S.annotateKey({ description: "The package's folder of patches, from the root" })) },
  Failed: { problems: S.Int.pipe(S.annotateKey({ description: "How many patches are not proved needed" })) }
}).pipe(
  $I.annotate("PatchesProveFinding", { description: "A patch's test, run without the patch" }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    patchesProveSentence: schema.match({
      Proved: ({ patch: file, failed, onTop: later }) =>
        out(
          `  needed  ${file}: with it left out and the others applied, ${failed} of its tests fail${failed === 1 ? "s" : ""}${
            A.isReadonlyArrayEmpty(later)
              ? ""
              : ` (${listed(later)} does not apply without it and was left out too; with only that out, the test passes)`
          }`
        ),
      Held: ({ patches }) =>
        out(
          patches === 0
            ? "patches:prove OK  no dependency is patched"
            : `patches:prove OK  ${patches} patch${patches === 1 ? "" : "es"}: each one's test fails with that patch alone left out`
        ),
      PassesWithout: ({ patch: file, test: path }) =>
        err(
          `${file}: its test ${path} passes with this patch left out and the others applied. If the library fixed the defect, drop the patch (docs/patches.md, "Dropping a patch"); if not, the test does not test this patch`
        ),
      NotItsOwn: ({ patch: file, test: path, onTop: later, said }) =>
        err(
          `${file}: its test ${path} fails with this patch applied once ${listed(later)} is left out. The run did not isolate this patch.\n${said}`
        ),
      DidNotRun: ({ patch: file, test: path, said }) =>
        err(`${file}: its test ${path} did not run without the patch, so nothing is shown: ${said}`),
      Unread: ({ folder }) =>
        err(`${folder}: its patches cannot be read as one package's: run \`bun run beep patches check\``),
      Failed: ({ problems }) =>
        err(`patches:prove failed: ${problems} patch${problems === 1 ? "" : "es"} not shown to be needed`)
    })
  }))
)

export type PatchesProveFinding = typeof PatchesProveFinding.Type

export declare namespace PatchesProveFinding {
  /**
   * Narrows `PatchesProveFinding` to records whose `_tag` is `"Proved"`.
   *
   * @category models
   */
  export type Proved = Extract<PatchesProveFinding, { readonly _tag: "Proved" }>
  /**
   * The wire representation of the `Proved` case of `PatchesProveFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Proved {
    /**
     * The `Proved` case of `PatchesProveFinding` in its serialized form, with `patch`, `failed`, `onTop`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Proved"
      readonly patch: string
      readonly failed: number
      readonly onTop: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `PatchesProveFinding` to records whose `_tag` is `"Held"`. Read the decoded payload from `patches`.
   *
   * @category models
   */
  export type Held = Extract<PatchesProveFinding, { readonly _tag: "Held" }>
  /**
   * The wire representation of the `Held` case of `PatchesProveFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Held {
    /**
     * The `Held` case of `PatchesProveFinding` in its serialized form, with `patches`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Held"
      readonly patches: number
    }
  }
  /**
   * Narrows `PatchesProveFinding` to records whose `_tag` is `"PassesWithout"`.
   *
   * @category models
   */
  export type PassesWithout = Extract<PatchesProveFinding, { readonly _tag: "PassesWithout" }>
  /**
   * The wire representation of the `PassesWithout` case of `PatchesProveFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace PassesWithout {
    /**
     * The `PassesWithout` case of `PatchesProveFinding` in its serialized form, with `patch`, `test`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "PassesWithout"
      readonly patch: string
      readonly test: string
    }
  }
  /**
   * Narrows `PatchesProveFinding` to records whose `_tag` is `"NotItsOwn"`.
   *
   * @category models
   */
  export type NotItsOwn = Extract<PatchesProveFinding, { readonly _tag: "NotItsOwn" }>
  /**
   * The wire representation of the `NotItsOwn` case of `PatchesProveFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotItsOwn {
    /**
     * The `NotItsOwn` case of `PatchesProveFinding` in its serialized form, with `patch`, `test`, `onTop`, `said`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotItsOwn"
      readonly patch: string
      readonly test: string
      readonly onTop: ReadonlyArray<string>
      readonly said: string
    }
  }
  /**
   * Narrows `PatchesProveFinding` to records whose `_tag` is `"DidNotRun"`.
   *
   * @category models
   */
  export type DidNotRun = Extract<PatchesProveFinding, { readonly _tag: "DidNotRun" }>
  /**
   * The wire representation of the `DidNotRun` case of `PatchesProveFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace DidNotRun {
    /**
     * The `DidNotRun` case of `PatchesProveFinding` in its serialized form, with `patch`, `test`, `said`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "DidNotRun"
      readonly patch: string
      readonly test: string
      readonly said: string
    }
  }
  /**
   * Narrows `PatchesProveFinding` to records whose `_tag` is `"Unread"`. Read the decoded payload from `folder`.
   *
   * @category models
   */
  export type Unread = Extract<PatchesProveFinding, { readonly _tag: "Unread" }>
  /**
   * The wire representation of the `Unread` case of `PatchesProveFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unread {
    /**
     * The `Unread` case of `PatchesProveFinding` in its serialized form, with `folder`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unread"
      readonly folder: string
    }
  }
  /**
   * Narrows `PatchesProveFinding` to records whose `_tag` is `"Failed"`. Read the decoded payload from `problems`.
   *
   * @category models
   */
  export type Failed = Extract<PatchesProveFinding, { readonly _tag: "Failed" }>
  /**
   * The wire representation of the `Failed` case of `PatchesProveFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Failed {
    /**
     * The `Failed` case of `PatchesProveFinding` in its serialized form, with `problems`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Failed"
      readonly problems: number
    }
  }
  /**
   * The encoded form accepted by the `PatchesProveFinding` schema.
   *
   * @see {@link PatchesProveFinding} for the schema that distinguishes the cases including `Proved.Encoded` and `Held.Encoded`
   * @category models
   */
  export type Encoded =
    | Proved.Encoded
    | Held.Encoded
    | PassesWithout.Encoded
    | NotItsOwn.Encoded
    | DidNotRun.Encoded
    | Unread.Encoded
    | Failed.Encoded
}

const listed = (names: ReadonlyArray<string>) => A.join(names, ", ")

const { cases } = PatchesProveFinding

/**
 * Where the copies are made, from the root: git ignores it. Each run makes a folder of its own in it, and removes only
 * that folder when the proof ends, so two runs at once never delete each other's copies.
 *
 * @category constants
 */
export const proofFolder = ".scratch/patch-proof"

/**
 * Puts a package without any of its patches into a folder: the kept file unpacked, or, for a package from a registry,
 * what is installed with its patches taken out again. The second gives `some` of what git said when what is installed
 * does not hold the patches.
 *
 * @category programs
 */
export const withoutPatches: {
  /**
   * Data-last. Reporting a package missing from the install.
   *
   * **Example** (Reporting a package missing from the install)
   *
   * ```ts
   * import { withoutPatches } from "./PatchesProve.task.ts"
   * import * as Effect from "effect/Effect"
   * import { inTree } from "../../../test/support/tree.ts"
   * import { Repo } from "../../Repo.service.ts"
   * import { patchInventory } from "./Patches.schema.ts"
   *
   * const set = patchInventory.set({ name: "sample", built: "change.patch", patches: [] })
   * import * as O from "effect/Option"
   *
   * const task = Effect.gen(function* () {
   *   const repo = yield* Repo
   *   const into = repo.join(repo.root, "restored")
   *   const refused = yield* withoutPatches("sample", "1.0.0", into)(set)
   *   return O.isSome(refused)
   * })
   * const result = await Effect.runPromise(inTree({}, task))
   * result // => true
   * ```
   */
  (name: string, appliesTo: string, into: string): (set: PatchSet) => Effect.Effect<O.Option<string>, RepoError, Repo>
  /**
   * Data-first. Reading a package before its patches were applied.
   *
   * **Example** (Reading a package before its patches were applied)
   *
   * ```ts
   * import { withoutPatches } from "./PatchesProve.task.ts"
   * import * as Effect from "effect/Effect"
   * import { inTree } from "../../../test/support/tree.ts"
   * import { Repo } from "../../Repo.service.ts"
   * import { patchInventory } from "./Patches.schema.ts"
   *
   * const set = patchInventory.set({ name: "sample", built: "change.patch", patches: [] })
   * import * as O from "effect/Option"
   *
   * const task = Effect.gen(function* () {
   *   const repo = yield* Repo
   *   const into = repo.join(repo.root, "restored")
   *   yield* repo.run("tar", ["-czf", "sample.tgz", "package"], { cwd: repo.root })
   *   const refused = yield* withoutPatches(set, "sample", "sample.tgz", into)
   *   const contents = yield* repo.text(repo.join(into, "label.txt"))
   *   return O.isNone(refused) && contents === "original"
   * })
   * const result = await Effect.runPromise(inTree({"package/label.txt":"original"}, task))
   * result // => true
   * ```
   */
  (set: PatchSet, name: string, appliesTo: string, into: string): Effect.Effect<O.Option<string>, RepoError, Repo>
} = dual(
  4,
  Effect.fn("PatchesProve.withoutPatches")(function* (
    set: PatchSet,
    name: string,
    appliesTo: string,
    into: string
  ): Effect.fn.Return<O.Option<string>, RepoError, Repo> {
    const repo = yield* Repo
    const installed = repo.join(repo.root, installedAt(name))
    if (isKeptFile(appliesTo) && (yield* repo.exists(repo.join(repo.root, appliesTo)))) {
      yield* unpack(appliesTo, into)
      // What the package itself installs beside it is not in the kept file: the copy reads the installed ones.
      const nested = repo.join(installed, "node_modules")
      if (yield* repo.exists(nested)) yield* repo.run("ln", ["-s", nested, repo.join(into, "node_modules")])
      return O.none<string>()
    }
    yield* repo.run("mkdir", ["-p", repo.dirname(into)])
    const copied = yield* repo.run("cp", ["-R", installed, into])
    if (copied.code !== 0) return O.some(firstLine(copied.stderr))
    const taken = yield* gitApply(into, ["--reverse"], repo.join(repo.root, set.built))
    return taken.code === 0 ? O.none<string>() : O.some(firstLine(taken.stderr))
  })
)

/** Only the failing control run needs the assertions. Their shape never decides the proof. */
class FailureReport extends S.Opaque<FailureReport, { readonly brand: unique symbol }>()(
  S.Struct({
    testResults: S.Array(
      S.Struct({
        assertionResults: S.Array(
          S.Struct({
            fullName: S.String.pipe(S.annotateKey({ description: "The test and its enclosing suites" })),
            failureMessages: S.Array(S.String).pipe(S.annotateKey({ description: "Vitest errors for this test" }))
          })
        ).pipe(S.annotateKey({ description: "The tests in one file" }))
      })
    ).pipe(S.annotateKey({ description: "The files Vitest ran" }))
  }).pipe($I.annotate("FailureReport", { description: "The test failures in a Vitest JSON report" }))
) {}

const controlFailure = Effect.fnUntraced(function* (copy: string): Effect.fn.Return<string, never, Repo> {
  const repo = yield* Repo
  return yield* repo
    .json(FailureReport)(repo.join(copy, ".result.json"))
    .pipe(
      Effect.match({
        onFailure: (error) => error.message,
        onSuccess: ({ testResults }) => {
          const messages = A.flatMap(testResults, ({ assertionResults }) =>
            A.flatMap(assertionResults, ({ fullName, failureMessages }) =>
              A.map(failureMessages, (message) => `${fullName}: ${message}`)
            )
          )
          return O.getOrElse(A.head(messages), () => "Vitest recorded a failed test without a message")
        }
      })
    )
})

/**
 * What one test run beside a package came to: some test failed, with how many; none failed and some passed; or it
 * said nothing either way (no report, no test found, or nothing passed), with its first line or why.
 */
const RunOutcome = S.TaggedUnion({
  Failed: { failed: S.Int },
  Passed: {},
  Unread: { said: S.String }
})
type RunOutcome = typeof RunOutcome.Type

/** What a run's counts come to; `said` is its first line, for a run that says nothing either way. */
const outcomeOf = (input: { readonly counts: TestRun; readonly said: string }): RunOutcome =>
  input.counts.numTotalTests === 0
    ? RunOutcome.cases.Unread.make({ said: "the run found no test in it" })
    : input.counts.numFailedTests > 0
      ? RunOutcome.cases.Failed.make({ failed: input.counts.numFailedTests })
      : input.counts.numPassedTests > 0
        ? RunOutcome.cases.Passed.make({})
        : RunOutcome.cases.Unread.make({ said: input.said })

import type { Without } from "./Patches.schema.ts"

/**
 * Puts a package into a folder with every patch of it applied, in order, but the ones named: the package as it would
 * be had those patches never been made. A patch that does not apply there is left out too, and named.
 *
 * @category programs
 */
export const withoutSome: {
  /**
   * Data-last. Stopping before applying patches when the package is missing.
   *
   * **Example** (Stopping before applying patches when the package is missing)
   *
   * ```ts
   * import { withoutSome } from "./PatchesProve.task.ts"
   * import * as Effect from "effect/Effect"
   * import { inTree } from "../../../test/support/tree.ts"
   * import { Repo } from "../../Repo.service.ts"
   * import { patchInventory } from "./Patches.schema.ts"
   *
   * const set = patchInventory.set({ name: "sample", built: "change.patch", patches: [] })
   *
   * const task = Effect.gen(function* () {
   *   const repo = yield* Repo
   *   const into = repo.join(repo.root, "restored")
   *   const result = yield* withoutSome("sample", "1.0.0", ["change.patch"], into)(set)
   *   return result._tag
   * })
   * const result = await Effect.runPromise(inTree({}, task))
   * result // => "Stopped"
   * ```
   */
  (
    name: string,
    appliesTo: string,
    out: ReadonlyArray<string>,
    into: string
  ): (set: PatchSet) => Effect.Effect<Without, RepoError, Repo>
  /**
   * Data-first. Preparing an unpatched archive with no changes selected.
   *
   * **Example** (Preparing an unpatched archive with no changes selected)
   *
   * ```ts
   * import { withoutSome } from "./PatchesProve.task.ts"
   * import * as Effect from "effect/Effect"
   * import { inTree } from "../../../test/support/tree.ts"
   * import { Repo } from "../../Repo.service.ts"
   * import { patchInventory } from "./Patches.schema.ts"
   *
   * const set = patchInventory.set({ name: "sample", built: "change.patch", patches: [] })
   *
   * const task = Effect.gen(function* () {
   *   const repo = yield* Repo
   *   const into = repo.join(repo.root, "restored")
   *   yield* repo.run("tar", ["-czf", "sample.tgz", "package"], { cwd: repo.root })
   *   const result = yield* withoutSome(set, "sample", "sample.tgz", [], into)
   *   return result._tag
   * })
   * const result = await Effect.runPromise(inTree({"package/label.txt":"original"}, task))
   * result // => "Attempted"
   * ```
   */
  (
    set: PatchSet,
    name: string,
    appliesTo: string,
    out: ReadonlyArray<string>,
    into: string
  ): Effect.Effect<Without, RepoError, Repo>
} = dual(
  5,
  Effect.fn("PatchesProve.withoutSome")(function* (
    set: PatchSet,
    name: string,
    appliesTo: string,
    out: ReadonlyArray<string>,
    into: string
  ): Effect.fn.Return<Without, RepoError, Repo> {
    const said = yield* withoutPatches(set, name, appliesTo, into)
    if (O.isSome(said)) return patchPreparation.Stopped.make({ reason: said.value })
    const refused = yield* Effect.filterMapEffect(
      set.patches,
      Filter.makeEffect((file) =>
        A.contains(out, file.name)
          ? Effect.succeed(Result.failVoid)
          : Effect.map(gitApply(into, [], file.absolute), (answer) =>
              answer.code === 0 ? Result.failVoid : Result.succeed(file)
            )
      ),
      { concurrency: 1 }
    )
    return patchPreparation.Attempted.make({ refused })
  })
)

/**
 * The packages the patches' tests can import that are installed and import this one, by themselves or through one
 * another: a proof copies them beside it, or they would find the installed one.
 */
const importersOf = Effect.fnUntraced(function* (
  name: string
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const read = repo.json(ImportingManifest)
  const workspace = yield* read(repo.join(repo.root, patchesFolder, "package.json"))
  const tested = A.dedupe([...R.keys(workspace.dependencies), ...R.keys(workspace.devDependencies)])
  const installed = yield* Effect.filter(
    A.filter(tested, (other) => other !== name),
    (other) => repo.exists(repo.join(repo.root, installedAt(other), "package.json"))
  )
  const imports = yield* Effect.forEach(
    installed,
    (other) =>
      Effect.map(read(repo.join(repo.root, installedAt(other), "package.json")), (manifest) => ({
        name: other,
        imported: [...R.keys(manifest.dependencies), ...R.keys(manifest.peerDependencies)]
      })),
    { concurrency: 1 }
  )
  const reaching = (found: ReadonlyArray<string>): ReadonlyArray<string> => {
    const next = A.filter(
      imports,
      (other) =>
        !A.contains(found, other.name) &&
        A.some(other.imported, (imported) => imported === name || A.contains(found, imported))
    )
    return A.isReadonlyArrayEmpty(next) ? found : reaching([...found, ...A.map(next, (other) => other.name)])
  }
  return reaching([])
})

/**
 * Runs every patch's test beside its package with that one patch left out, and says which patches that shows to be
 * needed.
 *
 * @category programs
 */
export const patchesProve = Effect.fn("PatchesProve.patchesProve")(function* (): Effect.fn.Return<
  A.NonEmptyReadonlyArray<PatchesProveFinding>,
  RepoError,
  Repo | FileSystem.FileSystem
> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const { sets } = yield* readPatches()
  const folder = repo.join(repo.root, proofFolder)
  yield* fs
    .makeDirectory(folder, { recursive: true })
    .pipe(RepoError.mapPatchProofDirectoryError({ folder, proofFolder }))
  // This run's own folder: another run's copies are in folders of their own, which this one never removes.
  const home = yield* fs
    .makeTempDirectory({ directory: folder, prefix: "run-" })
    .pipe(RepoError.mapPatchProofDirectoryError({ folder, proofFolder }))
  const vitest = repo.join(repo.root, "node_modules/vitest/vitest.mjs")

  /** Runs a test from a folder that holds its files and, under `node_modules`, the package it is to meet. */
  const runIn: {
    (testFile: string): (copy: string) => Effect.Effect<RunOutcome, RepoError>
    (copy: string, testFile: string): Effect.Effect<RunOutcome, RepoError>
  } = dual(
    2,
    Effect.fnUntraced(function* (copy: string, testFile: string): Effect.fn.Return<RunOutcome, RepoError> {
      const source = repo.dirname(testFile)
      const files = yield* repo.files(source)
      yield* Effect.forEach(
        A.filter(files, (path) => !Str.includes("/node_modules/")(path)),
        Effect.fnUntraced(function* (path): Effect.fn.Return<void, RepoError> {
          const data = yield* repo.bytes(path)
          yield* repo.writeBytes(repo.join(copy, repo.relative(path, source)), data)
        }),
        { concurrency: 1, discard: true }
      )
      const result = repo.join(copy, ".result.json")
      const ran = yield* repo.run("node", [
        vitest,
        "run",
        "--root",
        copy,
        // The isolated copy has no package config. Keep the fast suite's test timeout here too.
        "--testTimeout=30000",
        "--reporter=json",
        `--outputFile=${result}`,
        repo.relative(testFile, source)
      ])
      const said = firstLine(`${ran.stderr}\n${ran.stdout}`)
      if (!(yield* repo.exists(result))) return RunOutcome.cases.Unread.make({ said })
      const counts = yield* repo.json(TestRun)(result)
      return outcomeOf({ counts, said })
    })
  )

  const proveSet = Effect.fnUntraced(function* (
    set: PatchSet
  ): Effect.fn.Return<ReadonlyArray<PatchesProveFinding>, RepoError, Repo> {
    const shared = headerOf(set)
    if (O.isNone(shared))
      return A.of<PatchesProveFinding>(cases.Unread.make({ folder: `${patchesFolder}/${set.name}` }))
    const header = shared.value
    const root = repo.join(home, set.name)
    yield* repo.remove(root)
    const importers = yield* importersOf(header.package)

    /** Puts the package without the patches named, and what imports it, where a test in `copy` finds them. */
    const put: {
      (leaving: ReadonlyArray<string>): (copy: string) => Effect.Effect<Without, RepoError, Repo>
      (copy: string, leaving: ReadonlyArray<string>): Effect.Effect<Without, RepoError, Repo>
    } = dual(
      2,
      Effect.fnUntraced(function* (
        copy: string,
        leaving: ReadonlyArray<string>
      ): Effect.fn.Return<Without, RepoError, Repo> {
        const made = yield* withoutSome(
          set,
          header.package,
          header.appliesTo,
          leaving,
          repo.join(copy, installedAt(header.package))
        )
        if (patchPreparation.isStopped(made)) return made
        const said = yield* Effect.forEach(
          importers,
          Effect.fnUntraced(function* (name): Effect.fn.Return<O.Option<string>, RepoError, Repo> {
            const into = repo.join(copy, installedAt(name))
            yield* repo.run("mkdir", ["-p", repo.dirname(into)])
            const copied = yield* repo.run("cp", ["-R", repo.join(repo.root, installedAt(name)), into])
            return copied.code === 0 ? O.none() : O.some(firstLine(copied.stderr))
          }),
          { concurrency: 1 }
        )
        return O.match(A.head(A.getSomes(said)), {
          onNone: () => made,
          onSome: (reason) => patchPreparation.Stopped.make({ reason })
        })
      })
    )

    const proveOne = Effect.fnUntraced(function* (
      file: PatchFile
    ): Effect.fn.Return<PatchesProveFinding, RepoError, Repo> {
      const named = patchHeader(file.read).pipe(
        O.map((own) => own.test),
        O.getOrElse(() => header.test)
      )
      const testFile = repo.join(repo.root, patchesFolder, named)
      const from = `${patchesFolder}/${named}`
      const notRun = (said: string) => cases.DidNotRun.make({ patch: file.file, test: from, said })
      const stem = Str.replace(/\.patch$/, "")(file.name)

      // Without this patch: every other one applied, but a later one written on top of it.
      const copy = repo.join(root, stem)
      const left = yield* put(copy, [file.name])
      if (patchPreparation.isStopped(left)) return notRun(left.reason)
      const without = yield* runIn(copy, testFile)
      if (!RunOutcome.guards.Failed(without)) {
        return RunOutcome.guards.Passed(without)
          ? cases.PassesWithout.make({ patch: file.file, test: from })
          : notRun(without.said)
      }
      const failed = without.failed
      const later = A.map(left.refused, (other) => other.name)
      if (A.isReadonlyArrayEmpty(later)) return cases.Proved.make({ patch: file.file, failed, onTop: later })

      // With this patch and without the later ones: the test has to pass, or the run does not isolate this patch.
      const beside = repo.join(root, `${stem}.with`)
      const kept = yield* put(beside, later)
      if (patchPreparation.isStopped(kept)) return notRun(kept.reason)
      if (A.isReadonlyArrayNonEmpty(kept.refused)) {
        return notRun(
          `with ${listed(later)} left out, ${listed(A.map(kept.refused, (other) => other.name))} does not apply`
        )
      }
      const withIt = yield* runIn(beside, testFile)
      return yield* RunOutcome.match(withIt, {
        Unread: ({ said }) => Effect.succeed(notRun(said)),
        Failed: () =>
          Effect.map(controlFailure(beside), (said) =>
            cases.NotItsOwn.make({ patch: file.file, test: from, onTop: later, said })
          ),
        Passed: () => Effect.succeed(cases.Proved.make({ patch: file.file, failed, onTop: later }))
      })
    })
    // Each proof has folders named for its own patch, so two at once share no copy.
    return yield* Effect.forEach(set.patches, proveOne, { concurrency: 2 })
  })

  const perSet = yield* Effect.forEach(sets, proveSet, { concurrency: 1 }).pipe(
    Effect.ensuring(
      Effect.ignore(repo.remove(home), { log: "Debug", message: "A temporary folder could not be removed" })
    )
  )
  const found = A.flatten(perSet)
  const problems = A.filter(found, (finding) => !PatchesProveFinding.guards.Proved(finding))
  return A.append<PatchesProveFinding, PatchesProveFinding>(
    found,
    A.isReadonlyArrayNonEmpty(problems)
      ? cases.Failed.make({ problems: problems.length })
      : cases.Held.make({ patches: found.length })
  )
})
