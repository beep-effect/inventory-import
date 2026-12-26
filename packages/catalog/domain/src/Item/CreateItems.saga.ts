/**
 * Writes the new items of an accepted confirm in bounded durable steps.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as Activity from "effect/workflow/Activity"
import type * as WorkflowEngine from "effect/workflow/WorkflowEngine"

import * as Domain from "@alchemy.run/domain"
import type { RuntimeContext } from "alchemy/RuntimeContext"

import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { Actor, CurrentActor } from "../Actor/Actor.context.ts"
import { Import } from "../Import/Import.aggregate.ts"
import * as ImportState from "../Import/Import.state.ts"
import * as MarkItemsWritten from "../Import/commands/MarkItemsWritten.command.ts"
import * as ItemsWritten from "../Import/events/ItemsWritten.event.ts"
import { CatalogueKey } from "../Import/values/CatalogueEntry.value.ts"
import { ItemWriteSkip, ItemWriteTotals, skippedWrites } from "../Import/values/ItemWriteTotals.value.ts"
import { WriteOutcome } from "../internal/catalogueSteps.ts"
import { $I } from "../internal/identity.ts"
import { itemSagaServices } from "../internal/itemSagaServices.ts"
import { stepDefect } from "../internal/stepDefect.ts"
import type { ImportGone } from "../internal/stepRetry.ts"
import { retriedStep, stepSchedule, untilReady } from "../internal/stepRetry.ts"
import type { ConfirmPlan } from "../values/ConfirmPlan.value.ts"
import { ImportKey } from "../values/ImportKey.id.ts"
import type { PlannedReady, PlannedUpdate } from "../values/PlannedRow.value.ts"
import { PlannedRow } from "../values/PlannedRow.value.ts"
import { splitPartOf } from "../values/SplitPart.value.ts"
import { confirmedEntry } from "./CatalogueCapture.rules.ts"
import { pieceCaughtUp } from "./ItemRows.projection.ts"
import { itemKeyOf } from "./ItemText.schema.ts"
import * as CreateItem from "./commands/CreateItem.command.ts"
import * as ReplaceItem from "./commands/ReplaceItem.command.ts"
import { CreateVersion } from "./values/CreateVersion.value.ts"

const pieceSize = 64
// How many items of a piece are sent side by side. Each item is its own instance, so their sends and their rows'
// writes do not wait on one another; a waited-for row costs one round of the projection, not one round an item.
const sendsAtOnce = 16
// How long a piece waits for `ItemRows` to have written every row it sent: the library's 10 s is for one row.
const piecePatience = "60 seconds"

const result = {
  ...ItemWriteTotals.fields,
  already: S.Natural.annotateKey({ description: "Rows whose items were already stored" }),
  notImported: S.Natural.annotateKey({ description: "Rows that did not write an item and were not already there" })
}

// Only the result needs to survive removal of the plan while Git is unavailable.
// Never copy the plan or its item fields into the workflow journal.
const savedResult = (execute: Effect.Effect<S.Struct.Type<typeof result>>) =>
  Activity.make({ name: "CreateItems.result", success: S.Struct(result), execute })

/** What a run answers whose import went, with its organization, before the run had finished. */
const nothingWritten = { created: 0, updated: 0, skipped: [], already: 0, notImported: 0 }

const missingPlan = Effect.die(Invariant.make({ message: "The confirmed import has no matching staged plan" }))

const pieceResult = S.Array(WriteOutcome)
const byPlace = Order.mapInput(Order.Number, ([place]: readonly [number, unknown]) => place)

/**
 * Write the accepted confirm's items and mark the import's item writes complete
 *
 * **Details**
 *
 * The work for one confirm, with an execution key scoped by organization and confirm id.
 *
 * @category models
 */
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
  $I.named("CreateItems", {
    description: "Write the accepted confirm's items and mark the import's item writes complete"
  })
) {}

/**
 * Create ready rows, replace update rows and mark completion after their receipts have committed.
 *
 * **Details**
 *
 * Every step is tried again until it goes through; only our own `Invariant` raised in the run itself ends it. One raised
 * inside an item or the import arrives as an ordinary error and is tried again. A run whose import has gone, because its
 * organization departed, ends quietly with nothing written.
 *
 * @category layers
 */
