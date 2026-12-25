/**
 * Admit mutations where the model sends them to storage. APIs, policies, saga steps and imports share
 * these factories. Only a successful write can add an address, so a refused cross-organization request
 * cannot transfer ownership. A decision's receipt identifies which of its reads it actually changed.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as HashMap from "effect/HashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type {
  AggregateKit,
  AggregateStore,
  DecideResult,
  DecisionKit,
  DecisionRead,
  DecisionStore,
  HandleResult,
  ImportResult,
  ModelHost,
  Platform,
  PolicyKit,
  SendResult
} from "@alchemy.run/domain/Platform"

import * as AccessActor from "@inventory/access-domain/Actor/Actor.context"
import * as CatalogActor from "@inventory/catalog-domain/Actor/Actor.context"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { ItemPieceWritesShape, OrganizationRecordsShape } from "@inventory/kernel/OrganizationRecords"
import { OrganizationRecordKey, OwnedAggregate } from "@inventory/kernel/OrganizationRecords"
import { StorageUnavailable, storageInBackground } from "@inventory/kernel/Storage"
import * as KnowledgeActor from "@inventory/knowledge-domain/Actor/Actor.context"
import * as UsageActor from "@inventory/usage-domain/Actor/Actor.context"

import type { settlementStores } from "./DepartureSettlement.host.ts"
import { orderedStreams } from "./DepartureSettlement.host.ts"
import { withDirectory } from "./OrganizationRecords.host.ts"
import { $I } from "./internal/identity.ts"

const removesOrganization = S.is(S.TaggedStruct("RemoveOrganization", {}))
const expiresUpload = S.is(S.TaggedStruct("ExpireUpload", {}))
const expiresPass = S.is(S.TaggedStruct("ExpireSuggestionPass", {}))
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

// Nested calls may carry several request contexts. Only the addressed model's actor applies.
const actorKey: Readonly<Record<OwnedAggregate, string>> = {
  Allowance: UsageActor.CurrentActor.key,
  WorkItem: KnowledgeActor.CurrentActor.key,
  Member: AccessActor.CurrentActor.key,
  MemberAccount: AccessActor.CurrentActor.key,
  Organization: AccessActor.CurrentActor.key,
  Row: CatalogActor.CurrentActor.key,
  Group: CatalogActor.CurrentActor.key,
  Import: CatalogActor.CurrentActor.key,
  Item: CatalogActor.CurrentActor.key,
  Upload: CatalogActor.CurrentActor.key
}

const decisionActor = ({
  reads,
  context
}: {
  readonly reads: ReadonlyArray<DecisionRead>
  readonly context: Readonly<Record<string, unknown>>
}) =>
  A.findFirst(reads, ({ aggregate }) =>
    owned(aggregate) ? ownerOf(context[actorKey[aggregate]]) : O.none<OrganizationId>()
  )

const foreignTo = (actor: O.Option<OrganizationId>) => (owner: O.Option<OrganizationId>) =>
  O.exists(actor, (id) => O.exists(owner, (target) => id !== target))

// An explicit mismatch never reaches a store. Ask the pure kernel for the declared
// rejection on an empty history. Even a buggy acceptance has no path to commit.
const rejectionOnly = (result: HandleResult | DecideResult) =>
  "rejection" in result ? Effect.succeed(result) : refused

// Some catalog keys are opaque. Check their owners where the platform has read
// the exact versions it will commit against, without a second, racy read.
const guardDecision = (kit: DecisionKit): DecisionKit => ({
  ...kit,
  decide: (input) => {
    const foreign = foreignTo(decisionActor({ reads: input.states, context: input.context }))
    const result = kit.decide(input)
    return A.some(input.states, ({ state }) => foreign(ownerOf(state)))
      ? result.pipe(Effect.flatMap(rejectionOnly))
      : result
  }
})

// A private fiber-local capability. Only sends to listed Item addresses on this same host
// participate. Concurrent pieces and unrelated nested sends cannot borrow the admission.
const CurrentPiece = Context.Reference<
  O.Option<{
    readonly records: OrganizationRecordsShape
    readonly organizationId: OrganizationId
    readonly instances: ReadonlyArray<string>
    readonly changed: MutableHashSet.MutableHashSet<string>
  }>
>($I.id("CurrentPiece"), { defaultValue: O.none })

/**
 * Admit all the distinct streams before the first send and persist only those that committed events.
 *
 * @category constructors
 */
export const itemPieceWrites = (records: OrganizationRecordsShape): ItemPieceWritesShape => {
  const write: ItemPieceWritesShape["write"] = ({ organizationId, instances, run }) =>
    Effect.suspend(() => {
      const changed = MutableHashSet.empty<string>()
      const piece = { records, organizationId, instances: A.dedupe(instances), changed }
      return records
        .write({
          organizationId,
          reads: A.map(piece.instances, (id) => `Item/${id}`),
          run: run.pipe(Effect.provideService(CurrentPiece, O.some(piece))),
          addresses: () =>
            changed.pipe(
              A.fromIterable,
              A.map((instance) => OrganizationRecordKey.make({ organizationId, aggregate: "Item", instance }))
            )
        })
        .pipe(Effect.flatMap(O.match({ onNone: () => refused, onSome: Effect.succeed })))
    })
  return { write }
}

