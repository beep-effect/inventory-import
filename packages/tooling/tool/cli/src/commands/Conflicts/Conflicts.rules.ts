/**
 * Classifies conflicted files and summarizes how often each kind appears in replayed merges.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"

import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import type { ReplayedMerge } from "./Conflicts.schema.ts"
import { ConflictKind } from "./Conflicts.schema.ts"

/**
 * The kinds in the order the report gives them: the order `ConflictKind` lists them in.
 *
 * @category constants
 */
export const kindsInOrder: ReadonlyArray<ConflictKind> = ConflictKind.literals

const baseOf = (file: string): string => O.getOrElse(A.last(Str.split("/")(file)), () => file)

/** A document that records the status of work. */
const isStatusFile = ({ file, base }: { readonly file: string; readonly base: string }): boolean =>
  file === "CLAUDE.md" ||
  base === "PLAN.md" ||
  base === "SPEC.md" ||
  base === "README.md" ||
  (Str.startsWith("docs/")(file) && Str.endsWith(".md")(file))

/** A file written by a generator. */
const isGeneratedFile = ({ file, base }: { readonly file: string; readonly base: string }): boolean =>
  /(^|\/)ledgers\/[^/]+\.json$/.test(file) || base === "Encoded.types.test.ts" || Str.endsWith(".lock.json")(base)

/** A registry of shared repository configuration. */
const isRegistryFile = ({ file, base }: { readonly file: string; readonly base: string }): boolean =>
  file === "package.json" ||
  base === "turbo.json" ||
  file === "tsconfig.base.json" ||
  file === "defaults-baseline.json"

/**
 * The kind of a file a merge conflicted in. A log is a `DECISIONS.md` or `VERDICTS.md`; a status document is
 * `CLAUDE.md`, a `PLAN.md`, `SPEC.md` or `README.md`, or a page of `docs/`; a generated file is a ledger, a drift test
 * of written-out Encoded types or a lock of a model; a root registry is the root's `package.json`, a `turbo.json`, the
 * root's `tsconfig.base.json` or the defaults law's baseline; anything else is source.
 *
 * **Example** (The kind of a file a merge conflicted in)
 *
 * ```ts
 * import { kindOf } from "./Conflicts.rules.ts"
 *
 * kindOf("explorations/ideal-architecture/DECISIONS.md") // => "Log"
 * kindOf("packages/catalog/domain/ledgers/waits.json") // => "Generated"
 * ```
 *
 * @category getters
 */
export const kindOf = (file: string): ConflictKind => {
  const base = baseOf(file)
  if (base === "DECISIONS.md" || base === "VERDICTS.md") return "Log"
  if (isStatusFile({ file, base })) return "Status"
  if (isGeneratedFile({ file, base })) return "Generated"
  if (isRegistryFile({ file, base })) return "Registry"
  return "Source"
}

/**
 * Whether a merge conflicted in bookkeeping only: at least one file, and none of them source.
 *
 * @category predicates
 */
export const bookkeepingOnly = (merge: ReplayedMerge): boolean =>
  A.isReadonlyArrayNonEmpty(merge.files) && A.every(merge.files, (file) => kindOf(file) !== "Source")

/** How many times each value is in `values`, the most first, then by name. */
const counted = (values: ReadonlyArray<string>): ReadonlyArray<readonly [string, number]> =>
  A.sort(
    A.map(A.dedupe(values), (value) => [value, A.length(A.filter(values, (one) => one === value))] as const),
    Order.combine(
      Order.mapInput(Order.flip(Order.Number), ([, count]: readonly [string, number]) => count),
      Order.mapInput(Order.String, ([value]: readonly [string, number]) => value)
    )
  )

/** The words for nothing found, in place of an empty list. */
const orNone = (said: string): string => (Str.isEmpty(said) ? "none" : said)

const named = (pairs: ReadonlyArray<readonly [string, number]>): string =>
  A.join(
    A.map(pairs, ([file, count]) => `${file} (${count})`),
    ", "
  )

/**
 * The census of `merges` (every merge reachable from `at`, newest first) as research 01 reports it: how many conflicted,
 * on which days most, how many in bookkeeping only, how many in one file and which, and each kind's conflicts (a merge
 * and a file, counted once each) with its worst files.
 *
 * @category formatting
 */
