/**
 * How long the page waits for one answer of its worker, and what ends the wait before.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as TestClock from "effect/testing/TestClock"

import { afterEach, vi } from "vitest"

import { Command } from "@inventory/catalog-local/Draft"

import type { Owner, Saved } from "../../../src/web/Offline/Owner.browser.ts"
import type { OfflineRefusal } from "../../../src/web/Offline/values/OfflineRefusal.value.ts"
import { openDevice } from "../support/device.ts"
import { settle, until } from "../support/root.ts"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

type Device = Effect.Success<ReturnType<typeof openDevice>>

/** Connects one tab to the worker of this browser with the page's own code, and closes it with the test. */
const connected = Effect.fnUntraced(function* (
  device: Device
): Effect.fn.Return<
  { readonly owner: Owner; readonly read: Effect.Effect<Saved, OfflineRefusal> },
  OfflineRefusal,
  Scope.Scope
> {
  const { connect, operation } = yield* Effect.promise(() => import("../../../src/web/Offline/Owner.browser.ts"))
  const { enrollment } = O.getOrThrow(device.row())
  const nothing = () => undefined
  const owner = yield* Effect.acquireRelease(
    connect({
      enrollment,
      feed: false,
      sharesAs: O.none(),
      access: nothing,
      sharing: nothing,
      changed: nothing,
      takeover: nothing,
      denied: nothing
    }),
    (open: Owner) => Effect.sync(open.close)
  )
  return { owner, read: owner.send(operation(Command.cases.Read.make({}))) }
})

// Breaks when the page waits a hundred seconds or less: a wide file is saved and no tab can ever open it.
it.effect(
  "takes an answer that comes after a hundred seconds",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal | Saved, Scope.Scope> {
    const device = yield* openDevice()
    const { read } = yield* connected(device)
    const answer = device.holdReply()
    const reading = yield* Effect.forkChild(read)
    yield* answer.reached
    yield* TestClock.adjust("100 seconds")
    yield* answer.release
    const saved = yield* Fiber.join(reading)
    expect(saved.draft).toEqual(MutableRef.get(device.draft))
  })
)

// Breaks when the wait has no end, when its end is called a change by another tab, or when the page asks once more.
it.effect(
  "says after three minutes that the device did not finish, and asks once",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal | Saved, Scope.Scope> {
    const device = yield* openDevice()
    const { read } = yield* connected(device)
    const answer = device.holdReply()
    const reading = yield* read.pipe(Effect.flip, Effect.forkChild)
    yield* answer.reached
    yield* TestClock.adjust("3 minutes")
    const refusal = yield* Fiber.join(reading)
    expect([refusal.reason, device.commands.length]).toEqual(["Unanswered", 1])
  })
)

// Breaks when a page that closed its connection meanwhile is told that the device was slow: it would let go of the
// file that its next connection is reading.
it.effect(
  "says nothing of the device once the connection was closed",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal | Saved, Scope.Scope> {
    const device = yield* openDevice()
    const { owner, read } = yield* connected(device)
    const answer = device.holdReply()
    const reading = yield* read.pipe(Effect.flip, Effect.forkChild)
    yield* answer.reached
    owner.close()
    yield* TestClock.adjust("3 minutes")
    const refusal = yield* Fiber.join(reading)
    expect(refusal.reason).toBe("Busy")
  })
)

// Breaks when a new worker is not heard during the wait. The clock stands still, so that nothing else can end it.
it.effect(
  "ends the wait at once when another worker takes over",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, OfflineRefusal | Saved, Scope.Scope> {
    const device = yield* openDevice()
    const first = yield* connected(device)
    const second = yield* connected(device)
    yield* until(() => device.workers.length === 2)
    const answer = device.holdReply()
    const reading = yield* second.read.pipe(Effect.flip, Effect.forkChild)
    yield* answer.reached
    first.owner.close()
    device.workers[1]?.announce()
    const refusal = yield* Fiber.join(reading)
    expect(refusal.reason).toBe("Busy")
    yield* settle
  })
)
