/**
 * Writes the new items of an accepted confirm in bounded durable steps.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Activity from "effect/workflow/Activity"
import type * as WorkflowEngine from "effect/workflow/WorkflowEngine"

import * as Domain from "@alchemy.run/domain"
import type { ConsistencyTimeout } from "@alchemy.run/domain/View"

import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { Invariant } from "@inventory/kernel/Invariant"

import { Actor, CurrentActor } from "../Actor/Actor.context.ts"
import { ConfirmPlanStore } from "../Confirm/ConfirmPlanStore.port.ts"
import { Import } from "../Import/Import.aggregate.ts"
import * as ImportState from "../Import/Import.state.ts"
import * as MarkItemsWritten from "../Import/commands/MarkItemsWritten.command.ts"
import * as ItemsWritten from "../Import/events/ItemsWritten.event.ts"
import { ItemWriteSkip, ItemWriteTotals, skippedWrites } from "../Import/values/ItemWriteTotals.value.ts"
import { ImportKey } from "../values/ImportKey.id.ts"
import type { PlannedReady, PlannedUpdate } from "../values/PlannedRow.value.ts"
import { PlannedRow } from "../values/PlannedRow.value.ts"
import { Item } from "./Item.aggregate.ts"
import { ItemRows } from "./ItemRows.projection.ts"
import * as CreateItem from "./commands/CreateItem.command.ts"
import * as ReplaceItem from "./commands/ReplaceItem.command.ts"

const itemText = S.fromJsonString(ItemFields)
const pieceSize = 64

const result = {
  ...ItemWriteTotals.fields,
  already: S.Natural.annotateKey({ description: "Rows whose items were already stored" }),
  notImported: S.Natural.annotateKey({ description: "Rows that did not write an item and were not already there" })
}

const WriteOutcome = S.TaggedUnion({ Created: {}, Updated: {}, Skipped: { detail: ItemWriteSkip } })
type WriteOutcome = typeof WriteOutcome.Type
const pieceResult = S.Array(WriteOutcome)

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
        (!ImportState.guards.Imported(accepted) && !ImportState.guards.Open(accepted)) ||
        accepted.organizationId !== organizationId ||
        !O.contains(accepted.confirmedPlan, confirmId) ||
        O.isNone(staged) ||
        staged.value.plan.draft !== importId
      ) {
        return yield* Effect.die(Invariant.make({ message: "The confirmed import has no matching staged plan" }))
      }
      const { rows } = staged.value.plan
      const versions = R.fromEntries(A.map(staged.value.replacements, ({ row, version }) => [row, version] as const))
      const actor = Actor.make({ organizationId, memberId: by, name: "Create items", role: "editor", agent: O.none() })
      const writes = A.filter(rows, PlannedRow.isAnyOf(["ready", "update"]))
      const write = Effect.fn("CreateItems.writeRow")(
        function* (
          row: PlannedReady | PlannedUpdate
        ): Effect.fn.Return<
          WriteOutcome,
          S.SchemaError | ConsistencyTimeout | Effect.Error<ReturnType<typeof items.send<CreateItem.Command>>>,
          CurrentActor
        > {
          const commandId = `${confirmId}/${row.rowNumber}/${row.part}`
          const key = rowId({ rowNumber: row.rowNumber, part: O.liftPredicate((part: number) => part > 0)(row.part) })
          const fields = yield* S.encodeEffect(itemText)(row.item)
          const input = {
            organizationId,
            sku: skuKey(row.item),
            fields,
            version: commandId,
            importId,
            confirm: confirmId
          }
          if (PlannedRow.guards.ready(row)) {
            const receipt = yield* items.send(
              CreateItem.Command.make({ ...input, row: row.rowNumber, part: row.part }),
              { commandId }
            )
            yield* itemRows.caughtUp(receipt)
            return CreateItem.Outcome.is.Created(receipt.reply.outcome)
              ? WriteOutcome.cases.Created.make({})
              : WriteOutcome.cases.Skipped.make({ detail: ItemWriteSkip.make({ row: key, why: "alreadyThere" }) })
          }
          const recorded = O.flatten(R.get(versions, key))
          const changed = WriteOutcome.cases.Skipped.make({
            detail: ItemWriteSkip.make({ row: key, why: "changedSince" })
          })
          if (O.isNone(recorded)) return changed
          const replaced = yield* items
            .send(ReplaceItem.Command.make({ ...input, expect: recorded.value }), { commandId })
            .pipe(
              Effect.asSome,
              Effect.catchTags({ ChangedSince: () => Effect.succeedNone, ItemNotFound: () => Effect.succeedNone })
            )
          if (O.isNone(replaced)) return changed
          yield* itemRows.caughtUp(replaced.value)
          return WriteOutcome.cases.Updated.make({})
        },
        Effect.orDie,
        Effect.provideService(CurrentActor, actor)
      )
      const pieces = yield* Effect.forEach(
        A.chunksOf(writes, pieceSize),
        (rows, index) =>
          Activity.make({
            name: `CreateItems.rows/${index}`,
            success: pieceResult,
            execute: Effect.forEach(rows, write, { concurrency: 1 })
          }),
        { concurrency: 1 }
      )
      const outcomes = A.flatten(pieces)
      const totals = ItemWriteTotals.make({
        created: A.filter(outcomes, WriteOutcome.guards.Created).length,
        updated: A.filter(outcomes, WriteOutcome.guards.Updated).length,
        skipped: A.map(A.filter(outcomes, WriteOutcome.guards.Skipped), ({ detail }) => detail)
      })
      yield* Activity.make({
        name: "CreateItems.finished",
        execute: imports
          .send(MarkItemsWritten.Command.make({ importId, plan: confirmId, ...totals }), {
            commandId: `items-written/${confirmId}`
          })
          .pipe(
            Effect.provideService(CurrentActor, actor),
            Effect.orDie,
            Effect.flatMap((receipt) =>
              A.some(receipt.events, S.is(ItemsWritten.Event))
                ? Effect.void
                : Effect.die(Invariant.make({ message: "The confirmed import did not record item write completion" }))
            )
          )
      })
      const skipped = skippedWrites(totals)
      return {
        ...totals,
        already: A.filter(rows, PlannedRow.guards.already).length + skipped.alreadyThere,
        notImported: A.filter(rows, PlannedRow.guards.notImported).length + skipped.changedSince
      }
    })
  })
)
