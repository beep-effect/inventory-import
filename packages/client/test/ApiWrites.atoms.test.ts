/**
 * A non-repeatable API write makes one attempt. A repeatable write resends the same input only after transient failure.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as TestClock from "effect/testing/TestClock"

import { makeApiAtoms } from "@inventory/client/Api"
import { Forbidden } from "@inventory/kernel/AccessError"

import { registryOnTestClock, settle } from "./TestWorld.fixture"

class WriteItem extends S.Opaque<WriteItem, { readonly brand: unique symbol }>()(
  S.Struct({ item: S.String }).annotate({ description: "The item sent to and returned by the retry fixture." })
) {}

interface WriteServerShape {
  readonly write: (input: WriteItem) => Effect.Effect<WriteItem, HttpApiError.InternalServerErrorProblem | Forbidden>
}

class WriteServer extends Context.Service<WriteServer, WriteServerShape>()(
  "@inventory/client/test/ApiWrites.atoms.test/WriteServer"
) {}

it.effect(
  "asks once, resends a transient write with the same input, and never resends a refusal",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
    const registry = yield* registryOnTestClock({ api: Layer.empty, initialValues: [], idleTTL: O.none() })
    const api = makeApiAtoms(WriteServer)
    const transient = HttpApiError.InternalServerErrorProblem.make({})
    const refusal = Forbidden.make({ reason: "Only editors can save.", required: "editor" })
    const input = WriteItem.make({ item: "Bolt" })
    const rejected = WriteItem.make({ item: "Washer" })
    const attempts: Array<WriteItem> = []
    const write: WriteServerShape["write"] = (input) =>
      Effect.suspend((): ReturnType<WriteServerShape["write"]> => {
        attempts.push(input)
        if (input === rejected) return Effect.fail(refusal)
        return attempts.length === 1 ? Effect.fail(transient) : Effect.succeed(input)
      })
    const services = Context.make(WriteServer, WriteServer.of({ write })).pipe(
      Context.add(AtomRegistry.AtomRegistry, registry)
    )
    const asking = yield* api
      .ask((client) => client.write(input))
      .pipe(Effect.provideContext(services), Effect.flip, Effect.forkChild)
    yield* TestClock.adjust("1 second")
    const ask = yield* Fiber.join(asking)
    expect(ask).toBe(transient)
    expect(attempts).toEqual([input])

    attempts.length = 0
    const sending = yield* api
      .send((client) => client.write(input))
      .pipe(Effect.provideContext(services), Effect.forkChild)
    yield* settle
    expect(attempts).toEqual([input])
    yield* TestClock.adjust("1 second")
    const answered = yield* Fiber.join(sending)
    expect(answered).toBe(input)
    expect(attempts).toHaveLength(2)
    expect(attempts[1]).toBe(input)

    attempts.length = 0
    const refused = yield* api
      .send((client) => client.write(rejected))
      .pipe(Effect.provideContext(services), Effect.flip, Effect.forkChild)
    yield* TestClock.adjust("1 second")
    const failed = yield* Fiber.join(refused)
    expect(failed).toBe(refusal)
    expect(attempts).toEqual([rejected])
  })
)

it.effect(
  "returns the original transient failure after two resends of the same input",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
    const registry = yield* registryOnTestClock({ api: Layer.empty, initialValues: [], idleTTL: O.none() })
    const api = makeApiAtoms(WriteServer)
    const transient = HttpApiError.InternalServerErrorProblem.make({})
    const input = WriteItem.make({ item: "Bolt" })
    const attempts: Array<WriteItem> = []
    const write: WriteServerShape["write"] = (input) =>
      Effect.suspend(() => {
        attempts.push(input)
        return Effect.fail(transient)
      })
    const services = Context.make(WriteServer, WriteServer.of({ write })).pipe(
      Context.add(AtomRegistry.AtomRegistry, registry)
    )
    const sending = yield* api
      .send((client) => client.write(input))
      .pipe(Effect.provideContext(services), Effect.flip, Effect.forkChild)
    yield* settle
    expect(attempts).toHaveLength(1)
    yield* TestClock.adjust("600 millis")
    expect(attempts).toHaveLength(2)
    yield* TestClock.adjust("5 seconds")
    expect(attempts).toHaveLength(3)
    A.forEach(attempts, (attempt) => expect(attempt).toBe(input))
    const failed = yield* Fiber.join(sending)
    expect(failed).toBe(transient)
  })
)
