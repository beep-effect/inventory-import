/**
 * Cross-organization commands get the domain's refusal before a writer ticket is requested.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"

import * as Domain from "@alchemy.run/domain"
import * as InMemory from "@alchemy.run/domain/InMemory"

import { Access } from "@inventory/access-domain/Access.model"
import * as AccessActor from "@inventory/access-domain/Actor/Actor.context"
import { Member } from "@inventory/access-domain/Member/Member.aggregate"
import { MemberAccount } from "@inventory/access-domain/MemberAccount/MemberAccount.aggregate"
import { Organization } from "@inventory/access-domain/Organization/Organization.aggregate"
import { PersonNotFound } from "@inventory/access-domain/People/Membership.rejection"
import * as AddMember from "@inventory/access-domain/People/commands/AddMember.command"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { OrganizationRecordsShape } from "@inventory/kernel/OrganizationRecords"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { Actor, CurrentActor } from "@inventory/usage-domain/Actor/Actor.context"
import { Allowance } from "@inventory/usage-domain/Allowance/Allowance.aggregate"
import { AllowanceNotFound } from "@inventory/usage-domain/Allowance/Allowance.rejection"
import * as CloseDay from "@inventory/usage-domain/Allowance/commands/CloseDay.command"
import * as TakeCall from "@inventory/usage-domain/Allowance/commands/TakeCall.command"

import { settlementStores } from "../src/DepartureSettlement.host.ts"
import { protectPlatform } from "../src/OrganizationWrites.host.ts"

const [, addingMember] = Access.decisions
class Writes extends Domain.Model("Writes", {
  aggregates: [Allowance, Organization, Member, MemberAccount],
  decisions: [addingMember]
}) {}

const existing = OrganizationId.make("org_existing")
const missing = OrganizationId.make("org_missing")
const closed = OrganizationId.make("org_closed")
const memberId = MemberId.make("mem_dana")
const unused = () => Effect.die(Invariant.make({ message: "Unexpected departure operation" }))

const hosted = Effect.gen(function* () {
  const attempts = yield* Ref.make<ReadonlyArray<OrganizationId>>([])
  const records: OrganizationRecordsShape = {
    unresolved: Effect.succeed(0),
    remember: unused,
    close: unused,
    closed: unused,
    pending: unused,
    settled: unused,
    reason: unused,
    page: unused,
    acknowledge: unused,
    write: ({ organizationId, run }) =>
      Ref.update(attempts, A.append(organizationId)).pipe(
        Effect.andThen(organizationId === existing ? Effect.asSome(run) : Effect.succeedNone)
      )
  }
  const memory = InMemory.make({ manual: true })
  const provided = yield* Layer.build(memory.layer)
  const stores = yield* settlementStores
  const guarded = protectPlatform({ records, stores, platform: Context.get(provided, Domain.Platform) })
  const active = yield* Layer.build(Writes.layer(Layer.empty)).pipe(
    Effect.provideContext(Context.add(provided, Domain.Platform, guarded)),
    Effect.orDie
  )
  yield* memory.control.drain
  return { attempts, allowance: Context.get(active, Allowance), people: Context.get(active, addingMember) }
})

it.effect(
  "an existing and a missing foreign organization give the same aggregate and decision refusals without admission",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { attempts, allowance, people } = yield* hosted
    const local = Actor.make({ organizationId: existing, memberId, role: "viewer" })
    const prior = yield* allowance
      .send(TakeCall.Command.make({ organizationId: existing, purpose: "View" }), { commandId: "prior-call" })
      .pipe(Effect.provideService(CurrentActor, local), Effect.orDie)
    expect(prior.events).toHaveLength(1)
    const seeded = yield* Ref.getAndSet(attempts, [])
    expect(seeded).toEqual([existing])
    const organizationId = OrganizationId.make("org_own")
    const viewer = Actor.make({ organizationId, memberId, role: "viewer" })
    const admin = AccessActor.Actor.make({ organizationId, memberId, role: "admin", agent: O.none(), operator: "None" })
    for (const target of [existing, missing]) {
      const call = yield* allowance
        .send(TakeCall.Command.make({ organizationId: target, purpose: "View" }), { commandId: "prior-call" })
        .pipe(Effect.provideService(CurrentActor, viewer), Effect.result)
      assertFailure(call, AllowanceNotFound.make({}))
      const add = yield* people
        .send(
          AddMember.Command.make({
            organizationId: target,
            memberId: MemberId.make("mem_bo"),
            by: memberId,
            userId: UserId.make("user_bo"),
            role: "editor"
          })
        )
        .pipe(Effect.provideService(AccessActor.CurrentActor, admin), Effect.result)
      assertFailure(add, PersonNotFound.make({}))
    }
    const tickets = yield* Ref.get(attempts)
    expect(tickets).toEqual([])
  })
)

it.effect(
  "a closed organization still refuses its own member at admission",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { attempts, allowance } = yield* hosted
    const viewer = Actor.make({ organizationId: closed, memberId, role: "viewer" })
    const result = yield* allowance
      .send(TakeCall.Command.make({ organizationId: closed, purpose: "View" }))
      .pipe(Effect.provideService(CurrentActor, viewer), Effect.exit)
    assertSuccess(Exit.findDefect(result), StorageUnavailable.make({ during: "Write" }))
    const tickets = yield* Ref.get(attempts)
    expect(tickets).toEqual([closed])
  })
)

it.effect(
  "a handler with no refusal cannot accept a foreign send, and the internal sender still uses admission",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { attempts, allowance } = yield* hosted
    const viewer = Actor.make({ organizationId: closed, memberId, role: "viewer" })
    // The cron command accepts even an empty history. A foreign request must never get its receipt.
    const close = allowance.send(CloseDay.Command.make({ organizationId: existing, day: DateTime.makeUnsafe(0) }))
    const result = yield* close.pipe(Effect.provideService(CurrentActor, viewer), Effect.exit)
    assertSuccess(Exit.findDefect(result), StorageUnavailable.make({ during: "Write" }))
    const before = yield* Ref.get(attempts)
    expect(before).toEqual([])
    const closer = Actor.make({ organizationId: existing, memberId: MemberId.make("cron"), role: "viewer" })
    yield* close.pipe(Effect.provideService(CurrentActor, closer), Effect.orDie)
    const after = yield* Ref.get(attempts)
    expect(after).toEqual([existing])
  })
)
