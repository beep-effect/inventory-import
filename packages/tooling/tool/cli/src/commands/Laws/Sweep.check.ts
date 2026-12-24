/**
 * The two tools of the sweep, over the dual law and the five shape laws: `laws places <path>` names every place
 * under a path that breaks one, listed files included, which the laws
 * themselves do not (a listed file passes at its number); and `laws lower` lowers each ledger to what the tree holds,
 * never raising one, and names a file whose number rose, which the law refuses. A third, `laws shapes <file…>`, answers
 * an edit at once (`beep hook shapes`): a file that now holds more places than its ledger is named.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { CodeFile } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import {
  dualGeneratorsSpec,
  dualPlainSpec,
  fnGenSpec,
  fnReturnSpec,
  opaqueStructsSpec,
  schemaTypesSpec,
  secretFieldsSpec,
  serviceShapeSpec
} from "./ShapeRules.check.ts"
import { dualSpec } from "./Shapes.check.ts"
import { foundIn } from "./internal/budget.ts"
import { hashedKitFiles } from "./internal/kit.ts"
import type { Ledger } from "./internal/ledger.ts"
import { readLedger, writeLedger } from "./internal/ledger.ts"
import type { ListedSpec } from "./internal/listed.ts"
import { exceptedIn, isBombadilSpec, listedFiles, listedReader, readListed } from "./internal/listed.ts"

/**
 * The laws the sweep reads. After a law’s ledger is deleted, only the exceptions in its specification apply.
 *
 * @category constants
 */
export const sweptSpecs: ReadonlyArray<ListedSpec> = [
  serviceShapeSpec,
  fnReturnSpec,
  fnGenSpec,
  dualSpec,
  dualGeneratorsSpec,
  dualPlainSpec,
  schemaTypesSpec,
  secretFieldsSpec,
  opaqueStructsSpec
]

/**
 * What the sweep's tools find
 *
 * @see {@link SweepFinding.Encoded} for the cases tagged `Place` and `Lowered` among others
 * @category models
 */
export const SweepFinding = S.TaggedUnion({
  Place: {
    check: S.String.pipe(S.annotateKey({ description: "The law the place breaks, as its root script is named" })),
    place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" }))
  },
  Lowered: {
    ledger: S.String.pipe(S.annotateKey({ description: "The ledger lowered, from the root" })),
    file: S.String.pipe(S.annotateKey({ description: "The listed file whose number fell" })),
    from: S.Int.pipe(S.annotateKey({ description: "Its number before" })),
    to: S.Int.pipe(S.annotateKey({ description: "Its number now; none takes it off" }))
  },
  Rose: {
    ledger: S.String.pipe(S.annotateKey({ description: "The ledger whose file rose, from the root" })),
    file: S.String.pipe(S.annotateKey({ description: "A file with more places than its ledger holds" })),
    held: S.Int.pipe(S.annotateKey({ description: "What its ledger holds; none for a file it does not name" })),
    now: S.Int.pipe(S.annotateKey({ description: "How many places it has" }))
  },
  Unlisted: {
    why: S.String.pipe(S.annotateKey({ description: "What went wrong reading the files or a ledger" }))
  },
  Broke: {
    check: S.String.pipe(S.annotateKey({ description: "The law the file now breaks more often" })),
    file: S.String.pipe(S.annotateKey({ description: "The file, from the root" })),
    held: S.Int.pipe(S.annotateKey({ description: "What its ledger and exceptions allow" })),
    now: S.Int.pipe(S.annotateKey({ description: "How many places it has" })),
    lines: S.String.pipe(S.annotateKey({ description: "The lines of its places, one of which is new" })),
    instead: S.String.pipe(S.annotateKey({ description: "What the law asks for instead" }))
  },
  Done: {
    said: S.String.pipe(S.annotateKey({ description: "What the tool did, in words" }))
  }
}).pipe(
  $I.annotate("SweepFinding", { description: "What the sweep's tools find" }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    sweepSentence: schema.match({
      Place: ({ check, place }) => out(`${place}  ${check}`),
      Lowered: ({ file, from, ledger, to }) => out(`lowered ${ledger}  ${file}  ${from} -> ${to}`),
      Rose: ({ file, held, ledger, now }) =>
        err(`${ledger}  ${file}  rose from ${held} to ${now}: the law refuses it; write what its lines say instead`),
      Unlisted: ({ why }) => err(why),
      Broke: ({ check, file, held, instead, lines, now }) =>
        err(`${file}  ${check}: ${now} places where ${held} are allowed, at lines ${lines}; write ${instead}`),
      Done: ({ said }) => out(said)
    })
  }))
)

