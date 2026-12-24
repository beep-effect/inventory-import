/**
 * Join the immutable inputs of the two item workflows with the outcomes their durable steps returned.
 * Completion order within a piece is irrelevant. The workflows put their outcomes back in input order.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as S from "effect/Schema"

import type { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { Invariant } from "@inventory/kernel/Invariant"

import { plannedItems } from "../Confirm/Confirm.rules.ts"
import type { CatalogueKey } from "../Import/values/CatalogueEntry.value.ts"
import { CatalogueAction, CatalogueEntry } from "../Import/values/CatalogueEntry.value.ts"
import { ImportNotice } from "../Import/values/ImportNotice.value.ts"
import type { ItemKept, TakeBackWalk } from "../Import/values/TakeBackWalk.value.ts"
import type { ConfirmPlan } from "../values/ConfirmPlan.value.ts"
import { PlannedRow } from "../values/PlannedRow.value.ts"
import { CreateVersion } from "./values/CreateVersion.value.ts"

type Owner = Pick<CatalogueKey, "organizationId" | "importId">
const matches = (owner: Owner, key: CatalogueKey) =>
  key.organizationId === owner.organizationId && key.importId === owner.importId

const mismatched = Effect.die(Invariant.make({ message: "An import history result does not match its work" }))

/**
 * A planned row contributes fields only if the item accepted that write. Use the same version codec
 * as the send, including the part of a split row. No current item read can recover that version's fields.
 *
 * @category constructors
 */
export const confirmedEntry = Effect.fn("CatalogueCapture.confirmed")(function* ({
  key,
  owner,
  plan,
  confirmId,
  outcomes,
  result
}: {
  readonly key: CatalogueKey
  readonly owner: Owner
  readonly plan: ConfirmPlan
  readonly confirmId: ConfirmId
  readonly outcomes: ReadonlyArray<{ readonly _tag: "Created" | "Updated" | "Skipped" }>
  readonly result: Omit<ImportNotice.ImportIn, "_tag">
}): Effect.fn.Return<CatalogueEntry, S.SchemaError> {
  const writes = plannedItems(plan)
  if (!matches(owner, key) || key.importId !== plan.draft || writes.length !== outcomes.length) return yield* mismatched
  const actions = yield* Effect.forEach(
    A.zip(writes, outcomes),
    Effect.fnUntraced(function* ([row, outcome]): Effect.fn.Return<O.Option<CatalogueAction>, S.SchemaError> {
      if (outcome._tag === "Skipped") return O.none()
      if (PlannedRow.guards.Ready(row) !== (outcome._tag === "Created")) return yield* mismatched
      const version = yield* CreateVersion.encodeUnknownEffect({
        confirm: confirmId,
        row: row.rowNumber,
        part: row.part
      })
      const written = { fields: row.item, version }
      return O.some(
        outcome._tag === "Created"
          ? CatalogueAction.cases.Created.make(written)
          : CatalogueAction.cases.Updated.make(written)
      )
    }),
    { concurrency: 1 }
  )
  const { created, updated, already, notImported } = result
  return CatalogueEntry.make({
    key,
    result: ImportNotice.cases.ImportIn.make({ created, updated, already, notImported }),
    actions: A.getSomes(actions)
  })
})

type Target = { readonly sku: string; readonly after: string }
type ItemStep = Target & ({ readonly _tag: "Remove" } | { readonly _tag: "Restore"; readonly version: string })
type Outcome = { readonly _tag: "Removed" | "Restored" } | { readonly _tag: "Kept"; readonly detail: ItemKept }

/**
 * A correction names the version reached by each step. The same SKU can be restored and then removed.
 * Never look up the latest version of an item a later edit caused the walk to keep.
 *
 * @category constructors
 */
export const takenBackEntry = Effect.fn("CatalogueCapture.takenBack")(function* ({
  key,
  owner,
  steps,
  outcomes,
  result
}: {
  readonly key: CatalogueKey
  readonly owner: Owner
  readonly steps: ReadonlyArray<ItemStep>
  readonly outcomes: ReadonlyArray<Outcome>
  readonly result: TakeBackWalk
}): Effect.fn.Return<CatalogueEntry> {
  if (!matches(owner, key) || steps.length !== outcomes.length) return yield* mismatched
  const actions = yield* Effect.forEach(
    A.zip(steps, outcomes),
    ([step, outcome]): Effect.Effect<CatalogueAction> => {
      const target = { sku: step.sku, after: step.after }
      if (outcome._tag === "Kept") {
        const why = outcome.detail.why
        if ((step._tag === "Remove") !== (why === "CreatedChangedSince")) return mismatched
        return Effect.succeed(CatalogueAction.cases.Kept.make({ ...target, why }))
      }
      if (step._tag === "Restore" && outcome._tag === "Restored")
        return Effect.succeed(CatalogueAction.cases.Restored.make({ ...target, version: step.version }))
      if (step._tag === "Remove" && outcome._tag === "Removed")
        return Effect.succeed(CatalogueAction.cases.Removed.make(target))
      return mismatched
    },
    { concurrency: 1 }
  )
  const { removed, restored, kept, keptReplaced } = result
  return CatalogueEntry.make({
    key,
    result: ImportNotice.cases.ImportTakenBack.make({ removed, restored, kept, keptReplaced }),
    actions
  })
})
