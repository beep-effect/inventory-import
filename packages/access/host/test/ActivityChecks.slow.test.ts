/**
 * The property twin of `activity_reference_trace`, the hand-written check on an activity's reference: the
 * {@link activity} table holds a reference exactly when {@link TraceId} takes it, or when there is none. The
 * property writes an activity on a fresh D1 with the migrations applied, every other value valid, and the
 * reference drawn as a trace id, one near it (a capital, a character too few or too many) or any text, and says
 * the table takes it exactly when the schema does, and otherwise dies as {@link D1CheckRefused} by the check's
 * name.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { eq } from "drizzle-orm"

import { D1, NoRows } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { D1CheckRefused } from "@beep/d1/D1Error"
import { D1Test, D1TestOptions } from "@beep/d1/D1Test"
import { Drizzle } from "@beep/d1/Drizzle"

import { activity } from "@inventory/access-host/Activity.table"
import { TraceId } from "@inventory/kernel/Ids"

const Database = D1Test.layer(
  D1TestOptions.make({
    migrations: new URL("../../../../apps/inventory/migrations/", import.meta.url),
    seeds: [new URL("../../../../apps/inventory/seeds/organizations.sql", import.meta.url)]
  })
)

const runs = { arbitrary: { runs: 80 } }

/** Generate trace IDs, near misses, arbitrary text or no reference to test what {@link TraceId} accepts. */
const ReferenceText = S.Union([
  S.String.check(S.isPattern(/^[0-9a-f]{32}$/)),
  S.String.check(S.isPattern(/^[0-9A-Fa-f]{31,33}$/)),
  S.String,
  S.Null
])

const id = "5f0c8a52-1b7e-4c11-9a1f-0d6c2e9b7a31"

/**
 * Writes one activity of a seeded member and says what became of it: `None` when the table took it, the
 * {@link D1CheckRefused} defect when a named check refused it. A failure of the transport is tried again twice;
 * any other failure fails the test with D1's words. The row is taken away again however the write ended.
 */
const written = Effect.fnUntraced(function* (
  reference: string | null
): Effect.fn.Return<O.Option<D1CheckRefused>, D1Error | S.SchemaError, D1 | Drizzle> {
  const d1 = yield* D1
  const insert = yield* Drizzle.statement({
    Request: S.NullOr(S.String),
    Result: NoRows,
    build: ({ db, request }) =>
      db.insert(activity).values({
        id,
        organizationId: "org_prairie",
        actorId: "mem_marcus",
        actorName: "Marcus Oyelaran",
        action: "Changed a role",
        detail: "Made Marcus an editor",
        agent: null,
        createdAt: "2026-02-01T00:00:00.000Z",
        reference: request,
        fact: null
      })
  })
  const remove = yield* Drizzle.statement({
    Request: S.Void,
    Result: NoRows,
    build: ({ db }) => db.delete(activity).where(eq(activity.id, id))
  })
  return yield* d1.run(insert(reference)).pipe(
    Effect.retry({ times: 2 }),
    Effect.as(O.none<D1CheckRefused>()),
    Effect.catchCause((cause) =>
      O.match(
        A.findFirst(
          A.map(A.filter(cause.reasons, Cause.isDieReason), (reason) => reason.defect),
          D1CheckRefused.is
        ),
        { onNone: () => Effect.failCause(cause), onSome: Effect.succeedSome }
      )
    ),
    Effect.ensuring(d1.run(remove(undefined)).pipe(Effect.retry({ times: 2 }), Effect.orDie))
  )
})

layer(Database, { timeout: "120 seconds" })("activity's hand-written check", (it) => {
  it.effect.prop(
    "an activity holds a reference exactly when TraceId takes it, or none",
    [Arbitrary.schema(ReferenceText)],
    Effect.fnUntraced(function* ([reference]): Effect.fn.Return<void, D1Error | S.SchemaError, D1 | Drizzle> {
      const outcome = yield* written(reference)
      const taken = S.is(S.NullOr(TraceId))(reference)
      expect(
        O.map(outcome, (refused) => `${refused.check.table}_${refused.check.column}_${refused.check.rule}`)
      ).toEqual(taken ? O.none() : O.some("activity_reference_trace"))
    }),
    runs
  )
})
