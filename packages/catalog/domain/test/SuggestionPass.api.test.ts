/**
 * A press of Suggest fixes through `CatalogMemberApi`, on the memory host: the press is recorded, `SuggestOnAsk` starts
 * one `SuggestionPass`, the pass takes one call, asks the model once, stores what passes the guard and records its
 * end on the import, as the member who pressed. A second press while the pass runs is refused and takes no call; the
 * same press sent again under its commandId, during the pass or after it ended, is answered from its first receipt and
 * starts nothing; a day that is used up or a model that fails is answered by the rules; a pass whose steps are stopped
 * and run again takes its calls, the one that suggests and the one that scores, under the same keys and stores the same
 * suggestions. The model and the allowance are the test's own Layers of `Suggester`, `SuggesterStatus` and
 * `CallAllowance`, so each call is counted and the model answers when the test lets it.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import { flow } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import * as Domain from "@alchemy.run/domain"
import type { ModelHost } from "@alchemy.run/domain/Platform"

import type { AiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { aiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { SuggestionAnswer, SuggestionFallback } from "@inventory/catalog-contract/Import/values/SuggestionAnswer.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { Actor } from "@inventory/catalog-domain/Actor/Actor.context"
import { CallAllowance } from "@inventory/catalog-domain/Answer/CallAllowance.external"
import type { ModelAnswered } from "@inventory/catalog-domain/Answer/ModelAnswer.rules"
import { AllowanceAnswer } from "@inventory/catalog-domain/Answer/values/AllowanceAnswer.value"
import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { DraftRowsMemory, DraftStoreMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import { ImportNoticesOff } from "@inventory/catalog-domain/Import/TeamChannel.memory"
import { SuggestionsStillRunning } from "@inventory/catalog-domain/Import/commands/RecordSuggestion.command"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { Decider } from "@inventory/catalog-domain/Suggestion/Decider.external"
import { DeciderStatus } from "@inventory/catalog-domain/Suggestion/DeciderStatus.external"
import { Suggester } from "@inventory/catalog-domain/Suggestion/Suggester.external"
import { SuggesterStatus } from "@inventory/catalog-domain/Suggestion/SuggesterStatus.external"
import { DeciderOff, SuggestionStoreOnDrafts } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import type { SuggestionStoreShape } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import { PassOutcome, PassOutcomeText } from "@inventory/catalog-domain/Suggestion/values/PassOutcome.value"
import type { StoreSuggestions } from "@inventory/catalog-domain/Suggestion/values/StoreSuggestions.value"
import { SuggestAnswer } from "@inventory/catalog-domain/Suggestion/values/SuggestAnswer.value"
import { Invariant } from "@inventory/kernel/Invariant"
import { StorageUnavailable, storageInBackground } from "@inventory/kernel/Storage"

import { ImportEvent } from "../src/Import/events/ImportEvent.union.ts"
import { columnsByHeading } from "./columnTexts.ts"
import { memoryOnTestClock } from "./memory.ts"
import { EveryoneStillIn, sessionAs } from "./session.ts"

const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c70")
const ana: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "ana",
  name: "Ana",
  role: "editor",
  agent: O.none()
})

// The file the column texts are written for: A "Name", B "Cost", C "SKU", D "Unit", E "Tags", and five headings no
// field reads. No column is matched for Category, so the pass has a question whatever its rows hold.
const table = StagedTable.make({
  fileName: "items.csv",
  kind: "Csv",
  sheet: O.none(),
  headerRowNumber: 1,
  columns: A.map(
    ["Name", "Cost", "SKU", "Unit", "Tags", "Bin", "Shelf", "Remark", "Supplier ref", "Notes"],
    (label, index) => StagedColumn.make({ index, letter: String.fromCharCode(65 + index), label })
  ),
  rows: A.map(
    [
      ["Hex bolt M8", "0.42", "HBM-0008", "pcs", "steel"],
      ["Washer M8", "1.05", "WSH-0002", "pcs", ""],
      ["Nut M8", "0.10", "NUT-0008", "pcs", ""]
    ],
    (line, index) => ({
      rowNumber: index + 2,
      cells: A.map(line, (text) => StagedCell.make({ text, shown: O.none() }))
    })
  ),
  notes: []
})

const model = AnsweredBy.cases.Model.make({ provider: "OpenRouter", model: "test/model", fallback: false })
/** The model's answer in these tests: nothing it would suggest, so what a pass made does not rest on the guard. */
const nothingSuggested: ModelAnswered<SuggestAnswer> = {
  value: SuggestAnswer.make({ names: [], categories: [], columns: [] }),
  answeredBy: model
}

