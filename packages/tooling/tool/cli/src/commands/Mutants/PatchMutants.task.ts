/**
 * `mutants patches`: runs each registered dependency patch mutation against the patch's test (`@inventory/patches`; the guide "Patching a dependency"). It replaces the Python script the package ran before,
 * and says what it said, on standard output, with the same exit codes.
 *
 * **Details**
 *
 * Each mutation changes one part of a patched dependency's behavior. For each mutant the installed package is copied to
 * the `.mutants` folder of `@inventory/patches`, under the mutant's key and the package's name, the change is made in the copy, the patch's test folder is
 * copied beside it, and vitest runs that copy with the package's own configuration. A mutant is **held** when a test
 * fails there, and **let through** when every test passes.
 *
 * A test may meet the package through another that imports it: the prover's engine through the library that calls it.
 * Each such package is copied beside it as it is installed, or it would find the installed engine and every mutant
 * would be let through.
 *
 * Before the mutants each test folder's copy is run unchanged (`baseline`): when that fails every mutant would look
 * held, so the run stops with exit 2. The run exits 1 when a mutant is let through, when one does not apply (its old
 * text is not found exactly once), when the changed file is no longer JavaScript (`node --check`), when a run gives
 * no result, or when `--only` names a key no mutant has. Nothing installed is written: only the copies.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"

import { CheckFailed, CheckStopped, RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { importersOf, installedAt } from "../Patches/PatchesRead.task.ts"
import { keysIn } from "./Mutants.schema.ts"
import {
  baselinePasses,
  patchCopiesFolder,
  patchMutantsName,
  patchRunLimit,
  replacedIn,
  resultOf,
  timesIn
} from "./PatchMutants.rules.ts"
import type { PatchRunResult } from "./PatchMutants.schema.ts"
import { PatchMutant, PatchMutantsFile, PatchMutantsFinding } from "./PatchMutants.schema.ts"
import { Vitest } from "./Vitest.service.ts"

/**
 * The package whose patches have mutants, from the root.
 *
 * @category constants
 */
export const patchesPackage = "packages/patches"

/**
 * What `mutants patches` is asked: the keys to run (comma-separated), and whether to list them only.
 *
 * @category models
 */
export interface PatchMutantsFlags {
  readonly only: O.Option<string>
  readonly list: boolean
}

const cases = PatchMutantsFinding.cases

/**
 * Every mutant of every patch that has a mutants file beside its test, in the order of the files' paths.
 */
const loaded = Effect.fn("PatchMutants.loaded")(function* (): Effect.fn.Return<
  ReadonlyArray<PatchMutant>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const pkg = repo.join(repo.root, patchesPackage)
  const tests = yield* repo.entries(repo.join(pkg, "test"))
  const packages = A.filter(tests, (entry) => entry.directory)
  const inside = yield* Effect.forEach(packages, (entry) => repo.entries(entry.path), { concurrency: 1 })
  const folders = A.filter(A.flatten(inside), (entry) => entry.directory)
  const files = A.sort(
    A.map(folders, (entry) => repo.join(entry.path, patchMutantsName)),
    Order.String
  )
  const present = yield* Effect.filter(files, repo.exists, { concurrency: 1 })
  const read = yield* Effect.forEach(
    present,
    (file) =>
      Effect.map(repo.json(PatchMutantsFile)(file), (listed) =>
        A.map(listed.mutants, (entry) =>
          PatchMutant.make({ entry, package: listed.package, folder: repo.relative(repo.dirname(file), pkg) })
        )
      ),
    { concurrency: 1 }
  )
  return A.flatten(read)
})

/**
 * A copy for one run: the installed package and those that import it under `node_modules`, and the patch's test folder
 * beside them without its mutants file. Whatever was left of an earlier copy of that name goes first.
 */
const copied: {
  (mutant: PatchMutant): (name: string) => Effect.Effect<string, RepoError, Repo>
  (name: string, mutant: PatchMutant): Effect.Effect<string, RepoError, Repo>
} = dual(
  2,
  Effect.fn("PatchMutants.copied")(function* (
    name: string,
    mutant: PatchMutant
  ): Effect.fn.Return<string, RepoError, Repo> {
    const repo = yield* Repo
    const pkg = repo.join(repo.root, patchesPackage)
    const work = repo.join(pkg, patchCopiesFolder, name)
    const tests = repo.join(work, mutant.folder)
    const packages = [mutant.package, ...(yield* importersOf(mutant.package))]
    yield* repo.remove(work)
    const copies = [
      ...A.map(packages, (one) => [repo.join(repo.root, installedAt(one)), repo.join(work, installedAt(one))] as const),
      [repo.join(pkg, mutant.folder), tests] as const
    ]
    yield* repo.run("mkdir", ["-p", ...A.map(copies, ([, to]) => repo.dirname(to))])
    yield* Effect.forEach(
      copies,
      Effect.fnUntraced(function* ([from, to]): Effect.fn.Return<void, RepoError> {
        const answer = yield* repo.run("cp", ["-R", from, to])
        if (answer.code !== 0) {
          return yield* RepoError.make({
            path: from,
            message: `${from} could not be copied: ${Str.trim(answer.stderr)}`
          })
        }
      }),
      { concurrency: 1, discard: true }
    )
    const files = yield* repo.files(tests)
    const listed = A.filter(files, (file) => Str.endsWith(`/${patchMutantsName}`)(file))
    yield* Effect.forEach(listed, repo.remove, { concurrency: 1, discard: true })
    return work
  })
)