export const censusLines: {
  /**
   * Data-last. Naming the revision used for the census.
   *
   * **Example** (Naming the revision used for the census)
   *
   * ```ts
   * import * as Str from "effect/String"
   * import * as O from "effect/Option"
   * import { censusLines } from "./Conflicts.rules.ts"
   *
   * O.exists(O.fromUndefinedOr(censusLines("release")([])[0]), (line) => Str.startsWith("conflicts census at release:")(line.text)) // => true
   * ```
   */
  (at: string): (merges: ReadonlyArray<ReplayedMerge>) => ReadonlyArray<Line>
  /**
   * Data-first. Reporting a census with no merges.
   *
   * **Example** (Reporting a census with no merges)
   *
   * ```ts
   * import * as Str from "effect/String"
   * import * as O from "effect/Option"
   * import { censusLines } from "./Conflicts.rules.ts"
   *
   * O.exists(O.fromUndefinedOr(censusLines([], "main")[0]), (line) => Str.includes("0 of 0 merges conflicted")(line.text)) // => true
   * ```
   */
  (merges: ReadonlyArray<ReplayedMerge>, at: string): ReadonlyArray<Line>
} = dual(2, (merges: ReadonlyArray<ReplayedMerge>, at: string): ReadonlyArray<Line> => {
  const conflicted = A.filter(merges, (merge) => A.isReadonlyArrayNonEmpty(merge.files))
  const days = A.take(counted(A.map(conflicted, (merge) => DateTime.formatIsoDateUtc(merge.day))), 3)
  const single = A.filter(conflicted, (merge) => A.length(merge.files) === 1)
  const singleWorst = A.take(counted(A.flatMap(single, (merge) => merge.files)), 1)
  const pairs = A.flatMap(conflicted, (merge) => A.dedupe(merge.files))
  const kinds = A.map(kindsInOrder, (kind) => {
    const files = A.filter(pairs, (file) => kindOf(file) === kind)
    return out(
      `  ${ConflictKind.kindWords(kind)}: ${A.length(files)} conflicts; worst ${orNone(named(A.take(counted(files), 3)))}`
    )
  })
  return [
    out(
      `conflicts census at ${at}: ${A.length(conflicted)} of ${A.length(merges)} merges conflicted, the most on ${orNone(named(days))}`
    ),
    out(
      `  ${A.length(A.filter(conflicted, bookkeepingOnly))} of them in logs, plans, generated files and root registries only: no source file`
    ),
    out(`  ${A.length(single)} in exactly one file; most often ${orNone(named(singleWorst))}`),
    out(`  each conflict a merge and a file, ${A.length(pairs)} in all, by kind:`),
    ...kinds
  ]
})

/**
 * Reports merges whose conflicts were confined to bookkeeping files. The sample starts immediately after the
 * baseline and counts the oldest merges first. The report includes how many merges remain to reach the limit.
 *
 * **Details**
 *
 * decision: 2026-11-29-census-command-and-target
 *
 * @category formatting
 */
export const targetLines = (input: {
  readonly after: string
  readonly limit: number
  readonly merges: ReadonlyArray<ReplayedMerge>
}): ReadonlyArray<Line> => {
  const counted = A.take(input.merges, input.limit)
  const missed = A.filter(counted, bookkeepingOnly)
  const short = A.length(counted) < input.limit ? `, ${input.limit - A.length(counted)} to come` : ""
  if (A.isReadonlyArrayEmpty(missed))
    return [
      out(
        `conflicts census OK  none of the ${A.length(counted)} merges after ${input.after} conflicted in bookkeeping only${short}`
      )
    ]
  return [
    err(
      `conflicts census FAIL  ${A.length(missed)} of the ${A.length(counted)} merges after ${input.after} conflicted in bookkeeping only${short}: a file two unrelated lanes both edit is left, at:`
    ),
    ...A.map(missed, (merge) =>
      err(`  ${merge.commit} (${DateTime.formatIsoDateUtc(merge.day)}): ${A.join(merge.files, ", ")}`)
    )
  ]
}
