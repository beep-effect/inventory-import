/**
 * Agent Auth host registration, delegated agent registration, constrained capability execution, member removal
 * refusal, short-TTL grant expiry, and agent revocation over {@link agentAccess} and
 * {@link AgentConfigurationRoute}.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Signature from "effect/crypto/Signature"
import * as Cookies from "effect/http/Cookies"
import * as HttpRouter from "effect/http/HttpRouter"

import { Memory } from "@alchemy.run/better-auth/Memory"
import type { MemoryDB } from "better-auth/adapters/memory"
import { hashPassword } from "better-auth/crypto"

import { BetterAuth, loopbackIssuer } from "@beep/better-auth/BetterAuth"
import { BetterAuthSettings, PublicUrl } from "@beep/better-auth/BetterAuthConfig"
import { UnknownValue } from "@beep/schema/Wire"

import type { AgentKeyPair } from "@inventory/access-host/AgentAuth"
import {
  agentAccess,
  agentConfigurationPath,
  agentListItemsCapability,
  defaultAgentGrantTtlSeconds,
  generateAgentKeyPair,
  signAgentJwt
} from "@inventory/access-host/AgentAuth"
import { AgentConfigurationRoute } from "@inventory/access-host/AgentConfiguration"
import { AuthStore, composeAuth } from "@inventory/access-host/AuthComposition"
import { authRules } from "@inventory/access-host/AuthOptions"
import { authPlugins } from "@inventory/access-host/AuthPlugins"
import { OrganizationId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { $I } from "../src/internal/identity.ts"
import type { AuthCallFailed } from "./support/authOptions.ts"
import { choices, readJson, rejectedAuthCall, secret } from "./support/authOptions.ts"

const issuer = loopbackIssuer
const prairie = OrganizationId.make("org_prairie")
const northline = OrganizationId.make("org_northline")
const anaId = "user_ana"
const anaEmail = "ana@example.test"
const password = "agent-auth-long-password"
const timestamp = DateTime.makeUnsafe(0).pipe(DateTime.toDateUtc)

const cryptoLayer = Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto))

class AgentDiscoveryDoc extends S.Opaque<AgentDiscoveryDoc, { readonly brand: unique symbol }>()(
  S.Struct({
    provider_name: S.String.pipe(S.annotateKey({ description: "The configured provider name" })),
    endpoints: S.Struct({
      register: S.String.pipe(S.annotateKey({ description: "The agent registration endpoint URL" })),
      execute: S.String.pipe(S.annotateKey({ description: "The capability execute endpoint URL" })),
      revoke: S.String.pipe(S.annotateKey({ description: "The agent revoke endpoint URL" }))
    }).pipe(S.annotateKey({ description: "Discovery endpoint URLs" }))
  }).pipe($I.annotate("AgentDiscoveryDoc", { description: "Agent Auth well-known discovery payload" }))
) {}

class CreatedHostReply extends S.Opaque<CreatedHostReply, { readonly brand: unique symbol }>()(
  S.Struct({
    hostId: S.String.pipe(S.annotateKey({ description: "The registered host identifier" })),
    status: S.String.pipe(S.annotateKey({ description: "The host status" }))
  }).pipe($I.annotate("CreatedHostReply", { description: "Response returned after creating an agent host" }))
) {}

class RegisteredAgentReply extends S.Opaque<RegisteredAgentReply, { readonly brand: unique symbol }>()(
  S.Struct({
    agent_id: S.String.pipe(S.annotateKey({ description: "The registered agent identifier" })),
    status: S.String.pipe(S.annotateKey({ description: "The registered agent status" }))
  }).pipe($I.annotate("RegisteredAgentReply", { description: "Response returned after registering a delegated agent" }))
) {}

class GrantedReply extends S.Opaque<GrantedReply, { readonly brand: unique symbol }>()(
  S.Struct({
    agent_id: S.String.pipe(S.annotateKey({ description: "The agent granted capabilities" })),
    added: S.Array(S.String).pipe(S.annotateKey({ description: "The added capability names" }))
  }).pipe($I.annotate("GrantedReply", { description: "Response returned after granting agent capabilities" }))
) {}

class ExecutedListReply extends S.Opaque<ExecutedListReply, { readonly brand: unique symbol }>()(
  S.Struct({
    data: S.Struct({
      organizationId: S.String.pipe(S.annotateKey({ description: "The scoped organization identifier" })),
      items: S.Array(S.Json).pipe(S.annotateKey({ description: "The organization items list" }))
    }).pipe(S.annotateKey({ description: "The executed capability result" }))
  }).pipe($I.annotate("ExecutedListReply", { description: "Response returned by executing list_items" }))
) {}

class RevokedReply extends S.Opaque<RevokedReply, { readonly brand: unique symbol }>()(
  S.Struct({
    agent_id: S.String.pipe(S.annotateKey({ description: "The revoked agent identifier" })),
    status: S.String.pipe(S.annotateKey({ description: "The revoked status" }))
  }).pipe($I.annotate("RevokedReply", { description: "Response returned after revoking an agent" }))
) {}

class AgentProtocolError extends S.Opaque<AgentProtocolError, { readonly brand: unique symbol }>()(
  S.Struct({
    error: S.String.pipe(S.annotateKey({ description: "The protocol error code" }))
  }).pipe($I.annotate("AgentProtocolError", { description: "An error payload from Agent Auth" }))
) {}

const updateTable = ({
  rows,
  table,
  update
}: {
  readonly rows: MemoryDB
  readonly table: string
  readonly update: (row: R.ReadonlyRecord<string, unknown>) => R.ReadonlyRecord<string, unknown>
}): void => {
  const found = rows[table]
  assertDefined(found)
  rows[table] = A.map(found, update)
}

const seedRows = Effect.fnUntraced(function* (): Effect.fn.Return<MemoryDB, AuthCallFailed> {
  const hashed = yield* Effect.tryPromise({ try: () => hashPassword(password), catch: rejectedAuthCall })
  return {
    user: [
      { id: anaId, name: "Ana", email: anaEmail, emailVerified: true, createdAt: timestamp, updatedAt: timestamp }
    ],
    account: [
      {
        id: "acct_ana",
        userId: anaId,
        accountId: anaId,
        providerId: "credential",
        password: hashed,
        createdAt: timestamp,
        updatedAt: timestamp
      }
    ],
    session: [],
    verification: [],
    organization: [
      { id: prairie, name: "Prairie", slug: "prairie", createdAt: timestamp },
      { id: northline, name: "Northline", slug: "northline", createdAt: timestamp }
    ],
    member: [
      {
        id: "mem_ana_prairie",
        userId: anaId,
        organizationId: prairie,
        role: "admin",
        createdAt: timestamp
      },
      {
        id: "mem_ana_northline",
        userId: anaId,
        organizationId: northline,
        role: "admin",
        createdAt: timestamp
      }
    ],
    team: [],
    teamMember: [],
    agentHost: [],
    agent: [],
    agentCapabilityGrant: [],
    approvalRequest: []
  }
})

const nowSeconds = (): number => Math.floor(DateTime.toEpochMillis(DateTime.nowUnsafe()) / 1000)

const callAuth = Effect.fnUntraced(function* (input: {
  readonly auth: BetterAuth["Service"]
  readonly method: "GET" | "POST"
  readonly path: string
  readonly cookies: Cookies.Cookies
  readonly bearer: O.Option<string>
  readonly body: O.Option<UnknownValue>
}): Effect.fn.Return<Response, AuthCallFailed | S.SchemaError> {
  const headers = new Headers({ origin: issuer })
  const cookie = Cookies.toCookieHeader(input.cookies)
  if (Str.isNonEmpty(cookie)) headers.set("cookie", cookie)
  O.match(input.bearer, {
    onNone: () => {},
    onSome: (token) => {
      headers.set("authorization", `Bearer ${token}`)
    }
  })
  const payload = yield* O.match(input.body, {
    onNone: () => Effect.succeed(O.none<string>()),
    onSome: (body) =>
      UnknownValue.FromJson.encodeEffect(body).pipe(
        Effect.map((encoded) => {
          headers.set("content-type", "application/json")
          return O.some(encoded)
        })
      )
  })
  const init: RequestInit = O.match(payload, {
    onNone: () => ({ method: input.method, headers }),
    onSome: (body) => ({ method: input.method, headers, body })
  })
  const request = new Request(`${issuer}/api/auth${input.path}`, init)
  return yield* input.auth.handle(request).pipe(Effect.mapError(rejectedAuthCall))
})

const registerDelegatedAgent = Effect.fnUntraced(function* (input: {
  readonly auth: BetterAuth["Service"]
  readonly hostId: string
  readonly hostKeys: AgentKeyPair
  readonly agentKeys: AgentKeyPair
  readonly name: string
}): Effect.fn.Return<
  { readonly agent_id: string; readonly status: string },
  AuthCallFailed | S.SchemaError,
  Signature.Signature
> {
  const iat = nowSeconds()
  const hostJwt = yield* signAgentJwt({
    privateKey: input.hostKeys.privateKey,
    typ: "host+jwt",
    payload: {
      iss: input.hostId,
      aud: issuer,
      iat,
      exp: iat + 60,
      jti: SecureRandom.uuidV4Unsafe(),
      agent_public_key: input.agentKeys.publicKey
    }
  }).pipe(Effect.mapError(rejectedAuthCall))
  const response = yield* callAuth({
    auth: input.auth,
    method: "POST",
    path: "/agent/register",
    cookies: Cookies.empty,
    bearer: O.some(hostJwt),
    body: O.some({ name: input.name, mode: "delegated" })
  })
  expect(response.status).toBe(200)
  return yield* readJson(RegisteredAgentReply)(response)
})

const executeWithAgent = Effect.fnUntraced(function* (input: {
  readonly auth: BetterAuth["Service"]
  readonly hostId: string
  readonly agentId: string
  readonly agentKeys: AgentKeyPair
  readonly organizationId: string
}): Effect.fn.Return<Response, AuthCallFailed | S.SchemaError, Signature.Signature> {
  const iat = nowSeconds()
  const agentJwt = yield* signAgentJwt({
    privateKey: input.agentKeys.privateKey,
    typ: "agent+jwt",
    payload: {
      sub: input.agentId,
      iss: input.hostId,
      aud: issuer,
      iat,
      exp: iat + 60,
      jti: SecureRandom.uuidV4Unsafe()
    }
  }).pipe(Effect.mapError(rejectedAuthCall))
  return yield* callAuth({
    auth: input.auth,
    method: "POST",
    path: "/capability/execute",
    cookies: Cookies.empty,
    bearer: O.some(agentJwt),
    body: O.some({ capability: agentListItemsCapability, arguments: { organizationId: input.organizationId } })
  })
})

const openAgentHost = Effect.fnUntraced(function* (): Effect.fn.Return<
  {
    readonly rows: MemoryDB
    readonly builtAuth: BetterAuth["Service"]
    readonly cookies: Cookies.Cookies
    readonly createdHost: { readonly hostId: string; readonly status: string }
    readonly hostKeys: AgentKeyPair
    readonly storageDown: Ref.Ref<boolean>
  },
  AuthCallFailed | S.SchemaError,
  Scope.Scope | Signature.Signature
> {
  const publicUrl = yield* S.decodeEffect(PublicUrl)(new URL(issuer))
  const rows = yield* seedRows()
  const storageDown = yield* Ref.make(false)
  const readItems = (organizationId: OrganizationId) =>
    Ref.get(storageDown).pipe(
      Effect.flatMap((down) =>
        down
          ? Effect.fail(StorageUnavailable.make({ during: "Read" }))
          : Effect.succeed(organizationId === prairie ? ["prairie-bolt"] : ["northline-bolt"])
      )
    )
  const auth = BetterAuth.layer(
    BetterAuthSettings.make({ production: false, secret: O.some(secret), publicUrl: O.some(publicUrl) }),
    ({ baseURL, issuer: authIssuer }) =>
      composeAuth({
        rules: authRules({ ...choices, baseURL, rateLimit: false }),
        store: AuthStore.Enum.Postgres,
        declared: authPlugins({
          agent: agentAccess({ readItems: O.some(readItems) }),
          challenge: O.none(),
          usernames: O.none(),
          signInCodes: O.none(),
          directory: O.none(),
          passkeySite: O.none(),
          issuer: authIssuer
        })
      })
  ).pipe(Layer.provide(Memory(rows)))
  const authContext = yield* Layer.build(auth).pipe(Effect.mapError(rejectedAuthCall))
  const builtAuth = Context.get(authContext, BetterAuth)

  const signInResponse = yield* callAuth({
    auth: builtAuth,
    method: "POST",
    path: "/sign-in/email",
    cookies: Cookies.empty,
    bearer: O.none(),
    body: O.some({ email: anaEmail, password })
  })
  expect(signInResponse.status).toBe(200)
  const cookies = Cookies.fromSetCookie(signInResponse.headers.getSetCookie())

  const hostKeys = yield* generateAgentKeyPair.pipe(Effect.mapError(rejectedAuthCall))
  const hostResponse = yield* callAuth({
    auth: builtAuth,
    method: "POST",
    path: "/host/create",
    cookies,
    bearer: O.none(),
    body: O.some({ name: "Test Host", public_key: hostKeys.publicKey, default_capabilities: [] })
  })
  expect(hostResponse.status).toBe(200)
  const createdHost = yield* readJson(CreatedHostReply)(hostResponse)
  expect(createdHost.status).toBe("active")

  return { rows, builtAuth, cookies, createdHost, hostKeys, storageDown }
})

const expectScopeRefused = Effect.fnUntraced(function* (input: {
  readonly auth: BetterAuth["Service"]
  readonly hostId: string
  readonly agentId: string
  readonly agentKeys: AgentKeyPair
  readonly organizationId: OrganizationId
}): Effect.fn.Return<void, AuthCallFailed | S.SchemaError, Signature.Signature> {
  const response = yield* executeWithAgent(input)
  expect(response.status).toBe(403)
  const body = yield* readJson(AgentProtocolError)(response)
  expect(body.error).toBe("constraint_violated")
})

layer(cryptoLayer)("AgentAuth", (it) => {
  it.effect(
    "serves /.well-known/agent-configuration on PostgreSQL and returns 404 on D1",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed | S.SchemaError> {
      const publicUrl = yield* S.decodeEffect(PublicUrl)(new URL(issuer))
      const makeMounted = (store: AuthStore) => {
        const auth = BetterAuth.layer(
          BetterAuthSettings.make({ production: false, secret: O.some(secret), publicUrl: O.some(publicUrl) }),
          ({ baseURL, issuer: authIssuer }) =>
            composeAuth({
              rules: authRules({ ...choices, baseURL, rateLimit: false }),
              store,
              declared: authPlugins({
                agent: agentAccess({ readItems: O.none() }),
                challenge: O.none(),
                usernames: O.none(),
                signInCodes: O.none(),
                directory: O.none(),
                passkeySite: O.none(),
                issuer: authIssuer
              })
            })
        ).pipe(Layer.provide(Memory()))
        return AgentConfigurationRoute.pipe(Layer.provide(auth))
      }

      yield* Effect.acquireUseRelease(
        Effect.sync(() => HttpRouter.toWebHandler(makeMounted(AuthStore.Enum.Postgres), { disableLogger: true })),
        Effect.fnUntraced(function* ({ handler }): Effect.fn.Return<void, AuthCallFailed> {
          const response = yield* Effect.tryPromise({
            try: () =>
              handler(new Request(`${issuer}${agentConfigurationPath}`, { headers: R.singleton("origin", issuer) })),
            catch: rejectedAuthCall
          })
          expect(response.status).toBe(200)
          const doc = yield* readJson(AgentDiscoveryDoc)(response)
          expect(doc.provider_name).toBe("inventory")
          expect(doc.endpoints.register).toBe(`${issuer}/api/auth/agent/register`)
          expect(doc.endpoints.execute).toBe(`${issuer}/api/auth/capability/execute`)
          expect(doc.endpoints.revoke).toBe(`${issuer}/api/auth/agent/revoke`)
        }),
        ({ dispose }) => Effect.promise(() => dispose())
      )

      yield* Effect.acquireUseRelease(
        Effect.sync(() => HttpRouter.toWebHandler(makeMounted(AuthStore.Enum.D1), { disableLogger: true })),
        Effect.fnUntraced(function* ({ handler }): Effect.fn.Return<void, AuthCallFailed> {
          const response = yield* Effect.tryPromise({
            try: () =>
              handler(new Request(`${issuer}${agentConfigurationPath}`, { headers: R.singleton("origin", issuer) })),
            catch: rejectedAuthCall
          })
          expect(response.status).toBe(404)
        }),
        ({ dispose }) => Effect.promise(() => dispose())
      )
    })
  )

  it.effect(
    "proves host creation, delegated agent grant, constrained execution, member removal, expiry, storage failure and revocation",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      AuthCallFailed | S.SchemaError,
      Scope.Scope | Signature.Signature
    > {
      const { rows, builtAuth, cookies, createdHost, hostKeys, storageDown } = yield* openAgentHost()

      const agentAKeys = yield* generateAgentKeyPair.pipe(Effect.mapError(rejectedAuthCall))
      const agentA = yield* registerDelegatedAgent({
        auth: builtAuth,
        hostId: createdHost.hostId,
        hostKeys,
        agentKeys: agentAKeys,
        name: "Agent A"
      })
      expect(agentA.status).toBe("active")

      const preGrant = yield* executeWithAgent({
        auth: builtAuth,
        hostId: createdHost.hostId,
        agentId: agentA.agent_id,
        agentKeys: agentAKeys,
        organizationId: prairie
      })
      expect(preGrant.status).toBe(403)
      const preGrantError = yield* readJson(AgentProtocolError)(preGrant)
      expect(preGrantError.error).toBe("capability_not_granted")

      const grantResponse = yield* callAuth({
        auth: builtAuth,
        method: "POST",
        path: "/agent/grant-capability",
        cookies,
        bearer: O.none(),
        body: O.some({
          agent_id: agentA.agent_id,
          capabilities: [{ name: agentListItemsCapability, constraints: { organizationId: { eq: prairie } } }],
          ttl: 300
        })
      })
      expect(grantResponse.status).toBe(200)
      const granted = yield* readJson(GrantedReply)(grantResponse)
      expect(granted.added).toContain(agentListItemsCapability)

      const executedPrairie = yield* executeWithAgent({
        auth: builtAuth,
        hostId: createdHost.hostId,
        agentId: agentA.agent_id,
        agentKeys: agentAKeys,
        organizationId: prairie
      })
      expect(executedPrairie.status).toBe(200)
      const executedBody = yield* readJson(ExecutedListReply)(executedPrairie)
      expect(executedBody.data.organizationId).toBe(prairie)
      expect(executedBody.data.items).toEqual(["prairie-bolt"])

      const wrongOrg = yield* executeWithAgent({
        auth: builtAuth,
        hostId: createdHost.hostId,
        agentId: agentA.agent_id,
        agentKeys: agentAKeys,
        organizationId: northline
      })
      expect(wrongOrg.status).toBe(403)
      const wrongOrgError = yield* readJson(AgentProtocolError)(wrongOrg)
      expect(wrongOrgError.error).toBe("constraint_violated")

      updateTable({
        rows,
        table: "member",
        update: (row) => (row["id"] === "mem_ana_prairie" ? { ...row, removedAt: "2026-12-11T00:00:00.000Z" } : row)
      })
      const removedMemberAnswer = yield* executeWithAgent({
        auth: builtAuth,
        hostId: createdHost.hostId,
        agentId: agentA.agent_id,
        agentKeys: agentAKeys,
        organizationId: prairie
      })
      expect(removedMemberAnswer.status).toBe(403)
      updateTable({
        rows,
        table: "member",
        update: (row) => (row["id"] === "mem_ana_prairie" ? { ...row, removedAt: null } : row)
      })

      yield* Ref.set(storageDown, true)
      const unavailable = yield* executeWithAgent({
        auth: builtAuth,
        hostId: createdHost.hostId,
        agentId: agentA.agent_id,
        agentKeys: agentAKeys,
        organizationId: prairie
      })
      expect(unavailable.status).toBe(503)
      yield* Ref.set(storageDown, false)

      const agentBKeys = yield* generateAgentKeyPair.pipe(Effect.mapError(rejectedAuthCall))
      const agentB = yield* registerDelegatedAgent({
        auth: builtAuth,
        hostId: createdHost.hostId,
        hostKeys,
        agentKeys: agentBKeys,
        name: "Agent B"
      })
      const grantB = yield* callAuth({
        auth: builtAuth,
        method: "POST",
        path: "/agent/grant-capability",
        cookies,
        bearer: O.none(),
        body: O.some({
          agent_id: agentB.agent_id,
          capabilities: [{ name: agentListItemsCapability, constraints: { organizationId: { eq: prairie } } }],
          ttl: 60
        })
      })
      expect(grantB.status).toBe(200)
      const executedB = yield* executeWithAgent({
        auth: builtAuth,
        hostId: createdHost.hostId,
        agentId: agentB.agent_id,
        agentKeys: agentBKeys,
        organizationId: prairie
      })
      expect(executedB.status).toBe(200)
      updateTable({
        rows,
        table: "agentCapabilityGrant",
        update: (row) => (row["agentId"] === agentB.agent_id ? { ...row, expiresAt: timestamp } : row)
      })
      const expiredB = yield* executeWithAgent({
        auth: builtAuth,
        hostId: createdHost.hostId,
        agentId: agentB.agent_id,
        agentKeys: agentBKeys,
        organizationId: prairie
      })
      expect(expiredB.status).toBe(403)
      const expiredError = yield* readJson(AgentProtocolError)(expiredB)
      expect(expiredError.error).toBe("capability_not_granted")

      const revokeResponse = yield* callAuth({
        auth: builtAuth,
        method: "POST",
        path: "/agent/revoke",
        cookies,
        bearer: O.none(),
        body: O.some({ agent_id: agentA.agent_id })
      })
      expect(revokeResponse.status).toBe(200)
      const revoked = yield* readJson(RevokedReply)(revokeResponse)
      expect(revoked.status).toBe("revoked")

      const revokedExecute = yield* executeWithAgent({
        auth: builtAuth,
        hostId: createdHost.hostId,
        agentId: agentA.agent_id,
        agentKeys: agentAKeys,
        organizationId: prairie
      })
      expect(revokedExecute.status).toBe(403)
      const revokedError = yield* readJson(AgentProtocolError)(revokedExecute)
      expect(revokedError.error).toBe("agent_revoked")
    })
  )

  it.effect(
    "refuses unconstrained and two-organization grants and assigns a default expiry when ttl is omitted",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      AuthCallFailed | S.SchemaError,
      Scope.Scope | Signature.Signature
    > {
      const { rows, builtAuth, cookies, createdHost, hostKeys } = yield* openAgentHost()

      const unconstrainedKeys = yield* generateAgentKeyPair.pipe(Effect.mapError(rejectedAuthCall))
      const unconstrainedAgent = yield* registerDelegatedAgent({
        auth: builtAuth,
        hostId: createdHost.hostId,
        hostKeys,
        agentKeys: unconstrainedKeys,
        name: "Unconstrained Agent"
      })
      const beforeMs = DateTime.toEpochMillis(DateTime.nowUnsafe())
      const unconstrainedGrant = yield* callAuth({
        auth: builtAuth,
        method: "POST",
        path: "/agent/grant-capability",
        cookies,
        bearer: O.none(),
        body: O.some({
          agent_id: unconstrainedAgent.agent_id,
          capabilities: [agentListItemsCapability]
        })
      })
      expect(unconstrainedGrant.status).toBe(200)
      const grants = rows["agentCapabilityGrant"]
      assertDefined(grants)
      const storedDefaultGrant = yield* A.findFirst(
        grants,
        (row) => P.isObject(row) && row["agentId"] === unconstrainedAgent.agent_id
      ).pipe(Effect.fromOption, Effect.mapError(rejectedAuthCall))
      const expiresAt = storedDefaultGrant["expiresAt"]
      expect(expiresAt instanceof Date).toBe(true)
      if (expiresAt instanceof Date) {
        const afterMs = DateTime.toEpochMillis(DateTime.nowUnsafe())
        expect(expiresAt.getTime()).toBeGreaterThanOrEqual(beforeMs + (defaultAgentGrantTtlSeconds - 5) * 1000)
        expect(expiresAt.getTime()).toBeLessThanOrEqual(afterMs + (defaultAgentGrantTtlSeconds + 5) * 1000)
      }

      yield* expectScopeRefused({
        auth: builtAuth,
        hostId: createdHost.hostId,
        agentId: unconstrainedAgent.agent_id,
        agentKeys: unconstrainedKeys,
        organizationId: prairie
      })
      yield* expectScopeRefused({
        auth: builtAuth,
        hostId: createdHost.hostId,
        agentId: unconstrainedAgent.agent_id,
        agentKeys: unconstrainedKeys,
        organizationId: northline
      })

      const twoOrgKeys = yield* generateAgentKeyPair.pipe(Effect.mapError(rejectedAuthCall))
      const twoOrgAgent = yield* registerDelegatedAgent({
        auth: builtAuth,
        hostId: createdHost.hostId,
        hostKeys,
        agentKeys: twoOrgKeys,
        name: "Two Org Agent"
      })
      const twoOrgGrant = yield* callAuth({
        auth: builtAuth,
        method: "POST",
        path: "/agent/grant-capability",
        cookies,
        bearer: O.none(),
        body: O.some({
          agent_id: twoOrgAgent.agent_id,
          capabilities: [
            { name: agentListItemsCapability, constraints: { organizationId: { in: [prairie, northline] } } }
          ],
          ttl: 60
        })
      })
      expect(twoOrgGrant.status).toBe(200)

      yield* expectScopeRefused({
        auth: builtAuth,
        hostId: createdHost.hostId,
        agentId: twoOrgAgent.agent_id,
        agentKeys: twoOrgKeys,
        organizationId: prairie
      })
      yield* expectScopeRefused({
        auth: builtAuth,
        hostId: createdHost.hostId,
        agentId: twoOrgAgent.agent_id,
        agentKeys: twoOrgKeys,
        organizationId: northline
      })
    })
  )
})