export const CreateItemsLive = CreateItems.toLayer(
  Effect.gen(function* () {
    const { gate, history, imports, items, itemRows, plans } = yield* itemSagaServices
    type Press = { readonly organizationId: string; readonly importId: ImportKey; readonly confirmId: ConfirmId }
    type Steps = RuntimeContext | WorkflowEngine.WorkflowEngine | WorkflowEngine.WorkflowInstance
    const isGone = (importId: ImportKey) => Effect.map(imports.get(Import.ref(importId)), ImportState.guards.Unstaged)
    const acceptedPress = Effect.fn("CreateItems.acceptedPress")(function* ({
      organizationId,
      importId,
      confirmId
    }: Press): Effect.fn.Return<number, ImportGone, Steps> {
      // Keep the press number across retries. A later reopen, take-back or ordinary Remove may
      // change the import before the Git receipt arrives. The accepted plan itself is immutable.
      const press = imports
        .get(Import.ref(importId))
        .pipe(
          Effect.flatMap((accepted) =>
            (ImportState.guards.Imported(accepted) || ImportState.guards.Open(accepted)) &&
            accepted.organizationId === organizationId &&
            O.contains(accepted.confirmedPlan, confirmId)
              ? Effect.succeed(accepted.writtenAt === accepted.confirmedAt ? 0 : accepted.confirmedAt)
              : Effect.die(Invariant.make({ message: "The confirmed import has no matching press" }))
          )
        )
      const tries = {
        name: "CreateItems.press",
        why: "the confirmed import could not be read",
        schedule: stepSchedule,
        gone: isGone(importId)
      }
      return yield* O.isSome(history)
        ? retriedStep({ ...tries, success: S.Natural, execute: press })
        : press.pipe(untilReady(tries))
    })
    const appendHistory = Effect.fn("CreateItems.appendHistory")(function* ({
      change,
      organizationId,
      importId,
      confirmId,
      plan,
      outcomes,
      final
    }: Press & {
      readonly change: number
      readonly plan: ConfirmPlan
      readonly outcomes: ReadonlyArray<WriteOutcome>
      readonly final: S.Struct.Type<typeof result>
    }): Effect.fn.Return<void, ImportGone, Steps> {
      if (O.isSome(history) && change > 0) {
        yield* savedResult(Effect.succeed(final))
        const key = CatalogueKey.make({ organizationId: OrganizationId.make(organizationId), importId, change })
        const entry = yield* confirmedEntry({
          key,
          owner: { organizationId: OrganizationId.make(organizationId), importId },
          plan,
          confirmId,
          outcomes,
          result: final
        }).pipe(stepDefect({ step: "CreateItems.history", why: "the accepted item version could not be read" }))
        yield* retriedStep({
          name: "CreateItems.history",
          success: S.Void,
          execute: history.value.write({ entry }).pipe(Effect.asVoid),
          why: "the Git Worker did not acknowledge the confirmation",
          schedule: stepSchedule,
          gone: isGone(importId)
        })
      }
    })
    const run = Effect.fn("CreateItems.run")(function* ({
      importId,
      organizationId,
      confirmId,
      by
    }: Press & { readonly by: string }): Effect.fn.Return<S.Struct.Type<typeof result>, ImportGone, Steps> {
      const change = yield* acceptedPress({ importId, organizationId, confirmId })
      const gone = isGone(importId)
      // Read outside an activity: the plan and its items never enter the run's journal. Departure deletes the import
      // before it sweeps its plans, so a plan that is missing while the import stands is a broken invariant.
      const staged = yield* plans.get({ organizationId, commandId: confirmId }).pipe(
        Effect.flatMap(
          O.match({
            onNone: () => missingPlan,
            onSome: (found) => (found.plan.draft === importId ? Effect.succeed(found) : missingPlan)
          })
        ),
        untilReady({
          name: "CreateItems.plan",
          why: "the staged plan could not be read",
          schedule: stepSchedule,
          gone
        })
      )
      const { rows } = staged.plan
      const versions = R.fromIterableWith(staged.replacements, ({ row, version }) => [row, version] as const)
      const actor = Actor.make({ organizationId, memberId: by, name: "Create items", role: "editor", agent: O.none() })
      const writes = A.filter(rows, PlannedRow.isAnyOf(["Ready", "Update"]))
      type Receipt = Parameters<typeof itemRows.caughtUp>[0]
      type Sent = { readonly outcome: WriteOutcome; readonly receipt: O.Option<Receipt> }
      // One row sent to its item; the wait for its stored row is the piece's, once every row of it is sent.
      const send = Effect.fn("CreateItems.sendRow")(
        function* (
          row: PlannedReady | PlannedUpdate
        ): Effect.fn.Return<
          Sent,
          S.SchemaError | Domain.CommandIdReused | Effect.Error<ReturnType<typeof items.send<CreateItem.Command>>>,
          CurrentActor
        > {
          // The version the create gives the item, and the command's id: the take-back names it to remove the item.
          const commandId = yield* CreateVersion.encodeUnknownEffect({
            confirm: confirmId,
            row: row.rowNumber,
            part: row.part
          })
          const key = rowId({ rowNumber: row.rowNumber, part: splitPartOf(row.part) })
          const fields = yield* ItemFields.WriteFromJson.encodeEffect(row.item)
          const input = {
            organizationId,
            sku: skuKey(row.item),
            fields,
            version: commandId,
            importId,
            confirm: confirmId
          }
          if (PlannedRow.guards.Ready(row)) {
            const receipt = yield* items.send(
              CreateItem.Command.make({ ...input, row: row.rowNumber, part: row.part }),
              { commandId }
            )
            return {
              outcome: CreateItem.Outcome.is.Created(receipt.reply.outcome)
                ? WriteOutcome.cases.Created.make({})
                : WriteOutcome.cases.Skipped.make({ detail: ItemWriteSkip.make({ row: key, why: "AlreadyThere" }) }),
              receipt: O.some(receipt)
            }
          }
          const recorded = O.flatten(R.get(versions, key))
          const changed: Sent = {
            outcome: WriteOutcome.cases.Skipped.make({ detail: ItemWriteSkip.make({ row: key, why: "ChangedSince" }) }),
            receipt: O.none()
          }
          if (O.isNone(recorded)) return changed
          const replaced = yield* items
            .send(ReplaceItem.Command.make({ ...input, expect: recorded.value }), { commandId })
            .pipe(
              Effect.asSome,
              Effect.catchTags({ ChangedSince: () => Effect.succeedNone, ItemNotFound: () => Effect.succeedNone })
            )
          if (O.isNone(replaced)) return changed
          return { outcome: WriteOutcome.cases.Updated.make({}), receipt: replaced }
        },
        stepDefect({
          step: "CreateItems.sendRow",
          why: "the Item refused a row the accepted confirm planned, or the row's own fields failed their Schema"
        }),
        Effect.provideService(CurrentActor, actor)
      )
      // A piece: its rows sent side by side, the rows of one SKU one after another in the file's order (the second
      // finds what the first stored, as it always has), then one wait until `ItemRows` has written every row sent, so
      // the piece's outcomes are recorded only once the stored rows a take-back reads are there. Each row's wait follows
      // its item's events to the organization's key of `ItemRows` and holds until that key has handled them.
      const writePiece = Effect.fn("CreateItems.writePiece")(function* (
        rows: ReadonlyArray<PlannedReady | PlannedUpdate>
      ): Effect.fn.Return<ReadonlyArray<WriteOutcome>, Domain.ConsistencyTimeout | StorageUnavailable> {
        const bySku = A.groupBy(
          A.map(rows, (row, place) => [place, row] as const),
          ([, row]) => skuKey(row.item)
        )
        const run = Effect.forEach(
          R.values(bySku),
          (sameSku) =>
            Effect.forEach(sameSku, ([place, row]) => Effect.map(send(row), (one) => [place, one] as const), {
              concurrency: 1
            }),
          { concurrency: sendsAtOnce }
        )
        const bySkuSent = yield* O.isNone(gate)
          ? run
          : gate.value.write({
              organizationId: OrganizationId.make(organizationId),
              instances: A.map(R.keys(bySku), (sku) => itemKeyOf({ organizationId, sku })),
              run
            })
        const sent = A.flatten(bySkuSent)
        yield* pieceCaughtUp({ progress: itemRows, sent, concurrency: sendsAtOnce, patience: piecePatience })
        return A.map(A.sort(sent, byPlace), ([, one]) => one.outcome)
      })
      const pieces = yield* Effect.forEach(
        A.chunksOf(writes, pieceSize),
        // A piece whose rows `ItemRows` had not written in its patience is tried again on `stepSchedule`: its sends
        // carry their command ids, so a second try sends nothing twice and waits again.
        (rows, index) =>
          retriedStep({
            name: `CreateItems.rows/${index}`,
            success: pieceResult,
            execute: writePiece(rows),
            why: "ItemRows had not written the piece's rows in time",
            schedule: stepSchedule,
            gone
          }),
        { concurrency: 1 }
      )
      const outcomes = A.flatten(pieces)
      const totals = ItemWriteTotals.make({
        created: A.filter(outcomes, WriteOutcome.guards.Created).length,
        updated: A.filter(outcomes, WriteOutcome.guards.Updated).length,
        skipped: A.map(A.filter(outcomes, WriteOutcome.guards.Skipped), ({ detail }) => detail)
      })
      // A replay of a press already marked written has no new completion to send or publish.
      if (change > 0)
        yield* retriedStep({
          name: "CreateItems.finished",
          success: S.Void,
          schedule: stepSchedule,
          gone,
          why: "the import could not be marked written",
          execute: imports
            .send(MarkItemsWritten.Command.make(Struct.assign({ importId, plan: confirmId }, totals)), {
              commandId: `items-written/${confirmId}`
            })
            .pipe(
              Effect.provideService(CurrentActor, actor),
              stepDefect({ step: "CreateItems.finished", why: "the confirmed import refused being marked written" }),
              Effect.flatMap((receipt) =>
                A.some(receipt.events, ItemsWritten.Event.is)
                  ? Effect.void
                  : Effect.die(Invariant.make({ message: "The confirmed import did not record item write completion" }))
              )
            )
        })
      const skipped = skippedWrites(totals)
      const final = Struct.assign(totals, {
        already: A.filter(rows, PlannedRow.guards.Already).length + skipped.alreadyThere,
        notImported: A.filter(rows, PlannedRow.guards.NotImported).length + skipped.changedSince
      })
      yield* appendHistory({ change, organizationId, importId, confirmId, plan: staged.plan, outcomes, final })
      return final
    })
    // A replay after the import has gone still answers what the run had saved. Before that nothing is left to finish.
    return (input: Press & { readonly by: string }) =>
      run(input).pipe(Effect.catchTag("ImportGone", () => savedResult(Effect.succeed(nothingWritten))))
  })
)
