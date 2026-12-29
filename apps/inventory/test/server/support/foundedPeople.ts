/**
 * The app with its two test organizations set up by an operator, over HTTP and on the fixture's D1. A person is added,
 * changed or removed through the access model as on a deployed site, and the model's rows land in the tables the site
 * reads.
 *
 * @packageDocumentation
 */

import { expect } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as SecureRandom from "effect/crypto/SecureRandom"

import * as InMemoryPlatform from "@alchemy.run/domain/InMemory"

import { $I } from "../../../src/internal/identity.ts"
import type { TestFetch } from "./app.ts"
import { browser, signInApp, signInStart } from "./app.ts"

/**
 * The operator who sets the test organizations up: a seeded account, named in the app's settings.
 *
 * @category constants
 */
export const testOperator = "priya@example-works.test"

/**
 * Every delivery queued on an in-memory platform has run: the rows of each command before it are written.
 *
 * @category programs
 */
export const deliveredOn = (platform: Pick<InMemoryPlatform.Control, "idle">): Effect.Effect<void> =>
  Effect.yieldNow.pipe(Effect.andThen(platform.idle), Effect.repeat({ until: (done) => done }), Effect.asVoid)

/** What a test asks of the platform its models run on. */
export interface DeliveriesShape {
  /** Waits until every queued delivery has run. */
  readonly settled: Effect.Effect<void>
}

/** The queued deliveries of the founded app's models. */
export class Deliveries extends Context.Service<Deliveries, DeliveriesShape>()($I.id("Deliveries")) {}

/**
 * The body that asks for a stored organization's founding, with a key of its own.
 *
 * @category constructors
 */
export const foundingOf = (organizationId: string) => ({ organizationId, idempotencyKey: SecureRandom.uuidV4Unsafe() })

const seedPeople = Effect.fnUntraced(function* (
  settled: DeliveriesShape["settled"]
): Effect.fn.Return<void, never, TestFetch> {
  const operator = browser("203.0.113.201")
  const signedIn = yield* operator.signIn(testOperator)
  expect(signedIn.status).toBe(200)
  for (const organization of ["org_prairie", "org_northline"]) {
    const founded = yield* operator.send("/api/model/access/admin", {
      method: "POST",
      body: O.some(foundingOf(organization)),
      extra: {}
    })
    expect(founded.status).toBe(201)
  }
  yield* settled
  // The founding links the admin alone. The others join by their email and keep the membership the list shows.
  const admin = browser("203.0.113.202")
  const adminIn = yield* admin.signIn("dana@example-works.test")
  expect(adminIn.status).toBe(200)
  for (const [email, role] of [
    ["marcus@example-works.test", "editor"],
    ["priya@example-works.test", "viewer"]
  ]) {
    const joined = yield* admin.send("/api/v1/people", { method: "POST", body: O.some({ email, role }), extra: {} })
    expect(joined.status).toBe(200)
  }
  yield* settled
})

/**
 * The app as the Worker builds it, with Prairie and Northline founded, their admins linked, and Marcus and Priya in
 * Prairie.
 *
 * @category layers
 */
export const FoundedApp = Layer.unwrap(
  Effect.clockWith((clock) =>
    Effect.sync(() => {
      const memory = InMemoryPlatform.make({ now: () => clock.currentTimeMillisUnsafe() })
      const settled: DeliveriesShape["settled"] = deliveredOn(memory.control)
      const app = signInApp({
        ...signInStart,
        settings: { AUTH_OPERATOR_EMAILS: testOperator },
        memberRowsD1: O.some(memory.layer)
      })
      const seeded = settled.pipe(seedPeople, Effect.as(Deliveries.of({ settled })))
      return Layer.effect(Deliveries, seeded).pipe(Layer.provideMerge(app))
    })
  )
)
