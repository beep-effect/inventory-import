/**
 * What the catalog's model recorded of one import, read as a member through the app's own models (`Models`): the
 * events of its history, by tag, with who sent each and under which command id. The one thing not to break: it reads
 * as the member named, through the same session lookup the handlers' sends go through, never around it.
 *
 * @packageDocumentation
 */

import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as TestClock from "effect/testing/TestClock"

import * as Aggregate from "@alchemy.run/domain/Aggregate"

import type { OpenRouterShape } from "@beep/openrouter/OpenRouter"
import { OpenRouter } from "@beep/openrouter/OpenRouter"
import { ModelPolicy } from "@beep/openrouter/OpenRouterConfig"
import type { ModelUnavailable } from "@beep/openrouter/OpenRouterError"
import type { AnswerSchema, ModelAnswer, ModelPrompt } from "@beep/openrouter/OpenRouterModel"
import { ModelId } from "@beep/openrouter/OpenRouterModel"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import { ImportNotFound } from "@inventory/catalog-domain/Import/Import.rejection"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import * as ItemsTakenBack from "@inventory/catalog-domain/Import/events/ItemsTakenBack.event"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
import { Invariant } from "@inventory/kernel/Invariant"

import { Models } from "../../../src/server/Models.service.ts"

/**
 * One event of an import's history: its tag, who sent it (none for an event that names nobody), the agent that acted
 * for them (none for an event that names none), its command, and the items it says were removed and kept (none for an
 * event that counts none).
 */
export interface Recorded {
  readonly tag: string
  readonly by: O.Option<string>
  readonly agent: O.Option<string>
  readonly commandId: string
  readonly removed: O.Option<number>
  readonly kept: O.Option<number>
}

/** A recorded event's text field named `key`, when the event has one. */
const textField =
  (key: string) =>
  (event: unknown): O.Option<string> =>
    P.hasProperty(event, key) ? O.liftPredicate(event[key], P.isString) : O.none()

/** A recorded event's count named `key`, when the event has one. */
const countField =
  (key: string) =>
  (event: unknown): O.Option<number> =>
    P.hasProperty(event, key) ? O.liftPredicate(event[key], P.isNumber) : O.none()

/** The agent a recorded event names, when it names one. */
const agentOf = (event: unknown): O.Option<string> =>
  P.hasProperty(event, "agent") && O.isOption(event.agent)
    ? O.filter(event.agent, (agent: unknown): agent is string => P.isString(agent))
    : O.none()

/** The import's history in the catalog's model, oldest first, read as `memberId`. */
export const recorded = Effect.fn("test.recorded")(function* (input: {
  readonly importId: ImportId
  readonly memberId: string
}): Effect.fn.Return<ReadonlyArray<Recorded>, never, Models | Scope.Scope> {
  const models = yield* Models
  const member = yield* models.catalogMember
  const history = yield* member.ImportStatus.list(input.importId, {
    headers: R.singleton(actingAsHeader, input.memberId)
  }).pipe(Effect.orDie)
  return A.map(history.entries, ({ event, envelope }) => ({
    tag: event._tag,
    by: textField("by")(event),
    agent: agentOf(event),
    commandId: envelope.commandId,
    removed: countField("removed")(event),
    kept: countField("kept")(event)
  }))
}, Effect.scoped)

/** Where the import is in the catalog's model now, read as `memberId`: none for an import it never staged. */
export const statusOf = Effect.fn("test.statusOf")(function* (input: {
  readonly importId: ImportId
  readonly memberId: string
}): Effect.fn.Return<O.Option<ImportState.State>, never, Models | Scope.Scope> {
  const models = yield* Models
  const member = yield* models.catalogMember
  // An import the model never staged is answered `ImportNotFound`: none here.
  return yield* member.ImportStatus.get(input.importId, {
    headers: R.singleton(actingAsHeader, input.memberId),
    atLeast: []
  }).pipe(
    Effect.map(O.fromNullOr),
    Effect.catchIf(ImportNotFound.is, () => Effect.succeedNone),
    Effect.orDie
  )
}, Effect.scoped)

/** Wait for the model writer to finish before a test presses Reopen or Take back. */
export const itemsWritten = Effect.fn("test.itemsWritten")(function* (
  input: Parameters<typeof statusOf>[0]
): Effect.fn.Return<void, never, Models> {
  const complete = (state: O.Option<ImportState.State>): boolean =>
    O.exists(state, (held) => ImportState.isAnyOf(["Imported", "Open"])(held) && held.writtenAt === held.confirmedAt)
  const state = yield* Effect.andThen(TestClock.adjust("25 millis"), statusOf(input)).pipe(
    Effect.repeat({ until: complete, times: 2000 })
  )
  assertTrue(complete(state), "expected the model item writer to finish")
})

/** Wait until the row of the import's last press holds the counts of the last event `counts` picks. */
const countedAt = Effect.fnUntraced(function* (input: {
  readonly asked: Parameters<typeof statusOf>[0]
  readonly counts: (event: unknown) => boolean
}): Effect.fn.Return<void, never, Models | Scope.Scope> {
  const { asked, counts } = input
  const models = yield* Models
  const member = yield* models.catalogMember
  const headers = R.singleton(actingAsHeader, asked.memberId)
  const history = yield* member.ImportStatus.list(asked.importId, { headers }).pipe(Effect.orDie)
  const last = A.findLast(history.entries, ({ event }) => counts(event))
  const counted = yield* Effect.fromOption(last).pipe(Effect.orDie)
  const receipt = { stream: Aggregate.streamOf(Import.ref(asked.importId)), version: counted.envelope.seq }
  yield* member
    .ImportResultCounts({ importId: asked.importId }, { headers, atLeast: receipt })
    .pipe(Effect.orDie, Effect.asVoid)
})

