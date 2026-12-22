/**
 * The access model as the Worker hosts it (`modelsOn`), called through its two Apis in process, behind the Worker's
 * own session over the tests' lookup: a call with no session is refused, an editor may not change a role, and an
 * admin's change of role is read back by the `People` and `AuditTrail` queries once `MemberRows` wrote it, never
 * before, and only within the reader's own organization. The platform is the memory host run by hand, so a read sent
 * with a receipt is seen waiting, on the test clock, until the projection's deliveries are drained.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as TestClock from "effect/testing/TestClock"

import type { ClientOf } from "@alchemy.run/domain/Api"
import * as InMemory from "@alchemy.run/domain/InMemory"

import { AccessAdminApi } from "@inventory/access-domain/AccessAdmin.api"
import { AccessMemberApi } from "@inventory/access-domain/AccessMember.api"
import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import { AccessServerApi } from "@inventory/access-domain/AccessServer.api"
import { AdminSession } from "@inventory/access-domain/Actor/AdminSession.middleware"
import { CurrentOperator, Operator } from "@inventory/access-domain/Actor/Operator.context"
import { NotPermitted } from "@inventory/access-domain/People/Membership.rejection"
import * as AddMember from "@inventory/access-domain/People/commands/AddMember.command"
import * as ChangeRole from "@inventory/access-domain/People/commands/ChangeRole.command"
import * as FoundOrganization from "@inventory/access-domain/People/commands/FoundOrganization.command"
import { NotSignedIn } from "@inventory/kernel/AccessError"
import { MemberId, UserId } from "@inventory/kernel/Ids"
import { KnowledgeModelStoresMemory } from "@inventory/knowledge-domain/Knowledge.memory"
import { HostedModels, modelsOn, processReceiptKey } from "@inventory/model-app/Models"

import { CatalogTwins, PeopleStillIn, ana, as, hal } from "./support/binding.ts"

/** The operator who founds both organizations. */
const operator = Operator.make({ userId: UserId.make("u-op") })

/** The operator's session, given outright: every founding sent through the admin Api is the operator's. */
const asOperator = AdminSession.of((effect) => Effect.provideService(effect, CurrentOperator, operator))

/** Harbor's editor, added by hal: a member of the access model the tests' lookup does not sign in. */
const ivy = { memberId: MemberId.make("ivy"), userId: UserId.make("u-ivy") }

/** The founding of `who`'s organization with `who` as its first admin, under `name`. */
const foundingOf = ({ who, name }: { readonly who: typeof hal; readonly name: string }) =>
  FoundOrganization.Command.make({
    organizationId: who.organizationId,
    name,
    memberId: who.memberId,
    userId: UserId.make(`u-${who.memberId}`)
  })

/** Hal's change of ivy's role in Harbor to admin. */
const ivyMadeAdmin = ChangeRole.Command.make({
  organizationId: hal.organizationId,
  memberId: ivy.memberId,
  by: hal.memberId,
  role: "admin"
})

/** What a test of the hosted access model is given: the member Api's client, and the host's control. */
interface Hosted {
  readonly member: ClientOf<typeof AccessMemberApi>
  readonly control: InMemory.Control
}

/**
 * The Worker's models on a memory host run by hand, Harbor founded with hal and Prairie with ana through the admin
 * Api, and ivy added to Harbor by hal through the server Api, every delivery drained.
 */
