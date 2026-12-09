/**
 * Checks that switching organization clears the previous member's answer and starts a fresh read.
 * Invalidating a key refreshes the reads registered under it.
 *
 * **Details**
 *
 * The server answers only when the test advances its clock.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as TestClock from "effect/testing/TestClock"

import { invalidate, makeApiAtoms } from "@inventory/client/Api.runtime"
import { provideMember } from "@inventory/client/Member.runtime"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { DisplayName } from "@inventory/kernel/Text"

import { answersAfter, registryOnTestClock, settle } from "./TestWorld.fixture"
import { assertedValue } from "./support"

interface RowServerShape {
  /** The rows, as the server answers them. */
  readonly rows: Effect.Effect<string>
}
class RowServer extends Context.Service<RowServer, RowServerShape>()(
  "@inventory/client/test/Member.atoms.test/RowServer"
) {}

/** The server's moment passes on the test's clock, then what its answer woke runs. */
const answered = Effect.andThen(TestClock.adjust("1 millis"), settle)

const memberOf = (organization: string) =>
  O.some(
    Member.make({
      id: MemberId.make("mem_dana"),
      name: DisplayName.make("Dana Whitfield"),
      role: "admin",
      organizationId: OrganizationId.make(organization),
      organizationName: DisplayName.make(organization)
    })
  )

const world = Effect.gen(function* () {
  const signedIn = Atom.make(memberOf("org_prairie"))
  let reads = 0
  const layer = Layer.sync(RowServer, () => {
    // Answers after a moment of the test's clock, as a server does, so what the screen shows meanwhile can be seen.
    const rows: RowServerShape["rows"] = answersAfter("1 millis")(
      Effect.sync(() => {
        reads++
        return `rows of read ${reads}`
      })
    )
    return RowServer.of({ rows })
  })
  const api = makeApiAtoms(RowServer)
  const rows = api.query((server) => server.rows, { keep: "Unwatched", reactivityKeys: O.some(["rows"]) })
  const registry = yield* registryOnTestClock({
    api: layer,
    initialValues: [provideMember(signedIn)],
    idleTTL: O.none()
  })
  registry.mount(rows)
  const seen = () => registry.get(rows).pipe(AsyncResult.value, assertedValue)
  return { registry, signedIn, rows, seen, reads: () => reads }
})

describe("reads per member", () => {
  it.effect(
    "starts from nothing for another organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
      yield* answered
      expect(t.seen()).toBe("rows of read 1")
      t.registry.set(t.signedIn, memberOf("org_northline"))
      // Not the previous organization's rows, waiting: nothing until the new answer.
      const switching = t.registry.get(t.rows)
      switching.pipe(AsyncResult.value, assertNone)
      yield* answered
      expect(t.seen()).toBe("rows of read 2")
    })
  )

  it.effect(
    "asks again when a key it shows is said to have changed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
      yield* answered
      invalidate(["unrelated"])
      yield* answered
      expect(t.reads()).toBe(1)
      invalidate(["rows"])
      yield* answered
      expect(t.seen()).toBe("rows of read 2")
    })
  )
})
