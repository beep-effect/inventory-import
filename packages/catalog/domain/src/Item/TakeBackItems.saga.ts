/**
 * Walks the items a take-back reaches, one durable step per piece of 64 items, and records what it did on the import. The one
 * thing not to break: an item someone changed since the import wrote it is kept, counted kept and named by its row,
 * and never fails the run.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Cache from "effect/Cache"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import type * as WorkflowEngine from "effect/workflow/WorkflowEngine"

import * as Domain from "@alchemy.run/domain"
import type { RuntimeContext } from "alchemy/RuntimeContext"

import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { Actor, CurrentActor } from "../Actor/Actor.context.ts"
import type { StagedConfirmPlan } from "../Confirm/values/StagedConfirmPlan.value.ts"
import { Import } from "../Import/Import.aggregate.ts"
import * as ImportState from "../Import/Import.state.ts"
import * as MarkItemsTakenBack from "../Import/commands/MarkItemsTakenBack.command.ts"
import * as ItemsTakenBack from "../Import/events/ItemsTakenBack.event.ts"
import { CatalogueKey } from "../Import/values/CatalogueEntry.value.ts"
import { ItemKept, TakeBackWalk } from "../Import/values/TakeBackWalk.value.ts"
import { TakeBackLine, TakeBackStep, Walked } from "../internal/catalogueSteps.ts"
import { $I } from "../internal/identity.ts"
import { itemSagaServices } from "../internal/itemSagaServices.ts"
import { stepDefect } from "../internal/stepDefect.ts"
import type { ImportGone } from "../internal/stepRetry.ts"
import { retriedStep, stepSchedule } from "../internal/stepRetry.ts"
import { Change } from "../values/Change.value.ts"
import { ImportKey } from "../values/ImportKey.id.ts"
import { PlannedRow } from "../values/PlannedRow.value.ts"
import type { RowKey } from "../values/RowKey.id.ts"
import { takenBackEntry } from "./CatalogueCapture.rules.ts"
import type { ReplaceOf } from "./HeldItems.port.ts"
import { HeldItems } from "./HeldItems.port.ts"
import { pieceCaughtUp } from "./ItemRows.projection.ts"
import { itemKeyOf } from "./ItemText.schema.ts"
import * as RemoveItem from "./commands/RemoveItem.command.ts"
import * as RestoreItem from "./commands/RestoreItem.command.ts"
import { CreateVersion } from "./values/CreateVersion.value.ts"
import type { HeldCreate } from "./values/HeldCreate.value.ts"
import type { HeldReplace } from "./values/HeldReplace.value.ts"
import { ItemInstanceId } from "./values/ItemInstance.value.ts"

const listPart = S.Array(TakeBackLine)
const pieceResult = S.Array(Walked)

/** What a run answers whose import went, with its organization, before the run had finished. */
const nothingWalked = TakeBackWalk.make({ removed: 0, restored: 0, kept: 0, keptReplaced: 0, keptRows: [] })

const byPlace = Order.mapInput(Order.Number, ([place]: readonly [number, unknown]) => place)

/** The rows to name of the steps that were done, each once, in the walk's order. */
const undoneRowsOf = (walk: {
  readonly steps: ReadonlyArray<TakeBackStep>
  readonly walked: ReadonlyArray<Walked>
}): ReadonlyArray<RowKey> =>
  pipe(
    A.zip(walk.steps, walk.walked),
    A.filter(([step, outcome]) => step.named && !Walked.guards.Kept(outcome)),
    A.map(([{ row }]) => [row, row] as const),
    R.fromEntries,
    R.values
  )

/** What the list needs of a confirm's plan: the change its screen had seen, and the row that replaced each item. */
type Planned = { readonly seen: Change; readonly rowOf: HashMap.HashMap<string, RowId> }