/** The model's answer with one suggestion the guard passes: a field with no column, and a heading no field reads. */
const oneColumn: ModelAnswered<SuggestAnswer> = {
  value: SuggestAnswer.make({ names: [], categories: [], columns: [{ field: "description", heading: "Remark" }] }),
  answeredBy: model
}

/** A scorer that can be asked and finds every fix it is asked about likely. */
const deciderOn: typeof DeciderOff = Layer.merge(
  Decider.toLayer(Effect.succeed({ score: () => Effect.succeed({ probability: 0.9 }) })),
  DeciderStatus.toLayer(Effect.succeed({ status: () => Effect.succeed({ availability: "On" as const }) }))
)

/** Stops the step that runs it, the first time only, as a worker stopped in the middle of a step does. */
const stopsOnce: Effect.Effect<Effect.Effect<void>> = Effect.map(Ref.make(false), (stopped) =>
  stopped.pipe(
    Ref.getAndSet(true),
    Effect.flatMap((before) => (before ? Effect.void : Effect.interrupt))
  )
)

type Member = Context.Service.Shape<typeof CatalogMemberApi.Client>
type Take = Parameters<Context.Service.Shape<typeof CallAllowance>["take"]>[0]

/** What a test reads of the pass's calls, and the gate the model waits at. */
interface Hosted {
  readonly member: Member
  /** Every take of a call, in order, as the pass asked for it. */
  readonly takes: Ref.Ref<ReadonlyArray<Take>>
  /** How many times the model was asked. */
  readonly asks: Ref.Ref<number>
  /** Completed when the model is first asked. */
  readonly reached: Deferred.Deferred<void>
  /** The model answers once this is completed. */
  readonly gate: Deferred.Deferred<void>
  /** How many suggestions are stored for the import. */
  readonly stored: Effect.Effect<number>
}

/**
 * The model on a memory host with the file held for the import, staged by Ana, and a client of the member Api as her.
 * The allowance answers `allowance` to every take and the model answers `answer` once the gate is opened. `store` stands
 * over the suggestion store, for a test that watches or stops its writes. `scoring` turns the scorer on and runs after
 * each of its takes, for a test that stops the step that took it.
 */
