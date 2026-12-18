/**
 * Agent Auth on the PostgreSQL authentication store: host registration, delegated agent registration, capability grants
 * constrained to one organization, short-TTL grant expiry, and agent or host revocation. {@link agentAccess} publishes
 * only the read-only `list_items` capability ({@link agentListItemsCapability}), constrained to an `organizationId`
 * whose delegating member still belongs to that organization.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as CryptoError from "effect/crypto/CryptoError"
import * as KeyFormat from "effect/crypto/KeyFormat"
import * as Signature from "effect/crypto/Signature"
import * as Base64Url from "effect/encoding/Base64Url"

import type { AgentCapabilityGrant } from "@better-auth/agent-auth"
import { AGENT_AUTH_ERROR_CODES, agentAuth, agentError } from "@better-auth/agent-auth"
import type { GenericEndpointContext } from "@better-auth/core"
import type { BetterAuthPlugin } from "better-auth"
import { APIError } from "better-auth/api"

import { HookRefused, hookAwaited } from "@beep/better-auth/Hooks"
import { UnknownValue } from "@beep/schema/Wire"

import { OrganizationId, UserId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"
import { $I } from "./internal/identity.ts"

/**
 * The capability name published by {@link agentAccess} at {@link agentConfigurationPath} and executed by approved
 * agents.
 *
 * @category constants
 */
export const agentListItemsCapability = "list_items"

/**
 * Lifetime in seconds that {@link agentAccess} assigns to a grant for {@link agentListItemsCapability} when a caller
 * omits `ttl`.
 *
 * @category constants
 */
export const defaultAgentGrantTtlSeconds = 3600

/**
 * The public well-known discovery path serving Agent Auth metadata from {@link agentConfigurationAuthPath}.
 *
 * @category constants
 */
export const agentConfigurationPath = "/.well-known/agent-configuration"

/**
 * The Better Auth endpoint path handling Agent Auth discovery under `/api/auth` for the public
 * {@link agentConfigurationPath}.
 *
 * @category constants
 */
export const agentConfigurationAuthPath = "/api/auth/agent-configuration"

/**
 * Reads an organization's stored items as JSON for {@link agentAccess} or fails with {@link StorageUnavailable}.
 *
 * @category models
 */
export type AgentItemsReader = (
  organizationId: OrganizationId
) => Effect.Effect<ReadonlyArray<S.Json>, StorageUnavailable>

/**
 * An Ed25519 key pair from {@link generateAgentKeyPair} with a private key for {@link signAgentJwt} and a minimal JWK
 * public representation.
 *
 * @category models
 */
export interface AgentKeyPair {
  readonly privateKey: Signature.PrivateKey<Signature.Ed25519>
  readonly publicKey: {
    readonly kty: string
    readonly crv: string
    readonly x: string
  }
}

class Ed25519PublicJwk extends S.Opaque<Ed25519PublicJwk, { readonly brand: unique symbol }>()(
  S.Struct({
    kty: S.NonEmptyString.pipe(S.annotateKey({ description: "The JSON Web Key family" })),
    crv: S.NonEmptyString.pipe(S.annotateKey({ description: "The elliptic curve identifier" })),
    x: S.NonEmptyString.pipe(S.annotateKey({ description: "The base64url public key material" }))
  }).pipe($I.annotate("Ed25519PublicJwk", { description: "An Ed25519 public key encoded as a JSON Web Key" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class ListItemsArgs extends S.Opaque<ListItemsArgs, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(
      S.annotateKey({ description: "The organization identifier whose items the agent asks to read" })
    )
  }).pipe($I.annotate("ListItemsArgs", { description: "Arguments passed when executing the list_items capability" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class SingleOrganizationBareGrant extends S.Opaque<SingleOrganizationBareGrant, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(
      S.annotateKey({ description: "The single organization identifier authorized by the grant" })
    )
  }).pipe(
    $I.annotate("SingleOrganizationBareGrant", {
      description: "Capability grant constraints carrying a bare single organization identifier"
    })
  )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this, { onExcessProperty: "error" })
}

class SingleOrganizationEqGrant extends S.Opaque<SingleOrganizationEqGrant, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: S.Struct({
      eq: OrganizationId.pipe(
        S.annotateKey({ description: "The single organization identifier authorized by the grant" })
      )
    }).pipe(S.annotateKey({ description: "The eq operator constraining a single organization identifier" }))
  }).pipe(
    $I.annotate("SingleOrganizationEqGrant", {
      description: "Capability grant constraints carrying an eq-constrained single organization identifier"
    })
  )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this, { onExcessProperty: "error" })
}

