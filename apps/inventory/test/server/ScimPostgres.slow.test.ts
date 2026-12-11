import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import { assert, expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import type * as FileSystem from "effect/FileSystem"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2"
import type { SCIMOptions } from "@better-auth/scim"
import { getSchema } from "better-auth/db"
import { getMigrations } from "better-auth/db/migration"
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api-postgres"
import { getTableColumns } from "drizzle-orm"
import { drizzle } from "drizzle-orm/node-postgres"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import { BetterAuthSettings } from "@beep/better-auth/BetterAuthConfig"
import { UnknownValue } from "@beep/schema/Wire"

import { agentAccess } from "@inventory/access-host/AgentAuth"
import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authPlugins } from "@inventory/access-host/AuthPlugins"
import { AccessLive } from "@inventory/access-host/Host"
import { SessionIdentityLive } from "@inventory/access-host/SessionIdentity"
import { SessionLookupLive } from "@inventory/access-host/SessionLookup"
import { postgresDatabaseOver } from "@inventory/access-host/TrialPostgres"
import * as schema from "@inventory/access-host/TrialSchema"

import { temporaryPostgres } from "../../cli/src/commands/Auth/TemporaryPostgres.resource.ts"
import { AddressLimit } from "../../src/server/AddressLimit.service.ts"
import { makeApp, toServe } from "../../src/server/App.layer.ts"
import { ModelsInMemory, TestDatabase, noNetwork, settingsLayer, testOrigin, testSettings } from "./support/app.ts"
import { trialOptions } from "./support/scim/options.ts"

const coreUser = "urn:ietf:params:scim:schemas:core:2.0:User"
const coreGroup = "urn:ietf:params:scim:schemas:core:2.0:Group"
const patch = "urn:ietf:params:scim:api:messages:2.0:PatchOp"
const userBody = (name: string) => ({ schemas: [coreUser], userName: name, emails: [{ value: name, primary: true }] })