const hosted = Effect.fnUntraced(function* (): Effect.fn.Return<Hosted, never, Scope.Scope> {
  const memory = InMemory.make({ manual: true })
  const built = yield* Layer.build(
    modelsOn({
      platform: memory.layer,
      sessions: PeopleStillIn,
      catalogStores: CatalogTwins,
      accessStores: AccessModelStoresMemory,
      knowledgeStores: KnowledgeModelStoresMemory,
      receipts: processReceiptKey
    })
  )
  const models = Context.get(built, HostedModels)
  const admin = yield* AccessAdminApi.clientInProcess.pipe(
    Effect.provideService(AdminSession, asOperator),
    Effect.provideContext(models.access)
  )
  yield* admin.FoundOrganization(foundingOf({ who: hal, name: "Harbor Goods" })).pipe(Effect.orDie)
  yield* admin.FoundOrganization(foundingOf({ who: ana, name: "Prairie Supply" })).pipe(Effect.orDie)
  const member = yield* AccessMemberApi.clientInProcess.pipe(Effect.provideContext(models.access))
  const server = yield* AccessServerApi.clientInProcess.pipe(Effect.provideContext(models.access))
  yield* server
    .AddMember(
      AddMember.Command.make({
        organizationId: hal.organizationId,
        memberId: ivy.memberId,
        by: hal.memberId,
        userId: ivy.userId,
        role: "editor"
      }),
      as(hal)
    )
    .pipe(Effect.orDie)
  yield* memory.control.drain
  return { member, control: memory.control }
})

describe("the access model on the model's Worker", () => {
  it.live(
    "refuses a change of role and an audit read sent with no session",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { member } = yield* hosted()
      const refused = yield* member.ChangeRole(ivyMadeAdmin).pipe(Effect.flip, Effect.orDie)
      expect(refused).toBeInstanceOf(NotSignedIn)
      const audit = yield* member.AuditTrail({ reader: O.none() }).pipe(Effect.flip, Effect.orDie)
      expect(audit).toBeInstanceOf(NotSignedIn)
    })
  )

  it.live(
    "refuses an editor's change of role, naming the role it needs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { member } = yield* hosted()
      const refused = yield* member
        .ChangeRole(
          ChangeRole.Command.make({
            organizationId: ana.organizationId,
            memberId: ana.memberId,
            by: ana.memberId,
            role: "editor"
          }),
          as(ana)
        )
        .pipe(Effect.flip, Effect.orDie)
      expect(refused).toBeInstanceOf(NotPermitted)
      expect(refused).toMatchObject({ required: "admin", held: "editor" })
    })
  )

  it.effect(
    "reads an admin's change of role back once MemberRows wrote it, and not before",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { member, control } = yield* hosted()
      const receipt = yield* member.ChangeRole(ivyMadeAdmin, as(hal)).pipe(Effect.orDie)
      // Nothing is delivered until the host is drained, so a read that waits for the change is still waiting when
      // the test clock passes its window.
      // The change commits to the member and to its organization: the read waits for every commit of the receipt.
      const early = yield* member
        .People({}, { ...as(hal), atLeast: receipt.commits })
        .pipe(Effect.timeoutOption("200 millis"), Effect.orDie, Effect.forkChild)
      yield* TestClock.adjust("200 millis")
      const answered = yield* Fiber.join(early)
      assertNone(answered)
      yield* control.drain
      const people = yield* member.People({}, { ...as(hal), atLeast: receipt.commits }).pipe(Effect.orDie)
      expect(A.map(people, (person) => [person.memberId, person.role])).toEqual([
        [hal.memberId, "admin"],
        [ivy.memberId, "admin"]
      ])
      const trail = yield* member
        .AuditTrail({ reader: O.none() }, { ...as(hal), atLeast: receipt.commits })
        .pipe(Effect.orDie)
      expect(A.head(trail).pipe(O.map((line) => line.action))).toEqual(O.some("ChangedRole"))
    })
  )

  it.live(
    "answers each reader with their own organization's people and lines only",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { member, control } = yield* hosted()
      yield* member.ChangeRole(ivyMadeAdmin, as(hal)).pipe(Effect.orDie)
      yield* control.drain
      const people = yield* member.People({}, as(ana)).pipe(Effect.orDie)
      expect(A.map(people, (person) => person.memberId)).toEqual([ana.memberId])
      const trail = yield* member.AuditTrail({ reader: O.none() }, as(ana)).pipe(Effect.orDie)
      expect(A.every(trail, (line) => line.organizationId === ana.organizationId)).toBe(true)
      expect(A.some(trail, (line) => line.action === "ChangedRole")).toBe(false)
    })
  )
})
