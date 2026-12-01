/**
 * `patches prove`: each patch's test fails without that patch (docs/patches.md).
 *
 * The test passes on what is installed: that is the patches workspace's own `test`. Here the same test is run from
 * a copy that holds the package with **that one patch left out and every other patch of the package applied**,
 * where node resolves that copy first, and it has to fail there with a failed test, not with a file that does not
 * load. Leaving out all of a package's patches at once would show nothing about any one of them: a patch could
 * name another's test, or its test could rest on an earlier patch, and read as needed for ever.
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
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { patchHeader, patchPreparation } from "./Patches.schema.ts"
import { TestRun, patchesFolder } from "./Patches.schema.ts"
import type { PatchFile, PatchSet } from "./PatchesRead.task.ts"
import { firstLine, gitApply, headerOf, installedAt, isKeptFile, readPatches, unpack } from "./PatchesRead.task.ts"

const $I = $RepoCliId.create("commands/Patches/PatchesProve.rules")

const patch = S.String.pipe(S.annotateKey({ description: "The patch file, from the root" }))
const test = S.String.pipe(S.annotateKey({ description: "Its test, from the root" }))
const onTop = S.Array(S.String).pipe(
  S.annotateKey({ description: "The later patches that do not apply without this one, by file name" })
)

/**
 * What `patches prove` finds for each patch: its test fails without it, passes without it, fails for a later
 * patch's sake, or did not run.
 *
 * @category schemas
 */
export const PatchesProveFinding = S.TaggedUnion({
  Proved: {
    patch,
    failed: S.Int.pipe(S.annotateKey({ description: "How many of its tests failed without the patch" })),
    onTop
  },
  Held: { patches: S.Int.pipe(S.annotateKey({ description: "How many patches were proved needed" })) },
  PassesWithout: { patch, test },
  NotItsOwn: { patch, test, onTop },
  DidNotRun: { patch, test, said: S.String.pipe(S.annotateKey({ description: "What the run said" })) },
  Unread: { folder: S.String.pipe(S.annotateKey({ description: "The package's folder of patches, from the root" })) },
  Failed: { problems: S.Int.pipe(S.annotateKey({ description: "How many patches are not proved needed" })) }
}).pipe($I.annoteSchema("PatchesProveFinding", { description: "A patch's test, run without the patch" }))

/**
 * The decoded value of `PatchesProveFinding`.
 *
 * @category models
 */
export type PatchesProveFinding = typeof PatchesProveFinding.Type

/** `PatchesProveFinding` as it is written, and each of its cases. */
export declare namespace PatchesProveFinding {
  export type Proved = Extract<PatchesProveFinding, { readonly _tag: "Proved" }>
  export namespace Proved {
    export interface Encoded {
      readonly _tag: "Proved"
      readonly patch: string
      readonly failed: number
      readonly onTop: ReadonlyArray<string>
    }
  }
  export type Held = Extract<PatchesProveFinding, { readonly _tag: "Held" }>
  export namespace Held {
    export interface Encoded {
      readonly _tag: "Held"
      readonly patches: number
    }
  }
  export type PassesWithout = Extract<PatchesProveFinding, { readonly _tag: "PassesWithout" }>
  export namespace PassesWithout {
    export interface Encoded {
      readonly _tag: "PassesWithout"
      readonly patch: string
      readonly test: string
    }
  }
  export type NotItsOwn = Extract<PatchesProveFinding, { readonly _tag: "NotItsOwn" }>
  export namespace NotItsOwn {
    export interface Encoded {
      readonly _tag: "NotItsOwn"
      readonly patch: string
      readonly test: string
      readonly onTop: ReadonlyArray<string>
    }
  }
  export type DidNotRun = Extract<PatchesProveFinding, { readonly _tag: "DidNotRun" }>
  export namespace DidNotRun {
    export interface Encoded {
      readonly _tag: "DidNotRun"
      readonly patch: string
      readonly test: string
      readonly said: string
    }
  }
  export type Unread = Extract<PatchesProveFinding, { readonly _tag: "Unread" }>
  export namespace Unread {
    export interface Encoded {
      readonly _tag: "Unread"
      readonly folder: string
    }
  }
  export type Failed = Extract<PatchesProveFinding, { readonly _tag: "Failed" }>
  export namespace Failed {
    export interface Encoded {
      readonly _tag: "Failed"
      readonly problems: number
    }
  }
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

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const patchesProveSentence: (finding: PatchesProveFinding) => Line = PatchesProveFinding.match({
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
  NotItsOwn: ({ patch: file, test: path, onTop: later }) =>
    err(
      `${file}: its test ${path} fails with this patch applied once ${listed(later)} is left out, so the test is of that later patch and shows nothing about this one. Give this patch a test of what it alone fixes`
    ),
  DidNotRun: ({ patch: file, test: path, said }) =>
    err(`${file}: its test ${path} did not run without the patch, so nothing is shown: ${said}`),
  Unread: ({ folder }) =>
    err(`${folder}: its patches cannot be read as one package's: run \`bun run beep patches check\``),
  Failed: ({ problems }) =>
    err(`patches:prove failed: ${problems} patch${problems === 1 ? "" : "es"} not shown to be needed`)
})

const { cases } = PatchesProveFinding

/**
 * Where the copies are made, from the root: git ignores it. Each run makes a folder of its own in it, and removes only
 * that folder when the proof ends, so two runs at once never delete each other's copies.
 */
export const proofFolder = ".scratch/patch-proof"

/**
 * Puts a package without any of its patches into a folder: the kept file unpacked, or, for a package from a registry,
 * what is installed with its patches taken out again. The second gives `some` of what git said when what is installed
 * does not hold the patches.
 *
 * @category rules
 */
export const withoutPatches: {
  (name: string, appliesTo: string, into: string): (set: PatchSet) => Effect.Effect<O.Option<string>, RepoError, Repo>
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

/** What one test run beside a package said: its counts, when it wrote a report, and its first line. */
interface TestRunSaid {
  readonly counts: O.Option<TestRun>
  readonly said: string
}

import type { Without } from "./Patches.schema.ts"

/**
 * Puts a package into a folder with every patch of it applied, in order, but the ones named: the package as it would
 * be had those patches never been made. A patch that does not apply there is left out too, and named.
 *
 * @category rules
 */
export const withoutSome: {
  (
    name: string,
    appliesTo: string,
    out: ReadonlyArray<string>,
    into: string
  ): (set: PatchSet) => Effect.Effect<Without, RepoError, Repo>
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
    const refused = yield* Effect.reduce(
      set.patches,
      () => A.empty<PatchFile>(),
      (refused, file) =>
        A.contains(out, file.name)
          ? Effect.succeed(refused)
          : Effect.map(gitApply(into, [], file.absolute), (answer) =>
              answer.code === 0 ? refused : A.append(refused, file)
            )
    )
    return patchPreparation.Attempted.make({ refused })
  })
)

