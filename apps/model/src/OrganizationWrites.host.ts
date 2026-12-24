/**
 * Admit mutations where the model sends them to storage. APIs, policies, saga steps and imports share
 * these factories. Only a successful write can add an address, so a refused cross-organization request
 * cannot transfer ownership. A decision's receipt identifies which of its reads it actually changed.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { AggregateStore, DecisionStore, ModelHost, Platform } from "@alchemy.run/domain/Platform"

import { CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { OrganizationRecordsShape } from "@inventory/kernel/OrganizationRecords"
import { OrganizationRecordKey, OwnedAggregate } from "@inventory/kernel/OrganizationRecords"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { orderedStreams, type settlementStores } from "./DepartureSettlement.host.ts"
import { withDirectory } from "./OrganizationRecords.host.ts"

const owned = S.is(OwnedAggregate)
const refused = Effect.die(StorageUnavailable.make({ during: "Write" }))
const ownerOf = (value: unknown) =>
  P.hasProperty(value, "organizationId") && OrganizationId.is(value.organizationId)
    ? O.some(value.organizationId)
    : O.none<OrganizationId>()

const fromAddress = ({ aggregate, id }: { readonly aggregate: OwnedAggregate; readonly id: string }) => {
  if (aggregate === "Allowance" || aggregate === "Organization") return OrganizationId.decodeOption(id)
  if (aggregate === "Item" || aggregate === "WorkItem" || aggregate === "Member" || aggregate === "MemberAccount")
    return OrganizationId.decodeOption(A.headNonEmpty(Str.split(id, "/")))
  return O.none<OrganizationId>()
}

// The platform's send has no typed error channel. A refusal must never become a fabricated model receipt.
const admitted = <Value>({
  records,
  owner,
  operation,
  reads = [],
  founding
}: {
  readonly records: OrganizationRecordsShape
  readonly owner: O.Option<OrganizationId>
  readonly operation: (organizationId: OrganizationId) => Effect.Effect<Value>
  readonly reads?: ReadonlyArray<string>
  readonly founding?: boolean
}): Effect.Effect<Value> =>
  O.isNone(owner)
    ? refused
    : records
        .write({
          organizationId: owner.value,
          founding: founding === true,
          ...(A.isReadonlyArrayNonEmpty(reads) ? { reads } : {}),
          run: operation(owner.value)
        })
        .pipe(Effect.orDie, Effect.flatMap(O.match({ onNone: () => refused, onSome: Effect.succeed })))

const guardedStore = ({
  aggregate,
  store,
  records
}: {
  readonly aggregate: OwnedAggregate
  readonly store: AggregateStore
  readonly records: OrganizationRecordsShape
}): AggregateStore => {
  const owner = ({ id, context }: { readonly id: string; readonly context: Readonly<Record<string, unknown>> }) => {
    const known = fromAddress({ aggregate, id }).pipe(O.orElse(() => ownerOf(context[CurrentActor.key])))
    return O.isSome(known) ? Effect.succeed(known) : store.state(id).pipe(Effect.map(({ state }) => ownerOf(state)))
  }
  const remember = (key: OrganizationRecordKey) => records.remember([key]).pipe(Effect.orDie)
  const send: AggregateStore["send"] = (id, command, meta) => {
    // The sole direct Organization command runs inside the confirmed departure itself.
    if (aggregate === "Organization" && P.hasProperty(command, "_tag") && command._tag === "RemoveOrganization")
      return store.send(id, command, meta)
    return owner({ id, context: meta.context }).pipe(
      Effect.flatMap((known) =>
        admitted({
          records,
          owner: known,
          operation: (organizationId) =>
            store
              .send(id, command, meta)
              .pipe(
                Effect.tap((result) =>
                  result._tag === "Accepted" && A.isReadonlyArrayNonEmpty(result.receipt.events)
                    ? remember(OrganizationRecordKey.make({ organizationId, aggregate, instance: id }))
                    : Effect.void
                )
              )
        })
      )
    )
  }
  const schedule: AggregateStore["schedule"] = (id, name, command, meta, due) =>
    owner({ id, context: meta.context }).pipe(
      Effect.flatMap((known) =>
        admitted({
          records,
          owner: known,
          operation: () => store.schedule(id, name, command, meta, due)
        })
      )
    )
  const append = O.fromUndefinedOr(store.import)
  if (O.isNone(append)) return { ...store, send, schedule }
  const importEvents: NonNullable<AggregateStore["import"]> = (id, events, meta) =>
    admitted({
      records,
      owner: fromAddress({ aggregate, id }).pipe(
        O.orElse(() => A.head(A.filterMap(events, Filter.fromPredicateOption(ownerOf))))
      ),
      operation: (organizationId) =>
        append
          .value(id, events, meta)
          .pipe(
            Effect.tap((result) =>
              result._tag === "Imported" && A.isReadonlyArrayNonEmpty(result.receipt.events)
                ? remember(OrganizationRecordKey.make({ organizationId, aggregate, instance: id }))
                : Effect.void
            )
          )
    })
  return { ...store, send, schedule, import: importEvents }
}

type WasRemoved = (id: string) => Effect.Effect<boolean>

const protect = Effect.fn("OrganizationWrites.protect")(function* ({
  records,
  stores,
  host
}: {
  readonly stores: Effect.Success<typeof settlementStores>
  readonly records: OrganizationRecordsShape
  readonly host: ModelHost
}): Effect.fn.Return<ModelHost> {
  const removed = yield* Ref.make<WasRemoved>(() => refused)
  const aggregate: ModelHost["aggregate"] = (model, kit) => {
    const name = kit.name
    if (!owned(name)) return host.aggregate(model, kit)
    // The platform executes due timers internally. An alarm racing closure must leave the
    // existing stream untouched. A delete rewrite cancels any remaining timers on that stream.
    const base = host.aggregate(model, {
      ...kit,
      handle: (input) => {
        const command = input.command
        if (
          !P.hasProperty(command, "_tag") ||
          (command._tag !== "ExpireUpload" && command._tag !== "ExpireSuggestionPass")
        )
          return kit.handle(input)
        return admitted({ records, owner: ownerOf(input.state), operation: () => kit.handle(input) })
      }
    })
    return base.pipe(
      Effect.tap((store) => Ref.update(stores, (prior) => HashMap.set(prior, name, store))),
      Effect.tap((store) => {
        const status = O.fromUndefinedOr(store.rewriteStatus)
        if (name !== "Organization" || O.isNone(status)) return Effect.void
        return Ref.set(removed, (id) => status.value(id, `departure/${id}`).pipe(Effect.map(P.isNotUndefined)))
      }),
      Effect.map((store) => guardedStore({ aggregate: name, store, records }))
    )
  }
  const view = withDirectory({ host, records })
  const build = O.fromUndefinedOr(host.decision)
  if (O.isNone(build)) return { ...host, aggregate, view }
  const decision: NonNullable<ModelHost["decision"]> = (definition, kit) =>
    build.value(definition, kit).pipe(
      Effect.map((store) => {
        const founding = kit.name === "FoundOrganization"
        const send: DecisionStore["send"] = (command, meta) =>
          kit.reads(command, meta.context).pipe(
            Effect.flatMap((reads) => {
              const sorted = orderedStreams(A.map(reads, (read) => read.stream))
              if (O.isNone(sorted) || A.isReadonlyArrayEmpty(sorted.value)) return refused
              return admitted({
                records,
                founding,
                reads: sorted.value,
                owner: ownerOf(command).pipe(O.orElse(() => ownerOf(meta.context[CurrentActor.key]))),
                operation: Effect.fnUntraced(function* (
                  organizationId: OrganizationId
                ): Effect.fn.Return<Effect.Success<ReturnType<DecisionStore["send"]>>> {
                  if (
                    founding &&
                    (yield* Ref.get(removed).pipe(Effect.flatMap((wasRemoved) => wasRemoved(organizationId))))
                  )
                    return yield* refused
                  const result = yield* store.send(command, meta)
                  if (result._tag === "Accepted" && A.isReadonlyArrayNonEmpty(result.receipt.events)) {
                    const keys = A.getSomes(
                      A.map(reads, (read) =>
                        owned(read.aggregate) &&
                        A.some(result.receipt.commits, (commit) => commit.stream === read.stream)
                          ? O.some(
                              OrganizationRecordKey.make({
                                organizationId,
                                aggregate: read.aggregate,
                                instance: read.id
                              })
                            )
                          : O.none()
                      )
                    )
                    yield* records.remember(keys).pipe(Effect.orDie)
                  }
                  return result
                })
              })
            })
          )
        return { send }
      })
    )
  return { ...host, aggregate, view, decision }
})

/**
 * The username model owns only account data, and remains available throughout departure.
 *
 * @category constructors
 */
export const protectPlatform = ({
  platform,
  stores,
  records
}: {
  readonly stores: Effect.Success<typeof settlementStores>
  readonly platform: Platform["Service"]
  readonly records: OrganizationRecordsShape
}): Platform["Service"] => ({
  ...platform,
  model: (model) =>
    model.modelName === "Usernames"
      ? platform.model(model)
      : platform.model(model).pipe(Effect.flatMap((host) => protect({ records, host, stores })))
})
