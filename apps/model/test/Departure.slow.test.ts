/**
 * Exercise the operator's coordinator with the host's real APIs and a migrated, isolated D1.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Headers from "effect/http/Headers"
import * as SqlClient from "effect/sql/SqlClient"

import * as Domain from "@alchemy.run/domain"
import { vi } from "vitest"

import { D1Test, D1TestOptions } from "@beep/d1/D1Test"

import { AccessAdminApi } from "@inventory/access-domain/AccessAdmin.api"
import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import { NotAnOperator } from "@inventory/access-domain/Actor/Operator.rejection"
import { Member } from "@inventory/access-domain/Member/Member.aggregate"
import * as MemberJoined from "@inventory/access-domain/Member/events/MemberJoined.event"
import { MemberAccount } from "@inventory/access-domain/MemberAccount/MemberAccount.aggregate"
import * as AccountClaimed from "@inventory/access-domain/MemberAccount/events/AccountClaimed.event"
import * as RemoveOrganization from "@inventory/access-domain/Organization/commands/RemoveOrganization.command"
import * as FoundOrganization from "@inventory/access-domain/People/commands/FoundOrganization.command"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { DepartureRequest } from "@inventory/kernel/OrganizationRecords"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { KnowledgeModelStoresMemory } from "@inventory/knowledge-domain/Knowledge.memory"
import { HostedModels, depart, departureOn, modelsOn, processReceiptKey } from "@inventory/model-app/Models"
import { Allowance } from "@inventory/usage-domain/Allowance/Allowance.aggregate"
import * as CallTaken from "@inventory/usage-domain/Allowance/events/CallTaken.event"

import { catalogueOn, gitCalls } from "../src/CatalogueHistory.host.ts"
import { CatalogTwins, PeopleStillIn } from "./support/binding.ts"

const database = D1Test.layer(
  D1TestOptions.make({
    migrations: new URL("../../inventory/migrations/", import.meta.url),
    seeds: A.map(
      ["organizations", "accounts", "local-memberships"],
      (name) => new URL(`../../inventory/seeds/${name}.sql`, import.meta.url)
    )
  })
)

const sessions = Layer.effect(
  SessionLookup,
  Effect.gen(function* () {
    const existing = yield* SessionLookup
    const verdictOf: SessionLookupShape["verdictOf"] = existing.verdictOf
    const memberNow: SessionLookupShape["memberNow"] = existing.memberNow
    const operatorOf: SessionLookupShape["operatorOf"] = (headers) =>
      Effect.succeed(
        Headers.get(headers, "authorization").pipe(
          O.filter((value) => value === "Bearer test"),
          O.map(() => UserId.make("operator"))
        )
      )
    return SessionLookup.of({ verdictOf, memberNow, operatorOf })
  })
).pipe(Layer.provide(PeopleStillIn))

const repositoryId = "01ARZ3NDEKTSV4RRFFQ69G5FAV"
const lateId = "01ARZ3NDEKTSV4RRFFQ69G5FAW"
const catalogue = vi
  .fn()
  .mockResolvedValueOnce({ repositoryId })
  .mockResolvedValueOnce({ erased: false })
  .mockResolvedValueOnce({ erased: true })
  .mockResolvedValueOnce({ erased: true })
  .mockResolvedValueOnce({ erased: true })
  .mockResolvedValueOnce({ repositoryId: lateId })
  .mockResolvedValueOnce({ erased: true })
const history = catalogueOn(() => ({ catalogue }))

const hosted = Layer.unwrap(
  departureOn({ trial: () => O.none(), history: O.some(history) }).pipe(
    Effect.map((departure) =>
      modelsOn({
        platform: Domain.InMemory,
        sessions,
        departure,
        catalogStores: CatalogTwins,
        accessStores: AccessModelStoresMemory,
        knowledgeStores: KnowledgeModelStoresMemory,
        receipts: processReceiptKey
      })
    )
  )
).pipe(Layer.provideMerge(database))

layer(hosted, { timeout: "60 seconds" })("Operator departure", (it) => {
  it.effect(
    "refuses a bypass, a member, a wrong slug and an active writer before removing just the stored organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      StorageUnavailable,
      HostedModels | Scope.Scope | SqlClient.SqlClient | Effect.Services<ReturnType<typeof departureOn>>
    > {
      const models = yield* HostedModels
      const organizationId = OrganizationId.make("org_prairie")
      const request = DepartureRequest.make({ organizationId, slug: organizationId })
      const headers = Headers.fromInput({ authorization: "Bearer test" })
      const raw = yield* AccessAdminApi.clientInProcess.pipe(Effect.provideContext(models.access))
      const bypass = yield* raw
        .RemoveOrganization(RemoveOrganization.Command.make({ organizationId }), { headers })
        .pipe(Effect.flip, Effect.orDie)
      expect(bypass).toEqual(NotAnOperator.make({}))
      const anonymous = yield* depart({ models, headers: Headers.empty, request })
      expect(anonymous.status).toBe(404)
      const wrong = yield* depart({
        models,
        headers,
        request: DepartureRequest.make({ organizationId, slug: "ORG_PRAIRIE" })
      })
      expect(wrong.status).toBe(409)
      const { records } = yield* Effect.fromOption(models.departure).pipe(Effect.orDie)
      const sql = yield* SqlClient.SqlClient
      const north = OrganizationId.make("org_northline")
      const members = Context.get(models.access, Member)
      const accounts = Context.get(models.access, MemberAccount)
      const imports = Context.get(models.catalog, Import)
      const allowances = Context.get(models.usage, Allowance)
      const person = (id: OrganizationId) => MemberId.make(id === north ? "mem_dana_northline" : "mem_dana")
      const batch = (id: OrganizationId) =>
        ImportId.make(id === north ? "00000000-0000-4000-8000-000000000182" : "00000000-0000-4000-8000-000000000181")
      for (const id of [organizationId, north]) {
        const memberId = person(id)
        yield* members
          .import(
            Member.ref(`${id}/${memberId}`),
            [MemberJoined.Event.make({ organizationId: id, memberId, userId: UserId.make("usr_dana"), role: "admin" })],
            { commandId: `join/${id}` }
          )
          .pipe(Effect.orDie)
        yield* accounts
          .import(MemberAccount.ref(`${id}/usr_dana`), [AccountClaimed.Event.make({ memberId })], {
            commandId: `claim/${id}`
          })
          .pipe(Effect.orDie)
        yield* allowances
          .import(
            Allowance.ref(id),
            [
              CallTaken.Event.make({
                organizationId: id,
                by: memberId,
                purpose: "View",
                day: DateTime.makeUnsafe("2026-11-26")
              })
            ],
            { commandId: `call/${id}` }
          )
          .pipe(Effect.orDie)
        yield* imports
          .import(
            Import.ref(batch(id)),
            [
              ImportStaged.Event.make({
                organizationId: id,
                by: memberId,
                rows: 2,
                columns: "sku=A",
                fileName: "items.csv"
              })
            ],
            { commandId: `stage/${id}` }
          )
          .pipe(Effect.orDie)
        const stream = `WorkItem/${id}/note`
        yield* sql`INSERT INTO teamChannel (organizationId,channelId,setBy,setAt) VALUES (${id},'123456789012345678',${memberId},'2026-12-24T00:00:00.000Z')`.pipe(
          Effect.orDie
        )
        yield* sql`INSERT INTO knowledgeRow (organizationId,projection,stream,seq,state) VALUES (${id},'Notes',${stream},1,'{}')`.pipe(
          Effect.orDie
        )
        yield* sql`INSERT INTO knowledgeProjectionMarker (projection,stream,seq) VALUES ('Notes',${stream},1)`.pipe(
          Effect.orDie
        )
        yield* sql`INSERT INTO knowledgeProposalRow (organizationId,stream,proposalId,state) VALUES (${id},${stream},'idea','{}')`.pipe(
          Effect.orDie
        )
      }
      const rows = (id: OrganizationId) =>
        Effect.all(
          {
            anchor: sql`SELECT * FROM organization WHERE id=${id}`,
            members: sql`SELECT * FROM member WHERE organizationId=${id} ORDER BY id`,
            catalog: sql`SELECT * FROM teamChannel WHERE organizationId=${id}`,
            knowledge: sql`SELECT * FROM knowledgeRow WHERE organizationId=${id}`,
            proposals: sql`SELECT * FROM knowledgeProposalRow WHERE organizationId=${id}`,
            markers: sql`SELECT * FROM knowledgeProjectionMarker WHERE stream=${`WorkItem/${id}/note`}`
          },
          { concurrency: 1 }
        ).pipe(Effect.orDie)
      const states = (id: OrganizationId) =>
        Effect.all(
          {
            member: members.get(`${id}/${person(id)}`),
            claim: accounts.get(`${id}/usr_dana`),
            allowance: allowances.get(id),
            batch: imports.get(batch(id))
          },
          { concurrency: 1 }
        ).pipe(Effect.orDie)
      const survivor = Effect.all(
        {
          data: rows(north),
          state: states(north),
          account: sql`SELECT id,name,email FROM user WHERE id='usr_dana'`.pipe(Effect.orDie),
          addresses:
            sql`SELECT * FROM organizationRecord WHERE organizationId=${north} ORDER BY aggregate,instance`.pipe(
              Effect.orDie
            )
        },
        { concurrency: 1 }
      )
      const before = yield* survivor
      expect(before.account).toHaveLength(1)
      expect(before.addresses).toHaveLength(4)
      expect(before.data.members).toContainEqual(expect.objectContaining({ userId: "usr_dana" }))
      const present = yield* rows(organizationId)
      expect(present.members).toContainEqual(expect.objectContaining({ userId: "usr_dana" }))
      for (const table of R.values(present)) expect(table.length).toBeGreaterThan(0)
      const populated = yield* states(organizationId)
      expect(populated).toMatchObject({
        member: { status: "In" },
        claim: { status: "Held" },
        allowance: { status: "Counting" },
        batch: { status: "Open" }
      })
      const standby = yield* departureOn({ trial: () => O.none(), retainedCopy: true, history: O.none() })
      const refused = depart({ models: { ...models, departure: O.some(standby) }, headers, request })
      const checkpoint = sql`SELECT * FROM organizationDeparture WHERE organizationId=${organizationId}`.pipe(
        Effect.orDie
      )
      const denial = yield* refused
      const untouched = yield* checkpoint
      const retained = yield* rows(organizationId)
      expect(denial.status).toBe(409)
      expect(untouched).toEqual([])
      expect(retained).toEqual(present)
      const send = depart({ models, headers, request })
      const busy = yield* records.write({ organizationId, run: send.pipe(Effect.map((reply) => reply.status)) })
      assertSome(busy, 409)
      const first = yield* send
      expect(first.status).toBe(503)
      const saved = yield* checkpoint
      expect(saved).toHaveLength(1)
      const resumed = yield* refused
      const preserved = yield* checkpoint
      const stillHere = yield* rows(organizationId)
      expect(resumed.status).toBe(409)
      expect(preserved).toEqual(saved)
      expect(stillHere.anchor).toEqual(present.anchor)
      const closed = yield* records.closed(request)
      const page = yield* records.page({ request, aggregate: "Organization" })
      const blocked = yield* records.write({ organizationId, run: Effect.succeed(true) })
      expect(closed).toBe(true)
      expect(page).toMatchObject([{ instance: organizationId }])
      expect(blocked).toEqual(O.none())
      // Fail the first rewrite after the Git purge. The real coordinator must release its
      // lease, answer 503 and allow the same request to finish on a healthy host.
      const rewrite = vi.fn(() => Effect.die(Invariant.make({ message: "Rewrite transport failed" })))
      const usage = Context.add(models.usage, Allowance, { ...allowances, rewrite })
      const failed = yield* depart({ models: { ...models, usage }, headers, request })
      expect(rewrite).toHaveBeenCalledOnce()
      expect(failed.status).toBe(503)
      const retry = yield* send
      expect(retry.status).toBe(202)
      const progress =
        yield* sql`SELECT sum(acknowledged) AS finished FROM organizationRecord WHERE organizationId=${organizationId}`.pipe(
          Effect.orDie
        )
      expect(progress).toEqual([{ finished: 8 }])
      const last = yield* send
      expect(last.status).toBe(200)
      const kept = yield* survivor
      expect(kept).toEqual(before)
      const empty = yield* rows(organizationId)
      for (const table of R.values(empty)) expect(table).toEqual([])
      const erased = yield* states(organizationId)
      expect(erased).toMatchObject({
        member: { status: "Absent" },
        claim: { status: "Free" },
        allowance: { status: "Fresh" },
        batch: { status: "Unstaged" }
      })
      expect(catalogue.mock.calls).toEqual([
        [gitCalls.Locate.make({ organizationId })],
        [gitCalls.Erase.make({ organizationId, repositoryId })],
        [gitCalls.Erase.make({ organizationId, repositoryId })],
        [gitCalls.Erase.make({ organizationId, repositoryId })],
        [gitCalls.Erase.make({ organizationId, repositoryId })],
        [gitCalls.Locate.make({ organizationId })],
        [gitCalls.Erase.make({ organizationId, repositoryId: lateId })]
      ])
      const after = yield* records.write({ organizationId, run: Effect.succeed(true) })
      expect(after).toEqual(O.none())
      const other = yield* records.write({
        organizationId: OrganizationId.make("org_northline"),
        run: Effect.succeed(true)
      })
      assertSome(other, true)
      const repeated = yield* send
      expect(repeated.status).toBe(409)
      const reason = yield* records.reason(request)
      expect(reason.reason).toBe("AlreadyRemoved")
      // Retrying an old operator founding must not bring a deleted id back to life.
      const reused = yield* raw
        .FoundOrganization(
          FoundOrganization.Command.make({
            organizationId,
            name: "Prairie",
            memberId: MemberId.make("new-member"),
            userId: UserId.make("new-account")
          }),
          { headers }
        )
        .pipe(Effect.sandbox, Effect.flip, Effect.orDie)
      expect(reused.reasons.length).toBeGreaterThan(0)
    })
  )
})
