/**
 * Resolve a crashed decision under the departure claim before erasing any of its addresses.
 * A tentative read is never proof that the organization owns that stream.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { AggregateStore } from "@alchemy.run/domain/Platform"

import type { DepartureRequest, OrganizationRecordsShape } from "@inventory/kernel/OrganizationRecords"
import { DepartureStatus, OrganizationRecordKey, OwnedAggregate } from "@inventory/kernel/OrganizationRecords"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

/** Kernel.readsOf compares whole stream strings. D1's binary collation has the same order for
 * ASCII ids. Refuse other ids before either pass, even for a single-element page.
 * @category getters
 */
export const orderedStreams = (streams: ReadonlyArray<string>) =>
  A.every(streams, (stream) => /^[\x20-\x7e]+$/.test(stream))
    ? O.some(A.sort(streams, Order.String))
    : O.none<ReadonlyArray<string>>()

/** These private stores are available only to the departure coordinator.
 * @category constructors
 */
export const settlementStores = Ref.make(HashMap.empty<OwnedAggregate, Pick<AggregateStore, "state" | "import">>())

type Stores = Effect.Success<typeof settlementStores>
const aggregateName = S.is(OwnedAggregate)

// DurableObjects.importOnce checks held and then expectedVersion before seeding or saving
// any receipt. A fresh id prevents a receipt lookup from bypassing the held check.
// Even an empty accepted command would instead write a receipt.
const probe = Effect.fn("Departure.probe")(
  function* ({
    store,
    id
  }: {
    readonly store: Pick<AggregateStore, "state" | "import">
    readonly id: string
  }): Effect.fn.Return<O.Option<{ readonly version: number; readonly state: unknown }>> {
    const append = O.fromUndefinedOr(store.import)
    if (O.isNone(append)) return O.none()
    const reply = yield* append.value(id, [], { expectedVersion: -1, commandId: SecureRandom.uuidV4Unsafe() })
    if (reply._tag !== "UnexpectedVersion") return O.none()
    const current = yield* store.state(id)
    return current.version === reply.version ? O.some(current) : O.none()
  },
  (effect) =>
    effect.pipe(
      Effect.timeout("10 seconds"),
      Effect.catchCause(() => Effect.succeedNone)
    )
)

const resolve = Effect.fn("Departure.resolve")(function* ({
  stores,
  stream,
  request,
  records
}: {
  readonly stores: Stores
  readonly stream: string
  readonly request: DepartureRequest
  readonly records: OrganizationRecordsShape
}): Effect.fn.Return<boolean, StorageUnavailable> {
  const [aggregate, ...parts] = Str.split(stream, "/")
  const instance = A.join(parts, "/")
  if (!aggregateName(aggregate) || Str.isEmpty(instance)) return false
  const available = yield* Ref.get(stores)
  const store = HashMap.get(available, aggregate)
  if (O.isNone(store)) return false
  const result = yield* probe({ store: store.value, id: instance })
  if (O.isNone(result)) return false
  if (result.value.version === 0) return true
  const { state } = result.value
  const { organizationId } = request
  const prefix = A.headNonEmpty(Str.split(instance, "/"))
  if (aggregate === "Organization" || aggregate === "Member" || aggregate === "MemberAccount") {
    if (prefix !== organizationId) return true
    if (aggregate === "Organization" ? instance !== organizationId : parts.length !== 2) return false
  } else {
    if (!P.hasProperty(state, "organizationId") || !P.isString(state.organizationId)) return false
    if (state.organizationId !== organizationId) return true
    if (aggregate === "Group" || aggregate === "Row") {
      if (!P.hasProperty(state, "importId") || state.importId !== prefix) return false
      const imports = HashMap.get(available, "Import")
      if (O.isNone(imports)) return false
      const parent = yield* imports.value.state(prefix)
      if (!P.hasProperty(parent.state, "organizationId") || parent.state.organizationId !== organizationId) return false
    }
  }
  yield* records.remember([OrganizationRecordKey.make({ organizationId, aggregate, instance })])
  return true
})

/** The primary is always the least stream, including when a Member reads another Member.
 * A fresh holder resumes at the first unprobed stream. Every verified address is durable
 * before its tentative row is released.
 * @category programs
 */
export const settlePending = Effect.fn("Departure.settle")(function* ({
  stores,
  request,
  records,
  holder,
  renew
}: {
  readonly stores: Stores
  readonly request: DepartureRequest
  readonly records: OrganizationRecordsShape
  readonly holder: string
  readonly renew: Effect.Effect<void, StorageUnavailable>
}): Effect.fn.Return<O.Option<DepartureStatus>, StorageUnavailable> {
  yield* renew
  const pending = yield* records.pending({ request, holder })
  const sorted = orderedStreams(pending)
  if (O.isNone(sorted)) return O.some(DepartureStatus.make({ reason: "StillSettling" }))
  for (const stream of A.take(sorted.value, 8)) {
    if (!(yield* resolve({ stores, stream, request, records })))
      return O.some(DepartureStatus.make({ reason: "StillSettling", stream }))
    yield* records.settled({ request, holder, stream })
  }
  return pending.length > 8 ? O.some(DepartureStatus.make({ reason: "More" })) : O.none()
})
