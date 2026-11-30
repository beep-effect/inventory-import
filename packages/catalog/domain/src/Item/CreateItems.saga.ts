/**
 * Writes the new items of an accepted confirm in bounded durable steps.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Activity from "effect/workflow/Activity"
import type * as WorkflowEngine from "effect/workflow/WorkflowEngine"

import * as Domain from "@alchemy.run/domain"
import type { ConsistencyTimeout } from "@alchemy.run/domain/View"

import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { Invariant } from "@inventory/kernel/Invariant"

import { Actor, CurrentActor } from "../Actor/Actor.context.ts"
import { ConfirmPlanStore } from "../Confirm/ConfirmPlanStore.port.ts"
import { Import } from "../Import/Import.aggregate.ts"
import * as ImportState from "../Import/Import.state.ts"
import * as MarkItemsWritten from "../Import/commands/MarkItemsWritten.command.ts"
import { ImportKey } from "../values/ImportKey.id.ts"
import { PlannedRow } from "../values/PlannedRow.value.ts"
import { Item } from "./Item.aggregate.ts"
import { ItemRows } from "./ItemRows.projection.ts"
import * as CreateItem from "./commands/CreateItem.command.ts"

const itemText = S.fromJsonString(ItemFields)
const pieceSize = 64

const result = {
  created: S.Natural.annotateKey({ description: "New items actually created by the confirm" }),
  updated: S.Natural.annotateKey({ description: "Stored items actually replaced by the confirm" }),
  already: S.Natural.annotateKey({ description: "Rows whose items were already stored" }),
  notImported: S.Natural.annotateKey({ description: "Rows that did not write an item and were not already there" })
}

const pieceResult = S.Array(CreateItem.Outcome)

/** The work for one confirm, with an execution key scoped by organization and confirm id. */
export class CreateItems extends Domain.Saga(
  "CreateItems",
  {
    key: S.String,
    input: {
      importId: ImportKey,
      organizationId: S.String,
      confirmId: ConfirmId,
      by: S.String
    },
    result
  },
  { description: "Write the accepted confirm's items and mark the import's item writes complete" }
) {}

/** Create ready rows and mark completion after their receipts have committed. */
export const CreateItemsLive = CreateItems.toLayer(
  Effect.gen(function* () {
    const imports = yield* Import
    const items = yield* Item
    const itemRows = yield* ItemRows.Progress
    const plans = yield* ConfirmPlanStore
    return Effect.fn("CreateItems.run")(function* ({
      importId,
      organizationId,
      confirmId,
      by
    }): Effect.fn.Return<
      S.Struct.Type<typeof result>,
      never,
      WorkflowEngine.WorkflowEngine | WorkflowEngine.WorkflowInstance
    > {
      const accepted = yield* imports.get(Import.ref(importId))
      const staged = yield* plans.get({ organizationId, commandId: confirmId })
      if (
        !ImportState.guards.Imported(accepted) ||
        accepted.organizationId !== organizationId ||
        !O.contains(accepted.confirmedPlan, confirmId) ||
        O.isNone(staged) ||
        staged.value.plan.draft !== importId
      ) {
        return yield* Effect.die(Invariant.make({ message: "The confirmed import has no matching staged plan" }))
      }
      const { rows } = staged.value.plan
      if (A.some(rows, PlannedRow.guards.update)) {
        return yield* Effect.die(Invariant.make({ message: "A replacement needs its staged item version" }))
      }
      const actor = Actor.make({ organizationId, memberId: by, role: "editor", agent: O.none() })
      const ready = A.filter(rows, PlannedRow.guards.ready)
      const write = Effect.fn("CreateItems.writeRow")(
        function* (
          row: (typeof ready)[number]
        ): Effect.fn.Return<
          CreateItem.Outcome,
          S.SchemaError | ConsistencyTimeout | Effect.Error<ReturnType<typeof items.send<CreateItem.Command>>>,
          CurrentActor
        > {
          const commandId = `${confirmId}/${row.rowNumber}/${row.part}`
          const fields = yield* S.encodeEffect(itemText)(row.item)
          const receipt = yield* items.send(
            CreateItem.Command.make({
              organizationId,
              sku: skuKey(row.item),
              fields,
              version: commandId,
              importId,
              confirm: confirmId,
              row: row.rowNumber,
              part: row.part
            }),
            { commandId }
          )
          yield* itemRows.caughtUp(receipt)
          return receipt.reply.outcome
        },
        Effect.orDie,
        Effect.provideService(CurrentActor, actor)
      )
      const pieces = yield* Effect.forEach(
        A.chunksOf(ready, pieceSize),
        (rows, index) =>
          Activity.make({
            name: `CreateItems.rows/${index}`,
            success: pieceResult,
            execute: Effect.forEach(rows, write, { concurrency: 1 })
          }),
        { concurrency: 1 }
      )
      const created = A.filter(A.flatten(pieces), CreateItem.Outcome.is.Created).length
      yield* Activity.make({
        name: "CreateItems.finished",
        execute: imports
          .send(MarkItemsWritten.Command.make({ importId, plan: confirmId }), {
            commandId: `items-written/${confirmId}`
          })
          .pipe(Effect.provideService(CurrentActor, actor), Effect.orDie, Effect.asVoid)
      })
      return {
        created,
        updated: 0,
        already: ready.length - created + A.filter(rows, PlannedRow.guards.already).length,
        notImported: A.filter(rows, PlannedRow.guards.notImported).length
      }
    })
  })
)
