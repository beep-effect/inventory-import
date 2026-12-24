/**
 * The write gate and the ownership list on a migrated D1 database.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import type { D1 } from "@beep/d1/D1"
import type { Drizzle } from "@beep/d1/Drizzle"

import { OrganizationRecordsD1, departureRun } from "@inventory/access-host/OrganizationRecordsD1"
import { OrganizationId } from "@inventory/kernel/Ids"
import { DepartureRequest, OrganizationRecordKey, OrganizationRecords } from "@inventory/kernel/OrganizationRecords"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { database } from "./support/seededD1.ts"

const prairie = OrganizationId.make("org_prairie")
const north = OrganizationId.make("org_northline")
const request = DepartureRequest.make({ organizationId: prairie, slug: prairie })
const wrong = DepartureRequest.make({ organizationId: prairie, slug: north })

layer(OrganizationRecordsD1.pipe(Layer.provideMerge(database)), { timeout: "60 seconds" })(
  "OrganizationRecords",
  (it) => {
    it.effect(
      "keeps historical addresses through retries and closes only the confirmed organization",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, OrganizationRecords | D1 | Drizzle> {
        const records = yield* OrganizationRecords
        const rows = A.makeBy(65, (i) =>
          OrganizationRecordKey.make({ organizationId: prairie, aggregate: "Row", instance: `removed/${i}` })
        )
        const claim = OrganizationRecordKey.make({
          organizationId: prairie,
          aggregate: "MemberAccount",
          instance: `${prairie}/former`
        })
        const removed = OrganizationRecordKey.make({
          organizationId: prairie,
          aggregate: "Import",
          instance: "removed"
        })
        const other = OrganizationRecordKey.make({
          organizationId: north,
          aggregate: "MemberAccount",
          instance: `${north}/former`
        })
        const history = [...rows, claim, removed, other]
        yield* records.remember(history)
        yield* records.remember(history)
        const hidden = yield* records.page({ request, aggregate: "Row" })
        expect(hidden).toEqual([])
        const incorrect = yield* records.close(wrong)
        expect(incorrect).toBe(false)
        const missing = yield* records.close(
          DepartureRequest.make({ organizationId: OrganizationId.make("unknown"), slug: prairie })
        )
        expect(missing).toBe(false)
        const admitted = yield* records.write({
          organizationId: prairie,
          run: records.close(request).pipe(
            Effect.map((closed) => {
              expect(closed).toBe(false)
            })
          )
        })
        assertSome(admitted, undefined)
        const failed = yield* records
          .write({ organizationId: prairie, run: Effect.fail("interrupted") })
          .pipe(Effect.flip, Effect.orDie)
        expect(failed).toBe("interrupted")
        const closed = yield* records.close(request)
        expect(closed).toBe(true)
        const retried = yield* records.close(request)
        expect(retried).toBe(true)
        const denied = yield* records.close(wrong)
        expect(denied).toBe(false)
        const runner = yield* departureRun
        const attempted = yield* runner({
          request,
          execute: ({ recorded, checkpoint }) =>
            checkpoint.pipe(
              Effect.andThen(runner({ request, execute: () => Effect.succeed("second runner") })),
              Effect.map((concurrent) => {
                expect(recorded).toBe(false)
                assertNone(concurrent)
              }),
              Effect.andThen(Effect.fail("lost response"))
            )
        }).pipe(Effect.flip, Effect.orDie)
        expect(attempted).toBe("lost response")
        const recovered = yield* runner({ request, execute: ({ recorded }) => Effect.succeed(recorded) })
        assertSome(recovered, true)
        const blockedFounding = yield* records.write({
          organizationId: prairie,
          founding: true,
          run: Effect.succeed("refounded")
        })
        assertNone(blockedFounding)
        const refused = yield* records.write({
          organizationId: prairie,
          run: Effect.sync(() => {
            expect.fail("ran a closed write")
          })
        })
        assertNone(refused)
        const otherWrite = yield* records.write({ organizationId: north, run: Effect.void })
        assertSome(otherWrite, undefined)
        const imports = yield* records.page({ request, aggregate: "Import" })
        expect(imports).toEqual([removed])
        const claims = yield* records.page({ request, aggregate: "MemberAccount" })
        expect(claims).toEqual([claim])
        const page = yield* records.page({ request, aggregate: "Row" })
        expect(page).toHaveLength(64)
        const replay = yield* records.page({ request, aggregate: "Row" })
        expect(replay).toEqual(page)
        yield* records.acknowledge({ request: wrong, key: removed })
        yield* records.acknowledge({ request, key: other })
        const retained = yield* records.page({ request, aggregate: "Import" })
        expect(retained).toEqual([removed])
        yield* Effect.forEach(page, (key) => records.acknowledge({ request, key }), { concurrency: 1, discard: true })
        const remaining = yield* records.page({ request, aggregate: "Row" })
        expect(remaining).toHaveLength(1)
        const second = DepartureRequest.make({ organizationId: north, slug: north })
        const secondClosed = yield* records.close(second)
        expect(secondClosed).toBe(true)
        const preserved = yield* records.page({ request: second, aggregate: "MemberAccount" })
        expect(preserved).toEqual([other])
      })
    )
  }
)
