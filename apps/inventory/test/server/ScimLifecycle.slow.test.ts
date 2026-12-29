import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import { assert, expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as HttpClient from "effect/http/HttpClient"

import * as InMemoryPlatform from "@alchemy.run/domain/InMemory"
import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2"
import type { SCIMOptions } from "@better-auth/scim"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import { BetterAuthSettings } from "@beep/better-auth/BetterAuthConfig"
import { D1, D1Binding } from "@beep/d1/D1"
import { temporaryPostgres } from "@beep/postgres/TemporaryPostgres"
import { UnknownValue } from "@beep/schema/Wire"

import { AuditTrail } from "@inventory/access-contract/Activity/AuditTrail.read"
import { DirectoryChangeRefused } from "@inventory/access-contract/People/HeldDirectoryChange.rejection"
import { OrganizationSetUp } from "@inventory/access-contract/People/OrganizationSetUp.read"
import {
  HeldDirectoryChange,
  HeldDirectoryKey
} from "@inventory/access-contract/People/values/HeldDirectoryChange.value"
import { AccessMemoryRef } from "@inventory/access-domain/AccessState.memory"
import { HeldDirectoryChanges } from "@inventory/access-domain/People/HeldDirectoryChanges.port"
import type { MemberCommandsShape, Sent } from "@inventory/access-domain/People/MemberCommands.port"
import { MemberCommands } from "@inventory/access-domain/People/MemberCommands.port"
import { PeopleStore } from "@inventory/access-domain/People/PeopleStore.port"
import { directoryLink, directoryRecords, linkedDirectory } from "@inventory/access-host/DirectoryHandoff"
import { heldDirectoryChanges } from "@inventory/access-host/HeldDirectoryChanges"
import { AccessAdaptersD1, AccessLive, accessServices } from "@inventory/access-host/Host"
import { MemberDirectoryD1 } from "@inventory/access-host/MemberDirectoryD1"
import { SessionIdentityLive } from "@inventory/access-host/SessionIdentity"
import { SessionLookupLive } from "@inventory/access-host/SessionLookup"
import { testAccountPassword } from "@inventory/access-host/TestAccounts"
import {
  postgresDatabaseOver,
  trialAdapterOptions,
  trialBrowserDatabase,
  trialDatabase
} from "@inventory/access-host/TrialPostgres"
import { trialSignIn } from "@inventory/access-host/TrialSignIn"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CurrentActor } from "@inventory/kernel/Actor"
import { MemberId, OrganizationId, RequestId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { HostedModel } from "@inventory/model-app/HostedModel"

import { StoredFoundingAsked, adminRoute } from "../../src/api/Founding.contract.ts"
import { AddressLimit } from "../../src/server/AddressLimit.service.ts"
import { makeApp, toServe } from "../../src/server/App.layer.ts"
import { modelsOnD1 } from "../../src/server/Models.service.ts"
import {
  ModelsInMemory,
  SeededAccounts,
  TestDatabase,
  noNetwork,
  settingsLayer,
  testOrigin,
  testSettings
} from "./support/app.ts"
import { seedLegacyCatalog } from "./support/scim/legacy.ts"
import { applyTrialMigrations } from "./support/scim/migrations.ts"
import { modelTransport } from "./support/scim/model.ts"
import { trialOptions } from "./support/scim/options.ts"
import { upgradeTrialAccounts } from "./support/scim/upgrade.ts"

const coreUser = "urn:ietf:params:scim:schemas:core:2.0:User"
const coreGroup = "urn:ietf:params:scim:schemas:core:2.0:Group"
const patch = "urn:ietf:params:scim:api:messages:2.0:PatchOp"
const draftId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c63")

const cookieOf = (response: Response): string =>
  A.join(
    A.map(response.headers.getSetCookie(), (line) => A.headNonEmpty(Str.split(line, ";"))),
    "; "
  )

const sendScim = Effect.fnUntraced(function* (input: {
  readonly serve: (request: Request) => Effect.Effect<Response>
  readonly credential: string
  readonly method: "GET" | "POST" | "PATCH" | "DELETE"
  readonly path: string
  readonly resource: O.Option<unknown>
}): Effect.fn.Return<Response, S.SchemaError> {
  const encoded = yield* O.map(input.resource, UnknownValue.FromJson.encodeEffect).pipe(Effect.transposeOption)
  return yield* input.serve(
    new Request(testOrigin + "/api/auth/scim/v2/" + input.path, {
      method: input.method,
      headers: {
        authorization: "Bearer " + input.credential,
        accept: "application/scim+json",
        "content-type": "application/scim+json"
      },
      ...R.getSomes({ body: encoded })
    })
  )
})

class ScimResource extends S.Opaque<ScimResource, { readonly brand: unique symbol }>()(S.Struct({ id: S.String })) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

// The model writer of the review's last check: the organization is founded and nobody is listed after an act.
const foundedAlready: MemberCommandsShape["founded"] = () => Effect.succeed(true)
const nobodyListed: MemberCommandsShape["people"] = () => Effect.succeed([])

const prairieMembership = Effect.fnUntraced(function* (): Effect.fn.Return<
  { readonly userId: string | null; readonly role: string; readonly removedAt: string | null },
  never,
  D1Binding
> {
  const source = yield* D1Binding
  const row = yield* Effect.promise(() =>
    source
      .prepare("SELECT userId, role, removedAt FROM member WHERE id='mem_dana'")
      .first<{ readonly userId: string | null; readonly role: string; readonly removedAt: string | null }>()
  )
  assert.isNotNull(row)
  return row
})

layer(Layer.mergeAll(TestDatabase, SeededAccounts, NodeFileSystem.layer))(
  "the rest of the directory lifecycle",
  (it) => {
    it.effect(
      "holds directory changes until confirmation and uses the organization’s People writer",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | S.SchemaError | Effect.Error<typeof temporaryPostgres>,
        D1Binding | FileSystem.FileSystem | Scope.Scope
      > {
        const source = yield* D1Binding
        const pool = yield* temporaryPostgres
        yield* applyTrialMigrations(pool)
        yield* upgradeTrialAccounts(pool)
        yield* seedLegacyCatalog(source)
        const credential = SecureRandom.uuidV4Unsafe()
        const db = trialDatabase(pool)
        yield* Effect.promise(() =>
          db.insert(directoryLink).values({
            id: "prairie-staff-1",
            connectionId: "prairie-directory",
            organizationId: "org_prairie",
            externalId: "employee-1",
            userId: "usr_dana",
            memberId: "mem_dana",
            actorId: "mem_directory",
            active: true,
            desiredRole: "admin",
            revision: 0,
            applied: 0
          })
        )
        const reviewStore = heldDirectoryChanges(Effect.succeed(pool))
        const settings = settingsLayer({ ...testSettings, AUTH_OPERATOR_EMAILS: "priya@example-works.test" })
        const memory = yield* Effect.clockWith((clock) =>
          Effect.sync(() => InMemoryPlatform.make({ now: () => clock.currentTimeMillisUnsafe() }))
        )
        const site = yield* Effect.acquireRelease(
          Effect.sync(() =>
            toServe(
              makeApp({
                access: (build) =>
                  accessServices(build).pipe(Layer.provideMerge(Layer.merge(AccessAdaptersD1, reviewStore))),
                database: D1.layer({ db: source }),
                identity: SessionIdentityLive,
                sessions: SessionLookupLive,
                models: modelsOnD1({ platform: memory.layer }),
                production: false,
                docs: false,
                http: noNetwork,
                limit: AddressLimit.open,
                auth: trialSignIn({
                  pluginRoutes: false,
                  challenge: O.none(),
                  d1: source,
                  connection: Effect.succeed(pool),
                  production: false,
                  credential: Redacted.make(credential),
                  delivery: O.none()
                })
              }).pipe(Layer.provide(settings))
            )
          ),
          (server) => server.dispose
        )
        const authed = (request: {
          readonly path: string
          readonly cookie: string
          readonly method: "GET" | "POST"
          readonly body: O.Option<string>
        }) =>
          site.serve(
            new Request(testOrigin + request.path, {
              method: request.method,
              headers: {
                cookie: request.cookie,
                origin: testOrigin,
                "content-type": "application/json",
                "sec-fetch-site": "same-origin"
              },
              ...R.getSomes({ body: request.body })
            })
          )
        const signInWith = Effect.fnUntraced(function* (email: string): Effect.fn.Return<Response, S.SchemaError> {
          const credentials = yield* UnknownValue.FromJson.encodeEffect({ email, password: testAccountPassword })
          return yield* authed({
            path: "/api/auth/sign-in/email",
            cookie: "",
            method: "POST",
            body: O.some(credentials)
          })
        })
        const signIn = () => signInWith("dana@example-works.test")
        const identity = (cookie: string) =>
          authed({ path: "/api/v1/identity/me", cookie, method: "GET", body: O.none() })
        const signed = yield* signIn()
        expect(signed.status).toBe(200)
        const prairieCookie = cookieOf(signed)
        const northlineSigned = yield* signIn()
        expect(northlineSigned.status).toBe(200)
        const northlineCookie = cookieOf(northlineSigned)
        const switched = yield* authed({
          path: "/api/auth/organization/set-active",
          cookie: northlineCookie,
          method: "POST",
          body: O.some('{"organizationId":"org_northline"}')
        })
        expect(switched.status).toBe(200)
        const send = (request: {
          readonly method: "GET" | "POST" | "PATCH" | "DELETE"
          readonly path: string
          readonly resource: O.Option<unknown>
        }) =>
          sendScim({
            serve: site.serve,
            credential,
            method: request.method,
            path: request.path,
            resource: request.resource
          })
        const created = yield* send({
          method: "POST",
          path: "Users",
          resource: O.some({
            schemas: [coreUser],
            externalId: "employee-1",
            userName: "directory-user@example.test",
            emails: [{ value: "directory-user@example.test", primary: true }]
          })
        })
        expect(created.status).toBe(201)
        const createdBody: unknown = yield* Effect.promise(() => created.json())
        const person = yield* ScimResource.decodeUnknownEffect(createdBody)
        const userPath = "Users/" + person.id
        const held = yield* identity(prairieCookie)
        expect(held.status).toBe(200)
        const grouped = yield* send({
          method: "POST",
          path: "Groups",
          resource: O.some({
            schemas: [coreGroup],
            externalId: "inventory-viewers",
            displayName: "Inventory viewers",
            members: [{ value: person.id }]
          })
        })
        expect(grouped.status).toBe(201)
        const groupedBody: unknown = yield* Effect.promise(() => grouped.json())
        const group = yield* ScimResource.decodeUnknownEffect(groupedBody)
        const groupPath = "Groups/" + group.id
        const viewer = yield* identity(prairieCookie)
        expect(viewer.status).toBe(200)
        const viewerBody: unknown = yield* Effect.promise(() => viewer.json())
        expect(viewerBody).toMatchObject({ id: "mem_dana", organizationId: "org_prairie", role: "admin" })
        const listHeld = (cookie: string) =>
          authed({ path: "/api/v1/people/directory-changes", cookie, method: "GET", body: O.none() })
        const pending = yield* listHeld(prairieCookie)
        expect(pending.status).toBe(200)
        const readHeld = (response: Response) =>
          Effect.promise(() => response.json()).pipe(
            Effect.flatMap(S.decodeUnknownEffect(S.Array(HeldDirectoryChange)))
          )
        const first = yield* readHeld(pending)
        expect(first).toMatchObject([{ kind: "ViewerGrant", memberId: "mem_dana", role: "viewer" }])
        // Dana is a viewer of Northline: she reads no held changes there.
        const northlineHeld = yield* listHeld(northlineCookie)
        expect(northlineHeld.status).toBe(200)
        const northlineChanges = yield* readHeld(northlineHeld)
        expect(northlineChanges).toEqual([])
        const renamed = yield* send({
          method: "PATCH",
          path: groupPath,
          resource: O.some({
            schemas: [patch],
            Operations: [{ op: "replace", path: "displayName", value: "Prairie viewers" }]
          })
        })
        expect(renamed.status).toBe(200)
        const renamedBody: unknown = yield* Effect.promise(() => renamed.json())
        expect(renamedBody).toMatchObject({ id: group.id, displayName: "Prairie viewers" })
        const removedMember = yield* send({
          method: "PATCH",
          path: groupPath,
          resource: O.some({
            schemas: [patch],
            Operations: [{ op: "remove", path: "members", value: [{ value: person.id }] }]
          })
        })
        expect(removedMember.status).toBe(200)
        const me1 = yield* identity(prairieCookie)
        expect(me1.status).toBe(200)
        const membership1 = yield* prairieMembership()
        expect(membership1).toMatchObject({ userId: "usr_dana", role: "admin", removedAt: null })
        const addedMember = yield* send({
          method: "PATCH",
          path: groupPath,
          resource: O.some({
            schemas: [patch],
            Operations: [{ op: "add", path: "members", value: [{ value: person.id }] }]
          })
        })
        expect(addedMember.status).toBe(200)
        const me2 = yield* identity(prairieCookie)
        expect(me2.status).toBe(200)
        const deletedGroup = yield* send({ method: "DELETE", path: groupPath, resource: O.none() })
        expect(deletedGroup.status).toBe(204)
        const me3 = yield* identity(prairieCookie)
        expect(me3.status).toBe(200)
        const restoredGroup = yield* send({
          method: "POST",
          path: "Groups",
          resource: O.some({
            schemas: [coreGroup],
            externalId: "inventory-viewers",
            displayName: "Inventory viewers",
            members: [{ value: person.id }]
          })
        })
        expect(restoredGroup.status).toBe(201)
        const me4 = yield* identity(prairieCookie)
        expect(me4.status).toBe(200)
        const heldBefore = yield* listHeld(prairieCookie)
        const beforeDeactivation = yield* readHeld(heldBefore)
        const oldGrant = A.findFirst(beforeDeactivation, HeldDirectoryChange.guards.ViewerGrant)
        const oldGrantFound = yield* Effect.fromOption(oldGrant).pipe(Effect.orDie)
        const deactivated = yield* send({
          method: "PATCH",
          path: userPath,
          resource: O.some({ schemas: [patch], Operations: [{ op: "replace", path: "active", value: false }] })
        })
        expect(deactivated.status).toBe(200)
        const me5 = yield* identity(prairieCookie)
        expect(me5.status).toBe(200)
        const me6 = yield* identity(northlineCookie)
        expect(me6.status).toBe(200)
        const membership2 = yield* prairieMembership()
        expect(membership2).toEqual(membership1)
        const heldNow = yield* listHeld(prairieCookie)
        const changes = yield* readHeld(heldNow)
        expect(changes).toHaveLength(1)
        const removal = A.findFirst(changes, HeldDirectoryChange.guards.Deactivation)
        const removalFound = yield* Effect.fromOption(removal).pipe(Effect.orDie)
        expect(removalFound.key.revision).toBeGreaterThan(oldGrantFound.key.revision)
        const decide = Effect.fnUntraced(function* (input: {
          readonly action: "confirm" | "dismiss"
          readonly cookie: string
          readonly key: HeldDirectoryKey
        }): Effect.fn.Return<Response, S.SchemaError> {
          const payload = yield* UnknownValue.FromJson.encodeEffect(input.key)
          return yield* authed({
            path: "/api/v1/people/directory-changes/" + input.action,
            cookie: input.cookie,
            method: "POST",
            body: O.some(payload)
          })
        })
        for (const action of ["confirm", "dismiss"] as const) {
          const stale = yield* decide({ action, cookie: prairieCookie, key: oldGrantFound.key })
          expect(stale.status).toBe(409)
          const reason = yield* Effect.promise(() => stale.json()).pipe(
            Effect.flatMap(DirectoryChangeRefused.decodeUnknownEffect)
          )
          expect(reason.reason).toBe("A newer directory change replaced this one.")
        }
        const previous = yield* Effect.promise(() =>
          pool.query(
            'SELECT state FROM "heldDirectoryChange" WHERE "organizationId"=$1 AND "linkId"=$2 AND revision=$3',
            ["org_prairie", oldGrantFound.key.linkId, oldGrantFound.key.revision]
          )
        )
        expect(previous.rows).toEqual([{ state: "Superseded" }])
        expect((yield* decide({ action: "confirm", cookie: northlineCookie, key: removalFound.key })).status).toBe(403)
        // A confirmation that began and failed before it was recorded may have changed access, so it is not dismissed.
        const markBegun = (by: string | null) =>
          Effect.promise(() =>
            pool.query(
              'UPDATE "heldDirectoryChange" SET "confirmingBy"=$4 WHERE "organizationId"=$1 AND "linkId"=$2 AND revision=$3',
              ["org_prairie", removalFound.key.linkId, removalFound.key.revision, by]
            )
          )
        yield* markBegun("mem_marcus")
        const begun = yield* decide({ action: "dismiss", cookie: prairieCookie, key: removalFound.key })
        expect(begun.status).toBe(409)
        const begunReason = yield* Effect.promise(() => begun.json()).pipe(
          Effect.flatMap(DirectoryChangeRefused.decodeUnknownEffect)
        )
        expect(begunReason.reason).toBe(
          "A confirmation of this change began and may have changed access. Confirm it again to finish."
        )
        yield* markBegun(null)
        // Nobody has set up Prairie yet: the confirmation says so, changes nothing and leaves the change held.
        const early = yield* decide({ action: "confirm", cookie: prairieCookie, key: removalFound.key })
        expect(early.status).toBe(409)
        const earlyReason = yield* Effect.promise(() => early.json()).pipe(
          Effect.flatMap(DirectoryChangeRefused.decodeUnknownEffect)
        )
        expect(earlyReason.reason).toBe("People can be changed once an operator has set up this organization.")
        const stillHeld = yield* listHeld(prairieCookie).pipe(Effect.flatMap(readHeld))
        expect(A.map(stillHeld, (change) => change.key)).toEqual([removalFound.key])
        expect((yield* decide({ action: "dismiss", cookie: prairieCookie, key: removalFound.key })).status).toBe(204)
        const afterDismiss = yield* listHeld(prairieCookie)
        expect(afterDismiss.status).toBe(200)
        const leftAfterDismiss = yield* readHeld(afterDismiss)
        expect(leftAfterDismiss).toEqual([])
        const membershipKept = yield* prairieMembership()
        expect(membershipKept).toEqual(membership1)
        const reactivated = yield* send({
          method: "PATCH",
          path: userPath,
          resource: O.some({ schemas: [patch], Operations: [{ op: "replace", path: "active", value: true }] })
        })
        expect(reactivated.status).toBe(200)
        const returned = yield* signIn()
        expect(returned.status).toBe(200)
        const returnedCookie = cookieOf(returned)
        const again = yield* identity(returnedCookie)
        expect(again.status).toBe(200)
        const againBody: unknown = yield* Effect.promise(() => again.json())
        expect(againBody).toMatchObject({ id: "mem_dana", organizationId: "org_prairie", role: "admin" })
        const membership3 = yield* prairieMembership()
        expect(membership3).toEqual(membership1)
        const transport = yield* modelTransport({
          database: D1.layer({ db: source }),
          settings,
          auth: postgresDatabaseOver(trialBrowserDatabase({ pool, binding: source })),
          directory: MemberDirectoryD1
        })
        const readModel = CatalogMemberApi.clientHttp(
          "http://model" + HostedModel.memberPath("catalog") + "/mem_dana"
        ).pipe(
          Effect.provideService(HttpClient.HttpClient, transport),
          Effect.flatMap((client) =>
            client.MySteps({ importId: draftId }, { headers: R.singleton("cookie", returnedCookie), atLeast: [] })
          )
        )
        yield* Effect.orDie(readModel)
        const deleted = yield* send({ method: "DELETE", path: userPath, resource: O.none() })
        expect(deleted.status).toBe(204)
        const me7 = yield* identity(returnedCookie)
        expect(me7.status).toBe(200)
        expect((yield* identity(northlineCookie)).status).toBe(200)
        yield* Effect.orDie(readModel)
        const services = yield* Layer.build(
          Layer.mergeAll(
            reviewStore,
            PeopleStore.memory.pipe(Layer.provide(AccessMemoryRef.seeded())),
            SecureRandom.layerWebCrypto
          )
        )
        const review = Context.get(services, HeldDirectoryChanges)
        const store = Context.get(services, PeopleStore)
        const random = Context.get(services, SecureRandom.SecureRandom)
        const actor = yield* S.decodeUnknownEffect(Member)(againBody)
        const acted: Array<unknown> = []
        const record = (act: { readonly command: unknown; readonly commandId: string | undefined }) =>
          Effect.sync(() => {
            acted.push(act)
            return []
          })
        const commands = MemberCommands.of({
          founded: foundedAlready,
          add: Effect.fn("MemberCommands.add")(function* ({
            command,
            commandId
          }: Sent<unknown>): Effect.fn.Return<Parameters<MemberCommandsShape["people"]>[0]> {
            return yield* record({ command, commandId })
          }),
          remove: Effect.fn("MemberCommands.remove")(function* ({
            command,
            commandId
          }: Sent<unknown>): Effect.fn.Return<Parameters<MemberCommandsShape["people"]>[0]> {
            return yield* record({ command, commandId })
          }),
          changeRole: Effect.fn("MemberCommands.changeRole")(function* ({
            command,
            commandId
          }: Sent<unknown>): Effect.fn.Return<Parameters<MemberCommandsShape["people"]>[0]> {
            return yield* record({ command, commandId })
          }),
          people: nobodyListed
        })
        const asAdmin = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
          effect.pipe(
            Effect.provideService(CurrentActor, actor),
            Effect.provideService(MemberCommands, commands),
            Effect.provideService(PeopleStore, store),
            Effect.provideService(SecureRandom.SecureRandom, random)
          )
        const heldAtEnd = yield* asAdmin(review.list).pipe(Effect.orDie)
        const recorded = A.findLast(heldAtEnd, HeldDirectoryChange.guards.Deactivation)
        const recordedFound = yield* Effect.fromOption(recorded).pipe(Effect.orDie)
        yield* asAdmin(review.confirm(recordedFound.key)).pipe(Effect.orDie)
        yield* asAdmin(review.confirm(recordedFound.key)).pipe(Effect.orDie)
        expect(acted).toEqual([
          {
            command: expect.objectContaining({
              organizationId: "org_prairie",
              by: actor.id,
              memberId: "mem_dana",
              userId: "usr_dana"
            }),
            commandId: expect.any(String)
          }
        ])
        // A later held reactivation carries a stable fresh ID and the new grant.
        const next = { linkId: recordedFound.key.linkId, revision: recordedFound.key.revision + 1 }
        yield* Effect.promise(() =>
          pool.query('UPDATE "directoryLink" SET revision=$1, active=true WHERE id=$2 AND "organizationId"=$3', [
            next.revision,
            next.linkId,
            actor.organizationId
          ])
        )
        const reactivation = HeldDirectoryChange.cases.Reactivation.make({
          key: HeldDirectoryKey.make(next),
          organizationId: recordedFound.organizationId,
          memberId: recordedFound.memberId,
          userId: recordedFound.userId,
          name: recordedFound.name,
          arrivedAt: recordedFound.arrivedAt,
          newMemberId: MemberId.make("mem_dana_returned"),
          role: O.some("viewer")
        })
        yield* review.hold(reactivation).pipe(Effect.orDie)
        yield* asAdmin(review.confirm(reactivation.key)).pipe(Effect.orDie)
        expect(acted[1]).toMatchObject({
          command: {
            organizationId: "org_prairie",
            by: actor.id,
            memberId: "mem_dana_returned",
            userId: "usr_dana",
            role: "viewer"
          },
          commandId: expect.any(String)
        })
        const northlineMembership = yield* Effect.promise(() =>
          source.prepare("SELECT userId, role, removedAt FROM member WHERE id='mem_dana_northline'").first()
        )
        expect(northlineMembership).toEqual({ userId: "usr_dana", role: "viewer", removedAt: null })
        const membership4 = yield* prairieMembership()
        expect(membership4).toEqual(membership1)
        yield* Effect.promise(() =>
          db.insert(directoryLink).values({
            id: "prairie-staff-2",
            connectionId: "prairie-directory",
            organizationId: "org_prairie",
            externalId: "employee-2",
            userId: "usr_marcus",
            memberId: "mem_marcus",
            actorId: "mem_directory",
            active: true,
            desiredRole: null,
            revision: 0,
            applied: 0
          })
        )
        const marcusCreated = yield* send({
          method: "POST",
          path: "Users",
          resource: O.some({
            schemas: [coreUser],
            externalId: "employee-2",
            userName: "directory-marcus@example.test",
            emails: [{ value: "directory-marcus@example.test", primary: true }]
          })
        })
        expect(marcusCreated.status).toBe(201)
        const marcus = yield* Effect.promise(() => marcusCreated.json()).pipe(
          Effect.flatMap(ScimResource.decodeUnknownEffect)
        )
        const viewerGroup = yield* Effect.promise(() => restoredGroup.json()).pipe(
          Effect.flatMap(ScimResource.decodeUnknownEffect)
        )
        const granted = yield* send({
          method: "PATCH",
          path: "Groups/" + viewerGroup.id,
          resource: O.some({
            schemas: [patch],
            Operations: [{ op: "add", path: "members", value: [{ value: marcus.id }] }]
          })
        })
        expect(granted.status).toBe(200)
        // Every queued delivery has run: `MemberRows` has written what the commands before it recorded.
        const settled = Effect.yieldNow.pipe(
          Effect.andThen(memory.control.idle),
          Effect.repeat({ until: (done) => done })
        )
        const operator = yield* signInWith("priya@example-works.test")
        const asked = yield* StoredFoundingAsked.encodeEffect(
          StoredFoundingAsked.make({
            organizationId: OrganizationId.make("org_prairie"),
            idempotencyKey: RequestId.make(SecureRandom.uuidV4Unsafe())
          })
        ).pipe(Effect.flatMap(UnknownValue.FromJson.encodeEffect))
        const founded = yield* authed({
          path: adminRoute,
          cookie: cookieOf(operator),
          method: "POST",
          body: O.some(asked)
        })
        expect(founded.status).toBe(201)
        const linked = yield* authed({
          path: "/api/v1/people",
          cookie: prairieCookie,
          method: "POST",
          body: O.some('{"email":"marcus@example-works.test","role":"admin"}')
        })
        expect(linked.status).toBe(200)
        const joined: unknown = yield* Effect.promise(() => linked.json())
        expect(joined).toMatchObject({ success: { memberId: "mem_marcus", role: "admin" } })
        yield* settled
        const writePath = yield* authed({
          path: "/api/v1/people/set-up",
          cookie: prairieCookie,
          method: "GET",
          body: O.none()
        })
        expect(writePath.status).toBe(200)
        const path = yield* Effect.promise(() => writePath.json())
        expect(path).toEqual(OrganizationSetUp.cases.SetUp.make({}))
        const confirmMarcus = Effect.fnUntraced(function* (
          kind: HeldDirectoryChange["kind"]
        ): Effect.fn.Return<void, S.SchemaError> {
          const listed = yield* listHeld(prairieCookie)
          const held = yield* readHeld(listed)
          expect(held).toHaveLength(1)
          const current = A.findFirst(held, (change) => change.kind === kind && change.userId === "usr_marcus")
          const currentFound = yield* Effect.fromOption(current).pipe(Effect.orDie)
          const confirmed = yield* decide({ action: "confirm", cookie: prairieCookie, key: currentFound.key })
          expect(confirmed.status).toBe(204)
          yield* settled
        })
        yield* confirmMarcus("ViewerGrant")
        const activeMarcus = () =>
          Effect.promise(() =>
            source
              .prepare(
                "SELECT id, role FROM member WHERE organizationId='org_prairie' AND userId='usr_marcus' AND removedAt IS NULL"
              )
              .first()
          )
        const viewerMarcus = yield* activeMarcus()
        expect(viewerMarcus).toEqual({ id: "mem_marcus", role: "viewer" })
        const setMarcusActive = (active: boolean) =>
          send({
            method: "PATCH",
            path: "Users/" + marcus.id,
            resource: O.some({ schemas: [patch], Operations: [{ op: "replace", path: "active", value: active }] })
          })
        expect((yield* setMarcusActive(false)).status).toBe(200)
        yield* confirmMarcus("Deactivation")
        const removedMarcus = yield* activeMarcus()
        expect(removedMarcus).toBeNull()
        expect((yield* setMarcusActive(true)).status).toBe(200)
        yield* confirmMarcus("Reactivation")
        const returnedMarcus = yield* activeMarcus()
        expect(returnedMarcus).toEqual({ id: expect.any(String), role: "viewer" })
        expect(returnedMarcus).not.toMatchObject({ id: "mem_marcus" })
        const activity = yield* authed({
          path: "/api/v1/activity",
          cookie: prairieCookie,
          method: "GET",
          body: O.none()
        })
        expect(activity.status).toBe(200)
        const lines = yield* Effect.promise(() => activity.json()).pipe(
          Effect.flatMap(S.decodeUnknownEffect(AuditTrail))
        )
        expect(lines).toEqual(
          expect.arrayContaining(
            A.map(["ChangedRole", "RemovedPerson", "AddedPerson"], (action) =>
              expect.objectContaining({
                action,
                actorId: "mem_dana",
                actorName: "Dana Whitfield",
                detail: expect.stringContaining("Marcus Oyelaran")
              })
            )
          )
        )
      }, Effect.scoped),
      120000
    )

    it.effect(
      "refuses a second directory for the same organization and isolates another",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        PlatformError.PlatformError | S.SchemaError | Effect.Error<typeof temporaryPostgres>,
        D1Binding | FileSystem.FileSystem | Scope.Scope
      > {
        const pool = yield* temporaryPostgres
        yield* applyTrialMigrations(pool)
        yield* upgradeTrialAccounts(pool)
        const prairie = SecureRandom.uuidV4Unsafe()
        const second = SecureRandom.uuidV4Unsafe()
        const northline = SecureRandom.uuidV4Unsafe()
        const db = trialDatabase(pool)
        yield* Effect.promise(() =>
          db.insert(directoryLink).values({
            id: "prairie-staff-1",
            connectionId: "prairie-directory",
            organizationId: "org_prairie",
            externalId: "employee-1",
            userId: "usr_dana",
            memberId: "mem_dana",
            actorId: "mem_directory",
            active: true,
            desiredRole: "admin",
            revision: 0,
            applied: 0
          })
        )
        const directory: SCIMOptions = {
          ...linkedDirectory,
          connections: [
            {
              id: "prairie-directory",
              provisioningDomainId: "org_prairie",
              credentials: [{ type: "bearer", id: "primary", token: prairie }]
            },
            {
              id: "prairie-directory-2",
              provisioningDomainId: "org_prairie",
              credentials: [{ type: "bearer", id: "primary", token: second }]
            },
            {
              id: "northline-directory",
              provisioningDomainId: "org_northline",
              credentials: [{ type: "bearer", id: "primary", token: northline }]
            }
          ]
        }
        const secret = Redacted.make(testSettings.BETTER_AUTH_SECRET)
        const adapter = drizzleAdapter(db, trialAdapterOptions)
        const settings = settingsLayer(testSettings)
        const site = yield* Effect.acquireRelease(
          Effect.sync(() =>
            toServe(
              makeApp({
                access: AccessLive,
                database: TestDatabase,
                identity: SessionIdentityLive,
                sessions: SessionLookupLive,
                models: ModelsInMemory,
                production: false,
                docs: false,
                http: noNetwork,
                limit: AddressLimit.open,
                auth: BetterAuth.layer(
                  BetterAuthSettings.make({
                    secret: O.some(secret),
                    publicUrl: O.some(new URL(testOrigin)),
                    production: false
                  }),
                  (resolved) => {
                    const options = trialOptions({
                      database: adapter,
                      secret: resolved.secret,
                      baseURL: resolved.baseURL,
                      directory
                    })
                    return Struct.omit({ ...options, plugins: [...options.plugins, directoryRecords] }, [
                      "database",
                      "secret"
                    ])
                  }
                ).pipe(Layer.provide(postgresDatabaseOver(adapter)))
              }).pipe(Layer.provide(settings))
            )
          ),
          (server) => server.dispose
        )
        const user = {
          schemas: [coreUser],
          externalId: "employee-1",
          userName: "directory-user@example.test",
          emails: [{ value: "directory-user@example.test", primary: true }]
        }
        const refused = yield* sendScim({
          serve: site.serve,
          credential: second,
          method: "POST",
          path: "Users",
          resource: O.some(user)
        })
        expect(refused.status).toBe(403)
        const created = yield* sendScim({
          serve: site.serve,
          credential: prairie,
          method: "POST",
          path: "Users",
          resource: O.some(user)
        })
        expect(created.status).toBe(201)
        const createdBody: unknown = yield* Effect.promise(() => created.json())
        const person = yield* ScimResource.decodeUnknownEffect(createdBody)
        const hidden = yield* sendScim({
          serve: site.serve,
          credential: second,
          method: "GET",
          path: "Users/" + person.id,
          resource: O.none()
        })
        expect(hidden.status).toBe(404)
        const otherOrganization = yield* sendScim({
          serve: site.serve,
          credential: northline,
          method: "GET",
          path: "Users/" + person.id,
          resource: O.none()
        })
        expect(otherOrganization.status).toBe(404)
        const unknown = yield* sendScim({
          serve: site.serve,
          credential: "not-a-directory",
          method: "GET",
          path: "Users",
          resource: O.none()
        })
        expect(unknown.status).toBe(401)
      }, Effect.scoped),
      120000
    )
  }
)
