/**
 * {@link activityCount} counts all tenant activity while {@link recentActivity} returns only the newest lines.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { AccessMemoryRef } from "@inventory/access-domain/AccessState.memory"
import { activityCount, recentActivity } from "@inventory/access-domain/Activity/Activity.handler"
import { AuditTrailStore } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { as, dana, elena, seed } from "./support.ts"

const line =
  (actor: Member) =>
  (number: number): Activity =>
    Activity.make({
      id: ActivityId.make(`00000000-0000-4000-8000-${Str.padStart(12, "0")(`${number}`)}`),
      organizationId: actor.organizationId,
      actorId: actor.id,
      actorName: actor.name,
      action: "Changed a role",
      detail: `Line ${number}`,
      agent: O.none(),
      createdAt: DateTime.makeUnsafe(number)
    })

const worksLine = line(dana.member)
const works = A.map(A.range(1, 501), worksLine)
const supply = line(elena.member)(502)
// Appended out of time order, as overlapping requests can: the newer half first.
const lines = [...A.drop(works, 250), supply, ...A.take(works, 250)]

layer(
  Layer.mergeAll(MemberDirectory.memory, AuditTrailStore.memory).pipe(
    Layer.provide(AccessMemoryRef.seeded({ ...seed, lines }))
  )
)("the audit trail", (it) => {
  it.effect(
    "counts all tenant lines and returns exactly the newest 500 for that tenant, by time whatever the append order",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Cause.NoSuchElementError | StorageUnavailable,
      MemberDirectory | AuditTrailStore
    > {
      const recent = yield* recentActivity().pipe(as(dana))
      const worksCount = yield* activityCount().pipe(as(dana))
      const supplyCount = yield* activityCount().pipe(as(elena))
      const supplyRecent = yield* recentActivity().pipe(as(elena))

      expect(recent).toEqual(A.map(A.range(2, 501), (number) => worksLine(503 - number)))
      expect(worksCount).toBe(501)
      expect(supplyCount).toBe(1)
      expect(supplyRecent).toEqual([supply])
    })
  )
})

layer(
  Layer.mergeAll(MemberDirectory.memory, AuditTrailStore.memory).pipe(
    Layer.provide(AccessMemoryRef.seeded({ ...seed, lines: [worksLine(1)] }))
  )
)("an organization with no audit lines", (it) => {
  it.effect("counts zero when only another organization has activity", () =>
    activityCount().pipe(
      as(elena),
      Effect.map((count) => expect(count).toBe(0))
    )
  )
})
