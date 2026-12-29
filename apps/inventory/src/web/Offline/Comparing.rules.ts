/**
 * One round of questions to this browser's copy of the inventory. A round that is not answered in time counts as no
 * answer: what was known stays on screen, no longer as verified. Nothing else on the page waits for a round.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { Coverage } from "@inventory/catalog-contract/Comparison/values/Coverage.value"
import { comparedAtOnce } from "@inventory/catalog-local/Draft"
import type { Comparison } from "@inventory/catalog-web/Review/OfflineComparison.rules"

import type { Owner } from "./Owner.browser.ts"

/**
 * How long a round may take, and how often the page asks again while a review is on screen, in milliseconds.
 *
 * @category constants
 */
export const comparisonPace = 10_000

// What two answers must share to come from one copy. The time of the check may move on between them.
const copyOf = (coverage: Coverage) => ({
  kind: coverage.kind,
  marker: Coverage.guards.Never(coverage) ? O.none() : O.some(coverage.marker)
})

// The parts of a long file may be read around a change of the copy. They fit together only when all saw the same one.
const sameCopy = (coverages: ReadonlyArray<Coverage>): boolean =>
  A.dedupeWith(A.map(coverages, copyOf), Eq.equals).length === 1

const outdated = (last: Comparison): Comparison => {
  const { coverage } = last
  if (!Coverage.guards.Verified(coverage)) return last
  const { marker, verifiedAt } = coverage
  return Struct.assign(last, { coverage: Coverage.cases.Behind.make({ marker, verifiedAt }) })
}

/**
 * Ask for every key, in as many questions as it takes. A copy that changed between two of them gives no answer.
 *
 * @category programs
 */
export const compareRound = Effect.fn("Offline.compareRound")(function* (input: {
  readonly keys: ReadonlyArray<string>
  readonly last: O.Option<Comparison>
  readonly ask: Owner["compare"]
}): Effect.fn.Return<O.Option<Comparison>> {
  const { ask, keys, last } = input
  // A file with no SKU to look up still learns when the inventory was last verified.
  const questions = A.isReadonlyArrayEmpty(keys) ? [keys] : A.chunksOf(keys, comparedAtOnce)
  const answer = yield* Effect.gen(function* () {
    const parts = yield* Effect.forEach(questions, (skus) => ask(skus), { concurrency: 1 })
    if (!sameCopy(A.map(parts, (part) => part.coverage))) return O.none<Comparison>()
    return O.map(A.head(parts), ({ coverage }): Comparison => {
      const items = A.flatMap(parts, (part) => part.items)
      return { coverage, items, asked: HashSet.fromIterable(keys) }
    })
  }).pipe(
    Effect.timeout(comparisonPace),
    Effect.orElseSucceed(() => O.none<Comparison>())
  )
  return O.orElse(answer, () => O.map(last, outdated))
})