const hosted = Effect.fnUntraced(function* (input: {
  readonly allowance: AllowanceAnswer
  readonly intercept?: (host: ModelHost) => ModelHost
  readonly store?: (base: SuggestionStoreShape) => SuggestionStoreShape
  readonly scoring?: Effect.Effect<void>
  readonly answer: Effect.Effect<ModelAnswered<SuggestAnswer>, AiUnavailable>
}): Effect.fn.Return<Hosted, never, Scope.Scope> {
  const takes = yield* Ref.make<ReadonlyArray<Take>>([])
  const asks = yield* Ref.make(0)
  const reached = yield* Deferred.make<void>()
  const gate = yield* Deferred.make<void>()
  const drafts = yield* Layer.build(DraftStoreMemory.pipe(Layer.provideMerge(DraftRowsMemory.layer)))
  const rows = Context.get(drafts, DraftRowsMemory).ref
  yield* Ref.update(rows, (state) =>
    Struct.assign(state, {
      compared: HashMap.set(state.compared, importId, { table, storedItems: [], createdIds: [], suggestions: [] })
    })
  )
  const status = SuggesterStatus.toLayer(
    Effect.succeed({ status: () => Effect.succeed({ availability: "On" as const }) })
  )
  const suggester = Suggester.toLayer(
    Effect.succeed({
      suggest: () =>
        Ref.update(asks, Num.increment).pipe(
          Effect.andThen(Deferred.succeed(reached, undefined)),
          Effect.andThen(Deferred.await(gate)),
          Effect.andThen(input.answer)
        )
    })
  )
  const scoring = O.match(O.fromUndefinedOr(input.scoring), {
    onNone: () => ({ decider: DeciderOff, afterTake: Effect.void }),
    onSome: (afterTake) => ({ decider: deciderOn, afterTake })
  })
  const allowance = CallAllowance.toLayer(
    Effect.succeed({
      take: (take: Take) =>
        Ref.update(takes, A.append(take)).pipe(
          Effect.andThen(take.purpose === "Score" ? scoring.afterTake : Effect.void),
          Effect.as(input.allowance)
        )
    })
  )
  const memory = yield* memoryOnTestClock
  const handlers = Catalog.layer(CatalogHandlers)
  const platform = O.match(O.fromUndefinedOr(input.intercept), {
    onNone: () => handlers,
    onSome: (intercept) =>
      handlers.pipe(
        Layer.updateService(Domain.Platform, (base) =>
          Domain.Platform.of({ ...base, model: flow(base.model, Effect.map(intercept)) })
        )
      )
  })
  const watched = O.match(O.fromUndefinedOr(input.store), {
    onNone: () => platform,
    onSome: (over) => platform.pipe(Layer.updateService(SuggestionStore, (base) => SuggestionStore.of(over(base))))
  })
  const built = yield* Layer.build(
    watched.pipe(
      Layer.provide(memory.layer),
      Layer.provide(Layer.mergeAll(suggester, status, allowance, scoring.decider, ImportNoticesOff)),
      Layer.provide(SuggestionStoreOnDrafts),
      Layer.provide(EveryoneStillIn),
      Layer.provide(Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)),
      Layer.provide(Layer.provideMerge(HeldItemsMemory, itemRowsMemory)),
      Layer.provide(Layer.succeedContext(drafts))
    )
  )
  const over = Layer.merge(sessionAs(ana), Layer.succeedContext(built))
  const member = yield* Layer.build(CatalogMemberApi.layerClientInProcess.pipe(Layer.provide(over)))
  const server = yield* Layer.build(CatalogServerApi.layerClientInProcess.pipe(Layer.provide(over)))
  const asServer = Context.get(server, CatalogServerApi.Client)
  yield* asServer.BeginUpload({ uploadId: importId, rows: 3, pieces: 1 }).pipe(Effect.orDie)
  yield* asServer
    .StageImport({ importId, fileName: "items.csv", rows: 3, columns: columnsByHeading }, { consistency: "strong" })
    .pipe(Effect.orDie)
  const stored = Ref.get(rows).pipe(
    Effect.flatMap((state) => Effect.fromOption(state.compared.pipe(HashMap.get(importId)))),
    Effect.map((held) => held.suggestions.length),
    Effect.orDie
  )
  return { member: Context.get(member, CatalogMemberApi.Client), takes, asks, reached, gate, stored }
})

/** The import's status once `asked` passes were asked for and none runs: the pass a press started has ended. */
const endedAfter = Effect.fnUntraced(function* (input: {
  readonly member: Member
  readonly asked: number
}): Effect.fn.Return<ImportState.Open> {
  const state = yield* input.member.ImportStatus.watch(importId).pipe(
    Stream.map(({ state }) => state),
    Stream.filter(
      (state): state is ImportState.Open =>
        P.isNotNull(state) &&
        ImportState.Open.is(state) &&
        state.suggestions === input.asked &&
        !ImportState.suggesting(state)
    ),
    Stream.runHead,
    Effect.orDie,
    Effect.timeoutOrElse({
      duration: "60 seconds",
      orElse: () => Effect.die(Invariant.make({ message: "The suggestion pass did not end within 60 seconds" }))
    }),
    TestClock.withLive,
    Effect.scoped
  )
  return yield* Effect.fromOption(state).pipe(
    Effect.mapError(() => Invariant.make({ message: "The import's status ended before the pass did" })),
    Effect.orDie
  )
})

/** What the last pass did, as the import keeps it. */
const lastPass = (state: ImportState.Open): Effect.Effect<PassOutcome> =>
  Effect.fromOption(PassOutcomeText.decodeOption(state.lastPass)).pipe(
    Effect.mapError(() => Invariant.make({ message: "The import keeps no outcome of its last pass" })),
    Effect.orDie
  )