const plannedIn =
  (organizationId: string) =>
  ({ seen, plan }: StagedConfirmPlan): Planned => ({
    seen,
    // The first row of an item is its row, so the rows are taken last to first.
    rowOf: HashMap.fromIterable(
      A.map(
        A.reverse(A.filter(plan.rows, PlannedRow.guards.Update)),
        ({ item, rowNumber, part }) =>
          [itemKeyOf({ organizationId, sku: skuKey(item) }), rowId({ rowNumber, part: O.some(part) })] as const
      )
    )
  })

// How many records a part of the list reads. A step holds five texts of at most 385 characters together, so at the
// longest, each character escaped in six bytes, a part is under 5 MB, and the store of a run takes 8 MiB in one value.
const partSize = 2_000
const pieceSize = 64
// How many items of a piece are sent side by side. Each item is its own instance, so their sends and their rows'
// writes do not wait on one another; a waited-for row costs one round of the projection, not one round an item.
const sendsAtOnce = 16
// How long a piece waits for `ItemRows` to have written every row it sent: the library's 10 s is for one row.
const piecePatience = "60 seconds"

/**
 * Take out and put back the items a take-back reaches, and record on the import what was done
 *
 * **Details**
 *
 * The key is `takeback:${importId}:${change}`, so a second start for the same take-back is the same run. `since` is
 * the change of the import's take-back before this one (0 for none): what a confirm made before it created and
 * replaced was walked by that take-back, so this one leaves it alone. `by` is the member who took the import back; the
 * walk acts as them.
 *
 * @category models
 */
export class TakeBackItems extends Domain.Saga(
  "TakeBackItems",
  {
    key: S.String,
    input: {
      importId: ImportKey,
      organizationId: S.String,
      change: Change.annotateKey({ description: "The change the take-back was recorded at" }),
      since: Change.annotateKey({ description: "The change of the import's take-back before this one; 0 for none" }),
      by: S.String
    },
    result: TakeBackWalk.fields
  },
  $I.named("TakeBackItems", {
    description: "Take out and put back the items a take-back reaches, and record on the import what was done"
  })
) {}

/**
 * The run: read what the take-back reaches, walk it a piece of 64 items at a time, then send `MarkItemsTakenBack`.
 *
 * **Details**
 *
 * The first steps list the items through `HeldItems` (the import's replacements not put back, then its stored creates)
 * and each one's confirm plan through `ConfirmPlanStore`. The list is saved in parts of 2,000 records, each reading on
 * after the last record of the part before, and no item is touched until the last part is saved: a whole list saved at
 * once can pass what a run's store takes in one value. The record a replacement put aside is read when its restore is
 * sent. The plan dates the confirm, by the change its screen had seen, and names the row of each replacement. A create
 * and a replacement are walked when their confirm came after the take-back before (`since`) and before this one. An
 * import opens again only once the walk of its last take-back is recorded, so an item that an earlier confirm
 * created and that is still stored was kept by that walk, and stays. A create whose confirm has no plan stored any
 * more is walked. Replacements go first, latest first, so an item the import created and then replaced is back on
 * its create's version when its removal is sent. A take-back that is no longer the import's last, or whose walk is
 * already recorded, walks nothing.
 *
 * Every confirm gives each row of the file its outcome again, so a row an earlier confirm wrote may read as already
 * there or not imported. The walk names such rows in `undoneRows` once it undid them. After a single confirm with
 * nothing since it names none.
 *
 * A piece sends its items side by side, 16 at once, the steps of one item one after another in the walk's order (its
 * restores, latest first, then its removal), and then waits once until `ItemRows` has written every row it changed,
 * so the walk is recorded only once the stored rows a later read sees are there. Each item's command id is
 * `takeback:${importId}:${change}:${item}:${after}`: the item's instance alone would answer a removal that follows a
 * restore of the same item with the restore's receipt. An item that answers `Kept`, or that is not found, is counted
 * kept with its row; nothing an item answers fails the run.
 *
 * Every step is tried again until it goes through; only our own `Invariant` raised in the run itself ends it. One raised
 * inside an item or the import arrives as an ordinary error and is tried again. A run whose import has gone, because its
 * organization departed, ends quietly with nothing walked.
 *
 * @category layers
 */