layer(NodeFileSystem.layer)("PostgreSQL SCIM on the site Worker", (it) => {
  it.effect(
    "provisions an organization-scoped directory through the site and rolls back a failed PostgreSQL commit",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | Effect.Error<typeof temporaryPostgres>,
      FileSystem.FileSystem | Scope.Scope
    > {
      const pool = yield* temporaryPostgres
      const [empty, declared] = yield* Effect.all(
        [Effect.promise(() => generateDrizzleJson({})), Effect.promise(() => generateDrizzleJson(schema))],
        { concurrency: 2 }
      )
      const migration = yield* Effect.promise(() => generateMigration(empty, declared))
      yield* Effect.promise(() => pool.query(A.join(migration, "\n")))
      const version = yield* Effect.promise(() => pool.query("SHOW server_version_num"))
      expect(version.rows).toEqual([{ server_version_num: "190000" }])
      const db = drizzle({ client: pool, relations: schema.authRelations })
      const adapter = drizzleAdapter(db, { provider: "pg", transaction: true, camelCase: true, schema })
      const first = SecureRandom.uuidV4Unsafe()
      const second = SecureRandom.uuidV4Unsafe()
      const directory: SCIMOptions = {
        connections: [
          {
            id: "prairie-directory",
            provisioningDomainId: "org_prairie",
            credentials: [{ type: "bearer", id: "primary", token: first }]
          },
          {
            id: "northline-directory",
            provisioningDomainId: "org_northline",
            credentials: [{ type: "bearer", id: "primary", token: second }]
          }
        ],
        projection: {
          roles: {
            map: ({ source }) => (source.displayName === "Editors" ? ["editor"] : []),
            exists: ({ role }) => role === "editor"
          },
          // The plugin persists its scoped role grants. Inventory membership handoff is a separate trial.
          reconcileUser: () => {}
        }
      }
      const secret = Redacted.make(SecureRandom.uuidV4Unsafe())
      // The directory and browser handlers share this database. Check both handlers' stored plugin fields.
      const options = composeAuth({
        rules: trialOptions({ database: pool, secret, baseURL: O.some(testOrigin), directory }),
        store: AuthStore.Enum.Postgres,
        declared: authPlugins({
          agent: agentAccess({ readItems: O.none() }),
          passkeySite: O.some(new URL(testOrigin)),
          challenge: O.none(),
          usernames: O.none(),
          signInCodes: O.none(),
          directory: O.none()
        })
      })
      const requested = getSchema(options)
      const columns = yield* Effect.promise(() =>
        pool.query<{ readonly table_name: string; readonly column_name: string }>(
          "SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public'"
        )
      )
      const actual = HashSet.fromIterable(A.map(columns.rows, (row) => row.table_name + "." + row.column_name))
      const expected = HashSet.fromIterable(
        A.flatMap(R.toEntries(requested), ([table, shape]) =>
          A.map(["id", ...R.keys(shape.fields)], (column) => table + "." + column)
        )
      )
      expect(R.keys(requested)).toHaveLength(36)
      // Inventory owns the account recovery history. Better Auth only declares the fields it reads. Billing is off here,
      // and its subscription table and customer columns are stored whether it is on or not.
      const billing = HashSet.fromIterable([
        "user.stripeCustomerId",
        "organization.stripeCustomerId",
        ...A.map(R.keys(getTableColumns(schema.subscription)), (column) => "subscription." + column)
      ])
      const stored = expected.pipe(
        HashSet.union(billing),
        HashSet.union(
          HashSet.make(
            "user.username",
            "accountRecovery.id",
            "accountRecovery.memberId",
            "accountRecovery.operatorId",
            "accountRecovery.operatorName",
            "accountRecovery.createdAt",
            "operatorActivity.id",
            "operatorActivity.operatorId",
            "operatorActivity.operatorName",
            "operatorActivity.memberId",
            "operatorActivity.memberName",
            "operatorActivity.action",
            "operatorActivity.createdAt"
          )
        )
      )
      expect(Eq.equals(actual, stored)).toBe(true)
      const plan = yield* Effect.promise(() => getMigrations(options, { throwOnUnsafe: false }))
      expect(plan.toBeCreated).toEqual([])
      expect(plan.toBeAdded).toEqual([])
      expect(plan.toBeAddedIndexes).toEqual([])
      expect(plan.schemaProblems).toEqual([])

      const app = makeApp({
        access: AccessLive,
        database: TestDatabase,
        identity: SessionIdentityLive,
        sessions: SessionLookupLive,
        auth: BetterAuth.layer(
          BetterAuthSettings.make({
            secret: O.some(secret),
            publicUrl: O.some(new URL(testOrigin)),
            production: false
          }),
          (resolved) =>
            Struct.omit(
              trialOptions({ database: adapter, secret: resolved.secret, baseURL: resolved.baseURL, directory }),
              ["database", "secret"]
            )
        ).pipe(Layer.provide(postgresDatabaseOver(adapter))),
        models: ModelsInMemory,
        production: false,
        docs: false,
        http: noNetwork,
        limit: AddressLimit.open
      }).pipe(Layer.provide(settingsLayer(testSettings)))
      const site = yield* Effect.acquireRelease(
        Effect.sync(() => toServe(app)),
        (server) => server.dispose
      )
      const request = Effect.fnUntraced(function* ({
        method,
        resource,
        token,
        body
      }: {
        readonly method: string
        readonly resource: string
        readonly token: string
        readonly body?: unknown
      }): Effect.fn.Return<Response, S.SchemaError> {
        const encoded = yield* O.fromUndefinedOr(body).pipe(
          O.map(UnknownValue.FromJson.encodeEffect),
          Effect.transposeOption
        )
        return yield* site.serve(
          new Request(testOrigin + "/api/auth/scim/v2/" + resource, {
            method,
            headers: {
              authorization: "Bearer " + token,
              "content-type": "application/scim+json",
              accept: "application/scim+json"
            },
            ...R.getSomes({ body: encoded })
          })
        )
      })
      const counts = () =>
        Effect.promise(() =>
          pool.query(`
    SELECT (SELECT count(*)::int FROM "user") AS users, (SELECT count(*)::int FROM "scimUser") AS links,
           (SELECT count(*)::int FROM "scimSubject") AS subjects, (SELECT count(*)::int FROM "scimGroup") AS groups,
           (SELECT count(*)::int FROM "scimGroupMember") AS members, (SELECT count(*)::int FROM "scimProjectionGrant") AS grants, (SELECT count(*)::int FROM "member") AS "inventoryMembers"
  `)
        ).pipe(Effect.map((result) => result.rows[0]))
      const signup = yield* site.serve(
        new Request(testOrigin + "/api/auth/sign-up/email", {
          method: "POST",
          headers: { "content-type": "application/json", origin: testOrigin },
          body: yield* UnknownValue.FromJson.encodeEffect({
            name: "Trial Editor",
            email: "editor@example.test",
            password: SecureRandom.uuidV4Unsafe()
          })
        })
      )
      expect(signup.status).toBe(400)
      const signupError = yield* Effect.promise(() => signup.json())
      expect(signupError).toMatchObject({ code: "EMAIL_PASSWORD_SIGN_UP_DISABLED" })
      const created = yield* request({
        method: "POST",
        resource: "Users",
        token: first,
        body: userBody("editor@example.test")
      })
      expect(created.status).toBe(201)
      const [linked] = yield* Effect.promise(() => db.select().from(schema.scimUser))
      assert.isDefined(linked)
      expect(linked).toMatchObject({ connectionId: "prairie-directory", provisioningDomainId: "org_prairie" })
      const userPath = "Users/" + linked.id
      const createdBody = yield* Effect.promise(() => created.json())
      expect(createdBody).toMatchObject({ id: linked.id, userName: linked.userName })
      expect((yield* request({ method: "GET", resource: userPath, token: second })).status).toBe(404)
      expect((yield* request({ method: "GET", resource: userPath, token: first })).status).toBe(200)
      const otherList = yield* request({ method: "GET", resource: "Users", token: second })
      const otherPage = yield* Effect.promise(() => otherList.json())
      expect(otherList.status).toBe(200)
      expect(otherPage).toMatchObject({ totalResults: 0, Resources: [] })
      const refused = yield* request({
        method: "POST",
        resource: "Users",
        token: first,
        body: userBody("unlisted@example.test")
      })
      expect(refused.status).toBe(403)
      expect(
        (yield* request({ method: "PUT", resource: userPath, token: first, body: userBody("editor@example.test") }))
          .status
      ).toBe(200)
      const patched = yield* request({
        method: "PATCH",
        resource: userPath,
        token: first,
        body: {
          schemas: [patch],
          Operations: [{ op: "replace", path: "displayName", value: "Trial Editor" }]
        }
      })
      expect(patched.status).toBe(200)
      const baseline = { users: 1, links: 1, subjects: 1, groups: 0, members: 0, grants: 0, inventoryMembers: 0 }
      const afterCreate = yield* counts()
      expect(afterCreate).toEqual(baseline)

      // Sequences survive rollback. Each increment proves PostgreSQL reached the deferred trigger at commit.
      yield* Effect.promise(() =>
        pool.query(`
    CREATE SEQUENCE trial_aborts;
    CREATE FUNCTION abort_trial_commit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN PERFORM nextval('trial_aborts'); RAISE EXCEPTION 'synthetic trial rollback'; END $$;
    CREATE CONSTRAINT TRIGGER trial_user AFTER INSERT ON "scimUser" DEFERRABLE INITIALLY DEFERRED
      FOR EACH ROW EXECUTE FUNCTION abort_trial_commit();
    CREATE CONSTRAINT TRIGGER trial_grant AFTER INSERT ON "scimProjectionGrant" DEFERRABLE INITIALLY DEFERRED
      FOR EACH ROW EXECUTE FUNCTION abort_trial_commit();
  `)
      )
      const group = { schemas: [coreGroup], displayName: "Editors", members: [{ value: linked.id }] }
      expect(
        (yield* request({ method: "POST", resource: "Users", token: first, body: userBody("rollback@example.test") }))
          .status
      ).toBe(500)
      const afterFailedUser = yield* counts()
      expect(afterFailedUser).toEqual(baseline)
      expect((yield* request({ method: "POST", resource: "Groups", token: first, body: group })).status).toBe(500)
      const afterFailedGroup = yield* counts()
      expect(afterFailedGroup).toEqual(baseline)
      const reached = yield* Effect.promise(() => pool.query("SELECT last_value::int, is_called FROM trial_aborts"))
      expect(reached.rows).toEqual([{ last_value: 2, is_called: true }])
      yield* Effect.promise(() =>
        pool.query('DROP TRIGGER trial_grant ON "scimProjectionGrant"; DROP TRIGGER trial_user ON "scimUser"')
      )
      expect((yield* request({ method: "POST", resource: "Groups", token: first, body: group })).status).toBe(201)
      const afterRetry = yield* counts()
      expect(afterRetry).toEqual({ ...baseline, groups: 1, members: 1, grants: 1 })
      const grants = yield* Effect.promise(() => db.select().from(schema.scimProjectionGrant))
      expect(grants).toMatchObject([{ provisioningDomainId: "org_prairie", userId: linked.userId, role: "editor" }])
      const [createdGroup] = yield* Effect.promise(() => db.select().from(schema.scimGroup))
      assert.isDefined(createdGroup)
      const groupPath = "Groups/" + createdGroup.id
      // Replaying the same desired membership keeps one link and one effective grant.
      expect((yield* request({ method: "PUT", resource: groupPath, token: first, body: group })).status).toBe(200)
      expect((yield* request({ method: "PUT", resource: groupPath, token: first, body: group })).status).toBe(200)
      const afterReplay = yield* counts()
      expect(afterReplay).toEqual(afterRetry)
      expect((yield* request({ method: "GET", resource: groupPath, token: second })).status).toBe(404)
      expect((yield* request({ method: "DELETE", resource: groupPath, token: first })).status).toBe(204)
      const afterDelete = yield* counts()
      expect(afterDelete).toEqual(baseline)
    }, Effect.scoped),
    60000
  )
})
