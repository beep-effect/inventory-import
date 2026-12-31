/**
 * Both heading cases reach the same provisional outcomes without a shared import. With a copy of the inventory the
 * review says what is stored, what differs and which checks are still to come, and never more than the copy knows.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { afterAll, vi } from "vitest"

import { Coverage, CoverageMarker } from "@inventory/catalog-contract/Comparison/values/Coverage.value"
import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { firstDecisions, itemsOfRow, noHistory, review, ruleFixes } from "@inventory/catalog-domain/Review/Review.rules"
import { stageTable } from "@inventory/catalog-domain/Staging/Staging.rules"
import { OfflineMatch } from "@inventory/catalog-web/Match/OfflineMatch.screen"
import { readSpreadsheet } from "@inventory/catalog-web/Reading/Spreadsheet.rules"
import type { Comparison } from "@inventory/catalog-web/Review/OfflineComparison.rules"
import { InventoryCopy, comparedKeys, offlineReview } from "@inventory/catalog-web/Review/OfflineComparison.rules"
import { OfflineReview } from "@inventory/catalog-web/Review/OfflineReview.screen"

import { sample, textFile } from "../support/files.ts"
import { readBytes } from "../support/fixture.ts"
import { stage } from "../support/stage.ts"

vi.hoisted(() => {
  vi.stubGlobal("HTMLElement", class {})
  vi.stubGlobal("document", Object.assign(new EventTarget(), { cookie: "" }))
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { innerWidth: 1440, location: { pathname: "/", search: "" } })
  )
})
afterAll(() => vi.unstubAllGlobals())

const render = (element: React.ReactElement) => {
  const registry = AtomRegistry.make()
  const html = ReactDOMServer.renderToStaticMarkup(React.createElement(RegistryContext, { value: registry }, element))
  registry.dispose()
  return html
}
it.effect(
  "requires SKU for Bin X7 and counts all rows once after matching",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const file = sample("items_clean.csv")
    const clean = yield* stage(file)
    const text = yield* Effect.promise(() => file.text())
    const manual = yield* stage(textFile(Str.replace(text, /^sku,/, "Bin X7,")))
    const match = {
      table: manual,
      revision: 0,
      history: null,
      busy: false,
      editable: true,
      choose: vi.fn(),
      onContinue: vi.fn()
    }
    const choice = MappingChoice.make({ field: "sku", column: O.some(0), by: "Person", at: 1 })
    expect(render(React.createElement(OfflineMatch, { ...match, choices: [] }))).toContain("Match SKU to a column")
    expect(render(React.createElement(OfflineMatch, { ...match, choices: [choice] }))).not.toContain(
      "Match SKU to a column"
    )
    for (const table of [clean, manual]) {
      const choices = table === clean ? [] : [choice]
      const decisions = firstDecisions({ table, choices, mode: ruleFixes, itemsOf: itemsOfRow })
      const html = render(
        React.createElement(OfflineReview, {
          table,
          choices,
          decisions,
          copy: InventoryCopy.NotOffered(),
          shared: false,
          unsaved: O.none(),
          busy: false,
          editable: true,
          history: null,
          edit: vi.fn(),
          onType: vi.fn(),
          onLeave: vi.fn()
        })
      )
      expect(html).toContain("Inventory has never synced. Provisional totals · 25 rows · ")
      expect(html).toContain("Ready 25 · Needs a decision 0 · Cannot import 0 · Left out 0 · Already there 0")
      expect(Str.split(html, "Inventory check pending")).toHaveLength(26)
      expect(html).toContain("Quantity on hand for SHH-9574")
      expect(html).toContain('value="3845"')
      expect(html).not.toMatch(/Confirm|Import 25|will be inserted/)
    }
  })
)

// Breaks when the offline review is silent about the columns it does not import, or names all of them.
it.effect.each([
  { extra: 1, says: "“Extra 1” is not imported (25 rows have a value)" },
  { extra: 4, says: "4 columns are not imported" }
])(
  "says that $extra columns of the file are not imported",
  Effect.fnUntraced(function* ({ extra, says }): Effect.fn.Return<void> {
    const text = yield* Effect.promise(() => sample("items_clean.csv").text())
    const lines = A.map(A.filter(Str.split(text, /\r?\n/), Str.isNonEmpty), (line, row) =>
      A.join([line, ...A.makeBy(extra, (index) => (row === 0 ? `Extra ${index + 1}` : "7"))], ",")
    )
    const html = render(
      React.createElement(OfflineReview, {
        table: yield* stage(textFile(A.join(lines, "\n"))),
        choices: [],
        decisions: {},
        copy: InventoryCopy.NotOffered(),
        shared: false,
        unsaved: O.none(),
        busy: false,
        editable: true,
        history: null,
        edit: vi.fn(),
        onType: vi.fn(),
        onLeave: vi.fn()
      })
    )
    expect(html).toContain(says)
    expect(Str.includes("Extra 1”")(html)).toBe(extra === 1)
  })
)

/** The lines under the title of both offline steps, for one table. */
const headerLines = (table: StagedTable) => {
  const page = { table, choices: [], busy: false, editable: true, history: null }
  const lines = (element: React.ReactElement) =>
    A.getSomes(
      A.map(A.fromIterable(Str.matchAll(/<p data-slot="page-header-line"[^>]*>(.*?)<\/p>/g)(render(element))), A.get(1))
    )
  return {
    match: lines(React.createElement(OfflineMatch, { ...page, revision: 0, choose: vi.fn(), onContinue: vi.fn() })),
    review: lines(
      React.createElement(OfflineReview, {
        ...page,
        decisions: {},
        copy: InventoryCopy.NotOffered(),
        shared: false,
        unsaved: O.none(),
        edit: vi.fn(),
        onType: vi.fn(),
        onLeave: vi.fn()
      })
    )
  }
}