/**
 * Wait until the import's items are written and the confirm's own row (`ImportBatches`) holds their counts, which is
 * when the import's view says what a take-back would do. `itemsWritten` alone reads only the import, and the row comes a
 * moment after it. The read waits on the place of the last `ItemsWritten` in the import's stream, so nothing is polled.
 */
export const resultWritten = Effect.fn("test.resultWritten")(function* (
  input: Parameters<typeof statusOf>[0]
): Effect.fn.Return<void, never, Models | Scope.Scope> {
  yield* itemsWritten(input)
  yield* countedAt({ asked: input, counts: ItemsWritten.Event.is })
}, Effect.scoped)

/**
 * Wait for the walk of the import's last take-back (`TakeBackItems`) to be recorded, and answer the import as the
 * model then holds it. A take-back from a reopened draft leaves it open. In that case, pass the change
 * the draft names so an older completed walk cannot satisfy the wait.
 *
 * It follows `ImportStatus` live and answers its first state with the walk recorded (`ItemsTakenBack`), so it waits
 * as long as the walk takes and no longer. The walk is one D1 write per item and runs on the real clock, so a count
 * of polls bounded it by the machine's speed: on a busy runner it gave up while the walk was still going and handed
 * the test the import mid-walk. A walk not recorded within a minute of real time is a broken walk, and dies saying so.
 */
export const itemsTakenBack = Effect.fn("test.itemsTakenBack")(function* (
  input: Parameters<typeof statusOf>[0] | (Parameters<typeof statusOf>[0] & { readonly reopenedAt: number })
): Effect.fn.Return<O.Option<ImportState.State>, never, Models | Scope.Scope> {
  const models = yield* Models
  const member = yield* models.catalogMember
  const walked = (state: ImportState.State | null): state is ImportState.State =>
    P.isNotNull(state) &&
    (P.hasProperty(input, "reopenedAt")
      ? ImportState.guards.Open(state) && state.tookBackAt === input.reopenedAt
      : ImportState.guards.TakenBack(state)) &&
    !ImportState.itemsBeingTakenBack(state)
  return yield* member.ImportStatus.watch(input.importId, {
    headers: R.singleton(actingAsHeader, input.memberId)
  }).pipe(
    Stream.map(({ state }) => state),
    Stream.filter(walked),
    Stream.runHead,
    Effect.orDie,
    Effect.timeoutOrElse({
      duration: "60 seconds",
      orElse: () =>
        Effect.die(Invariant.make({ message: "The model did not record the take-back's walk within 60 seconds" }))
    }),
    TestClock.withLive
  )
}, Effect.scoped)

/** Wait until the import's last take-back is walked and its own row (`ImportBatches`) holds what it removed and kept. */
export const takeBackCounted = Effect.fn("test.takeBackCounted")(function* (
  input: Parameters<typeof statusOf>[0]
): Effect.fn.Return<void, never, Models | Scope.Scope> {
  yield* itemsTakenBack(input)
  yield* countedAt({ asked: input, counts: ItemsTakenBack.Event.is })
}, Effect.scoped)

/**
 * Wait until the count an open Items page follows (`ItemsSettled`) says `imports` imports and take-backs have finished
 * with the organization's items, as `memberId` follows it live. It answers at that push, so what the test reads next
 * is what the page would read. The test clock moves on meanwhile, for the writer's own waits. A count that does not
 * come within a minute of real time dies saying so.
 */
export const itemsSettled = Effect.fn("test.itemsSettled")(function* (input: {
  readonly organizationId: string
  readonly memberId: string
  readonly imports: number
}): Effect.fn.Return<void, never, Models | Scope.Scope> {
  const models = yield* Models
  const member = yield* models.catalogMember
  const pushed = member.ItemsSettled.watch(input.organizationId, {
    headers: R.singleton(actingAsHeader, input.memberId)
  }).pipe(
    Stream.filter(({ state }) => P.isNotNull(state) && state.settled >= input.imports),
    Stream.runHead,
    Effect.orDie,
    Effect.timeoutOrElse({
      duration: "60 seconds",
      orElse: () => Effect.die(Invariant.make({ message: "The count of finished imports did not move in 60 seconds" }))
    }),
    TestClock.withLive
  )
  const seen = yield* Effect.raceFirst(
    pushed,
    TestClock.adjust("25 millis").pipe(Effect.andThen(Effect.yieldNow), Effect.forever)
  )
  yield* Effect.fromOption(seen).pipe(Effect.orDie)
}, Effect.scoped)

/**
 * A model that is on and whose every call dies with `defect`: a bug inside a handler, as the handler meets it. On, so
 * that a handler which asks a model only when one can be asked (the table assistant) reaches the call.
 */
export const dyingModel = (defect: unknown): Layer.Layer<OpenRouter> =>
  Layer.effect(
    OpenRouter,
    Effect.gen(function* () {
      const on = yield* OpenRouter
      const generateObject: OpenRouterShape["generateObject"] = dual(
        2,
        <Sc extends AnswerSchema>(
          _self: ModelPrompt,
          _schema: Sc
        ): Effect.Effect<ModelAnswer<Sc["Type"]>, ModelUnavailable> => Effect.die(defect)
      )
      const status: OpenRouterShape["status"] = on.status
      return OpenRouter.of({ status, generateObject })
    })
  ).pipe(
    Layer.provide(
      OpenRouterTest.scripted([{ text: "{}", modelId: O.none() }], {
        model: ModelId.make("test/model"),
        fallbackModels: [],
        policy: ModelPolicy.default
      }).layer
    )
  )