// The platform has no typed error channel. The saga recovers only StorageUnavailable at its activity boundary.
const admitted = <Value>({
  records,
  owner,
  operation,
  reads,
  addresses,
  founding
}: {
  readonly records: OrganizationRecordsShape
  readonly owner: O.Option<OrganizationId>
  readonly operation: (organizationId: OrganizationId) => Effect.Effect<Value>
  readonly reads: ReadonlyArray<string>
  readonly addresses?: (input: {
    readonly result: Value
    readonly organizationId: OrganizationId
  }) => ReadonlyArray<OrganizationRecordKey>
  readonly founding?: boolean
}): Effect.Effect<Value> =>
  O.isNone(owner)
    ? refused
    : records
        .write({
          organizationId: owner.value,
          founding: founding === true,
          reads,
          addresses: (result) =>
            P.isNotUndefined(addresses) ? addresses({ result, organizationId: owner.value }) : [],
          run: operation(owner.value)
        })
        .pipe(storageInBackground, Effect.flatMap(O.match({ onNone: () => refused, onSome: Effect.succeed })))

const changedStream = (result: SendResult | ImportResult) =>
  "receipt" in result && A.isReadonlyArrayNonEmpty(result.receipt.events)

const guardedStore = ({
  kit,
  aggregate,
  store,
  records
}: {
  readonly kit: AggregateKit
  readonly aggregate: OwnedAggregate
  readonly store: AggregateStore
  readonly records: OrganizationRecordsShape
}): AggregateStore => {
  const owner = ({
    id,
    address,
    actor
  }: {
    readonly id: string
    readonly address: O.Option<OrganizationId>
    readonly actor: O.Option<OrganizationId>
  }) => {
    const known = address.pipe(O.orElse(() => actor))
    return O.isSome(known) ? Effect.succeed(known) : store.state(id).pipe(Effect.map(({ state }) => ownerOf(state)))
  }
  const committedAddress =
    (instance: string) =>
    ({
      result,
      organizationId
    }: {
      readonly result: SendResult | ImportResult
      readonly organizationId: OrganizationId
    }) =>
      changedStream(result) ? [OrganizationRecordKey.make({ organizationId, aggregate, instance })] : []
  const send: AggregateStore["send"] = Effect.fn("OrganizationWrites.send")((
    ...[id, command, meta]: Parameters<AggregateStore["send"]>
  ) => {
    const actor = ownerOf(meta.context[actorKey[aggregate]])
    const address = fromAddress({ aggregate, id })
    const foreign = foreignTo(actor)
    if (foreign(address) || foreign(ownerOf(command))) {
      return Clock.currentTimeMillis.pipe(
        Effect.flatMap((now) => kit.handle({ ...meta, id, command, state: null, version: 0, now })),
        Effect.flatMap(rejectionOnly)
      )
    }
    // The sole direct Organization command runs inside the confirmed departure itself.
    if (aggregate === "Organization" && removesOrganization(command)) return store.send(id, command, meta)
    const operation = store.send(id, command, meta)
    return owner({ id, address, actor }).pipe(
      Effect.flatMap((known) =>
        CurrentPiece.pipe(
          Effect.flatMap((piece) => {
            if (
              aggregate === "Item" &&
              O.isSome(piece) &&
              piece.value.records === records &&
              O.contains(known, piece.value.organizationId) &&
              A.contains(piece.value.instances, id)
            ) {
              return operation.pipe(
                Effect.tap((result) =>
                  Effect.sync(() => {
                    if (changedStream(result)) MutableHashSet.add(piece.value.changed, id)
                  })
                )
              )
            }
            return admitted({
              records,
              reads: [`${aggregate}/${id}`],
              owner: known,
              operation: () => operation,
              addresses: committedAddress(id)
            })
          })
        )
      )
    )
  })
  const schedule: AggregateStore["schedule"] = (id, name, command, meta, due) =>
    owner({ id, address: fromAddress({ aggregate, id }), actor: ownerOf(meta.context[actorKey[aggregate]]) }).pipe(
      Effect.flatMap((known) =>
        admitted({
          records,
          owner: known,
          reads: [`${aggregate}/${id}`],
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
      reads: [`${aggregate}/${id}`],
      operation: () => append.value(id, events, meta),
      addresses: committedAddress(id)
    })
  return { ...store, send, schedule, import: importEvents }
}

type WasRemoved = (id: string) => Effect.Effect<boolean>

// The platform persists the delivery before running it. Admit each attempt here, including all lookups
// and sends for a correction. A closed or missing owner consumes the delivery without calling the handler.
const guardedNotices = ({
  kit,
  records
}: {
  readonly kit: PolicyKit
  readonly records: OrganizationRecordsShape
}): PolicyKit => {
  if (kit.name !== "MailOnAdd" && kit.name !== "MailOnConfirm") return kit
  return {
    ...kit,
    run: (delivery) => {
      if (delivery.history === true || P.isNotUndefined(delivery.revision)) return Effect.void
      const owner =
        kit.name === "MailOnAdd" ? OrganizationId.decodeOption(delivery.envelope.id) : ownerOf(delivery.state)
      if (O.isNone(owner)) return Effect.void
      // Return a failed attempt to the inbox only after the writer has released its ticket.
      return records
        .write({ organizationId: owner.value, run: Effect.exit(Effect.suspend(() => kit.run(delivery))) })
        .pipe(
          storageInBackground,
          Effect.flatMap((attempt) => (O.isSome(attempt) ? attempt.value : Effect.void))
        )
    }
  }
}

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
  const buildAggregate = Effect.fn("OrganizationWrites.aggregate")(({
    model,
    kit
  }: {
    readonly model: Parameters<ModelHost["aggregate"]>[0]
    readonly kit: Parameters<ModelHost["aggregate"]>[1]
  }) => {
    const name = kit.name
    if (!owned(name)) return host.aggregate(model, kit)
    // The platform executes due timers internally. An alarm racing closure must leave the
    // existing stream untouched. A delete rewrite cancels any remaining timers on that stream.
    // Alchemy registers projection versions after aggregate construction. Keep the live
    // targets and compactions getters on the kit or subsequent deliveries use stale cursors.
    const original = kit.handle
    const handle: typeof original = (input) => {
      if (foreignTo(ownerOf(input.context[actorKey[name]]))(ownerOf(input.state)))
        return original(input).pipe(Effect.flatMap(rejectionOnly))
      if (!expiresUpload(input.command) && !expiresPass(input.command)) return original(input)
      return admitted({
        records,
        reads: [`${name}/${input.id}`],
        owner: ownerOf(input.state),
        operation: () => original(input)
      })
    }
    const base = host.aggregate(
      model,
      new Proxy(kit, {
        get: (target, property): unknown => (property === "handle" ? handle : Reflect.get(target, property))
      })
    )
    return base.pipe(
      Effect.tap((store) => Ref.update(stores, (prior) => HashMap.set(prior, name, store))),
      Effect.tap((store) => {
        const status = O.fromUndefinedOr(store.rewriteStatus)
        if (name !== "Organization" || O.isNone(status)) return Effect.void
        return Ref.set(removed, (id) => status.value(id, `departure/${id}`).pipe(Effect.map(P.isNotUndefined)))
      }),
      Effect.map((store) => guardedStore({ kit, aggregate: name, store, records }))
    )
  })
  const aggregate: ModelHost["aggregate"] = (model, kit) => buildAggregate({ model, kit })
  const view = withDirectory({ host, records })
  const policy: ModelHost["policy"] = (definition, kit) => host.policy(definition, guardedNotices({ kit, records }))
  const build = O.fromUndefinedOr(host.decision)
  if (O.isNone(build)) return { ...host, aggregate, view, policy }
  const decision: NonNullable<ModelHost["decision"]> = (definition, kit) =>
    build.value(definition, guardDecision(kit)).pipe(
      Effect.map((store) => {
        const founding = kit.name === "FoundOrganization"
        const send: DecisionStore["send"] = (command, meta) =>
          kit.reads(command, meta.context).pipe(
            Effect.flatMap((reads) => {
              const actor = decisionActor({ reads, context: meta.context })
              const foreign = foreignTo(actor)
              if (
                foreign(ownerOf(command)) ||
                A.some(reads, ({ aggregate, id }) => owned(aggregate) && foreign(fromAddress({ aggregate, id })))
              ) {
                const states = A.map(reads, (read) => ({ ...read, state: null, version: 0 }))
                return Clock.currentTimeMillis.pipe(
                  Effect.flatMap((now) => kit.decide({ ...meta, command, states, now })),
                  Effect.flatMap(rejectionOnly)
                )
              }
              const sorted = orderedStreams(A.map(reads, (read) => read.stream))
              if (O.isNone(sorted) || A.isReadonlyArrayEmpty(sorted.value)) return refused
              return admitted({
                records,
                founding,
                reads: sorted.value,
                owner: ownerOf(command).pipe(O.orElse(() => actor)),
                operation: Effect.fnUntraced(function* (
                  organizationId: OrganizationId
                ): Effect.fn.Return<Effect.Success<ReturnType<DecisionStore["send"]>>> {
                  if (
                    founding &&
                    (yield* Ref.get(removed).pipe(Effect.flatMap((wasRemoved) => wasRemoved(organizationId))))
                  )
                    return yield* refused
                  return yield* store.send(command, meta)
                }),
                addresses: ({ organizationId, result }) => {
                  if (!("receipt" in result) || A.isReadonlyArrayEmpty(result.receipt.events)) return []
                  return A.filterMap(
                    reads,
                    Filter.fromPredicateOption((read) =>
                      owned(read.aggregate) && A.some(result.receipt.commits, (commit) => commit.stream === read.stream)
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
                }
              })
            })
          )
        return { send }
      })
    )
  return { ...host, aggregate, view, policy, decision }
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
