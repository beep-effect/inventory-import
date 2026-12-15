/**
 * The decisions a draft names to the person: those it could not keep, and those somebody decided since.
 * Its package's own: the draft's atoms and the files beside this one name decisions through it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { dual, identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"

import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"

import { sameDecision } from "./Draft.rules.ts"
import { noRows } from "./DraftHolds.data.ts"
import { changesOf } from "./DraftHolds.rules.ts"
import { Named } from "./values/Named.value.ts"
import type { RowChanges, RowDecision } from "./values/State.value.ts"
import { State } from "./values/State.value.ts"
import type { Waiting } from "./values/Waiting.value.ts"

/**
 * One decision of one row.
 *
 * @category models
 */
export type OfRow = readonly [rowId: string, decision: O.Option<RowDecision>]

interface NamedRow {
  readonly first: O.Option<RowDecision>
  readonly firstAt: number
  readonly beside: ReadonlyArray<O.Option<RowDecision>>
  readonly besideAt?: number
}

/**
 * Decisions as they are named: one of each row, what else there was of it beside, each once; and theirs.
 *
 * @category constructors
 */
export const naming: {
  /**
   * Data-first. Naming a row with a pending take-back.
   *
   * **Example** (Naming a row with a pending take-back)
   *
   * ```ts
   * import * as R from "effect/Record"
   * import { naming } from "@inventory/catalog-web/Draft/DraftNaming.rules"
   * import * as O from "effect/Option"
   *
   * R.keys(naming([["row-1", O.none()]], {}).rows) // => ["row-1"]
   * ```
   */
  (decisions: ReadonlyArray<OfRow>, theirs: RowChanges): Named
  /**
   * Data-last. Excluding comparisons for rows outside the notice.
   *
   * **Example** (Excluding comparisons for rows outside the notice)
   *
   * ```ts
   * import { naming } from "@inventory/catalog-web/Draft/DraftNaming.rules"
   * import * as O from "effect/Option"
   *
   * naming({ "row-2": O.none() })([["row-1", O.none()]]).theirs // => {}
   * ```
   */
  (theirs: RowChanges): (decisions: ReadonlyArray<OfRow>) => Named
} = dual(2, (decisions: ReadonlyArray<OfRow>, theirs: RowChanges): Named => {
  const byRow = A.reduce(decisions, HashMap.empty<string, NamedRow>(), (rows, [rowId, decision], index) => {
    if (rowId === "__proto__") return rows
    const before = HashMap.get(rows, rowId)
    if (O.isNone(before)) return HashMap.set(rows, rowId, { first: decision, firstAt: index, beside: [] })
    const row = before.value
    if (sameDecision(row.first, decision) || A.some(row.beside, (other) => sameDecision(other, decision))) return rows
    return HashMap.set(rows, rowId, { ...row, beside: A.append(row.beside, decision), besideAt: row.besideAt ?? index })
  })
  const rows = R.fromEntries(
    Iterable.filterMap(decisions, ([rowId, decision], index) =>
      byRow.pipe(
        HashMap.get(rowId),
        O.exists((row) => row.firstAt === index)
      )
        ? Result.succeed([rowId, decision] as const)
        : Result.failVoid
    )
  )
  // The first alternative may arrive in a different order from the first decisions.
  const beside = R.fromEntries(
    Iterable.filterMap(decisions, ([rowId], index) => {
      const row = HashMap.get(byRow, rowId)
      return O.isSome(row) && row.value.besideAt === index
        ? Result.succeed([rowId, row.value.beside] as const)
        : Result.failVoid
    })
  )
  return Named.make({ rows, beside, theirs: R.filter(theirs, (_decision, rowId) => R.has(rows, rowId)) })
})

/**
 * The decisions named, one by one: each row's first before what else there was of it.
 *
 * @category getters
 */
export const eachNamed = (named: Named): ReadonlyArray<OfRow> => [
  ...R.toEntries(named.rows),
  ...A.flatMap(R.toEntries(named.beside), ([rowId, others]) => A.map(others, (one): OfRow => [rowId, one]))
]

