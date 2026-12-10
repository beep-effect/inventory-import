/**
 * Match's table, read from the annotation on its row (`MatchRow`): definition check with no problem, opening columns
 * and order, read-only guarantee, and projection from `ColumnMatch`.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import { vi } from "vitest"

import { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { ColumnPick } from "@inventory/catalog-contract/Import/values/ColumnPick.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { matchBindingOf, matchRowOf } from "@inventory/catalog-web/Match/MatchTable.atoms"
import { matchDefinition, matchKit, matchMetadata, matchTable } from "@inventory/catalog-web/Match/MatchTable.data"
import { checkDefinition, marksAnEdit } from "@inventory/data-table/Definition.rules"

import { emptyTable } from "../support/catalog.ts"

vi.mock("@inventory/ui/components/toast", () => ({ toast: {}, Toaster: () => null }))
vi.mock("@ui-sdk/react/toast", () => ({ toast: {} }))

vi.hoisted(() => {
  vi.stubGlobal("document", { cookie: "" })
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { innerWidth: 1440, location: { pathname: "/imports/imp_1/match", search: "" } })
  )
})

type CheckFailure =
  | Result.Result.Failure<typeof matchDefinition>
  | Result.Result.Failure<typeof matchMetadata>
  | Result.Result.Failure<ReturnType<typeof checkDefinition>>
type TableFailure = Result.Result.Failure<typeof matchTable>

describe("Match's table, read from the annotation on its row", () => {
  it.effect(
    "is a definition the check finds no problem with",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CheckFailure> {
      const { definition, metadata } = yield* Effect.fromResult(
        Result.all({ definition: matchDefinition, metadata: matchMetadata })
      )
      yield* Effect.fromResult(checkDefinition(definition, metadata, matchKit))
    })
  )

  it.effect(
    "opens with today's columns, words and order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TableFailure> {
      const table = yield* Effect.fromResult(matchTable)
      expect(A.map(table.columns, ({ property, label }) => [property.name, label])).toEqual([
        ["field", "Field"],
        ["fileColumn", "File column"],
        ["how", "Matched"],
        ["examples", "Examples"]
      ])
      expect(A.map(table.definition.columns, ({ opening }) => [opening.width, opening.pin])).toEqual([
        [O.some(220), "None"],
        [O.some(270), "None"],
        [O.some(190), "None"],
        [O.none(), "None"]
      ])
      expect(table.definition.opening.quickFacets).toEqual(["how"])
      expect(table.definition.opening.alwaysShown).toEqual(["field"])
      expect(table.definition.opening.order).toEqual([])
    })
  )

  it.effect(
    "reads only: no column edits, and the binding offers no cell editing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TableFailure> {
      const table = yield* Effect.fromResult(matchTable)
      expect(marksAnEdit(table.definition.columns)).toBe(false)
      expect(A.dedupe(A.map(table.definition.columns, ({ access }) => access))).toEqual(["Reads"])
      const resolved = yield* Effect.fromResult(matchBindingOf(ImportId.make("00000000-0000-4000-8000-000000000001")))
      assertNone(resolved.edit)
    })
  )

  it("projects matched and unmatched ColumnMatch entries into MatchRow", () => {
    const matched = matchRowOf({
      entry: ColumnMatch.cases.Heading.make({
        field: "sku",
        column: ColumnPick.make({ index: 0, header: "SKU", examples: ["A-1", "B-2"] })
      }),
      table: emptyTable
    })
    expect(matched.field).toBe("sku")
    expect(matched.columnIndex).toEqual(O.some(0))
    expect(matched.fileColumn).toBe("A: SKU")
    expect(matched.how).toBe("Heading")
    expect(matched.examples).toEqual(O.some("A-1 · B-2"))

    const unmatched = matchRowOf({
      entry: ColumnMatch.cases.None.make({ field: "description" }),
      table: emptyTable
    })
    expect(unmatched.field).toBe("description")
    expect(unmatched.columnIndex).toEqual(O.none())
    expect(unmatched.fileColumn).toBe("None")
    expect(unmatched.how).toBe("None")
    expect(unmatched.examples).toEqual(O.none())
  })
})
