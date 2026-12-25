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

import type { OrganizationId } from "@inventory/kernel/Ids"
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
    if (!("version" in reply)) return O.none()
    const current = yield* store.state(id)
    return current.version === reply.version ? O.some(current) : O.none()
  },
  (effect) =>
    effect.pipe(
      Effect.timeout("10 seconds"),
      Effect.catchCause(() => Effect.succeedNone)
    )
)

type Available = HashMap.HashMap<OwnedAggregate, Pick<AggregateStore, "state" | "import">>
const hasOwner = S.is(S.Struct({ organizationId: S.String }))

const importAgrees = Effect.fn("Departure.importAgrees")(function* ({
  available,
  state,
  prefix,
  organizationId
}: {
  readonly available: Available
  readonly state: unknown
  readonly prefix: string
  readonly organizationId: OrganizationId
}): Effect.fn.Return<boolean> {
  if (!P.hasProperty(state, "importId") || state.importId !== prefix) return false
  const imports = HashMap.get(available, "Import")
  if (O.isNone(imports)) return false
  const parent = yield* imports.value.state(prefix)
  return hasOwner(parent.state) && parent.state.organizationId === organizationId
})

// A released member claim no longer carries its owner. The full key remains authoritative.
const byKey = ({ aggregate, instance, organizationId }: OrganizationRecordKey): O.Option<boolean> => {
  const [prefix, ...suffix] = Str.split(instance, "/")
  if (prefix !== organizationId) return O.some(false)
  const valid = aggregate === "Organization" ? instance === organizationId : suffix.length === 1
  return valid ? O.some(true) : O.none()
}

const addressAgrees = ({ aggregate, instance, organizationId }: OrganizationRecordKey) => {
  if (OwnedAggregate.anyOf(["Item", "WorkItem"])(aggregate)) return Str.startsWith(instance, `${organizationId}/`)
  return aggregate !== "Allowance" || instance === organizationId
}

// None means the state is inconsistent and the owner has not been established.
// Some(false) is a verified foreign stream: the departing tenant cannot claim it.
const owns = Effect.fn("Departure.owns")(function* ({
  key,
  state,
  available
}: {
  readonly key: OrganizationRecordKey
  readonly state: unknown
  readonly available: Available
}): Effect.fn.Return<O.Option<boolean>> {
  const { aggregate, instance, organizationId } = key
  if (OwnedAggregate.anyOf(["Organization", "Member", "MemberAccount"])(aggregate)) return byKey(key)
  if (!hasOwner(state)) return O.none()
  if (state.organizationId !== organizationId) return O.some(false)
  const prefix = A.headNonEmpty(Str.split(instance, "/"))
  if (OwnedAggregate.anyOf(["Group", "Row"])(aggregate))
    return (yield* importAgrees({ available, state, prefix, organizationId })) ? O.some(true) : O.none()
  return addressAgrees(key) ? O.some(true) : O.none()
})

// Kernel.rewrite encodes a delete as null. Both hosts retain the stream version
// and decode this sentinel as the aggregate's initial state. An arbitrary object
// without an owner is not evidence of a successful rewrite.
const emptyStream = ({ version, state }: { readonly version: number; readonly state: unknown }) =>
  version === 0 || P.isNull(state)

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
  if (emptyStream(result.value)) return true
  const key = OrganizationRecordKey.make({ organizationId: request.organizationId, aggregate, instance })
  const verified = yield* owns({ key, state: result.value.state, available })
  return yield* O.match(verified, {
    onNone: () => Effect.succeed(false),
    onSome: (mine) => (mine ? records.remember([key]).pipe(Effect.as(true)) : Effect.succeed(true))
  })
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
