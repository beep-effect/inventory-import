/**
 * The Activity page's "Decisions" list as a person reads it: each column's words, cells and titles for a value a rule
 * applied, a proposal a person accepted and a value a person typed, each row's key, and the rows read from the server.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { vi } from "vitest"

import * as English from "@beep/locale/English"
import * as Formatters from "@beep/locale/Formatters"
import { readerTags } from "@beep/locale/LocaleTag"
import { Reader } from "@beep/locale/Reader"
import { wordsFor } from "@beep/locale/Words"

import { changeHowBook } from "@inventory/catalog-contract/Import/values/Change.value"
import { ChangeRecord } from "@inventory/catalog-contract/Import/values/ChangeRecord.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { importDecisionColumnList, importDecisions } from "@inventory/catalog-web/Activity/ImportDecisions.atoms"
import { ImportDecisions } from "@inventory/catalog-web/Activity/ImportDecisions.component"
import { importDecisionsCaption } from "@inventory/catalog-web/Activity/ImportDecisions.data"
import { importDecisionColumns } from "@inventory/catalog-web/Activity/ImportDecisionsTable.data"
import { decisionColumnsFor } from "@inventory/catalog-web/Activity/ImportDecisionsTable.rules"
import { settle } from "@inventory/client/TestWorld"
import { when } from "@inventory/ui/Dates.rules"
import type { ListColumn, ListTable } from "@inventory/ui/ListTable.component"

import { itemsModelStart, itemsModelWith, registryOnTestClock, registryStart } from "../support/catalog.ts"

const table = vi.hoisted(() => vi.fn<(props: Parameters<typeof ListTable<ChangeRecord>>[0]) => null>(() => null))
vi.mock("@inventory/ui/ListTable.component", () => ({ ListTable: table }))

const importId = "00000000-0000-4000-8000-000000000301"
const createdAt = "2026-11-30T12:00:00.000Z"

/** A value a rule applied to an empty cell, in a row that is one item. */
const byRule: ChangeRecord.Encoded = {
  importId,
  fileName: "items_messy.csv",
  rowNumber: 12,
  sku: "SHH-9574",
  change: {
    how: "AppliedByRule",
    field: "uom",
    from: "",
    to: "EA",
    basis: ProposalEvidence.cases.Legacy.make({ text: "The file says each" }),
    confidence: "High"
  },
  decidedByName: null,
  createdAt,
  takenBack: false
}

/** A model's proposal a person accepted, for the second item of its row, in an import later taken back. */
const accepted: ChangeRecord.Encoded = {
  importId,
  fileName: "items_messy.csv",
  rowNumber: 14,
  part: 2,
  sku: "SHH-9575",
  change: {
    how: "AcceptedProposal",
    field: "category",
    from: "hardwear",
    to: "Hardware",
    source: "Model",
    basis: ProposalEvidence.cases.Legacy.make({ text: "Spelling" }),
    confidence: "Medium"
  },
  decidedByName: "Dana Whitfield",
  createdAt,
  takenBack: true
}

/** A value a person typed, whose decider was not recorded. */
const typed: ChangeRecord.Encoded = {
  importId,
  fileName: "items_clean.csv",
  rowNumber: 3,
  sku: "SHH-0001",
  change: { how: "Typed", field: "quantityOnHand", from: "21.5", to: "21" },
  decidedByName: null,
  createdAt,
  takenBack: false
}

/** A column's search value, its cell as markup and its title. */
type Shown = {
  readonly value: O.Option<string | number>
  readonly cell: O.Option<string>
  readonly title: O.Option<string>
}

/** What a column shows for a row: its search value, its cell as markup and its title, each where it has one. */
const shown: {
  (row: ChangeRecord): (column: ListColumn<ChangeRecord>) => Shown
  (column: ListColumn<ChangeRecord>, row: ChangeRecord): Shown
} = dual(2, (column: ListColumn<ChangeRecord>, row: ChangeRecord): Shown => ({
  value: O.map(column.value, (value) => value(row)),
  cell: O.map(column.cell, (cell) => ReactDOMServer.renderToStaticMarkup(cell(row))),
  title: O.map(column.title, (title) => title(row))
}))

