/**
 * A failure inside a saga's step, where no person waits and whose block takes no failure (an Activity with no error
 * Schema fails with `never`): the step's plan rules it out, or the step is tried again, so it is a defect named at its
 * place with the kernel's `Invariant`, saying the step and the failure's tag, never `Effect.orDie`. The runtime does
 * with it what it did before it was named.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import { Invariant } from "@inventory/kernel/Invariant"

/**
 * Dies with `Invariant` on any tagged failure of the step: "`step`: `tag`, `why`".
 *
 * **Details**
 *
 * `items.send(command).pipe(stepDefect({ step: "CreateItems.sendRow", why: "refused for a planned row" }))`
 *
 * **Example** (Naming the saga step whose command id was reused)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 *
 * import * as InMemory from "@alchemy.run/domain/InMemory"
 *
 * import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
 * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
 * import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
 * import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
 * import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
 * import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
 * import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
 * import { draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
 * import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
 * import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
 * import * as ConfirmImport from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
 * import * as RecordSuggestion from "@inventory/catalog-domain/Import/commands/RecordSuggestion.command"
 * import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
 * import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
 * import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
 * import { suggestionPassTwins } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
 * import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
 * import { Invariant } from "@inventory/kernel/Invariant"
 * import { SessionLookup, noOperator } from "@inventory/kernel/SessionLookup"
 *
 * const memory = InMemory.make({ manual: true })
 * const sessions = Layer.succeed(SessionLookup, SessionLookup.of({
 *   verdictOf: Effect.fn("SessionLookup.verdictOf")(() =>
 *     Effect.die(Invariant.make({ message: "No session is needed for this projection" }))
 *   ),
 *   memberNow: Effect.fn("SessionLookup.memberNow")(() => Effect.succeedNone),
 *   operatorOf: noOperator
 * }))
 * const catalog = Catalog.layer(CatalogHandlers).pipe(
 *   Layer.provide(draftRowsMemory),
 *   Layer.provide(suggestionPassTwins),
 *   Layer.provide(importResultsMemory),
 *   Layer.provide(Layer.provideMerge(HeldItemsMemory, itemRowsMemory)),
 *   Layer.provide(sessions),
 *   Layer.provide(memory.layer),
 *   Layer.provideMerge(ConfirmPlanStoreMemory)
 * )
 * const organizationId = "org-1"
 * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
 * const confirmId = ConfirmId.make("10000000-0000-4000-8000-000000000020")
 * const actor = Actor.make({ organizationId, memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
 * const record = Effect.gen(function* () {
 *   const imports = yield* Import
 *   const plans = yield* ConfirmPlanStore
 *   const staged = ImportStaged.Event.make({ organizationId, fileName: "bolts.csv", rows: 0, columns: "{}", by: "ana" })
 *   yield* imports.import(Import.ref(importId), [staged], { commandId: "record-staging" })
 *   yield* plans.stage({
 *     organizationId,
 *     plan: StagedConfirmPlan.make({
 *       commandId: confirmId, seen: 0, planAt: 0, shown: "digest", digest: "digest", replacements: [],
 *       plan: ConfirmPlan.make({ draft: importId, rows: [] })
 *     })
 *   })
 *
 *   const suggestion = RecordSuggestion.Command.make({ importId })
 *   yield* imports.send(suggestion, { commandId: `items-written/${confirmId}` })
 *   const confirm = ConfirmImport.Command.make({
 *     importId, planId: confirmId, seen: 0, planAt: 0, shown: "digest", plan: "digest",
 *     created: 0, updated: 0, already: 0, notImported: 0
 *   })
 *   yield* imports.send(confirm, { commandId: confirmId })
 *   yield* memory.control.drain
 * })
 * await Effect.runPromise(record.pipe(Effect.provideService(CurrentActor, actor), Effect.provide(catalog)))
 *
 * const named = A.some(memory.control.deaths, ({ defect }) =>
 *   S.is(Invariant)(defect) && defect.message === "CreateItems.finished: CommandIdReused, the confirmed import refused being marked written"
 * )
 * named // => true
 * ```
 *
 * @category combinators
 */
export const stepDefect =
  ({ step, why }: { readonly step: string; readonly why: string }) =>
  <A, E extends { readonly _tag: string }, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, never, R> =>
    Effect.catch(effect, (failed) => Effect.die(Invariant.make({ message: `${step}: ${failed._tag}, ${why}` })))
