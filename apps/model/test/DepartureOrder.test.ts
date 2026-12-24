/**
 * Pin the ordering and catch-up assumptions used when a writer disappears.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import * as Kernel from "@alchemy.run/domain/Kernel"

import { Access } from "@inventory/access-domain/Access.model"
import { Catalog } from "@inventory/catalog-domain/Catalog.model"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { noLevel } from "@inventory/catalog-domain/values/Level.value"
import { Knowledge } from "@inventory/knowledge-domain/Knowledge.model"
import { Usage } from "@inventory/usage-domain/Usage.model"

import { orderedStreams } from "../src/DepartureSettlement.host.ts"

const organizationId = "org_prairie"
const person = { organizationId, memberId: "m", userId: "shared" }
const importId = "00000000-0000-4000-8000-000000000181"
const row = { importId, row: "row-3", step: "step", sawGroup: 0, covered: false, madeOn: 0, sawUndone: 0, opening: 0 }
const group = { importId, step: "g1", opening: 0, seen: 1 }

it.effect(
  "the primary is first under the departure comparator for every tenant decision",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const columns = yield* ColumnsText.encodeEffect(fieldColumnsOf([])).pipe(Effect.orDie)
    const samples = [
      { _tag: "FoundOrganization", ...person, name: "Prairie" },
      { _tag: "AddMember", ...person, by: "a", role: "editor" },
      { _tag: "AddMember", ...person, by: "z", role: "editor" },
      { _tag: "ChangeRole", organizationId, memberId: "m", by: "z", role: "viewer" },
      { _tag: "RemoveMember", ...person, by: "a" },
      { _tag: "StageImport", importId, fileName: "items.csv", rows: 12, columns },
      { _tag: "DecideRow", ...row, saw: 0, asItReads: false, flags: '{"kept":true}', label: "Decide" },
      { _tag: "UndoRowStep", ...row, undo: 1, next: noLevel, below: "" },
      {
        _tag: "DecideGroup",
        ...group,
        madeOn: 0,
        patch: '[{"kind":"Accept","column":"unitCost","lift":false}]',
        rows: '[["row-3","row-12"]]',
        count: 2,
        label: "2 fixes accepted"
      },
      { _tag: "UndoGroup", ...group, undo: 1 }
    ]
    let covered = 0
    for (const model of [Access, Catalog]) {
      const kernel = yield* Kernel.make(model.definitions)
      const decisions = model.definitions.decisions
      assertDefined(decisions)
      for (const decision of decisions) {
        const kit = kernel.decisionKit(decision)
        const cases = A.filter(samples, (sample) => sample._tag === kit.name)
        expect(cases.length).toBeGreaterThan(0)
        for (const sample of cases) {
          const reads = yield* kit.reads(sample, {})
          const streams = A.map(reads, (read) => read.stream)
          expect(streams.length).toBeGreaterThan(1)
          expect(orderedStreams(A.reverse(streams))).toEqual(O.some(streams))
          if (sample._tag === "AddMember" && "by" in sample)
            expect(A.head(streams)).toEqual(O.some(`Member/${organizationId}/${sample.by === "a" ? "a" : "m"}`))
          covered += 1
        }
      }
    }
    expect(covered).toBe(10)
    expect(orderedStreams(["Member/org/é"])).toEqual(O.none())
  })
)

it.effect(
  "each ownership view uses the full ready pass even on a model with one source",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    for (const { model, name } of [
      { model: Access, name: "AccessRecords" },
      { model: Catalog, name: "CatalogRecords" },
      { model: Knowledge, name: "KnowledgeRecords" },
      { model: Usage, name: "UsageRecords" }
    ]) {
      const kernel = yield* Kernel.make(model.definitions)
      const plan = kernel.planOf(`view:${name}`)
      assertDefined(plan)
      expect(plan.singleSource).toBe(false)
      const view = A.findFirst(model.definitions.views, (item) => item.viewName === name)
      const route = yield* Effect.fromOption(view).pipe(Effect.orDie)
      expect(route.definition.keyOf).toBeDefined()
    }
  })
)
