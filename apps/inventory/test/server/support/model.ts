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
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as TestClock from "effect/testing/TestClock"

import type { AnswerSchema, ModelAnswer, OpenRouterShape } from "@beep/openrouter/OpenRouter"
import { OpenRouter } from "@beep/openrouter/OpenRouter"
import type { ModelUnavailable } from "@beep/openrouter/OpenRouterError"
import type { ModelPrompt } from "@beep/openrouter/OpenRouterModel"
import { ModelId } from "@beep/openrouter/OpenRouterModel"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ImportNotFound } from "@inventory/catalog-domain/Import/Import.rejection"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"

import { Models } from "../../../src/server/Models.service.ts"

/** One event of an import's history: its tag, who sent it (none for an event that names nobody), and its command. */
export interface Recorded {
  readonly tag: string
  readonly by: O.Option<string>
  readonly commandId: string
}

/** The import's history in the catalog's model, oldest first, read as `memberId`. */
export const recorded = Effect.fn("test.recorded")(function* (input: {
  readonly importId: ImportId
  readonly memberId: string
}): Effect.fn.Return<ReadonlyArray<Recorded>, never, Models | Scope.Scope> {
  const models = yield* Models
  const member = yield* models.catalogMember
  const history = yield* member.ImportStatus.list(input.importId, {
    headers: { [actingAsHeader]: input.memberId }
  }).pipe(Effect.orDie)
  return A.map(history.entries, ({ event, envelope }) => ({
    tag: event._tag,
    by: P.hasProperty(event, "by") && P.isString(event.by) ? O.some(event.by) : O.none(),
    commandId: envelope.commandId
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
    headers: { [actingAsHeader]: input.memberId },
    atLeast: []
  }).pipe(
    Effect.map(O.fromNullOr),
    Effect.catchIf(S.is(ImportNotFound), () => Effect.succeedNone),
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

/**
 * Wait for the walk of the import's last take-back (`TakeBackItems`) to be recorded, and answer the import as the
 * model then holds it. It does not assert: a test that needs the walk asserts on what it reads after.
 */
export const itemsTakenBack = Effect.fn("test.itemsTakenBack")(function* (
  input: Parameters<typeof statusOf>[0]
): Effect.fn.Return<O.Option<ImportState.State>, never, Models> {
  const walked = (state: O.Option<ImportState.State>): boolean =>
    O.exists(state, (held) => ImportState.guards.TakenBack(held) && !ImportState.itemsBeingTakenBack(held))
  return yield* Effect.andThen(TestClock.adjust("25 millis"), statusOf(input)).pipe(
    Effect.repeat({ until: walked, times: 400 })
  )
})

/** A model whose every call dies with `defect`: a bug inside a handler, as the handler meets it. */
export const dyingModel = (defect: unknown): Layer.Layer<OpenRouter> =>
  Layer.effect(
    OpenRouter,
    Effect.gen(function* () {
      const off = yield* OpenRouter
      const generateObject: OpenRouterShape["generateObject"] = dual(
        2,
        <Sc extends AnswerSchema>(
          _self: ModelPrompt,
          _schema: Sc
        ): Effect.Effect<ModelAnswer<Sc["Type"]>, ModelUnavailable> => Effect.die(defect)
      )
      const status: OpenRouterShape["status"] = off.status
      return OpenRouter.of({ status, generateObject })
    })
  ).pipe(Layer.provide(OpenRouterTest.off("noKey", ModelId.make("test/model"))))