/**
 * Runs every patch's test beside its package with that one patch left out, and says which patches that shows to be
 * needed.
 *
 * @category rules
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
  const unmade = (cause: { readonly message: string }) =>
    RepoError.make({
      path: folder,
      message: `${proofFolder} has no folder for this run: ${cause.message}. Make it writable and run it again`
    })
  yield* fs.makeDirectory(folder, { recursive: true }).pipe(Effect.mapError(unmade))
  // This run's own folder: another run's copies are in folders of their own, which this one never removes.
  const home = yield* fs.makeTempDirectory({ directory: folder, prefix: "run-" }).pipe(Effect.mapError(unmade))
  const vitest = repo.join(repo.root, "node_modules/vitest/vitest.mjs")

  /** Runs a test from a folder that holds its files and, under `node_modules`, the package it is to meet. */
  const runIn: {
    (testFile: string): (copy: string) => Effect.Effect<TestRunSaid, RepoError>
    (copy: string, testFile: string): Effect.Effect<TestRunSaid, RepoError>
  } = dual(
    2,
    Effect.fnUntraced(function* (copy: string, testFile: string): Effect.fn.Return<TestRunSaid, RepoError> {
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
        "--reporter=json",
        `--outputFile=${result}`,
        repo.relative(testFile, source)
      ])
      const said = firstLine(`${ran.stderr}\n${ran.stdout}`)
      if (!(yield* repo.exists(result))) return { counts: O.none<TestRun>(), said }
      const counts = yield* repo.json(TestRun)(result)
      return { counts: O.some(counts), said: counts.numTotalTests === 0 ? "the run found no test in it" : said }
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

    const proveOne = Effect.fnUntraced(function* (
      file: PatchFile
    ): Effect.fn.Return<PatchesProveFinding, RepoError, Repo> {
      const named = O.getOrElse(
        O.map(patchHeader(file.read), (own) => own.test),
        () => header.test
      )
      const testFile = repo.join(repo.root, patchesFolder, named)
      const from = `${patchesFolder}/${named}`
      const notRun = (said: string) => cases.DidNotRun.make({ patch: file.file, test: from, said })
      const stem = Str.replace(/\.patch$/, "")(file.name)

      // Without this patch: every other one applied, but a later one written on top of it.
      const copy = repo.join(root, stem)
      const left = yield* withoutSome(
        set,
        header.package,
        header.appliesTo,
        [file.name],
        repo.join(copy, installedAt(header.package))
      )
      if (patchPreparation.isStopped(left)) return notRun(left.reason)
      const without = yield* runIn(copy, testFile)
      if (O.isNone(without.counts)) return notRun(without.said)
      if (without.counts.value.numFailedTests === 0) {
        return without.counts.value.numPassedTests > 0
          ? cases.PassesWithout.make({ patch: file.file, test: from })
          : notRun(without.said)
      }
      const failed = without.counts.value.numFailedTests
      const later = A.map(left.refused, (other) => other.name)
      if (A.isReadonlyArrayEmpty(later)) return cases.Proved.make({ patch: file.file, failed, onTop: later })

      // With this patch and without the later ones: the test has to pass, or its failure above was theirs.
      const beside = repo.join(root, `${stem}.with`)
      const kept = yield* withoutSome(
        set,
        header.package,
        header.appliesTo,
        later,
        repo.join(beside, installedAt(header.package))
      )
      if (patchPreparation.isStopped(kept)) return notRun(kept.reason)
      if (A.isReadonlyArrayNonEmpty(kept.refused)) {
        return notRun(
          `with ${listed(later)} left out, ${listed(A.map(kept.refused, (other) => other.name))} does not apply`
        )
      }
      const withIt = yield* runIn(beside, testFile)
      if (O.isNone(withIt.counts)) return notRun(withIt.said)
      if (withIt.counts.value.numFailedTests > 0) {
        return cases.NotItsOwn.make({ patch: file.file, test: from, onTop: later })
      }
      return withIt.counts.value.numPassedTests > 0
        ? cases.Proved.make({ patch: file.file, failed, onTop: later })
        : notRun(withIt.said)
    })
    return yield* Effect.forEach(set.patches, proveOne, { concurrency: 1 })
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
