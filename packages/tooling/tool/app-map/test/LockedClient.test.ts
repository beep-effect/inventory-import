/**
 * The guard knows which Playwright clients it locked, so the guarded fixture can refuse a worker whose runner hands
 * specs another copy of Playwright. The clients here are stand-ins: no browser starts and nothing is sent.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"

import { guardClient, isLockedClient } from "../src/GuardLock.task.ts"
import { Target } from "../src/Target.schema.ts"

// A Playwright client as the guard reads it: a connection with its hooks, and an instrumentation to listen on.
const standIn = () => {
  const connection = {
    _createRemoteObject: () => undefined,
    onmessage: () => undefined,
    // The connection's own objects, as Playwright's map hands them out: none yet.
    _objects: { values: (): ReadonlyArray<object> => [] }
  }
  return {
    _connection: connection,
    _instrumentation: { addListener: () => undefined, removeListener: () => undefined }
  }
}

const target = Target.make({
  id: "fixture",
  apiHost: "fixture.test",
  hosts: ["fixture.test"],
  denyPaths: [],
  graphqlPaths: [],
  rules: [],
  prefix: "Fixture1-",
  components: [],
  secrets: [],
  pace: { requestsPerMinute: 30, actionIntervalMs: 1000 },
  capture: { denyRoutes: [], denyDialogs: [], maskFields: [] },
  folders: { raw: "/unused", lock: "/unused/lock", records: "/unused/records.json", map: "/unused" }
})

it.effect(
  "names a client on a connection the guard locked, and no other copy of Playwright",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, string> {
    const locked = standIn()
    const other = standIn()
    expect(isLockedClient(locked)).toBe(false)
    yield* guardClient({ client: locked, target, onRefusal: () => undefined })
    // A second client on the locked connection, as one copy's browser types share it.
    const sibling = { _connection: locked._connection }
    expect([isLockedClient(locked), isLockedClient(sibling), isLockedClient(other), isLockedClient({})]).toEqual([
      true,
      true,
      false,
      false
    ])
  })
)