it.effect(
  "renders a new change in the selected language and preserves the English on an older record",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const reader = Reader.make(Struct.assign(English.formatters.reader, { tag: readerTags.preview }))
    const words = wordsFor(Formatters.make(reader))
    const basis = O.getOrThrow(A.findFirst(decisionColumnsFor(words), (column) => column.id === "basis"))
    const current = yield* ChangeRecord.decodeEffect(typed)
    const original = yield* ChangeRecord.decodeEffect({ ...typed, recordedHow: "typed or chose a value" })
    const earlierBasis = yield* ChangeRecord.decodeEffect(byRule)
    expect(shown(basis, current).value).toEqual(O.some(words.say("Typed", changeHowBook)))
    expect(shown(basis, original).value).toEqual(O.some("typed or chose a value"))
    expect(shown(basis, earlierBasis).value).toEqual(O.some("The file says each"))
    expect(shown(basis, current).value).not.toEqual(shown(basis, original).value)
  })
)

it.effect(
  "draws each column of the list with the words, cells and titles a person reads",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const rule = yield* ChangeRecord.decodeEffect(byRule)
    const model = yield* ChangeRecord.decodeEffect(accepted)
    const person = yield* ChangeRecord.decodeEffect(typed)
    expect(A.map(importDecisionColumns, (column) => [column.id, column.label, column.width])).toEqual([
      ["sku", "Item", O.some(112)],
      ["row", "Row", O.some(64)],
      ["field", "Field", O.some(124)],
      ["change", "Was, now", O.some(150)],
      ["source", "Proposed by", O.some(112)],
      ["decided", "Decided by", O.some(112)],
      ["basis", "Basis", O.none()],
      ["file", "File", O.some(100)],
      ["when", "When", O.some(124)]
    ])
    expect(
      A.map(importDecisionColumns, (column) => [
        column.align,
        column.facet,
        column.searchable,
        column.sortable,
        column.wrap
      ])
    ).toEqual([
      [undefined, undefined, undefined, undefined, undefined],
      ["right", undefined, false, undefined, undefined],
      [undefined, true, undefined, undefined, undefined],
      [undefined, undefined, undefined, false, undefined],
      [undefined, true, undefined, undefined, undefined],
      [undefined, true, undefined, undefined, undefined],
      [undefined, undefined, undefined, false, true],
      [undefined, true, undefined, undefined, undefined],
      [undefined, undefined, false, undefined, undefined]
    ])
    const [sku, row, field, change, source, decided, basis, file, at] = importDecisionColumns
    assertDefined(sku)
    assertDefined(row)
    assertDefined(field)
    assertDefined(change)
    assertDefined(source)
    assertDefined(decided)
    assertDefined(basis)
    assertDefined(file)
    assertDefined(at)
    // The item, with "taken back" beside it when its import was taken back.
    expect(shown(sku, rule)).toEqual({
      value: O.some("SHH-9574"),
      cell: O.some(`<span class="font-mono">SHH-9574</span>`),
      title: O.some("SHH-9574")
    })
    expect(shown(sku, model)).toEqual({
      value: O.some("SHH-9575"),
      cell: O.some(
        `<span class="font-mono">SHH-9575</span> <span class="font-normal text-muted-foreground">taken back</span>`
      ),
      title: O.some("SHH-9575, taken back with its import")
    })
    // The row, with the item's part when the row holds several.
    expect(A.map([rule, model], (record) => shown(row, record))).toEqual([
      { value: O.some(12), cell: O.some("12"), title: O.none() },
      { value: O.some(14), cell: O.some("14 · 2"), title: O.none() }
    ])
    expect(A.map([rule, model, person], (record) => shown(field, record).value)).toEqual([
      O.some("Unit of measure"),
      O.some("Category"),
      O.some("Quantity on hand")
    ])
    // Was and now: an empty cell reads "empty".
    expect(shown(change, rule).value).toEqual(O.some(" EA"))
    expect(shown(change, rule).cell).toEqual(
      O.some(expect.stringContaining(`<span class="sr-only">was </span>empty</del>`))
    )
    expect(shown(change, model).value).toEqual(O.some("hardwear Hardware"))
    expect(shown(change, model).cell).toEqual(
      O.some(expect.stringContaining(`<span class="sr-only">was </span>hardwear</del>`))
    )
    expect(shown(change, model).cell).toEqual(
      O.some(expect.stringContaining(`<span class="sr-only">now </span>Hardware</ins>`))
    )
    expect(shown(change, rule).title).toEqual(O.none())
    // Who proposed it, and how sure, in one column.
    expect(A.map([rule, model, person], (record) => shown(source, record))).toEqual([
      {
        value: O.some("Rule"),
        cell: O.some(`Rule<span class="text-muted-foreground"> · high</span>`),
        title: O.some("Rule, confidence high")
      },
      {
        value: O.some("Model"),
        cell: O.some(`Model<span class="text-muted-foreground"> · medium</span>`),
        title: O.some("Model, confidence medium")
      },
      { value: O.some("Person"), cell: O.some("Person"), title: O.some("Person") }
    ])
    // A rule decided its own; a person's name where it was recorded, else the words that say it was not.
    expect(A.map([rule, model, person], (record) => shown(decided, record))).toEqual([
      { value: O.some("Rule"), cell: O.none(), title: O.none() },
      { value: O.some("Dana Whitfield"), cell: O.none(), title: O.none() },
      { value: O.some("Not recorded"), cell: O.none(), title: O.none() }
    ])
    // The basis, or for a typed value the words that say how it came to stand.
    expect(A.map([rule, model, person], (record) => shown(basis, record).value)).toEqual([
      O.some("The file says each"),
      O.some("Spelling"),
      O.some("typed or chose a value")
    ])
    expect(shown(file, model)).toEqual({
      value: O.some("items_messy.csv"),
      cell: O.some(
        `<a class="underline underline-offset-4" href="/?import=${importId}&amp;step=result">items_messy.csv</a>`
      ),
      title: O.some("items_messy.csv")
    })
    const whenShown = shown(at, rule)
    expect(whenShown.value).toEqual(O.some(createdAt))
    expect(whenShown.title).toEqual(rule.createdAt.pipe(when, O.some))
    // The hour is the machine's own, so only the day is compared.
    expect(whenShown.cell).toEqual(O.some(expect.stringContaining("Nov 30")))
  })
)

