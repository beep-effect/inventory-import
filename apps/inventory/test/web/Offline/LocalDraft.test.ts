/**
 * The offline review says that inventory never synced only where there is no copy to ask, or where the copy says so.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { afterAll, vi } from "vitest"

import { Coverage, CoverageMarker } from "@inventory/catalog-contract/Comparison/values/Coverage.value"
import { Draft } from "@inventory/catalog-local/Draft"
import type { Comparison } from "@inventory/catalog-web/Review/OfflineComparison.rules"

import { compareRound } from "../../../src/web/Offline/Comparing.rules.ts"
import { LocalDraft } from "../../../src/web/Offline/LocalDraft.component.tsx"
import { comparison } from "../../../src/web/Offline/Offline.runtime.ts"
import { OfflineRefusal } from "../../../src/web/Offline/values/OfflineRefusal.value.ts"

vi.hoisted(() => {
  vi.stubGlobal("HTMLElement", class {})
  vi.stubGlobal("document", Object.assign(new EventTarget(), { cookie: "" }))
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { innerWidth: 1440, location: { pathname: "/", search: "" } })
  )
})
afterAll(() => vi.unstubAllGlobals())

const labels = ["sku", "name", "category", "uom", "unit_cost", "quantity_on_hand"]
const cells = A.map(["SHH-9574", "Oak", "packaging", "EA", "12.33", "3845"], (text) => ({ text }))
const draftOnScreen = S.decodeEffect(Draft)({
  source: {
    id: SecureRandom.uuidV4Unsafe(),
    start: {
      key: SecureRandom.uuidV4Unsafe(),
      head: {
        fileName: "test.csv",
        kind: "Csv",
        sheet: null,
        headerRowNumber: 1,
        columns: A.map(labels, (label, index) => ({ index, label, letter: String.fromCharCode(65 + index) })),
        notes: []
      },
      rowCount: 1,
      chunkCount: 1
    },
    chunks: [{ seq: 0, rows: [{ rowNumber: 2, cells }] }]
  },
  reviewing: true,
  revision: 0,
  pending: [],
  redo: []
})

/** The page's review as it reads with this last answer. */
const shown = Effect.fnUntraced(function* (input: {
  readonly feed: boolean
  readonly last: O.Option<Comparison>
}): Effect.fn.Return<string, S.SchemaError> {
  const draft = yield* draftOnScreen
  const registry = AtomRegistry.make()
  registry.set(comparison, input.last)
  const review = React.createElement(LocalDraft, {
    draft,
    busy: false,
    retry: O.none(),
    editable: true,
    feed: input.feed
  })
  const html = ReactDOMServer.renderToStaticMarkup(React.createElement(RegistryContext, { value: registry }, review))
  registry.dispose()
  return html
})

const never = "Inventory has never synced. Provisional totals · 1 rows"
const pending = "Inventory check pending. Provisional totals · 1 rows"
const pill = "Inventory check pending</"
const asked = HashSet.make("SHH-9574")
const neverSynced: Comparison = { coverage: Coverage.cases.Never.make({}), items: [], asked }
const failedRound = (last: O.Option<Comparison>) =>
  compareRound({ keys: ["SHH-9574"], last, ask: () => Effect.fail(OfflineRefusal.make({ reason: "Busy" })) })

it.effect(
  "says that inventory never synced where the server offers no copy",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const html = yield* shown({ feed: false, last: O.none() })
    expect(html).toContain(never)
    expect(html).toContain(pill)
  })
)

it.effect(
  "says only that the check is pending while the first answer is awaited",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const html = yield* shown({ feed: true, last: O.none() })
    expect(html).not.toContain("never synced")
    expect(html).toContain(pending)
    expect(html).toContain(pill)
  })
)

it.effect(
  "says only that the check is pending after a first round that failed",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const last = yield* failedRound(O.none())
    const html = yield* shown({ feed: true, last })
    expect(html).not.toContain("never synced")
    expect(html).toContain(pending)
    expect(html).toContain(pill)
  })
)

it.effect(
  "says that inventory never synced when the copy says so, until a later round fails",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const html = yield* shown({ feed: true, last: O.some(neverSynced) })
    expect(html).toContain(never)
    expect(html).toContain(pill)
    // The copy may have synced since that answer.
    const last = yield* failedRound(O.some(neverSynced))
    const later = yield* shown({ feed: true, last })
    expect(later).toContain(pending)
  })
)

it.effect(
  "gives the time of a verified copy",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const marker = yield* S.decodeEffect(CoverageMarker)({
      generation: "0199f0a0-0000-4000-8000-000000000001",
      cut: {
        organizationId: "org_prairie",
        source: "0123456789abcdef0123456789abcdef",
        position: 2,
        count: 0,
        digest: "v1:" + Str.repeat("0", 64)
      }
    })
    const coverage = Coverage.cases.Verified.make({ marker, verifiedAt: DateTime.makeUnsafe("2026-12-29T14:05:00Z") })
    const html = yield* shown({ feed: true, last: O.some({ coverage, items: [], asked }) })
    expect(html).toMatch(/Inventory last verified <time [^>]+>Dec 29, 2:05\sPM UTC<\/time>\. Provisional/)
    expect(html).not.toContain("pending")
  })
)