// Breaks when the person cannot see which sheet of the workbook the draft holds.
it.effect(
  "names the sheet that was read on both steps, a very long name whole",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const bytes = readBytes(new URL("../fixtures/spreadsheet/sheets.xlsx", import.meta.url))
    const table = yield* readSpreadsheet({
      file: new File([bytes], "sheets.xlsx"),
      sheet: O.some("Bay 2"),
      onProgress: () => {}
    }).pipe(
      Effect.map((read) => stageTable({ table: read })),
      Effect.orDie
    )
    const lines = headerLines(table)
    expect(lines.match).toEqual([expect.stringMatching(/^sheets\.xlsx · Sheet “Bay 2” · \d+ of \d+ fields matched$/)])
    expect(lines.review).toEqual([
      "Sheet “Bay 2”",
      expect.stringMatching(/^Inventory has never synced\. Provisional totals · /)
    ])
    const long = Str.repeat("Stock", 40)
    const longLines = headerLines(Struct.assign(table, { sheet: O.some(long) }))
    expect(longLines.match).toEqual([expect.stringContaining(`sheets.xlsx · Sheet “${long}” · `)])
    expect(A.head(longLines.review)).toEqual(O.some(`Sheet “${long}”`))
  })
)

it.effect(
  "names no sheet for a CSV",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const table = yield* stage(sample("items_clean.csv"))
    const lines = headerLines(table)
    expect(lines.match).toEqual([expect.stringMatching(/^items_clean\.csv · \d+ of \d+ fields matched$/)])
    expect(lines.review).toEqual([
      expect.stringMatching(/^Inventory has never synced\. Provisional totals · 25 rows · /)
    ])
  })
)

const lastCheck = S.decodeEffect(CoverageMarker)({
  generation: "0199f0a0-0000-4000-8000-000000000001",
  cut: {
    organizationId: "org_prairie",
    source: "0123456789abcdef0123456789abcdef",
    position: 2,
    count: 2,
    digest: "v1:" + Str.repeat("0", 64)
  }
}).pipe(Effect.map((marker) => ({ marker, verifiedAt: DateTime.makeUnsafe("2026-12-29T14:05:00Z") })))

/** The clean sample beside a copy that holds GZN-1338 as the file has it and, where wanted, SHH-9574 at $13.45. */
const reviewed = Effect.gen(function* () {
  const table = yield* stage(sample("items_clean.csv"))
  const draft = { table, choices: [], decisions: {} }
  const { rows } = review({ ...draft, formatters: englishReviewFormatters, storedItems: [], ...noHistory })
  const itemOf = (sku: string) =>
    A.filterMap(
      rows,
      Filter.fromPredicateOption((row) => O.filter(row.item, (item) => item.sku === sku))
    )
  const same = itemOf("GZN-1338")
  const dearer = yield* Effect.forEach(
    itemOf("SHH-9574"),
    (item) =>
      ItemFields.encodeEffect(item).pipe(
        Effect.flatMap((fields) => ItemFields.decodeEffect(Struct.assign(fields, { unitCost: "13.45" })))
      ),
    { concurrency: 1 }
  )
  expect(A.length(same) + A.length(dearer)).toBe(2)
  const keys = comparedKeys({ ...draft, storedItems: [] })
  expect(keys).toHaveLength(25)
  const check = yield* lastCheck
  const show = ({ answer, shared }: { readonly answer: Comparison; readonly shared: boolean }) =>
    render(
      React.createElement(OfflineReview, {
        ...draft,
        copy: InventoryCopy.Answered({ answer }),
        shared,
        unsaved: O.none(),
        busy: false,
        editable: true,
        history: null,
        edit: vi.fn(),
        onType: vi.fn(),
        onLeave: vi.fn()
      })
    )
  return { asked: HashSet.fromIterable(keys), check, dearer, same, show }
})