/** Vitest in a copy, with the package's configuration: its result, or none. */
const ran = Effect.fn("PatchMutants.ran")(function* (
  work: string
): Effect.fn.Return<O.Option<PatchRunResult>, RepoError, Repo | Vitest> {
  const repo = yield* Repo
  const vitest = yield* Vitest
  const answer = yield* vitest.run(
    Vitest.Request.make({
      copy: work,
      files: [],
      nice: 0,
      limit: patchRunLimit,
      config: O.some(repo.join(repo.root, patchesPackage, "vitest.config.ts"))
    })
  )
  return Vitest.Answer.guards.Stopped(answer) ? O.none() : O.flatMap(answer.report, resultOf)
})

/**
 * Says one finding as it is known.
 *
 * @category models
 */
export type SayPatchMutants = (finding: PatchMutantsFinding) => Effect.Effect<void>

/** One mutant: copied, changed, checked for syntax, run, and judged; its copy kept unless it was held. */
const judged: {
  (say: SayPatchMutants): (mutant: PatchMutant) => Effect.Effect<boolean, RepoError, Repo | Vitest>
  (mutant: PatchMutant, say: SayPatchMutants): Effect.Effect<boolean, RepoError, Repo | Vitest>
} = dual(
  2,
  Effect.fn("PatchMutants.judged")(function* (
    mutant: PatchMutant,
    say: SayPatchMutants
  ): Effect.fn.Return<boolean, RepoError, Repo | Vitest> {
    const repo = yield* Repo
    const { entry } = mutant
    const work = yield* copied(entry.key, mutant)
    const target = repo.join(work, installedAt(mutant.package), entry.file)
    const text = yield* repo.text(target)
    const times = timesIn(text, entry.old)
    if (times !== 1) {
      yield* say(cases.NotApplied.make({ key: entry.key, file: entry.file, times }))
      return false
    }
    yield* repo.write(target, replacedIn(text, entry))
    const parsed = yield* repo.run("node", ["--check", target])
    if (parsed.code !== 0) {
      yield* say(cases.NotCode.make({ key: entry.key, file: entry.file }))
      return false
    }
    const result = yield* ran(work)
    if (O.isNone(result)) {
      yield* say(cases.NoResult.make({ key: entry.key }))
      return false
    }
    const { failed, passed } = result.value
    if (failed === 0) {
      yield* say(cases.LetThrough.make({ key: entry.key, why: entry.why }))
      return false
    }
    yield* say(cases.Held.make({ key: entry.key, failed, total: failed + passed }))
    yield* repo.remove(work)
    return true
  })
)

/** Stops the run, after saying which, when `--only` names a mutant the files do not hold. */
const refuseUnknown = Effect.fnUntraced(function* (input: {
  readonly every: ReadonlyArray<PatchMutant>
  readonly wanted: O.Option<ReadonlyArray<string>>
  readonly say: SayPatchMutants
}): Effect.fn.Return<void, CheckFailed> {
  if (O.isNone(input.wanted)) return
  const keys = A.map(input.every, (m) => m.entry.key)
  const unknown = A.filter(input.wanted.value, (key) => !A.contains(keys, key))
  if (A.isReadonlyArrayNonEmpty(unknown)) {
    yield* input.say(cases.Unknown.make({ keys: unknown }))
    return yield* CheckFailed.make({})
  }
})