const decodeSingleOrganizationGrant = (constraints: unknown): O.Option<OrganizationId> =>
  SingleOrganizationBareGrant.decodeUnknownOption(constraints).pipe(
    O.map((grant) => grant.organizationId),
    O.orElse(() =>
      SingleOrganizationEqGrant.decodeUnknownOption(constraints).pipe(O.map((grant) => grant.organizationId.eq))
    )
  )

class StoredMemberRow extends S.Opaque<StoredMemberRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.NonEmptyString.pipe(S.annotateKey({ description: "The membership identifier" })),
    removedAt: S.OptionFromOptionalNullOr(S.String).pipe(
      S.annotateKey({ description: "When the member was removed from the organization, when present" })
    )
  }).pipe($I.annotate("StoredMemberRow", { description: "A stored membership row checked before agent execution" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

const decodeUserId = S.decodeUnknownEffect(UserId)
const encodeSegment = (value: UnknownValue) =>
  UnknownValue.FromJson.encodeEffect(value).pipe(Effect.map(Base64Url.encode))
const refused = (message: string) => HookRefused.make({ message })

const constraintViolated = (message: string): APIError =>
  agentError("FORBIDDEN", AGENT_AUTH_ERROR_CODES.CONSTRAINT_VIOLATED, message)

/**
 * Generates an Ed25519 {@link AgentKeyPair} for a host or agent with a public JWK for registration and a private key
 * for {@link signAgentJwt}.
 *
 * @category programs
 */
export const generateAgentKeyPair: Effect.Effect<
  AgentKeyPair,
  CryptoError.CryptoError | S.SchemaError,
  Signature.Signature
> = Effect.gen(function* () {
  const signature = yield* Signature.Signature
  const pair = yield* signature.generateKeyPair(Signature.ed25519)
  const raw = yield* KeyFormat.encode(KeyFormat.jwk, pair.publicKey)
  const publicKey = yield* Ed25519PublicJwk.decodeUnknownEffect(raw)
  return {
    privateKey: pair.privateKey,
    publicKey: { kty: publicKey.kty, crv: publicKey.crv, x: publicKey.x }
  }
})

/**
 * Uses the private key of an {@link AgentKeyPair} from {@link generateAgentKeyPair} to sign an EdDSA `host+jwt` or
 * `agent+jwt` compact token for Agent Auth registration and capability execution.
 *
 * @category programs
 */
export const signAgentJwt = Effect.fn("AgentAuth.signJwt")(function* (input: {
  readonly privateKey: Signature.PrivateKey<Signature.Ed25519>
  readonly typ: "host+jwt" | "agent+jwt"
  readonly payload: UnknownValue
}): Effect.fn.Return<string, CryptoError.CryptoError | S.SchemaError, Signature.Signature> {
  const signature = yield* Signature.Signature
  const header = yield* encodeSegment({ alg: "EdDSA", typ: input.typ })
  const body = yield* encodeSegment(input.payload)
  const signingInput = `${header}.${body}`
  const bytes = yield* signature.sign(input.privateKey, new TextEncoder().encode(signingInput))
  return `${signingInput}.${Base64Url.encode(bytes)}`
})

const executeListItems = Effect.fn("AgentAuth.executeListItems")(function* (input: {
  readonly capability: string
  readonly args: R.ReadonlyRecord<string, unknown> | undefined
  readonly grant: AgentCapabilityGrant
  readonly userId: string | null
  readonly ctx: GenericEndpointContext
  readonly readItems: O.Option<AgentItemsReader>
}): Effect.fn.Return<
  { readonly organizationId: OrganizationId; readonly items: ReadonlyArray<S.Json> },
  HookRefused | APIError
> {
  if (input.capability !== agentListItemsCapability) {
    return yield* refused("That capability is not available.")
  }
  const parsedArgs = yield* ListItemsArgs.decodeUnknownEffect(input.args).pipe(
    Effect.mapError(() => refused("Provide the organizationId to list items for."))
  )
  const authorizedOrganizationId = yield* decodeSingleOrganizationGrant(input.grant.constraints).pipe(
    Effect.fromOption,
    Effect.mapError(() => constraintViolated("The capability grant must authorize exactly one organization."))
  )
  if (authorizedOrganizationId !== parsedArgs.organizationId) {
    return yield* Effect.fail(constraintViolated("The requested organization does not match the capability grant."))
  }
  const userId = yield* decodeUserId(input.userId).pipe(
    Effect.mapError(() => refused("An agent execution requires a delegating member."))
  )
  const memberRow = yield* Effect.tryPromise({
    try: () =>
      input.ctx.context.adapter.findOne<unknown>({
        model: "member",
        where: [
          { field: "userId", value: userId },
          { field: "organizationId", value: authorizedOrganizationId }
        ]
      }),
    catch: () => refused("Membership could not be verified.")
  })
  const member = yield* O.fromNullishOr(memberRow).pipe(
    O.flatMap(StoredMemberRow.decodeUnknownOption),
    Effect.fromOption,
    Effect.mapError(() => refused("The delegating member no longer belongs to this organization."))
  )
  yield* O.match(member.removedAt, {
    onNone: () => Effect.void,
    onSome: () => Effect.fail(refused("The delegating member no longer belongs to this organization."))
  })
  const readItems = yield* Effect.fromOption(input.readItems).pipe(
    Effect.mapError(() => refused("Item listing is not configured on this handler."))
  )
  const items = yield* readItems(authorizedOrganizationId).pipe(
    Effect.mapError(() =>
      APIError.from("SERVICE_UNAVAILABLE", {
        code: "STORAGE_UNAVAILABLE",
        message: "Inventory storage is temporarily unavailable."
      })
    )
  )
  return { organizationId: authorizedOrganizationId, items }
})

/**
 * The {@link AuthPluginDeclaration} for Agent Auth on PostgreSQL. It publishes {@link agentListItemsCapability} and
 * uses the supplied {@link AgentItemsReader} to execute it. Constructs the plugin per build so its in-memory JTI cache
 * timer is never allocated at module load inside Cloudflare Workers.
 *
 * @category constructors
 */
export const agentAccess = (input: { readonly readItems: O.Option<AgentItemsReader> }): AuthPluginDeclaration => {
  const plugin = agentAuth({
    providerName: "inventory",
    providerDescription: "Inventory read-only agent capabilities",
    allowDynamicHostRegistration: false,
    modes: ["delegated"],
    defaultHostCapabilities: [],
    allowedKeyAlgorithms: ["Ed25519"],
    resolveGrantTTL: ({ capability }) =>
      capability === agentListItemsCapability ? defaultAgentGrantTtlSeconds : undefined,
    capabilities: [
      {
        name: agentListItemsCapability,
        description: "List the items of one organization the delegating member belongs to.",
        requiredConstraints: ["organizationId"],
        grantTTL: defaultAgentGrantTtlSeconds,
        input: {
          type: "object",
          properties: {
            organizationId: {
              type: "string",
              description: "The organization identifier whose items to list"
            }
          },
          required: ["organizationId"]
        }
      }
    ],
    onExecute: ({ capability, arguments: args, agentSession, grant, ctx }) =>
      executeListItems({
        capability,
        args,
        grant,
        userId: agentSession.userId,
        ctx,
        readItems: input.readItems
      }).pipe(hookAwaited)
  })
  // Namespace Agent Auth's device-code endpoint key so it does not overwrite deviceAuthorization's /device/code route.
  const { deviceCode, ...otherEndpoints } = plugin.endpoints
  const namespaced: BetterAuthPlugin = {
    ...plugin,
    endpoints: { ...otherEndpoints, agentDeviceCode: deviceCode }
  }
  return {
    id: plugin.id,
    stores: PluginStores.Enum.Postgres,
    plugins: [namespaced],
    disabledPaths: []
  }
}
