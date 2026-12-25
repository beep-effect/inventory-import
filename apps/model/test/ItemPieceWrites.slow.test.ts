/**
 * Exercise the catalog's two item sagas through the Worker's write gate and the migrated D1 directory.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import * as Domain from "@alchemy.run/domain"
import * as InMemory from "@alchemy.run/domain/InMemory"

import type { D1Shape } from "@beep/d1/D1"
import { D1 } from "@beep/d1/D1"
import { D1Error } from "@beep/d1/D1Error"
import { D1Test, D1TestOptions } from "@beep/d1/D1Test"

import { OrganizationRecordsD1 } from "@inventory/access-host/OrganizationRecordsD1"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { active } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ConfirmImport from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import * as TakeBackImport from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import { ItemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { ItemPieceWrites, OrganizationRecords } from "@inventory/kernel/OrganizationRecords"
import { CatalogHosted } from "@inventory/model-app/CatalogHost"

import { settlementStores } from "../src/DepartureSettlement.host.ts"
import { itemPieceWrites, protectPlatform } from "../src/OrganizationWrites.host.ts"
import { $I } from "../src/internal/identity.ts"
import { CatalogTwins, PeopleStillIn, ana } from "./support/binding.ts"

const importId = ImportId.make("00000000-0000-4000-8000-000000000291")
const commandId = ConfirmId.make("00000000-0000-4000-8000-000000000292")
const { organizationId, memberId: by } = ana
const actor = Actor.make({ organizationId, memberId: by, name: "Ana", role: ana.role, agent: O.none() })
const plan = ConfirmPlan.make({
  draft: importId,
  rows: A.makeBy(128, (index) => {
    const sku = `KIT-${1000 + index}`
    const name = `Kit ${index}`
    const item = ItemFields.make({
      sku,
      name,
      description: O.none(),
      category: "Components",
      uom: "EA",
      unitCost: BigDecimal.fromStringUnsafe("1"),
      quantityOnHand: 0,
      reorderPoint: O.none(),
      stocking: active,
      lotTracked: false,
      tags: [],
      firstReceivedOn: O.none(),
      dimensions: O.none(),
      vendors: []
    })
    return PlannedRow.cases.Ready.make({ rowNumber: index + 2, part: 0, sku, name, item, changes: [] })
  })
})

// Exclude Import commands and asynchronous directory deliveries from the cost of each piece.
const MeasuringPiece = Context.Reference<boolean>($I.id("MeasuringPiece"), { defaultValue: () => false })
const measured = ({ db, calls }: { readonly db: D1Shape; readonly calls: Ref.Ref<ReadonlyArray<string>> }): D1Shape => {
  const batch: D1Shape["batch"] = db.batch
  const run: D1Shape["run"] = (query) =>
    Effect.flatMap(MeasuringPiece, (inside) => {
      if (!inside) return db.run(query)
      return Effect.flatMap(query, (built) => {
        const [sql] = built.statement.compile()
        const operation = Str.includes(sql, "organizationRecord")
          ? "remember"
          : Str.includes(sql, "json_each")
            ? "admit"
            : Str.includes(sql, "organizationWriter") && /delete/i.test(sql)
              ? "leave"
              : sql
        // D1 committed. Only the first reply of each insert in this direction goes missing.
        return db
          .run(Effect.succeed(built))
          .pipe(
            Effect.tap(() =>
              Ref.getAndUpdate(calls, A.append(operation)).pipe(
                Effect.flatMap((before) =>
                  (operation === "admit" || operation === "remember") && !A.contains(before, operation)
                    ? Effect.fail(D1Error.make({ stage: "Execute", statement: 0, cause: `Lost ${operation} reply` }))
                    : Effect.void
                )
              )
            )
          )
      })
    })
  return { batch, run }
}

// The first 64 streams need two retries. The next 64 need one ticket, 24 + 24 + 16 keys and one release.
const expected = [
  "admit",
  "admit",
  "remember",
  "remember",
  "remember",
  "remember",
  "leave",
  "admit",
  "remember",
  "remember",
  "remember",
  "leave"
]

it.live(
  "writes and takes back both pieces after losing the first admission and ownership replies each way",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
    const database = yield* Layer.build(
      D1Test.layer(
        D1TestOptions.make({
          migrations: new URL("../../inventory/migrations/", import.meta.url),
          seeds: [new URL("../../inventory/seeds/organizations.sql", import.meta.url)]
        })
      )
    )
    const calls = yield* Ref.make<ReadonlyArray<string>>([])
    const directory = yield* Layer.build(OrganizationRecordsD1).pipe(
      Effect.provideContext(Context.add(database, D1, measured({ db: Context.get(database, D1), calls })))
    )
    const records = Context.get(directory, OrganizationRecords)
    const gate = itemPieceWrites(records)
    const memory = InMemory.make({ manual: true })
    const settle = memory.control.drain.pipe(
      Effect.andThen(Effect.yieldNow),
      Effect.andThen(memory.control.idle),
      Effect.repeat({ until: (idle) => idle })
    )
    const built = yield* Layer.build(Layer.mergeAll(memory.layer, PeopleStillIn, CatalogTwins))
    const stores = yield* settlementStores
    const host = built.pipe(
      Context.add(Domain.Platform, protectPlatform({ platform: Context.get(built, Domain.Platform), stores, records })),
      Context.add(ItemPieceWrites, {
        write: (input) => gate.write(input).pipe(Effect.provideService(MeasuringPiece, true))
      })
    )
    const catalog = yield* Layer.build(CatalogHosted).pipe(Effect.provideContext(host))
    const imports = Context.get(catalog, Import)
    const rows = Context.get(built, ItemRowsMemory)
    const press = { seen: 0, planAt: 0, shown: "kits" }
    yield* Context.get(built, ConfirmPlanStore).stage({
      organizationId,
      plan: StagedConfirmPlan.make({ ...press, commandId, digest: "kits", plan, replacements: [] })
    })
    const source = Import.ref(importId)
    yield* imports.import(
      source,
      [ImportStaged.Event.make({ organizationId, by, rows: plan.rows.length, fileName: "kits.csv", columns: "sku=A" })],
      { commandId: "stage-kits" }
    )
    yield* imports
      .send(
        ConfirmImport.Command.make({
          ...press,
          importId,
          planId: commandId,
          plan: "kits",
          created: plan.rows.length,
          updated: 0,
          already: 0,
          notImported: 0
        }),
        { commandId }
      )
      .pipe(Effect.provideService(CurrentActor, actor))
    yield* settle
    const creation = yield* Ref.getAndSet(calls, [])
    const written = yield* imports.get(source)
    const afterWrite = yield* Ref.get(rows.ref)
    expect(creation).toEqual(expected)
    expect(written).toMatchObject({ writtenAt: 1, created: 128, inForce: 128 })
    expect(HashMap.size(afterWrite.rows)).toBe(128)

    yield* imports
      .send(TakeBackImport.Command.make({ importId, seen: 1, kept: 0, keptReplaced: 0 }))
      .pipe(Effect.provideService(CurrentActor, actor))
    yield* settle
    const removal = yield* Ref.get(calls)
    const walked = yield* imports.get(source)
    const afterWalk = yield* Ref.get(rows.ref)
    expect(removal).toEqual(expected)
    expect(walked).toMatchObject({ walkedAt: 2, removed: 128, inForce: 0 })
    expect(HashMap.size(afterWalk.rows)).toBe(0)
  }),
  60_000
)