/**
 * A naming as the import stands: the decisions it does not hold (what it holds was taken), and what it holds instead.
 *
 * @category combinators
 */
export const againstImport: {
  /**
   * Data-first. Leaving out a decision the import already holds.
   *
   * **Example** (Leaving out a decision the import already holds)
   *
   * ```ts
   * import { againstImport } from "@inventory/catalog-web/Draft/DraftNaming.rules"
   * import { Named } from "@inventory/catalog-web/Draft/values/Named.value"
   * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import * as O from "effect/Option"
   *
   * const decision = RowDecision.fromParts({ accepted: ["uom"] })
   * const named = Named.make({ rows: { "row-1": O.some(decision) } })
   *
   * O.isNone(againstImport(named, { "row-1": decision })) // => true
   * ```
   */
  (named: Named, decisions: SavedDecisions): O.Option<Named>
  /**
   * Data-last. Keeping an acceptance absent from the import.
   *
   * **Example** (Keeping an acceptance absent from the import)
   *
   * ```ts
   * import { againstImport } from "@inventory/catalog-web/Draft/DraftNaming.rules"
   * import { Named } from "@inventory/catalog-web/Draft/values/Named.value"
   * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import * as O from "effect/Option"
   *
   * const decision = RowDecision.fromParts({ accepted: ["uom"] })
   * const named = Named.make({ rows: { "row-1": O.some(decision) } })
   *
   * O.isSome(againstImport({})(named)) // => true
   * ```
   */
  (decisions: SavedDecisions): (named: Named) => O.Option<Named>
} = dual(2, (named: Named, decisions: SavedDecisions): O.Option<Named> => {
  const left = naming(
    A.filter(eachNamed(named), ([rowId, decision]) => !sameDecision(R.get(decisions, rowId), decision)),
    R.map(named.theirs, (_then, rowId) => R.get(decisions, rowId))
  )
  return R.isEmptyReadonlyRecord(left.rows) ? O.none() : O.some(left)
})

/**
 * The decisions of a naming the import already holds: the rest of `againstImport`.
 *
 * @category combinators
 */
export const saidByImport: {
  /**
   * Data-first. Recognizing the acceptance stored in the import.
   *
   * **Example** (Recognizing the acceptance stored in the import)
   *
   * ```ts
   * import { saidByImport } from "@inventory/catalog-web/Draft/DraftNaming.rules"
   * import { Named } from "@inventory/catalog-web/Draft/values/Named.value"
   * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import * as O from "effect/Option"
   *
   * const decision = RowDecision.fromParts({ accepted: ["uom"] })
   * const named = Named.make({ rows: { "row-1": O.some(decision) } })
   *
   * O.isSome(saidByImport(named, { "row-1": decision })) // => true
   * ```
   */
  (named: Named, decisions: SavedDecisions): O.Option<Named>
  /**
   * Data-last. Ignoring an acceptance the import never stored.
   *
   * **Example** (Ignoring an acceptance the import never stored)
   *
   * ```ts
   * import { saidByImport } from "@inventory/catalog-web/Draft/DraftNaming.rules"
   * import { Named } from "@inventory/catalog-web/Draft/values/Named.value"
   * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import * as O from "effect/Option"
   *
   * const decision = RowDecision.fromParts({ accepted: ["uom"] })
   * const named = Named.make({ rows: { "row-1": O.some(decision) } })
   *
   * O.isNone(saidByImport({})(named)) // => true
   * ```
   */
  (decisions: SavedDecisions): (named: Named) => O.Option<Named>
} = dual(2, (named: Named, decisions: SavedDecisions): O.Option<Named> => {
  const said = naming(
    A.filter(eachNamed(named), ([rowId, decision]) => sameDecision(R.get(decisions, rowId), decision)),
    noRows
  )
  return R.isEmptyReadonlyRecord(said.rows) ? O.none() : O.some(said)
})

/**
 * Several namings of which there may be none, as one.
 *
 * @category combinators
 */
