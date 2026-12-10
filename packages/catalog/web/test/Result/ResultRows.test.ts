/**
 * The Result step's rows when the import is asked again (every return to the tab asks). The read is a new object when
 * it starts asking and another when it has answered; the rows are worked out from its answer, so an answer that says
 * the same thing works nothing out, and the table keeps its state. Built from the read, they were filtered, and the
 * table worked out, twice per return.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"

import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import { OutcomeReason, RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { importViewOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import { chosenFilterOf, shownRowsOf } from "@inventory/catalog-web/Result/ResultStep.atoms"
import { ResultFilter } from "@inventory/catalog-web/Result/values/ResultFilter.value"
import { settle } from "@inventory/client/TestWorld"

import { importId, registryOnTestClock, registryStart, viewAt } from "../support/catalog.ts"
import { noModelRecord } from "../support/resultModel.ts"

describe("the Result step's rows", () => {
  it("names every filter in its original order", () => {
    expect(ResultFilter.literals).toEqual(["All", "Created", "Updated", "Already", "NotImported", "TakenBack"])
  })

  it.effect(
    "are worked out once for an answer, however often the import is asked again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const rows = [
        RowOutcome.cases.Created.make({ rowNumber: 2, part: O.none(), sku: "BOLT", name: "Hex bolt" }),
        RowOutcome.cases.NotImported.make({
          rowNumber: 3,
          part: O.none(),
          sku: "NUT",
          name: "Hex nut",
          reason: OutcomeReason.cases.AsWritten.make({ text: "Cost is missing." }),
          decidedBy: DecidedBy.cases.Nobody.make({})
        })
      ]
      // What the tab holds of the import: the server answers the very same until something changes.
      const held = viewAt({
        revision: 4,
        status: "Imported",
        result: O.some(
          ImportResult.make({
            importedBy: "Dana Whitfield",
            importedAt: DateTime.makeUnsafe("2026-11-19T05:06:15.445Z"),
            created: 1,
            updated: 0,
            already: 0,
            notImported: 1,
            takenBack: 0,
            fixed: { rows: 0, cells: 0 },
            rows
          })
        )
      })
      let asked = 0
      // On the test's clock: the answers are given at once, and `settle` lets the reads finish with time standing still.
      const registry = yield* registryOnTestClock({
        ...registryStart,
        // The model has no record of the import: the step keeps the result today's read stored.
        model: O.some((yield* noModelRecord).client),
        endpoints: {
          imports: {
            get: () =>
              Effect.sync(() => {
                asked += 1
                return held
              })
          }
        }
      })
      registry.mount(importViewOf(importId))
      let worked = 0
      registry.subscribe(shownRowsOf(importId), () => (worked += 1))
      yield* settle
      const first = registry.get(shownRowsOf(importId))
      // Opens on what was left out.
      expect(first).toEqual([rows[1]])
      const before = worked

      registry.refresh(importViewOf(importId))
      yield* settle
      registry.refresh(importViewOf(importId))
      yield* settle
      expect(asked).toBe(3)
      expect(registry.get(shownRowsOf(importId))).toBe(first)
      expect(worked).toBe(before)
      registry.set(chosenFilterOf(importId), O.some("Created"))
      expect(registry.get(shownRowsOf(importId))).toEqual([rows[0]])
    })
  )
  it.effect(
    "shows taken-back rows ahead of left-out rows, and all rows when none were left out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const takenBack = RowOutcome.cases.TakenBack.make({ rowNumber: 2, part: O.none(), sku: "BOLT", name: "Hex bolt" })
      const notImported = RowOutcome.cases.NotImported.make({
        rowNumber: 3,
        part: O.none(),
        sku: "NUT",
        name: "Hex nut",
        reason: OutcomeReason.cases.AsWritten.make({ text: "Cost is missing." }),
        decidedBy: DecidedBy.cases.Nobody.make({})
      })
      const created = RowOutcome.cases.Created.make({ rowNumber: 2, part: O.none(), sku: "BOLT", name: "Hex bolt" })
      const already = RowOutcome.cases.Already.make({
        rowNumber: 3,
        part: O.none(),
        sku: "NUT",
        name: "Hex nut",
        reason: OutcomeReason.cases.AsWritten.make({ text: "Already stored." })
      })
      const result = ImportResult.make({
        importedBy: "Dana Whitfield",
        importedAt: DateTime.makeUnsafe("2026-11-19T05:06:15.445Z"),
        created: 0,
        updated: 0,
        already: 0,
        notImported: 1,
        takenBack: 1,
        fixed: { rows: 0, cells: 0 },
        rows: [takenBack, notImported]
      })
      const withdrawn = viewAt({ revision: 4, status: "TakenBack", result: O.some(result) })
      const clean = viewAt({
        revision: 5,
        status: "Imported",
        result: O.some(
          ImportResult.make({
            ...result,
            created: 1,
            already: 1,
            takenBack: 0,
            notImported: 0,
            rows: [created, already]
          })
        )
      })
      const registry = yield* registryOnTestClock({
        ...registryStart,
        // The model has no record of the import: the step keeps the result today's read stored.
        model: O.some((yield* noModelRecord).client),
        endpoints: { imports: { get: () => Effect.succeed(withdrawn) } }
      })
      registry.mount(shownRowsOf(importId))
      yield* settle
      expect(registry.get(shownRowsOf(importId))).toEqual([takenBack])
      registry.set(importViewOf(importId), clean)
      yield* settle
      expect(registry.get(shownRowsOf(importId))).toEqual([created, already])
    })
  )
})
