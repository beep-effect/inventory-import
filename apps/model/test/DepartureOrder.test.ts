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
import * as R from "effect/Record"
import * as S from "effect/Schema"

import * as Kernel from "@alchemy.run/domain/Kernel"
import type { DecisionKit } from "@alchemy.run/domain/Platform"

import { Access } from "@inventory/access-domain/Access.model"
import * as AddMember from "@inventory/access-domain/People/commands/AddMember.command"
import * as ChangeRole from "@inventory/access-domain/People/commands/ChangeRole.command"
import * as FoundOrganization from "@inventory/access-domain/People/commands/FoundOrganization.command"
import * as RemoveMember from "@inventory/access-domain/People/commands/RemoveMember.command"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { Catalog } from "@inventory/catalog-domain/Catalog.model"
import * as StageImport from "@inventory/catalog-domain/Import/commands/StageImport.command"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import * as UndoGroup from "@inventory/catalog-domain/Review/commands/UndoGroup.command"
import * as UndoRowStep from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"
import { noLevel } from "@inventory/catalog-domain/values/Level.value"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Knowledge } from "@inventory/knowledge-domain/Knowledge.model"
import { Usage } from "@inventory/usage-domain/Usage.model"

import { orderedStreams } from "../src/DepartureSettlement.host.ts"

const organizationId = OrganizationId.make("org_prairie")
const person = { organizationId, memberId: MemberId.make("m"), userId: UserId.make("shared") }
const importId = ImportId.make("00000000-0000-4000-8000-000000000181")
const row = {
  importId,
  row: RowId.make("row-3"),
  step: "step",
  sawGroup: 0,
  covered: false,
  madeOn: 0,
  sawUndone: 0,
  opening: 0
}
const group = { importId, step: "g1", opening: 0, seen: 1 }

// These two commands have optional fields whose wire representation omits empty values.
const encodeDecision = S.encodeEffect(S.Union([DecideRow.Command, DecideGroup.Command]))

const isAddition = S.is(S.Struct(AddMember.Command.fields))

const checkDecision = Effect.fnUntraced(function* ({
  kit,
  cases
}: {
  readonly kit: DecisionKit
  readonly cases: ReadonlyArray<unknown>
}): Effect.fn.Return<number> {
  expect(cases.length).toBeGreaterThan(0)
  for (const sample of cases) {
    const reads = yield* kit.reads(sample, {})
    const streams = A.map(reads, (read) => read.stream)
    expect(streams.length).toBeGreaterThan(1)
    expect(orderedStreams(A.reverse(streams))).toEqual(O.some(streams))
    if (isAddition(sample)) {
      const first = sample.by === "a" ? "a" : "m"
      expect(A.head(streams)).toEqual(O.some(`Member/${organizationId}/${first}`))
    }
  }
  return cases.length
})

it.effect(
  "the primary is first under the departure comparator for every tenant decision",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const columns = yield* ColumnsText.encodeEffect(fieldColumnsOf([])).pipe(Effect.orDie)
    const a = MemberId.make("a")
    const z = MemberId.make("z")
    const samples: R.ReadonlyRecord<string, ReadonlyArray<unknown>> = {
      FoundOrganization: [FoundOrganization.Command.make({ ...person, name: "Prairie" })],
      AddMember: [
        AddMember.Command.make({ ...person, by: a, role: "editor" }),
        AddMember.Command.make({ ...person, by: z, role: "editor" })
      ],
      ChangeRole: [ChangeRole.Command.make({ organizationId, memberId: person.memberId, by: z, role: "viewer" })],
      RemoveMember: [RemoveMember.Command.make({ ...person, by: a })],
      StageImport: [StageImport.Command.make({ importId, fileName: "items.csv", rows: 12, columns })],
      DecideRow: [
        yield* encodeDecision(
          DecideRow.Command.make({ ...row, saw: 0, asItReads: false, flags: '{"kept":true}', label: "Decide" })
        ).pipe(Effect.orDie)
      ],
      UndoRowStep: [UndoRowStep.Command.make({ ...row, undo: 1, next: noLevel, below: "" })],
      DecideGroup: [
        yield* encodeDecision(
          DecideGroup.Command.make({
            ...group,
            madeOn: 0,
            patch: '[{"kind":"Accept","column":"unitCost","lift":false}]',
            rows: '[["row-3","row-12"]]',
            count: 2,
            label: "2 fixes accepted"
          })
        ).pipe(Effect.orDie)
      ],
      UndoGroup: [UndoGroup.Command.make({ ...group, undo: 1 })]
    }
    let covered = 0
    for (const model of [Access, Catalog]) {
      const kernel = yield* Kernel.make(model.definitions)
      const decisions = model.definitions.decisions
      assertDefined(decisions)
      for (const decision of decisions) {
        const kit = kernel.decisionKit(decision)
        const cases = yield* Effect.fromOption(R.get(samples, kit.name)).pipe(Effect.orDie)
        covered += yield* checkDecision({ kit, cases })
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