export const joined = (several: ReadonlyArray<O.Option<Named>>): O.Option<Named> => {
  const some = A.getSomes(several)
  return A.isReadonlyArrayNonEmpty(some) ? O.some(eachOnce(some)) : O.none()
}

/**
 * What was left over so far, with more of it.
 *
 * @category combinators
 */
export const leaving: {
  /**
   * Data-first. Adding the first unsaved row to the notice.
   *
   * **Example** (Adding the first unsaved row to the notice)
   *
   * ```ts
   * import * as R from "effect/Record"
   * import { leaving } from "@inventory/catalog-web/Draft/DraftNaming.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Named } from "@inventory/catalog-web/Draft/values/Named.value"
   * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import * as O from "effect/Option"
   *
   * const decision = RowDecision.fromParts({ accepted: ["uom"] })
   * const named = Named.make({ rows: { "row-1": O.some(decision) } })
   *
   * O.map(leaving(State.make({}), O.some(named)), (notice) => R.keys(notice.rows)) // => O.some(["row-1"])
   * ```
   */
  (draft: State, more: O.Option<Named>): O.Option<Named>
  /**
   * Data-last. Keeping previously named rows when no new rows arrive.
   *
   * **Example** (Keeping previously named rows when no new rows arrive)
   *
   * ```ts
   * import * as R from "effect/Record"
   * import { leaving } from "@inventory/catalog-web/Draft/DraftNaming.rules"
   * import { State } from "@inventory/catalog-web/Draft/values/State.value"
   * import { Named } from "@inventory/catalog-web/Draft/values/Named.value"
   * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import * as O from "effect/Option"
   *
   * const decision = RowDecision.fromParts({ accepted: ["uom"] })
   * const named = Named.make({ rows: { "row-1": O.some(decision) } })
   *
   * O.map(leaving(O.none())(State.make({ leftOver: O.some(named) })), (notice) => R.keys(notice.rows)) // => O.some(["row-1"])
   * ```
   */
  (more: O.Option<Named>): (draft: State) => O.Option<Named>
} = dual(2, (draft: State, more: O.Option<Named>): O.Option<Named> => {
  const several = A.getSomes([draft.leftOver, more])
  return A.isReadonlyArrayNonEmpty(several) ? O.some(eachOnce(several)) : O.none()
})

/**
 * Several namings as one: each decision of each row once.
 *
 * **Example** (Combining two tabs that name the same decision)
 *
 * ```ts
 * import * as R from "effect/Record"
 * import * as O from "effect/Option"
 * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
 * import { Named } from "@inventory/catalog-web/Draft/values/Named.value"
 * import { eachOnce } from "@inventory/catalog-web/Draft/DraftNaming.rules"
 *
 * const named = Named.make({ rows: { "row-12": O.some(RowDecision.fromFlags({ out: true })) }, beside: {}, theirs: {} })
 * const merged = eachOnce([named, named])
 * R.keys(merged.rows)
 * // => ["row-12"]
 * R.keys(merged.beside)
 * // => []
 * ```
 *
 * @category combinators
 */
export const eachOnce = (several: ReadonlyArray<Named>): Named =>
  naming(A.flatMap(several, eachNamed), R.fromEntries(Iterable.flatMap(several, (one) => R.toEntries(one.theirs))))

/**
 * Every decision of the person's in what a browser kept, to be named: waiting, a side of a line with what the server
 * held beside it, or left over by an import that was closed.
 *
 * **Details**
 *
 * If an import was closed, its saved leftover decisions are returned directly, including rows the person left out.
 *
 * @category getters
 */
export const decisionsIn = (kept: Waiting): Named =>
  O.match(kept.leftOver, {
    onSome: identity,
    onNone: () =>
      naming(
        [
          ...R.toEntries(changesOf(kept.rows)),
          ...A.flatMap(R.toEntries(kept.lines), ([rowId, line]) =>
            A.map(line.sides, (side): OfRow => [rowId, side.decision])
          )
        ],
        R.filterMap(
          kept.lines,
          Filter.fromPredicateOption((line) => line.theirs)
        )
      )
  })