export const TakeBackItemsLive = TakeBackItems.toLayer(
  Effect.gen(function* () {
    const { gate, history, imports, items, itemRows, plans } = yield* itemSagaServices
    const held = yield* HeldItems
    type Press = {
      readonly importId: ImportKey
      readonly organizationId: string
      readonly change: Change
      readonly since: Change
      readonly by: string
    }
    const run = Effect.fn("TakeBackItems.run")(function* ({
      importId,
      organizationId,
      change,
      since,
      by
    }: Press): Effect.fn.Return<
      TakeBackWalk,
      ImportGone,
      RuntimeContext | WorkflowEngine.WorkflowEngine | WorkflowEngine.WorkflowInstance
    > {
      const gone = Effect.map(imports.get(Import.ref(importId)), ImportState.guards.Unstaged)
      const actor = Actor.make({
        organizationId,
        memberId: by,
        name: "Take back items",
        role: "editor",
        agent: O.none()
      })
      // The SKU's key of an item the import reached: its instance read as the organization's id and the key.
      const skuOf = (item: string): Effect.Effect<string> =>
        ItemInstanceId.decodeUnknownEffect(item).pipe(
          Effect.map(([, , sku]) => sku),
          Effect.catchTag("SchemaError", () =>
            Effect.die(Invariant.make({ message: "An item the import reached has no organization's id and SKU's key" }))
          )
        )

      // The version the create gave an item the import created: `CreateVersion`, as `CreateItems` wrote it.
      const versionOf = (row: HeldCreate): Effect.Effect<string> =>
        CreateVersion.encodeUnknownEffect({ confirm: row.confirm, row: row.row, part: row.part }).pipe(
          Effect.catchTag("SchemaError", () =>
            Effect.die(Invariant.make({ message: "An item the import created has no confirm, row and part" }))
          )
        )

      // A confirm's plan as the list needs it: the change its screen had seen, and the row that replaced each item. A
      // plan never changes, so it is read once for all the parts this run reads; one that could not be read is asked
      // for again.
      const plannedOf = yield* Cache.makeWith(
        (confirm: string): Effect.Effect<O.Option<Planned>, StorageUnavailable> =>
          O.match(ConfirmId.decodeOption(confirm), {
            onNone: () => Effect.succeedNone,
            onSome: (commandId) =>
              plans.get({ organizationId, commandId }).pipe(Effect.map(O.map(plannedIn(organizationId))))
          }),
        {
          capacity: Number.POSITIVE_INFINITY,
          timeToLive: Exit.match({ onFailure: () => Duration.zero, onSuccess: () => Duration.infinity })
        }
      )
      // The confirm pressed just before the take-back gave every row its outcome. A row any other confirm wrote is
      // named, as is one whose confirm has no plan stored any more.
      const isNamed = (planned: O.Option<Planned>): boolean => !O.exists(planned, ({ seen }) => seen + 2 === change)

      const restoreOf = Effect.fn("TakeBackItems.restoreOf")(function* (
        replace: HeldReplace
      ): Effect.fn.Return<O.Option<TakeBackLine>, StorageUnavailable> {
        const planned = yield* Cache.get(plannedOf, replace.confirm)
        if (!O.exists(planned, ({ seen }) => seen >= since && seen < change)) return O.none()
        const row = yield* O.flatMap(planned, ({ rowOf }) => HashMap.get(rowOf, replace.item)).pipe(
          Effect.fromOption,
          Effect.catchTag("NoSuchElementError", () =>
            Effect.die(Invariant.make({ message: "A replacement of the import has no row in its confirm's plan" }))
          )
        )
        const { item, version } = replace
        const sku = yield* skuOf(item)
        const step = { item, sku, after: replace.replacedBy, version, row, named: isNamed(planned) }
        return O.some(TakeBackLine.cases.Restore.make(step))
      })
      const removeOf = Effect.fn("TakeBackItems.removeOf")(function* (
        create: HeldCreate
      ): Effect.fn.Return<O.Option<TakeBackLine>, StorageUnavailable> {
        const planned = yield* Cache.get(plannedOf, create.confirm)
        if (O.exists(planned, ({ seen }) => seen < since || seen >= change)) return O.none()
        const { item } = create
        const sku = yield* skuOf(item)
        const after = yield* versionOf(create)
        const row = rowId({ rowNumber: create.row, part: O.some(create.part) })
        return O.some(TakeBackLine.cases.Remove.make({ item, sku, after, row, named: isNamed(planned) }))
      })

      const isLast = Effect.map(
        imports.get(Import.ref(importId)),
        (state) =>
          !ImportState.guards.Unstaged(state) &&
          !ImportState.guards.Removed(state) &&
          state.organizationId === organizationId &&
          state.tookBackAt === change &&
          state.walkedAt !== change
      )
      // The part of the created items that follows `after`, ending with the place of the last item read.
      const createdPart = Effect.fn("TakeBackItems.createdPart")(function* (
        after: O.Option<string>
      ): Effect.fn.Return<ReadonlyArray<TakeBackLine>, StorageUnavailable> {
        const page = yield* held.created({ organizationId, importId, after, take: partSize })
        const removals = yield* Effect.forEach(page, removeOf, { concurrency: 1 })
        const place = O.map(A.last(page), ({ item }) => TakeBackLine.cases.ReadCreated.make({ item }))
        return [...A.getSomes(removals), ...O.toArray(place)]
      })
      // The part of the replaces that follows `before`; when none is left, the first part of the created items.
      const replacedPart = Effect.fn("TakeBackItems.replacedPart")(function* (
        before: O.Option<ReplaceOf>
      ): Effect.fn.Return<ReadonlyArray<TakeBackLine>, StorageUnavailable> {
        const page = yield* held.replaced({ organizationId, importId, before, take: partSize })
        const last = A.last(page)
        if (O.isNone(last)) return yield* createdPart(O.none())
        const restores = yield* Effect.forEach(page, restoreOf, { concurrency: 1 })
        const { item, replacedBy } = last.value
        return [...A.getSomes(restores), TakeBackLine.cases.ReadReplaced.make({ item, replacedBy })]
      })
      const firstPart = Effect.flatMap(
        isLast,
        Bool.match({ onFalse: () => Effect.succeed([]), onTrue: () => replacedPart(O.none()) })
      )
      // The part that reads on from a part's last line; none after a list that ends with a step.
      const partAfter = (line: TakeBackLine): O.Option<ReturnType<typeof replacedPart>> => {
        if (TakeBackLine.guards.ReadReplaced(line)) return O.some(line).pipe(replacedPart, O.some)
        if (TakeBackLine.guards.ReadCreated(line)) return O.some(line.item).pipe(createdPart, O.some)
        return O.none()
      }

      type WalkError =
        | Domain.CommandIdReused
        | Effect.Error<ReturnType<typeof items.send<RemoveItem.Command>>>
        | Effect.Error<ReturnType<typeof items.send<RestoreItem.Command>>>
      type Receipt = Parameters<typeof itemRows.caughtUp>[0]
      type Sent = { readonly walked: Walked; readonly receipt: O.Option<Receipt> }
      // What a step's item answered: `walked` when it did the step, else kept for `kept`'s reason; an item that is not
      // stored keeps it too.
      const answered = <R extends Receipt>(step: {
        readonly sending: Effect.Effect<R, WalkError, CurrentActor>
        readonly did: (receipt: R) => boolean
        readonly walked: Walked
        readonly kept: ItemKept
      }): Effect.Effect<Sent, never, CurrentActor> =>
        step.sending.pipe(
          Effect.asSome,
          Effect.catchTag("ItemNotFound", () => Effect.succeedNone),
          Effect.map((receipt) => ({
            walked: O.exists(receipt, step.did) ? step.walked : Walked.cases.Kept.make({ detail: step.kept }),
            receipt
          })),
          stepDefect({ step: "TakeBackItems.sendStep", why: "the Item refused a step of the recorded walk" })
        )
      // The record a restore puts back: the step's own in a list saved with them, else the replace's copy.
      const putAside = ({ item, after, fields }: TakeBackStep.Restore): Effect.Effect<string, StorageUnavailable> =>
        O.match(fields, {
          onSome: Effect.succeed,
          onNone: () =>
            held.putAside({ organizationId, importId, item, replacedBy: after }).pipe(
              Effect.flatMap(Effect.fromOption),
              // Copies go only with their organization: the try fails, and the import is found gone.
              Effect.catchTag("NoSuchElementError", () => Effect.fail(StorageUnavailable.make({ during: "Read" })))
            )
        })
      // One step sent to its item; the wait for its stored row is the piece's, once every step of it is sent.
      const send = Effect.fn("TakeBackItems.sendStep")(
        function* (step: TakeBackStep): Effect.fn.Return<Sent, StorageUnavailable, CurrentActor> {
          const commandId = `takeback:${importId}:${change}:${step.item}:${step.after}`
          if (TakeBackStep.guards.Restore(step)) {
            const fields = yield* putAside(step)
            return yield* answered({
              sending: items.send(
                RestoreItem.Command.make({
                  organizationId,
                  sku: step.sku,
                  after: step.after,
                  fields,
                  version: step.version,
                  importId
                }),
                { commandId }
              ),
              did: (receipt) => RestoreItem.Outcome.is.Restored(receipt.reply.outcome),
              walked: Walked.cases.Restored.make({}),
              kept: ItemKept.make({ row: step.row, why: "ReplacedChangedSince" })
            })
          }
          return yield* answered({
            sending: items.send(
              RemoveItem.Command.make({ organizationId, sku: step.sku, after: step.after, importId }),
              {
                commandId
              }
            ),
            did: (receipt) => RemoveItem.Outcome.is.Removed(receipt.reply.outcome),
            walked: Walked.cases.Removed.make({}),
            kept: ItemKept.make({ row: step.row, why: "CreatedChangedSince" })
          })
        },
        Effect.provideService(CurrentActor, actor)
      )
      // A piece: its items sent side by side, the steps of one item one after another in the walk's order (a removal
      // finds the item back on its create's version), then one wait until `ItemRows` has written every row changed, so
      // the walk is recorded only once the stored rows a later read sees are there. Each step's wait follows its item's
      // events to the organization's key of `ItemRows` and holds until that key has handled them. What each step did
      // is kept in the walk's order.
      const walkPiece = Effect.fn("TakeBackItems.walkPiece")(function* (
        piece: ReadonlyArray<TakeBackStep>
      ): Effect.fn.Return<ReadonlyArray<Walked>, Domain.ConsistencyTimeout | StorageUnavailable> {
        const byItem = A.groupBy(
          A.map(piece, (step, place) => [place, step] as const),
          ([, step]) => step.item
        )
        const run = Effect.forEach(
          R.values(byItem),
          (sameItem) =>
            Effect.forEach(sameItem, ([place, step]) => Effect.map(send(step), (one) => [place, one] as const), {
              concurrency: 1
            }),
          { concurrency: sendsAtOnce }
        )
        const byItemSent = yield* O.isNone(gate)
          ? run
          : gate.value.write({
              organizationId: OrganizationId.make(organizationId),
              instances: R.keys(byItem),
              run
            })
        const sent = A.flatten(byItemSent)
        yield* pieceCaughtUp({ progress: itemRows, sent, concurrency: sendsAtOnce, patience: piecePatience })
        return A.map(A.sort(sent, byPlace), ([, one]) => one.walked)
      })

      // Each step is tried again on `stepSchedule` until it goes through: a piece's sends carry their command ids, so
      // a second try sends nothing twice and waits again.
      // An old command receipt can still contain the event. Remember whether the walk
      // was outstanding before we began, even if we replay after its completion.
      const pending =
        O.isSome(history) &&
        (yield* retriedStep({
          name: "TakeBackItems.pending",
          success: S.Boolean,
          why: "the import taken back could not be read",
          schedule: stepSchedule,
          gone,
          execute: isLast
        }))
      // Every part is saved before the first item is touched. The first keeps the name of the one list of old, so a run
      // that saved its whole list then goes on from it.
      const listFrom = Effect.fnUntraced(function* (part: {
        readonly index: number
        readonly execute: Effect.Effect<ReadonlyArray<TakeBackLine>, StorageUnavailable>
      }): Effect.fn.Return<
        ReadonlyArray<TakeBackStep>,
        ImportGone,
        RuntimeContext | WorkflowEngine.WorkflowEngine | WorkflowEngine.WorkflowInstance
      > {
        const lines = yield* retriedStep({
          name: part.index === 0 ? "TakeBackItems.read" : `TakeBackItems.readPart/${part.index}`,
          success: listPart,
          execute: part.execute,
          why: "the take-back's items could not be read",
          schedule: stepSchedule,
          gone
        })
        const steps = A.filter(lines, TakeBackLine.isAnyOf(["Remove", "Restore"]))
        return yield* pipe(
          A.last(lines),
          O.flatMap(partAfter),
          O.match({
            onNone: () => Effect.succeed(steps),
            onSome: (execute) =>
              Effect.map(listFrom({ index: part.index + 1, execute }), (rest) => A.appendAll(steps, rest))
          })
        )
      })
      const toWalk = yield* listFrom({ index: 0, execute: firstPart })
      const pieces = yield* Effect.forEach(
        A.chunksOf(toWalk, pieceSize),
        (piece, index) =>
          retriedStep({
            name: `TakeBackItems.items/${index}`,
            success: pieceResult,
            execute: walkPiece(piece),
            why: "ItemRows had not written the piece's rows in time",
            schedule: stepSchedule,
            gone
          }),
        { concurrency: 1 }
      )
      const walked = A.flatten(pieces)
      const kept = A.map(A.filter(walked, Walked.guards.Kept), ({ detail }) => detail)
      const done = TakeBackWalk.make({
        removed: A.filter(walked, Walked.guards.Removed).length,
        restored: A.filter(walked, Walked.guards.Restored).length,
        kept: A.filter(kept, ({ why }) => why === "CreatedChangedSince").length,
        keptReplaced: A.filter(kept, ({ why }) => why === "ReplacedChangedSince").length,
        keptRows: kept,
        undoneRows: undoneRowsOf({ steps: toWalk, walked })
      })
      const finish = imports
        .send(MarkItemsTakenBack.Command.make(Struct.assign({ importId, takeBack: change }, done)), {
          commandId: `items-taken-back/${importId}/${change}`
        })
        .pipe(
          Effect.provideService(CurrentActor, actor),
          stepDefect({ step: "TakeBackItems.finished", why: "the import refused being marked taken back" }),
          Effect.map((receipt) => A.some(receipt.events, ItemsTakenBack.Event.is))
        )
      if (O.isNone(history)) {
        yield* retriedStep({
          name: "TakeBackItems.finished",
          success: S.Void,
          schedule: stepSchedule,
          gone,
          why: "the import could not be marked taken back",
          execute: finish.pipe(Effect.asVoid)
        })
        return done
      }
      // A stale walk can be accepted with no event. Only a recorded completion gets an entry.
      const recorded = yield* retriedStep({
        name: "TakeBackItems.finishForHistory",
        schedule: stepSchedule,
        gone,
        why: "the import could not be marked taken back",
        success: S.Boolean,
        execute: finish
      })
      if (pending && recorded) {
        const key = CatalogueKey.make({ organizationId: OrganizationId.make(organizationId), importId, change })
        const entry = yield* takenBackEntry({
          key,
          owner: { organizationId: OrganizationId.make(organizationId), importId },
          steps: toWalk,
          outcomes: walked,
          result: done
        })
        yield* retriedStep({
          name: "TakeBackItems.history",
          success: S.Void,
          execute: history.value.write({ entry }).pipe(Effect.asVoid),
          why: "the Git Worker did not acknowledge the take-back",
          schedule: stepSchedule,
          gone
        })
      }
      return done
    })
    return (input: Press) => run(input).pipe(Effect.catchTag("ImportGone", () => Effect.succeed(nothingWalked)))
  })
)