export type SweepFinding = typeof SweepFinding.Type

export declare namespace SweepFinding {
  /**
   * The encoded form accepted by the `SweepFinding` schema.
   *
   * @see {@link SweepFinding} for the schema that checks the cases tagged `Place` and `Lowered` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Place"; readonly check: string; readonly place: string }
    | {
        readonly _tag: "Lowered"
        readonly ledger: string
        readonly file: string
        readonly from: number
        readonly to: number
      }
    | {
        readonly _tag: "Rose"
        readonly ledger: string
        readonly file: string
        readonly held: number
        readonly now: number
      }
    | { readonly _tag: "Unlisted"; readonly why: string }
    | {
        readonly _tag: "Broke"
        readonly check: string
        readonly file: string
        readonly held: number
        readonly now: number
        readonly lines: string
        readonly instead: string
      }
    | { readonly _tag: "Done"; readonly said: string }
}

/** A file and the lines in it that break a law's rule. */
interface FileLines {
  readonly file: string
  readonly found: ReadonlyArray<number>
}

/** Each file the law reads with the lines that break `spec`'s rule, for the files with more than its exceptions allow. */
const linesOf = Effect.fnUntraced(function* (
  spec: ListedSpec
): Effect.fn.Return<Result.Result<ReadonlyArray<FileLines>, string>, RepoError, Repo> {
  const repo = yield* Repo
  const listed = yield* listedFiles(spec)
  if (Result.isFailure(listed)) return Result.fail(listed.failure)
  const read = yield* Effect.forEach(
    listed.success,
    (file) =>
      Effect.map(repo.text(repo.join(repo.root, file)), (source): FileLines => ({
        file,
        found: foundIn(readListed({ file, source }, spec.offsets))
      })),
    { concurrency: 1 }
  )
  // A file its law's exceptions allow at exactly what it holds is not one the sweep has left to do.
  return Result.succeed(A.filter(read, (each) => A.length(each.found) > exceptedIn(spec)(each.file)))
})

/**
 * `laws places <path>`: every place under `path` that breaks one of the swept laws, its own file excepted or not.
 *
 * @category programs
 */
export const sweepPlaces = Effect.fn("Sweep.places")(function* (
  path: string
): Effect.fn.Return<ReadonlyArray<SweepFinding>, RepoError, Repo> {
  const each = yield* Effect.forEach(
    sweptSpecs,
    Effect.fnUntraced(function* (spec: ListedSpec): Effect.fn.Return<ReadonlyArray<SweepFinding>, RepoError, Repo> {
      const read = yield* linesOf(spec)
      if (Result.isFailure(read)) return [SweepFinding.cases.Unlisted.make({ why: read.failure })]
      return A.flatMap(
        A.filter(read.success, (each) => Str.startsWith(path)(each.file)),
        ({ file, found }) =>
          A.map(found, (line) => SweepFinding.cases.Place.make({ check: spec.check, place: `${file}:${line}` }))
      )
    }),
    { concurrency: 1 }
  )
  const found = A.flatten(each)
  return [...found, SweepFinding.cases.Done.make({ said: `${A.length(found)} places under ${path}` })]
})

/**
 * Each ledger of `specs` lowered to what the tree holds, never raised; a file that rose is named, not written.
 *
 * @category programs
 */
export const ledgersLowered = Effect.fn("Sweep.ledgersLowered")(function* (
  specs: ReadonlyArray<ListedSpec>
): Effect.fn.Return<ReadonlyArray<SweepFinding>, RepoError, Repo> {
  const each = yield* Effect.forEach(
    specs,
    Effect.fnUntraced(function* (spec: ListedSpec): Effect.fn.Return<ReadonlyArray<SweepFinding>, RepoError, Repo> {
      if (O.isNone(spec.ledger)) return []
      const path = spec.ledger.value
      const ledger = yield* readLedger(path)
      if (Result.isFailure(ledger)) return [SweepFinding.cases.Unlisted.make({ why: ledger.failure })]
      const read = yield* linesOf(spec)
      if (Result.isFailure(read)) return [SweepFinding.cases.Unlisted.make({ why: read.failure })]
      const now = R.fromIterableWith(read.success, ({ file, found }): [string, number] => [
        file,
        A.length(found) - exceptedIn(spec)(file)
      ])
      const rose = A.flatMap(R.toEntries(now), ([file, count]) => {
        const held = O.getOrElse(R.get(ledger.success, file), () => 0)
        return count > held ? [SweepFinding.cases.Rose.make({ ledger: path, file, held, now: count })] : []
      })
      const kept = A.flatMap(R.toEntries(ledger.success), ([file, held]) =>
        O.match(R.get(now, file), {
          onNone: () => [],
          onSome: (count): ReadonlyArray<[string, number]> => [[file, count < held ? count : held]]
        })
      )
      const lowered = A.flatMap(R.toEntries(ledger.success), ([file, held]) => {
        const to = O.match(
          A.findFirst(kept, ([kept]) => kept === file),
          { onNone: () => 0, onSome: ([, n]) => n }
        )
        return to < held ? [SweepFinding.cases.Lowered.make({ ledger: path, file, from: held, to })] : []
      })
      if (A.isReadonlyArrayNonEmpty(lowered)) yield* writeLedger({ shard: path, ledger: R.fromEntries(kept) })
      return [...lowered, ...rose]
    }),
    { concurrency: 1 }
  )
  const found = A.flatten(each)
  return [
    ...found,
    SweepFinding.cases.Done.make({
      said: `${A.length(A.filter(found, SweepFinding.guards.Lowered))} files lowered in ${A.length(A.filter(specs, (spec) => O.isSome(spec.ledger)))} ledgers`
    })
  ]
})

/**
 * `laws lower`: each swept ledger lowered to what the tree holds, never raised.
 *
 * @category programs
 */
export const sweepLower: Effect.Effect<ReadonlyArray<SweepFinding>, RepoError, Repo> = ledgersLowered(sweptSpecs)

/**
 * `laws shapes <file…>`: each file that now holds more places than its ledger (none once deleted) and exceptions allow
 * in a swept law,
 * with its lines, so an edit is answered while it is fresh. A file at or under its number says nothing.
 *
 * @category programs
 */
export const sweepFiles = Effect.fn("Sweep.files")(function* (
  files: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<SweepFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const hashed = yield* hashedKitFiles()
  const asked = A.filter(
    A.map(files, (file) => repo.relative(repo.resolve(repo.cwd, file), repo.root)),
    (file) => CodeFile.is(file) && !isBombadilSpec(file) && !A.contains(hashed, file)
  )
  const read = yield* Effect.forEach(
    asked,
    (file) =>
      Effect.map(repo.text(repo.join(repo.root, file)), (source) => {
        // Retain only line numbers when the command names many files.
        const reader = listedReader({ file, source })
        const laws = A.filter(sweptSpecs, (spec) => !A.some(spec.leftOut, (path) => Str.startsWith(path)(file)))
        // Several specifications share a check name and have different remedies.
        const lines = A.map(laws, (spec) => ({ spec, found: foundIn(reader(spec.offsets)) }))
        return { file, lines }
      }),
    { concurrency: 1 }
  )
  const each = yield* Effect.forEach(
    sweptSpecs,
    Effect.fnUntraced(function* (spec: ListedSpec): Effect.fn.Return<ReadonlyArray<SweepFinding>, RepoError, Repo> {
      // A law whose ledger the sweep deleted allows no place but its exceptions.
      const ledger = O.isSome(spec.ledger) ? yield* readLedger(spec.ledger.value) : Result.succeed<Ledger>({})
      if (Result.isFailure(ledger)) return [SweepFinding.cases.Unlisted.make({ why: ledger.failure })]
      return A.flatMap(read, ({ file, lines }) => {
        const match = A.findFirst(lines, (line) => line.spec === spec)
        if (O.isNone(match)) return []
        const { found } = match.value
        const listed = O.getOrElse(R.get(ledger.success, file), () => 0)
        const held = listed + exceptedIn(spec)(file)
        return A.length(found) > held
          ? [
              SweepFinding.cases.Broke.make({
                check: spec.check,
                file,
                held,
                now: A.length(found),
                lines: A.join(
                  A.map(A.dedupe(found), (line) => `${line}`),
                  ", "
                ),
                instead: spec.instead
              })
            ]
          : []
      })
    }),
    { concurrency: 1 }
  )
  const found = A.flatten(each)
  return [...found, SweepFinding.cases.Done.make({ said: `${A.length(found)} new breaks in ${A.length(asked)} files` })]
})