it.effect(
  "hands the list its caption, search words, empty words and a key for each row, and lists what the server sends",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
    const rule = yield* ChangeRecord.decodeEffect(byRule)
    const model = yield* ChangeRecord.decodeEffect(accepted)
    expect(
      ReactDOMServer.renderToStaticMarkup(React.createElement(ImportDecisions, { columns: importDecisionColumnList }))
    ).toBe("")
    const call = table.mock.lastCall
    assertDefined(call)
    const [props] = call
    expect([props.caption, props.searchLabel, props.empty]).toEqual([
      "Values that imports changed, and who decided each",
      "Search decisions",
      "No decisions yet. They appear here once an import with accepted or typed values is confirmed."
    ])
    expect(importDecisionsCaption).toBe(props.caption)
    expect(A.map([rule, model], props.rowKey)).toEqual([
      `${importId}:12.0:uom:${createdAt}`,
      `${importId}:14.2:category:${createdAt}`
    ])
    const answer = yield* Deferred.make<ReadonlyArray<ChangeRecord>>()
    const answers = yield* itemsModelWith({ ...itemsModelStart, changes: () => Deferred.await(answer) })
    const registry = yield* registryOnTestClock({ ...registryStart, endpoints: {}, model: O.some(answers) })
    expect(registry.get(props.columns)).toBe(importDecisionColumns)
    registry.mount(props.rows)
    registry.mount(importDecisions)
    yield* settle
    expect(registry.get(props.rows)).toEqual([])
    yield* Deferred.succeed(answer, [model, rule])
    yield* settle
    expect(registry.get(props.rows)).toEqual([model, rule])
  })
)
