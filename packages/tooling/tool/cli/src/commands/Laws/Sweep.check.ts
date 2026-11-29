/**
 * The two tools of the shape-rules sweep (goals/shape-rules, step 5), over the dual law and the five shape-rules
 * laws: `laws places <path>` names every place under a path that breaks one, listed files included, which the laws
 * themselves do not (a listed file passes at its number); and `laws lower` lowers each ledger to what the tree holds,
 * never raising one, and names a file whose number rose, which the law refuses.
 *
 * @packageDocumentation
 */
import { $RepoCliId } from "@beep/identity/packages"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, type Line, out } from "../../Report.schema.ts"
import { readLedger } from "./internal/ledger.ts"
import { exceptedIn, listedFiles, type ListedSpec, readListed } from "./internal/listed.ts"
import {
  dualGeneratorsSpec,
  fnReturnSpec,
  opaqueStructsSpec,
  schemaTypesSpec,
  serviceShapeSpec
} from "./ShapeRules.check.ts"
import { dualSpec } from "./Shapes.check.ts"

const $I = $RepoCliId.create("commands/Laws/Sweep.check")

const pretty = S.encodeEffect(S.fromJsonString(S.Unknown, { space: 2 }))

/** The laws the sweep reads, each with its ledger. */
export const sweptSpecs: ReadonlyArray<ListedSpec> = [
  serviceShapeSpec,
  fnReturnSpec,
  dualSpec,
  dualGeneratorsSpec,
  schemaTypesSpec,
  opaqueStructsSpec
]

/**
 * What the sweep's tools find.
 *
 * @category schemas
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
  Done: {
    said: S.String.pipe(S.annotateKey({ description: "What the tool did, in words" }))
  }
}).pipe($I.annoteSchema("SweepFinding", { description: "What the sweep's tools find" }))

/**
 * The decoded value of `SweepFinding`.
 *
 * @category models
 */
export type SweepFinding = typeof SweepFinding.Type

/**
 * The encoded value of `SweepFinding`, written out.
 *
 * @category models
 */
export declare namespace SweepFinding {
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
    | { readonly _tag: "Done"; readonly said: string }
}

/**
 * The line each finding prints.
 *
 * @category rendering
 */
export const sweepSentence: (finding: SweepFinding) => Line = SweepFinding.match({
  Place: ({ check, place }) => out(`${place}  ${check}`),
  Lowered: ({ file, from, ledger, to }) => out(`lowered ${ledger}  ${file}  ${from} -> ${to}`),
  Rose: ({ file, held, ledger, now }) =>
    err(`${ledger}  ${file}  rose from ${held} to ${now}: the law refuses it; write what its lines say instead`),
  Unlisted: ({ why }) => err(why),
  Done: ({ said }) => out(said)
})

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
        found: readListed({ file, source }, spec.offsets).found
      })),
    { concurrency: 1 }
  )
  // A file its law's exceptions allow at exactly what it holds is not one the sweep has left to do.
  return Result.succeed(A.filter(read, (each) => A.length(each.found) > exceptedIn(spec)(each.file)))
})

/**
 * `laws places <path>`: every place under `path` that breaks one of the swept laws, its own file listed or not.
 *
 * @category rules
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
 * `laws lower`: each swept ledger lowered to what the tree holds, never raised; a file that rose is named, not written.
 *
 * @category rules
 */
export const sweepLower = Effect.fn("Sweep.lower")(function* (): Effect.fn.Return<
  ReadonlyArray<SweepFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const each = yield* Effect.forEach(
    sweptSpecs,
    Effect.fnUntraced(function* (spec: ListedSpec): Effect.fn.Return<ReadonlyArray<SweepFinding>, RepoError, Repo> {
      const ledger = yield* readLedger(spec.ledger)
      if (Result.isFailure(ledger)) return [SweepFinding.cases.Unlisted.make({ why: ledger.failure })]
      const read = yield* linesOf(spec)
      if (Result.isFailure(read)) return [SweepFinding.cases.Unlisted.make({ why: read.failure })]
      const now = R.fromEntries(
        A.map(read.success, ({ file, found }): [string, number] => [file, A.length(found) - exceptedIn(spec)(file)])
      )
      const rose = A.flatMap(R.toEntries(now), ([file, count]) => {
        const held = O.match(R.get(ledger.success, file), { onNone: () => 0, onSome: (n) => n })
        return count > held ? [SweepFinding.cases.Rose.make({ ledger: spec.ledger, file, held, now: count })] : []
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
        return to < held ? [SweepFinding.cases.Lowered.make({ ledger: spec.ledger, file, from: held, to })] : []
      })
      if (A.isReadonlyArrayNonEmpty(lowered)) {
        const sorted = A.sort(
          kept,
          Order.mapInput(Order.String, ([file]: [string, number]) => file)
        )
        const text = yield* pretty(R.fromEntries(sorted)).pipe(Effect.orDie)
        yield* repo.write(repo.join(repo.root, spec.ledger), `${text}\n`)
      }
      return [...lowered, ...rose]
    }),
    { concurrency: 1 }
  )
  const found = A.flatten(each)
  return [
    ...found,
    SweepFinding.cases.Done.make({
      said: `${A.length(A.filter(found, SweepFinding.guards.Lowered))} files lowered in ${A.length(sweptSpecs)} ledgers`
    })
  ]
})