// Breaks when a review is worked out again for the same revision and answer: a long file then holds the page for seconds
// at every press.
it.effect(
  "reviews a revision once for an answer, and again when either changes",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const { dearer, same } = yield* reviewed
    const table = yield* stage(sample("items_clean.csv"))
    const draft = { table, choices: [], decisions: {} }
    const first = offlineReview({ ...draft, storedItems: same })
    expect(comparedKeys({ ...draft, storedItems: [] })).toHaveLength(25)
    expect(offlineReview({ ...draft, storedItems: A.copy(same) })).toBe(first)
    const answered = offlineReview({ ...draft, storedItems: [...same, ...dearer] })
    expect([first.counts.ready, answered.counts.ready]).toEqual([24, 23])
    const decided = offlineReview({ ...draft, decisions: {}, storedItems: [...same, ...dearer] })
    expect(decided).not.toBe(answered)
  })
)

// Breaks when the keys of an edited draft are read from a review without the copy's items: the screen then works the
// whole review out a second time.
it.effect(
  "draws the review that the keys were read from",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const { dearer } = yield* reviewed
    const staged = yield* stage(sample("items_clean.csv"))
    // A review reads the table, and nothing else here does.
    const reads = vi.fn<typeof Reflect.get>(Reflect.get)
    const asked = {
      table: new Proxy<StagedTable>(staged, { get: reads }),
      choices: [],
      decisions: {},
      storedItems: dearer
    }
    expect(comparedKeys(asked)).toHaveLength(25)
    expect(reads).toHaveBeenCalled()
    reads.mockClear()
    const drawn = offlineReview(asked)
    expect(drawn.counts.ready).toBe(24)
    expect(reads).not.toHaveBeenCalled()
  })
)

const pendingIn = (html: string) => Str.split(html, "Inventory check pending").length - 1
const verifiedLine =
  /Inventory last verified <time dateTime="2026-12-29T14:05:00.000Z">Dec 29, 2:05\sPM UTC<\/time>\. Provisional/

it.effect(
  "says that inventory never synced while the copy was never checked",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const { asked, show } = yield* reviewed
    const html = show({ answer: { coverage: Coverage.cases.Never.make({}), items: [], asked }, shared: false })
    expect(html).toContain("Inventory has never synced. Provisional totals")
    expect(html).toContain("Ready 25 · Needs a decision 0 · Cannot import 0 · Left out 0 · Already there 0")
    expect(pendingIn(html)).toBe(25)
  })
)

// Breaks when a shared draft still says that nothing ever checked it: the server did.
it.effect(
  "sends the reader of a shared draft to the online Review while this device has no copy of the inventory",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const { asked, show } = yield* reviewed
    const html = show({ answer: { coverage: Coverage.cases.Never.make({}), items: [], asked }, shared: true })
    expect(html).toContain("This device has no copy of the inventory. The online Review checks against it.")
    expect(html).not.toContain("never synced")
  })
)

it.effect(
  "shows both values of a stored item that differs and offers no way to replace it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const { asked, check, dearer, same, show } = yield* reviewed
    const html = show({
      answer: { coverage: Coverage.cases.Verified.make(check), items: [...dearer, ...same], asked },
      shared: false
    })
    expect(html).toMatch(verifiedLine)
    expect(html).toContain("Ready 23 · Needs a decision 1 · Cannot import 0 · Left out 0 · Already there 1")
    expect(html).toContain("Unit cost is “$13.45” in Items, “$12.33” in this file.")
    expect(html).toContain("SKU GZN-1338 is already there. It is skipped, not changed.")
    expect(pendingIn(html)).toBe(0)
    expect(html).not.toMatch(/replace it|Confirm|will be inserted/i)
  })
)

it.effect(
  "takes a SKU for absent only from a verified copy that was asked for it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const { asked, check, same, show } = yield* reviewed
    const coverage = Coverage.cases.Verified.make(check)
    const html = show({ answer: { coverage, items: same, asked }, shared: false })
    expect(html).toContain("Ready 24 · Needs a decision 0 · Cannot import 0 · Left out 0 · Already there 1")
    expect(pendingIn(html)).toBe(0)
    // The answer is older than the draft: one SKU on screen was not in the question.
    const older = show({ answer: { coverage, items: same, asked: HashSet.remove(asked, "SHH-9574") }, shared: false })
    expect(pendingIn(older)).toBe(1)
  })
)

it.effect(
  "keeps the last time and the comparisons it has while the copy lags or is read again",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const { asked, check, dearer, same, show } = yield* reviewed
    const coverage = Coverage.cases.Behind.make(check)
    const lagging = show({ answer: { coverage, items: same, asked }, shared: false })
    expect(lagging).toMatch(verifiedLine)
    expect(lagging).toContain("Ready 24 · Needs a decision 0 · Cannot import 0 · Left out 0 · Already there 1")
    expect(pendingIn(lagging)).toBe(24)
    const refetching = show({ answer: { coverage, items: [...same, ...dearer], asked }, shared: false })
    expect(refetching).toMatch(verifiedLine)
    expect(refetching).toContain("Ready 23 · Needs a decision 1 ·")
    expect(refetching).toContain("“$13.45” in Items, “$12.33” in this file.")
    expect(pendingIn(refetching)).toBe(23)
  })
)
