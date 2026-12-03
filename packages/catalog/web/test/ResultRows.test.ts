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

import { vi } from "vitest"

import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import { OutcomeReason, RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { importViewOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import { shownRows } from "@inventory/catalog-web/ResultStep"
import { settle } from "@inventory/client/TestWorld"

import { importId, registryOnTestClock, registryStart, viewAt } from "./support/catalog.ts"

// The step's module asks how wide the window is when it is first read: a desk-wide page with no sidebar cookie.
vi.hoisted(() => {
  Object.assign(globalThis, {
    document: { cookie: "" },
    window: { innerWidth: 1440, addEventListener: () => undefined, removeEventListener: () => undefined }
  })
})
vi.mock("sonner", () => ({ toast: Object.assign(() => 0, { dismiss: () => undefined, error: () => 0 }) }))

describe("the Result step's rows", () => {
  it.effect(
    "are worked out once for an answer, however often the import is asked again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const rows = [
        RowOutcome.cases.created.make({ rowNumber: 2, part: O.none(), sku: "BOLT", name: "Hex bolt" }),
        RowOutcome.cases.notImported.make({
          rowNumber: 3,
          part: O.none(),
          sku: "NUT",
          name: "Hex nut",
          reason: OutcomeReason.cases.AsWritten.make({ text: "Cost is missing." }),
          decidedBy: DecidedBy.cases.nobody.make({})
        })
      ]
      // What the tab holds of the import: the server answers the very same until something changes.
      const held = viewAt({
        revision: 4,
        status: "imported",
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
      registry.subscribe(shownRows(importId), () => (worked += 1))
      yield* settle
      const first = registry.get(shownRows(importId))
      // Opens on what was left out.
      expect(first).toEqual([rows[1]])
      const before = worked

      registry.refresh(importViewOf(importId))
      yield* settle
      registry.refresh(importViewOf(importId))
      yield* settle
      expect(asked).toBe(3)
      expect(registry.get(shownRows(importId))).toBe(first)
      expect(worked).toBe(before)
    })
  )
  it.effect(
    "shows taken-back rows ahead of left-out rows, and all rows when none were left out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const takenBack = RowOutcome.cases.takenBack.make({ rowNumber: 2, part: O.none(), sku: "BOLT", name: "Hex bolt" })
      const notImported = RowOutcome.cases.notImported.make({
        rowNumber: 3,
        part: O.none(),
        sku: "NUT",
        name: "Hex nut",
        reason: OutcomeReason.cases.AsWritten.make({ text: "Cost is missing." }),
        decidedBy: DecidedBy.cases.nobody.make({})
      })
      const created = RowOutcome.cases.created.make({ rowNumber: 2, part: O.none(), sku: "BOLT", name: "Hex bolt" })
      const already = RowOutcome.cases.already.make({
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
      const withdrawn = viewAt({ revision: 4, status: "takenBack", result: O.some(result) })
      const clean = viewAt({
        revision: 5,
        status: "imported",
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
        endpoints: { imports: { get: () => Effect.succeed(withdrawn) } }
      })
      registry.mount(shownRows(importId))
      yield* settle
      expect(registry.get(shownRows(importId))).toEqual([takenBack])
      registry.set(importViewOf(importId), clean)
      yield* settle
      expect(registry.get(shownRows(importId))).toEqual([created, already])
    })
  )
})
