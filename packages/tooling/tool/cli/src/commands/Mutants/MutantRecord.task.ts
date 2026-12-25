/**
 * `mutants record`: writes what comparing runs saw into the packages' mutants files, so a mutant's record names the
 * story files that hold it and says how long its evidence takes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import type { Observation } from "./Mutants.schema.ts"
import { Holder, Mutant, MutantsFile, ObservedFile, mutantsFile, observedFile } from "./Mutants.schema.ts"

const encodeMutants = S.encodeEffect(S.fromJsonString(MutantsFile, { space: 2 }))

/** A time to the tenth of a second: a finer one would change the file on every recording and move no mutant. */
const toTenths = (time: Duration.Duration): Duration.Duration =>
  Duration.millis(Math.round(Duration.toMillis(time) / 100) * 100)

/**
 * A mutant with what a comparing run saw of it. The story files on record change only for a mutant a story holds, and
 * only when one was seen failing: a run that saw none takes no record away.
 *
 * **Details**
 *
 * `raise` also turns a mutant a story held into one a rule holds, where a rule was violated with every file run. Its
 * time is then left out, since the one seen is its story file's.
 *
 * **Example** (A title alone replaced by the file that held it)
 *
 * ```ts
 * import * as Duration from "effect/Duration"
 * import * as O from "effect/Option"
 * import { recordedMutant } from "./MutantRecord.task.ts"
 * import { Mutant, Observation } from "./Mutants.schema.ts"
 *
 * const mutant = Mutant.make({ key: "label", target: "Shop", kind: "Field", file: "src/Shop.ts",
 *   anchors: ["Sold"], until: O.none(), old: "sold", new: "sale", proof: O.none(),
 *   expect: "Story", trialRules: [], trialStories: ["a sale is labelled"] })
 * const seen = Observation.make({ key: "label", rules: [], stories: ["Shop: a sale is labelled"],
 *   seconds: O.some(Duration.seconds(4)) })
 *
 * recordedMutant({ mutant, seen, raise: false }).trialStories // => ["Shop: a sale is labelled"]
 * ```
 *
 * @category combinators
 */
export const recordedMutant = (input: {
  readonly mutant: Mutant
  readonly seen: Observation
  readonly raise: boolean
}): Mutant => {
  const { mutant, seen, raise } = input
  const seconds = seen.seconds.pipe(
    O.map(toTenths),
    O.orElse(() => mutant.seconds)
  )
  if (!Holder.is.Story(mutant.expect)) return Mutant.make(Struct.assign(mutant, { seconds }))
  if (raise && O.isSome(mutant.proof) && A.isReadonlyArrayNonEmpty(seen.rules)) {
    return Mutant.make(
      Struct.assign(mutant, {
        expect: "Rule" as const,
        trialRules: seen.rules,
        trialStories: seen.stories,
        seconds: O.none()
      })
    )
  }
  return Mutant.make(
    Struct.assign(mutant, {
      seconds,
      trialStories: A.isReadonlyArrayNonEmpty(seen.stories) ? seen.stories : mutant.trialStories
    })
  )
}

const named = (input: { readonly what: string; readonly keys: ReadonlyArray<string> }): ReadonlyArray<Line> =>
  A.isReadonlyArrayEmpty(input.keys) ? [] : [out(`  ${input.what}: ${A.join(input.keys, ", ")}`)]

const keysOf = (mutants: ReadonlyArray<Mutant>) => A.map(mutants, (mutant) => mutant.key)

/** Writes what was seen of one package's mutants into its mutants file, and says what it left as it was. */
const recordPackage = Effect.fn("Mutants.recordPackage")(function* (input: {
  readonly folder: string
  readonly seen: ReadonlyArray<Observation>
  readonly raise: boolean
}): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
  const repo = yield* Repo
  const { folder, seen, raise } = input
  const name = `${folder}/${mutantsFile}`
  const path = repo.join(repo.root, name)
  const file = yield* repo.json(MutantsFile)(path)
  const byKey = HashMap.fromIterable(A.map(seen, (each) => [each.key, each] as const))
  const seenOf = (mutant: Mutant) => HashMap.get(byKey, mutant.key)
  const mutants = A.map(file.mutants, (mutant) =>
    O.match(seenOf(mutant), {
      onNone: () => mutant,
      onSome: (each) => recordedMutant({ mutant, seen: each, raise })
    })
  )
  const text = yield* encodeMutants(MutantsFile.make(Struct.assign(file, { mutants }))).pipe(
    Effect.mapError((cause) => RepoError.make({ path, message: cause.message }))
  )
  yield* repo.write(path, `${text}\n`)
  const byStory = A.filter(mutants, (mutant) => Holder.is.Story(mutant.expect))
  const sawNone = A.filter(byStory, (mutant) =>
    O.exists(seenOf(mutant), (each) => A.isReadonlyArrayEmpty(each.stories))
  )
  const alsoRules = A.filter(byStory, (mutant) =>
    O.exists(seenOf(mutant), (each) => A.isReadonlyArrayNonEmpty(each.rules))
  )
  const unseen = A.filter(mutants, (mutant) => O.isNone(seenOf(mutant)))
  return [
    out(`${name}: ${mutants.length - unseen.length} of ${mutants.length} mutants recorded; format it before a commit`),
    ...named({ what: "held by a story on record, and none was seen failing", keys: keysOf(sawNone) }),
    ...named({ what: "held by a story on record, and a rule was violated too", keys: keysOf(alsoRules) }),
    ...named({ what: "not seen, and left as they were", keys: keysOf(unseen) })
  ]
})

/**
 * Writes every comparing run's observations found under a folder into the packages they are of, one after another; the
 * lines to print. A folder that holds none is an error.
 *
 * @category programs
 */
export const recordMutants = Effect.fn("Mutants.recordMutants")(function* (input: {
  readonly from: string
  readonly raise: boolean
}): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
  const repo = yield* Repo
  const from = repo.resolve(input.from)
  // `find` follows no link inside the folder: a mutant's copy left there holds one to itself.
  const found = yield* repo.run("find", ["-H", from, "-type", "f", "-name", observedFile])
  const paths = A.sort(A.filter(Str.split("\n")(found.stdout), Str.isNonEmpty), Order.String)
  if (A.isReadonlyArrayEmpty(paths)) {
    return [err(`no ${observedFile} under ${input.from}: a run with --judge compare leaves one beside its results`)]
  }
  const observed = yield* Effect.forEach(paths, repo.json(ObservedFile), { concurrency: 1 })
  const packages = A.sort(
    R.toEntries(A.groupBy(observed, (each) => each.folder)),
    Order.mapInput(Order.String, ([folder]: readonly [string, ReadonlyArray<ObservedFile>]) => folder)
  )
  const lines = yield* Effect.forEach(
    packages,
    ([folder, files]) => recordPackage({ folder, seen: A.flatMap(files, (each) => each.mutants), raise: input.raise }),
    { concurrency: 1 }
  )
  return A.flatten(lines)
})