/** The press of Suggest fixes, as Ana's screen sends it. */
const press = (member: Member): Effect.Effect<void> =>
  member.RecordSuggestion({ importId }).pipe(Effect.asVoid, Effect.orDie)

const taken = AllowanceAnswer.cases.Taken.make({})

describe("a press of Suggest fixes, through CatalogMemberApi", () => {
  it.effect(
    "retries a lost admission for the final command without repeating the suggestion pass",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const lost = yield* Deferred.make<void>()
      const attempts = yield* Ref.make<ReadonlyArray<string>>([])
      const intercept = (base: ModelHost): ModelHost => ({
        ...base,
        aggregate: (definition, kit) =>
          base.aggregate(definition, kit).pipe(
            Effect.map((store) => ({
              ...store,
              send: (id, command, meta) => {
                const send = store.send(id, command, meta)
                if (!Str.startsWith(meta.commandId, "suggestion-pass-ended/")) return send
                return Ref.getAndUpdate(attempts, A.append(meta.commandId)).pipe(
                  Effect.flatMap((before) =>
                    A.isReadonlyArrayEmpty(before)
                      ? Deferred.succeed(lost, undefined).pipe(
                          Effect.andThen(Effect.fail(StorageUnavailable.make({ during: "Write" }))),
                          storageInBackground
                        )
                      : send
                  )
                )
              }
            }))
          )
      })
      const host = yield* hosted({ allowance: taken, answer: Effect.succeed(nothingSuggested), intercept })
      yield* press(host.member)
      yield* Deferred.succeed(host.gate, undefined)
      yield* Deferred.await(lost)
      yield* TestClock.adjust("2 seconds")
      const state = yield* endedAfter({ member: host.member, asked: 1 })
      const outcome = yield* lastPass(state)
      expect(PassOutcome.guards.Done(outcome)).toBe(true)
      const ids = yield* Ref.get(attempts)
      expect(ids).toHaveLength(2)
      expect(ids[1]).toBe(ids[0])
      const asks = yield* Ref.get(host.asks)
      expect(asks).toBe(1)
    }, Effect.scoped)
  )

  it.effect(
    "starts one pass, which takes one call as the member who pressed, asks the model once and ends on the import",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const host = yield* hosted({ allowance: taken, answer: Effect.succeed(nothingSuggested) })
      yield* press(host.member)
      yield* Deferred.succeed(host.gate, undefined)
      const state = yield* endedAfter({ member: host.member, asked: 1 })
      const outcome = yield* lastPass(state)
      const takes = yield* Ref.get(host.takes)
      const asks = yield* Ref.get(host.asks)
      // One call, for the member who pressed with the role they had, under the pass's own key.
      expect(
        A.map(takes, (take) => [
          take.organizationId,
          take.memberId,
          take.role,
          take.purpose,
          Str.startsWith(`suggest/${importId}:`)(take.key)
        ])
      ).toEqual([["org_prairie", "ana", "editor", "Suggest", true]])
      expect(asks).toBe(1)
      // What the pass says it made is what is stored, and the model is named as who answered.
      expect(PassOutcome.guards.Done(outcome)).toBe(true)
      expect(PassOutcome.guards.Done(outcome) ? [outcome.made, outcome.answeredBy] : []).toEqual([
        yield* host.stored,
        SuggestionAnswer.cases.Model.make(model)
      ])
      // The end is recorded as the member who pressed, once.
      const recorded = yield* host.member.ImportStatus.list(importId, { after: 0 }).pipe(Effect.orDie)
      const ends = A.filter(
        A.map(recorded.entries, ({ event }) => event),
        ImportEvent.guards.SuggestionPassEnded
      )
      expect(A.map(ends, (event) => [event.pass, event.by])).toEqual([[1, "ana"]])
    }, Effect.scoped)
  )

  it.effect(
    "with its work and its write each run twice, takes one call by its key and stores one set of suggestions",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const stopAsked = yield* stopsOnce
      const stopStored = yield* stopsOnce
      const writes = yield* Ref.make<ReadonlyArray<StoreSuggestions>>([])
      const host = yield* hosted({
        allowance: taken,
        // The work stops after its call is taken, before what it worked out is recorded.
        answer: Effect.andThen(stopAsked, Effect.succeed(oneColumn)),
        // The write stops after it landed, before the step is recorded.
        store: (base) => ({
          ...base,
          store: (write) =>
            Ref.update(writes, A.append(write)).pipe(Effect.andThen(base.store(write)), Effect.tap(stopStored))
        })
      })
      yield* press(host.member)
      yield* Deferred.succeed(host.gate, undefined)
      // Each stopped step is run again after a short wait on the test's clock.
      yield* TestClock.adjust("100 millis").pipe(
        Effect.andThen(Effect.yieldNow),
        Effect.andThen(Ref.get(writes)),
        Effect.repeat({ until: (sent) => sent.length === 2, times: 2000 })
      )
      const state = yield* endedAfter({ member: host.member, asked: 1 })
      const outcome = yield* lastPass(state)
      // The work ran twice and took its call twice under one key, which the allowance counts once.
      const takes = yield* Ref.get(host.takes)
      const keys = A.map(takes, (take) => take.key)
      expect([keys.length, A.dedupe(keys).length, yield* Ref.get(host.asks)]).toEqual([2, 1, 2])
      // The write ran twice with the same suggestions and the same audit line, under the same ids.
      const written = yield* Ref.get(writes)
      const first = yield* A.head(written).pipe(Effect.fromOption, Effect.orDie)
      expect(written).toEqual([first, first])
      // The second run says what the first one stored: one suggestion.
      const stored = yield* host.stored
      expect([PassOutcome.guards.Done(outcome) ? outcome.made : "not done", stored]).toEqual([1, 1])
      const recorded = yield* host.member.ImportStatus.list(importId, { after: 0 }).pipe(Effect.orDie)
      const events = A.map(recorded.entries, ({ event }) => event)
      expect(A.countBy(events, ImportEvent.guards.SuggestionPassEnded)).toBe(1)
    }, Effect.scoped)
  )

  it.effect(
    "with the step that takes a scoring call run twice, takes that call under one key and stores one scored suggestion",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const writes = yield* Ref.make<ReadonlyArray<StoreSuggestions>>([])
      const host = yield* hosted({
        allowance: taken,
        answer: Effect.succeed(oneColumn),
        // The step stops after the allowance took the call, before its answer is recorded.
        scoring: yield* stopsOnce,
        store: (base) => ({
          ...base,
          store: (write) => Ref.update(writes, A.append(write)).pipe(Effect.andThen(base.store(write)))
        })
      })
      yield* press(host.member)
      yield* Deferred.succeed(host.gate, undefined)
      yield* TestClock.adjust("100 millis").pipe(
        Effect.andThen(Effect.yieldNow),
        Effect.andThen(Ref.get(writes)),
        Effect.repeat({ until: A.isReadonlyArrayNonEmpty, times: 2000 })
      )
      const state = yield* endedAfter({ member: host.member, asked: 1 })
      const outcome = yield* lastPass(state)
      const written = yield* Ref.get(writes)
      const suggestions = A.flatMap(written, (write) => write.suggestions)
      // The scoring call was asked for twice, for the one suggestion and under one key, which the allowance counts once.
      // The suggesting call before it was not asked for again, and neither was the model.
      const takes = yield* Ref.get(host.takes)
      const scored = A.filter(takes, (take) => take.purpose === "Score")
      const keys = A.dedupe(A.map(scored, (take) => take.key))
      expect([takes.length, scored.length, keys.length, yield* Ref.get(host.asks)]).toEqual([3, 2, 1, 1])
      expect(A.map(suggestions, (one) => Str.endsWith(`/${one.id}`)(A.join(keys, "")))).toEqual([true])
      // One set of suggestions was written, with its score, and the pass ended once.
      expect(A.map(suggestions, (one) => one.score)).toEqual([O.some(0.9)])
      expect([written.length, yield* host.stored]).toEqual([1, 1])
      expect(PassOutcome.guards.Done(outcome) ? outcome.made : "not done").toBe(1)
      const recorded = yield* host.member.ImportStatus.list(importId, { after: 0 }).pipe(Effect.orDie)
      const events = A.map(recorded.entries, ({ event }) => event)
      expect(A.countBy(events, ImportEvent.guards.SuggestionPassEnded)).toBe(1)
    }, Effect.scoped)
  )

  it.effect.each([
    { step: "work", what: "what the pass reads and asks" },
    { step: "keep", what: "the write of its suggestions" }
  ] as const)(
    "ends as failed, and can be pressed again, when $what dies with a bare error for longer than it is tried",
    Effect.fnUntraced(function* ({ step }): Effect.fn.Return<void, never, Scope.Scope> {
      const tries = yield* Ref.make(0)
      const lost = Effect.andThen(Ref.update(tries, Num.increment), Effect.die(new Error("Network connection lost.")))
      const host = yield* hosted({
        allowance: taken,
        answer: step === "work" ? lost : Effect.succeed(oneColumn),
        store: (base) => (step === "keep" ? { ...base, store: () => lost } : base)
      })
      yield* press(host.member)
      yield* Deferred.succeed(host.gate, undefined)
      // The first try and the three after it, 2, 4 and 8 seconds apart on the test's clock.
      yield* TestClock.adjust("100 millis").pipe(
        Effect.andThen(Effect.yieldNow),
        Effect.andThen(Ref.get(tries)),
        Effect.repeat({ until: (made) => made === 4, times: 2000 })
      )
      const state = yield* endedAfter({ member: host.member, asked: 1 })
      const outcome = yield* lastPass(state)
      expect(outcome).toEqual(PassOutcome.cases.Failed.make({}))
      expect([yield* Ref.get(tries), yield* host.stored]).toEqual([4, 0])
      // Nothing is left running: the next press is taken.
      yield* press(host.member)
    }, Effect.scoped)
  )

  it.effect(
    "stores its suggestions with no score when the scorer dies with a bare error",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const host = yield* hosted({
        allowance: taken,
        answer: Effect.succeed(oneColumn),
        scoring: Effect.die(new Error("Network connection lost."))
      })
      yield* press(host.member)
      yield* Deferred.succeed(host.gate, undefined)
      const state = yield* endedAfter({ member: host.member, asked: 1 })
      const outcome = yield* lastPass(state)
      expect([PassOutcome.guards.Done(outcome) ? outcome.made : "not done", yield* host.stored]).toEqual([1, 1])
    }, Effect.scoped)
  )

  it.effect(
    "is refused while the pass runs, with no call taken, and is taken again once the pass has ended",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const host = yield* hosted({ allowance: taken, answer: Effect.succeed(nothingSuggested) })
      yield* press(host.member)
      // The model has been asked and has not answered: the pass runs.
      yield* Deferred.await(host.reached)
      const refused = yield* host.member.RecordSuggestion({ importId }).pipe(Effect.flip, Effect.orDie)
      expect(refused).toEqual(SuggestionsStillRunning.make({}))
      expect([(yield* Ref.get(host.takes)).length, yield* Ref.get(host.asks)]).toEqual([1, 1])
      yield* Deferred.succeed(host.gate, undefined)
      yield* endedAfter({ member: host.member, asked: 1 })
      // The pass has ended: the next press is a pass of its own, with its own call.
      yield* press(host.member)
      yield* endedAfter({ member: host.member, asked: 2 })
      expect([(yield* Ref.get(host.takes)).length, yield* Ref.get(host.asks)]).toEqual([2, 2])
      const allTakes = yield* Ref.get(host.takes)
      const keys = A.map(allTakes, (take) => take.key)
      expect(A.dedupe(keys).length).toBe(2)
    }, Effect.scoped)
  )

  it.effect(
    "sent twice under one commandId, is answered from its first receipt and starts no second pass",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const host = yield* hosted({ allowance: taken, answer: Effect.succeed(nothingSuggested) })
      const once = { commandId: "suggest-press-1" }
      const first = yield* host.member.RecordSuggestion({ importId }, once).pipe(Effect.orDie)
      const receiptOf = (receipt: typeof first) => [receipt.stream, receipt.version, receipt.commits]
      // Read after the press's own receipt, the import shows a pass running.
      const read = yield* host.member.ImportStatus.get(importId, { atLeast: [first] }).pipe(Effect.orDie)
      expect(P.isNotNull(read) && ImportState.Open.is(read) && ImportState.suggesting(read)).toBe(true)
      yield* Deferred.await(host.reached)
      // The same press again while the pass runs: the first receipt, not a refusal.
      const during = yield* host.member.RecordSuggestion({ importId }, once).pipe(Effect.orDie)
      expect(receiptOf(during)).toEqual(receiptOf(first))
      yield* Deferred.succeed(host.gate, undefined)
      yield* endedAfter({ member: host.member, asked: 1 })
      // The same press again once the pass has ended, when a new press would be taken: still the first receipt, so no
      // second pass is recorded and no second call is taken.
      const resent = yield* host.member.RecordSuggestion({ importId }, once).pipe(Effect.orDie)
      expect(receiptOf(resent)).toEqual(receiptOf(first))
      expect([(yield* Ref.get(host.takes)).length, yield* Ref.get(host.asks)]).toEqual([1, 1])
      // Read after that receipt, the import shows the one pass over, and who answered it.
      const after = yield* host.member.ImportStatus.get(importId, { atLeast: [resent] }).pipe(Effect.orDie)
      const open = yield* O.fromNullishOr(after).pipe(
        O.filter(ImportState.Open.is),
        Effect.fromOption,
        Effect.mapError(() => Invariant.make({ message: "The import is not open after its pass" })),
        Effect.orDie
      )
      expect([open.suggestions, ImportState.suggesting(open)]).toEqual([1, false])
      const outcome = yield* lastPass(open)
      expect(PassOutcome.guards.Done(outcome) ? outcome.answeredBy : "not done").toEqual(
        SuggestionAnswer.cases.Model.make(model)
      )
      // One press recorded and one pass ended.
      const recorded = yield* host.member.ImportStatus.list(importId, { after: 0 }).pipe(Effect.orDie)
      const events = A.map(recorded.entries, ({ event }) => event)
      expect([
        A.countBy(events, ImportEvent.guards.SuggestionRecorded),
        A.countBy(events, ImportEvent.guards.SuggestionPassEnded)
      ]).toEqual([1, 1])
    }, Effect.scoped)
  )

  it.effect(
    "with the day's calls used up, the rules answer and the model is not asked",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const host = yield* hosted({
        allowance: AllowanceAnswer.cases.UsedUp.make({ dailyCalls: O.none(), reason: "The day's calls are used." }),
        answer: Effect.succeed(nothingSuggested)
      })
      yield* press(host.member)
      const state = yield* endedAfter({ member: host.member, asked: 1 })
      const outcome = yield* lastPass(state)
      expect([(yield* Ref.get(host.takes)).length, yield* Ref.get(host.asks)]).toEqual([1, 0])
      expect(PassOutcome.guards.Done(outcome) ? [outcome.made, outcome.answeredBy] : []).toEqual([
        yield* host.stored,
        SuggestionAnswer.cases.Rules.make({ cause: SuggestionFallback.cases.AllowanceUsed.make({}) })
      ])
    }, Effect.scoped)
  )

  it.effect(
    "with a model that fails, the rules answer and say what the trouble was",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const host = yield* hosted({
        allowance: taken,
        answer: Effect.fail(aiUnavailable({ kind: "Down", retryable: true }))
      })
      yield* press(host.member)
      yield* Deferred.succeed(host.gate, undefined)
      const state = yield* endedAfter({ member: host.member, asked: 1 })
      const outcome = yield* lastPass(state)
      expect([(yield* Ref.get(host.takes)).length, yield* Ref.get(host.asks)]).toEqual([1, 1])
      expect(PassOutcome.guards.Done(outcome) ? [outcome.made, outcome.answeredBy] : []).toEqual([
        yield* host.stored,
        SuggestionAnswer.cases.Rules.make({ cause: SuggestionFallback.cases.ModelFailed.make({ kind: "Down" }) })
      ])
    }, Effect.scoped)
  )
})