/** Runs each folder's unchanged copy once, and stops the run at the first whose baseline does not pass. */
const baselinesPass = Effect.fnUntraced(function* ({
  chosen,
  say
}: {
  readonly chosen: ReadonlyArray<PatchMutant>
  readonly say: SayPatchMutants
}): Effect.fn.Return<void, RepoError | CheckStopped, Repo | Vitest> {
  const byFolder = Order.mapInput(
    Order.Tuple([Order.String, Order.String]),
    (m: PatchMutant) => [m.package, m.folder] as const
  )
  const folders = A.dedupeWith(
    A.sort(chosen, byFolder),
    (a: PatchMutant, b: PatchMutant) => a.package === b.package && a.folder === b.folder
  )
  for (const first of folders) {
    const work = yield* copied("baseline", first)
    const result = yield* ran(work)
    if (O.isNone(result) || !baselinePasses(result.value)) {
      yield* say(cases.BaselineFailed.make({ folder: first.folder, result }))
      return yield* CheckStopped.make({})
    }
    yield* say(cases.BaselinePassed.make({ folder: first.folder, passed: result.value.passed }))
  }
})

/**
 * Runs the patches' mutants, saying each line as it is known. It fails with `CheckFailed` (exit 1) when a mutant was
 * not held or a key is unknown, and with `CheckStopped` (exit 2) when an unchanged copy does not pass.
 *
 * @category programs
 */
export const patchMutants: {
  /**
   * Data-last. Listing a patch mutant without running its tests.
   *
   * **Example** (Listing a patch mutant without running its tests)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import * as R from "effect/Record"
   * import { inTree, json } from "../../../test/support/tree.ts"
   * import { Vitest } from "./Vitest.service.ts"
   * import { patchMutants } from "./PatchMutants.task.ts"
   *
   * const path = "packages/patches/test/math/add/mutants.json"
   * const entry = { key: "subtract", file: "add.js", old: "+", new: "-", why: "Subtracts the second term" }
   * const tree = R.singleton(path, json({ package: "math", mutants: [entry] }))
   * const listed: Array<string> = []
   * const run = patchMutants((finding) => Effect.sync(() => {
   *   if (finding._tag === "Listed") listed.push(finding.key)
   * }))({ list: true, only: O.none() }).pipe(Effect.provideService(Vitest, { missing: Effect.succeedNone, run: () => Effect.die("No test should run") }))
   * await Effect.runPromise(inTree(tree, run))
   * listed // => ["subtract"]
   * ```
   */
  (
    say: SayPatchMutants
  ): (flags: PatchMutantsFlags) => Effect.Effect<void, RepoError | CheckFailed | CheckStopped, Repo | Vitest>
  /**
   * Data-first. Refusing a patch mutant key absent from the repository.
   *
   * **Example** (Refusing a patch mutant key absent from the repository)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { inTree } from "../../../test/support/tree.ts"
   * import { Vitest } from "./Vitest.service.ts"
   * import { patchMutants } from "./PatchMutants.task.ts"
   *
   * const run = patchMutants({ list: true, only: O.some("missing") }, () => Effect.void).pipe(
   *   Effect.provideService(Vitest, { missing: Effect.succeedNone, run: () => Effect.die("No test should run") }),
   *   Effect.match({ onFailure: (error) => error._tag, onSuccess: () => "listed" })
   * )
   * const answer = await Effect.runPromise(inTree({}, run))
   * answer // => "CheckFailed"
   * ```
   */
  (
    flags: PatchMutantsFlags,
    say: SayPatchMutants
  ): Effect.Effect<void, RepoError | CheckFailed | CheckStopped, Repo | Vitest>
} = dual(
  2,
  Effect.fn("PatchMutants.run")(function* (
    flags: PatchMutantsFlags,
    say: SayPatchMutants
  ): Effect.fn.Return<void, RepoError | CheckFailed | CheckStopped, Repo | Vitest> {
    const repo = yield* Repo
    const every = yield* loaded()
    const wanted = flags.only.pipe(O.map(keysIn), O.filter(A.isReadonlyArrayNonEmpty))
    yield* refuseUnknown({ every, wanted, say })
    const chosen = O.match(wanted, {
      onNone: () => every,
      onSome: (keys) => A.filter(every, (m) => A.contains(keys, m.entry.key))
    })
    if (flags.list) {
      yield* Effect.forEach(
        chosen,
        (m) => say(cases.Listed.make({ key: m.entry.key, folder: m.folder, why: m.entry.why })),
        { concurrency: 1, discard: true }
      )
      return
    }
    if (A.isReadonlyArrayEmpty(chosen)) {
      yield* say(cases.NoMutants.make({}))
      return
    }
    yield* baselinesPass({ chosen, say })
    const verdicts = yield* Effect.forEach(chosen, (m) => judged(m, say), { concurrency: 1 })
    yield* repo.remove(repo.join(repo.root, patchesPackage, patchCopiesFolder, "baseline"))
    const held = A.length(A.filter(verdicts, (v) => v))
    yield* say(cases.Summary.make({ held, total: A.length(chosen) }))
    if (held !== A.length(chosen)) return yield* CheckFailed.make({})
  })
)
