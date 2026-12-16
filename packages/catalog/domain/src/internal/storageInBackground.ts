/**
 * A storage refusal where no person waits: inside a projection or a saga's step, whose blocks take no failure (a
 * projection's handler fails with `never`; a saga's step with its declared rejections). It stays the defect it was
 * before the refusal was typed, now named by the refusal itself, so the runtime does with it what it did: a
 * projection's batch is given again, a saga's run is handled as Alchemy handles a defect. Its package's own.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import type { StorageUnavailable } from "@inventory/kernel/Storage"

/**
 * Dies with the `StorageUnavailable` itself, for an effect whose only failure is that refusal.
 *
 * **Details**
 *
 * `store.write(rows).pipe(storageInBackground)`
 *
 * **Example** (Keeping the member lookup refusal when a confirm's projection fails)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as Cause from "effect/Cause"
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import * as Result from "effect/Result"
 *
 * import * as InMemory from "@alchemy.run/domain/InMemory"
 *
 * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
 * import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
 * import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
 * import { draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
 * import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
 * import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
 * import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
 * import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
 * import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
 * import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
 * import { suggestionPassTwins } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
 * import { Invariant } from "@inventory/kernel/Invariant"
 * import { SessionLookup } from "@inventory/kernel/SessionLookup"
 * import { StorageUnavailable } from "@inventory/kernel/Storage"
 *
 * const memory = InMemory.make({ manual: true })
 * const refusal = StorageUnavailable.make({ during: "Read" })
 * const sessions = Layer.succeed(SessionLookup, SessionLookup.of({
 *   verdictOf: Effect.fn("SessionLookup.verdictOf")(() =>
 *     Effect.die(Invariant.make({ message: "This projection has no session" }))
 *   ),
 *   memberNow: Effect.fn("SessionLookup.memberNow")(({ id, organizationId }) =>
 *     id === "ana" && organizationId === "org-1"
 *       ? Effect.fail(refusal)
 *       : Effect.die(Invariant.make({ message: "Unexpected member lookup" }))
 *   )
 * }))
 * const catalog = Catalog.layer(CatalogHandlers).pipe(
 *   Layer.provide(draftRowsMemory),
 *   Layer.provide(suggestionPassTwins),
 *   Layer.provide(Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)),
 *   Layer.provide(Layer.provideMerge(HeldItemsMemory, itemRowsMemory)),
 *   Layer.provide(sessions),
 *   Layer.provide(memory.layer)
 * )
 * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
 * const record = Effect.gen(function* () {
 *   const imports = yield* Import
 *   yield* imports.import(Import.ref(importId), [
 *     ImportStaged.Event.make({ organizationId: "org-1", fileName: "bolts.csv", rows: 1, columns: "{}", by: "ana" }),
 *     ImportConfirmed.Event.make({ change: 1, plan: "confirm-1", created: 0, updated: 0, already: 0, notImported: 1, by: "ana" })
 *   ], { commandId: "record-confirm" })
 *   yield* memory.control.drain
 * })
 * await Effect.runPromise(record.pipe(Effect.provide(catalog)))
 *
 * const kept = A.some(memory.control.failures, (cause) => {
 *   if (!Cause.isCause(cause)) return false
 *   const defect = Cause.findDefect(cause)
 *   return Result.isSuccess(defect) && defect.success === refusal
 * })
 * kept // => true
 * ```
 *
 * @category combinators
 */
export const storageInBackground = <A, R>(
  effect: Effect.Effect<A, StorageUnavailable, R>
): Effect.Effect<A, never, R> => Effect.catchTag(effect, "StorageUnavailable", (refused) => Effect.die(refused))
