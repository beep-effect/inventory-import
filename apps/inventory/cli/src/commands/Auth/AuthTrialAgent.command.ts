/**
 * On the deployed integration stage, on its seeded accounts only: verify Agent Auth discovery at
 * `/.well-known/agent-configuration`, create an Ed25519 host, register delegated agents, prove grant + scoped
 * `list_items` execution on Prairie, constraint violation on Northline, short-TTL grant expiry refusal, and agent
 * revocation refusal, then revoke the temporary host and agents.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Signature from "effect/crypto/Signature"
import type * as Cookies from "effect/http/Cookies"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientResponse from "effect/http/HttpClientResponse"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { AgentKeyPair } from "@inventory/access-host/AgentAuth"
import {
  agentConfigurationPath,
  agentListItemsCapability,
  generateAgentKeyPair,
  signAgentJwt
} from "@inventory/access-host/AgentAuth"

import { $I } from "../../../../src/internal/identity.ts"
import type { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import {
  decoded,
  failed,
  holds,
  northlineId,
  prairieId,
  reviewer,
  send,
  signIn,
  trialOrigin
} from "./TrialSite.task.ts"

class DiscoveryReply extends S.Opaque<DiscoveryReply, { readonly brand: unique symbol }>()(
  S.Struct({
    provider_name: S.String.pipe(S.annotateKey({ description: "The Agent Auth provider name" })),
    endpoints: S.Struct({
      register: S.String.pipe(S.annotateKey({ description: "The agent registration endpoint" })),
      execute: S.String.pipe(S.annotateKey({ description: "The capability execute endpoint" })),
      revoke: S.String.pipe(S.annotateKey({ description: "The agent revoke endpoint" }))
    }).pipe(S.annotateKey({ description: "The discovery endpoints map" }))
  }).pipe($I.annotate("DiscoveryReply", { description: "Discovery payload at /.well-known/agent-configuration" }))
) {}

// literal-case: Agent Auth wire lifecycle statuses returned by the server plugin
const AgentRecordStatus = LiteralKit([
  "pending",
  "pending_enrollment",
  "active",
  "revoked",
  "expired",
  "rejected",
  "claimed"
]).pipe($I.annotate("AgentRecordStatus", { description: "Lifecycle status returned for an Agent Auth host or agent" }))

class HostCreated extends S.Opaque<HostCreated, { readonly brand: unique symbol }>()(
  S.Struct({
    hostId: S.String.pipe(S.annotateKey({ description: "The created host identifier" })),
    status: AgentRecordStatus.pipe(S.annotateKey({ description: "The host status" }))
  }).pipe($I.annotate("HostCreated", { description: "Host creation payload from /host/create" }))
) {}

class AgentRegistered extends S.Opaque<AgentRegistered, { readonly brand: unique symbol }>()(
  S.Struct({
    agent_id: S.String.pipe(S.annotateKey({ description: "The registered agent identifier" })),
    status: AgentRecordStatus.pipe(S.annotateKey({ description: "The agent status" }))
  }).pipe($I.annotate("AgentRegistered", { description: "Agent registration payload from /agent/register" }))
) {}

class GrantReply extends S.Opaque<GrantReply, { readonly brand: unique symbol }>()(
  S.Struct({
    agent_id: S.String.pipe(S.annotateKey({ description: "The agent granted capabilities" })),
    added: S.Array(S.String).pipe(S.annotateKey({ description: "The capability names added by the grant" }))
  }).pipe($I.annotate("GrantReply", { description: "Capability grant payload from /agent/grant-capability" }))
) {}

class ExecuteSuccess extends S.Opaque<ExecuteSuccess, { readonly brand: unique symbol }>()(
  S.Struct({
    data: S.Struct({
      organizationId: S.String.pipe(S.annotateKey({ description: "The scoped organization identifier" })),
      items: S.Array(S.Json).pipe(S.annotateKey({ description: "The organization's listed items" }))
    }).pipe(S.annotateKey({ description: "The capability output object" }))
  }).pipe($I.annotate("ExecuteSuccess", { description: "Capability execution success payload" }))
) {}

class RevokeReply extends S.Opaque<RevokeReply, { readonly brand: unique symbol }>()(
  S.Struct({
    agent_id: S.String.pipe(S.annotateKey({ description: "The revoked agent identifier" })),
    status: AgentRecordStatus.pipe(S.annotateKey({ description: "The revoked status" }))
  }).pipe($I.annotate("RevokeReply", { description: "Agent revocation payload from /agent/revoke" }))
) {}

class AgentErrorReply extends S.Opaque<AgentErrorReply, { readonly brand: unique symbol }>()(
  S.Struct({
    error: S.String.pipe(S.annotateKey({ description: "The Agent Auth error code" }))
  }).pipe($I.annotate("AgentErrorReply", { description: "Error payload returned by Agent Auth routes" }))
) {}

const shortGrantTtlSeconds = 3
const pastShortGrantTtl = Duration.seconds(4)

const newKeyPair = generateAgentKeyPair.pipe(
  Effect.mapError(() => failed("Generating an Ed25519 Agent Auth key pair failed."))
)

const issueJwt = Effect.fn("TrialAgent.issueJwt")(function* (input: {
  readonly privateKey: AgentKeyPair["privateKey"]
  readonly typ: "host+jwt" | "agent+jwt"
  readonly origin: string
  readonly iss: string
  readonly sub?: string
  readonly agentPublicKey?: AgentKeyPair["publicKey"]
}): Effect.fn.Return<string, CommandFailed, Signature.Signature> {
  const now = yield* DateTime.now
  const iat = Math.floor(DateTime.toEpochMillis(now) / 1000)
  return yield* signAgentJwt({
    privateKey: input.privateKey,
    typ: input.typ,
    payload: {
      iss: input.iss,
      aud: input.origin,
      iat,
      exp: iat + 60,
      jti: SecureRandom.uuidV4Unsafe(),
      ...R.getSomes({
        sub: O.fromUndefinedOr(input.sub),
        agent_public_key: O.fromUndefinedOr(input.agentPublicKey)
      })
    }
  }).pipe(Effect.mapError(() => failed(`Signing an Agent Auth ${input.typ} token failed.`)))
})

const registerAgent = Effect.fn("TrialAgent.registerAgent")(function* (input: {
  readonly origin: string
  readonly hostId: string
  readonly hostKeys: AgentKeyPair
  readonly agentKeys: AgentKeyPair
  readonly name: string
  readonly what: string
}): Effect.fn.Return<string, CommandFailed, HttpClient.HttpClient | Signature.Signature> {
  const hostJwt = yield* issueJwt({
    privateKey: input.hostKeys.privateKey,
    typ: "host+jwt",
    origin: input.origin,
    iss: input.hostId,
    agentPublicKey: input.agentKeys.publicKey
  })
  const response = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/agent/register",
    status: 200,
    headers: { authorization: `Bearer ${hostJwt}` },
    body: { name: input.name, mode: "delegated" },
    what: input.what
  })
  const registered = yield* decoded({ response, schema: AgentRegistered, what: input.what })
  yield* holds({
    ok: AgentRecordStatus.is.active(registered.status),
    message: `${input.what} returned status ${registered.status} instead of active.`
  })
  return registered.agent_id
})

const grantPrairieRead = Effect.fn("TrialAgent.grantPrairieRead")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly agentId: string
  readonly ttl: number
  readonly what: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/agent/grant-capability",
    status: 200,
    cookies: input.cookies,
    body: {
      agent_id: input.agentId,
      capabilities: [{ name: agentListItemsCapability, constraints: { organizationId: { eq: prairieId } } }],
      ttl: input.ttl
    },
    what: input.what
  })
  const granted = yield* decoded({ response, schema: GrantReply, what: input.what })
  yield* holds({
    ok: A.contains(granted.added, agentListItemsCapability),
    message: `${input.what} did not grant ${agentListItemsCapability}.`
  })
})

const executeCapability = Effect.fn("TrialAgent.executeCapability")(function* (input: {
  readonly origin: string
  readonly hostId: string
  readonly agentId: string
  readonly agentKeys: AgentKeyPair
  readonly organizationId: string
  readonly status: number
  readonly what: string
}): Effect.fn.Return<
  HttpClientResponse.HttpClientResponse,
  CommandFailed,
  HttpClient.HttpClient | Signature.Signature
> {
  const agentJwt = yield* issueJwt({
    privateKey: input.agentKeys.privateKey,
    typ: "agent+jwt",
    origin: input.origin,
    iss: input.hostId,
    sub: input.agentId
  })
  return yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/capability/execute",
    status: input.status,
    headers: { authorization: `Bearer ${agentJwt}` },
    body: { capability: agentListItemsCapability, arguments: { organizationId: input.organizationId } },
    what: input.what
  })
})

const executeOk = Effect.fn("TrialAgent.executeOk")(function* (input: {
  readonly origin: string
  readonly hostId: string
  readonly agentId: string
  readonly agentKeys: AgentKeyPair
  readonly organizationId: string
  readonly what: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient | Signature.Signature> {
  const response = yield* executeCapability({ ...input, status: 200 })
  const result = yield* decoded({ response, schema: ExecuteSuccess, what: input.what })
  yield* holds({
    ok: result.data.organizationId === input.organizationId,
    message: `${input.what} returned organizationId ${result.data.organizationId} instead of ${input.organizationId}.`
  })
})

const executeRefused = Effect.fn("TrialAgent.executeRefused")(function* (input: {
  readonly origin: string
  readonly hostId: string
  readonly agentId: string
  readonly agentKeys: AgentKeyPair
  readonly organizationId: string
  readonly error: string
  readonly what: string
  readonly message: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient | Signature.Signature> {
  const response = yield* executeCapability({
    origin: input.origin,
    hostId: input.hostId,
    agentId: input.agentId,
    agentKeys: input.agentKeys,
    organizationId: input.organizationId,
    status: 403,
    what: input.what
  })
  const refused = yield* decoded({ response, schema: AgentErrorReply, what: input.what })
  yield* holds({ ok: refused.error === input.error, message: input.message })
})

const verify = Effect.fn("TrialAgent.verify")(
  function* (input: {
    readonly expiry: boolean
  }): Effect.fn.Return<void, CommandFailed | Config.ConfigError, HttpClient.HttpClient | Signature.Signature> {
    const origin = yield* trialOrigin
    const discoveryResponse = yield* send({
      origin,
      method: "GET",
      path: agentConfigurationPath,
      status: 200,
      what: "Reading Agent Auth discovery document"
    })
    const discovery = yield* decoded({
      response: discoveryResponse,
      schema: DiscoveryReply,
      what: "Reading Agent Auth discovery document"
    })
    yield* holds({
      ok:
        discovery.provider_name === "inventory" &&
        discovery.endpoints.execute === `${origin}/api/auth/capability/execute`,
      message: "Agent Auth discovery document did not advertise inventory endpoints."
    })

    const password = yield* Config.Redacted("AUTH_INTEGRATION_REVIEWER_PASSWORD")
    const cookies = yield* signIn({ origin, email: reviewer, password, what: "The Prairie admin's sign-in" })

    const hostKeys = yield* newKeyPair
    const hostResponse = yield* send({
      origin,
      method: "POST",
      path: "/api/auth/host/create",
      status: 200,
      cookies,
      body: { name: "Trial integration host", public_key: hostKeys.publicKey, default_capabilities: [] },
      what: "Creating an Agent Auth host"
    })
    const host = yield* decoded({ response: hostResponse, schema: HostCreated, what: "Creating an Agent Auth host" })
    yield* holds({
      ok: AgentRecordStatus.is.active(host.status),
      message: "The created Agent Auth host did not become active."
    })

    const agentAKeys = yield* newKeyPair
    const agentAId = yield* registerAgent({
      origin,
      hostId: host.hostId,
      hostKeys,
      agentKeys: agentAKeys,
      name: "Trial expiry agent",
      what: "Registering delegated Agent A"
    })
    yield* executeRefused({
      origin,
      hostId: host.hostId,
      agentId: agentAId,
      agentKeys: agentAKeys,
      organizationId: prairieId,
      error: "capability_not_granted",
      what: "Executing list_items before capability grant",
      message: "An ungranted agent was not refused with capability_not_granted."
    })
    yield* grantPrairieRead({
      origin,
      cookies,
      agentId: agentAId,
      ttl: shortGrantTtlSeconds,
      what: "Granting short-TTL list_items to Agent A"
    })
    yield* executeOk({
      origin,
      hostId: host.hostId,
      agentId: agentAId,
      agentKeys: agentAKeys,
      organizationId: prairieId,
      what: "Executing list_items on Prairie as Agent A"
    })
    yield* executeRefused({
      origin,
      hostId: host.hostId,
      agentId: agentAId,
      agentKeys: agentAKeys,
      organizationId: northlineId,
      error: "constraint_violated",
      what: "Executing list_items on Northline as Prairie-scoped Agent A",
      message: "Cross-organization execution was not refused with constraint_violated."
    })
    if (input.expiry) {
      yield* Effect.sleep(pastShortGrantTtl)
      yield* executeRefused({
        origin,
        hostId: host.hostId,
        agentId: agentAId,
        agentKeys: agentAKeys,
        organizationId: prairieId,
        error: "capability_not_granted",
        what: "Executing list_items after short-TTL grant expiry",
        message: "An expired capability grant was not refused with capability_not_granted."
      })
    }

    const agentBKeys = yield* newKeyPair
    const agentBId = yield* registerAgent({
      origin,
      hostId: host.hostId,
      hostKeys,
      agentKeys: agentBKeys,
      name: "Trial revoke agent",
      what: "Registering delegated Agent B"
    })
    yield* grantPrairieRead({
      origin,
      cookies,
      agentId: agentBId,
      ttl: 300,
      what: "Granting list_items to Agent B"
    })
    yield* executeOk({
      origin,
      hostId: host.hostId,
      agentId: agentBId,
      agentKeys: agentBKeys,
      organizationId: prairieId,
      what: "Executing list_items on Prairie as Agent B"
    })
    const revokeBResponse = yield* send({
      origin,
      method: "POST",
      path: "/api/auth/agent/revoke",
      status: 200,
      cookies,
      body: { agent_id: agentBId },
      what: "Revoking Agent B"
    })
    const revokedB = yield* decoded({ response: revokeBResponse, schema: RevokeReply, what: "Revoking Agent B" })
    yield* holds({
      ok: AgentRecordStatus.is.revoked(revokedB.status),
      message: "Revoking Agent B did not report status revoked."
    })
    yield* executeRefused({
      origin,
      hostId: host.hostId,
      agentId: agentBId,
      agentKeys: agentBKeys,
      organizationId: prairieId,
      error: "agent_revoked",
      what: "Executing list_items after Agent B revocation",
      message: "A revoked agent was not refused with agent_revoked."
    })

    yield* send({
      origin,
      method: "POST",
      path: "/api/auth/agent/revoke",
      status: 200,
      cookies,
      body: { agent_id: agentAId },
      what: "Cleaning up Agent A"
    })
    yield* send({
      origin,
      method: "POST",
      path: "/api/auth/host/revoke",
      status: 200,
      cookies,
      body: { host_id: host.hostId },
      what: "Cleaning up trial Agent Auth host"
    })
    yield* Console.log(
      "Verified Agent Auth discovery (HTTP 200), capability grant, Prairie list_items execution, Northline constraint refusal, short-TTL grant expiry refusal (HTTP 403), and agent revocation refusal (HTTP 403)."
    )
  },
  Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" })
)

const cryptoLayer = Signature.layerWebCrypto.pipe(Layer.provide(SecureRandom.layerWebCrypto))

/**
 * Grant, execute, expire and revoke a delegated Prairie agent on the deployed stage.
 *
 * @category commands
 */
export const authTrialAgentCommand = Command.make(
  "trial-agent",
  {
    expiry: Flag.Boolean("expiry").pipe(
      Flag.withDefault(true),
      Flag.withDescription("Wait past the short capability grant TTL and verify expired grants are refused")
    )
  },
  verify
).pipe(
  Command.provide(Layer.merge(FetchHttpClient.layer, cryptoLayer)),
  Command.withDescription("Check step 17's Agent Auth lifecycle (grant, execute, expire, revoke) on the stage"),
  example({ does: "Grants, executes, expires and revokes a delegated Prairie agent" })
)
