/**
 * {@link KnowledgeCredentialsLive} reads the request's credential to identify the caller and the passkey that
 * signed a ruling. A bearer token must pass checks for the route's scope, consent and membership.
 * {@link SessionLookup} checks sessions. A ruling requires a session and that person's passkey, never a bearer token.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Base64 from "effect/encoding/Base64"
import * as Base64Url from "effect/encoding/Base64Url"
import * as Hex from "effect/encoding/Hex"
import * as Headers from "effect/http/Headers"

import { verifyAuthenticationResponse } from "@simplewebauthn/server"

import type { BetterAuthShape } from "@beep/better-auth/BetterAuth"
import { BetterAuth, McpBearerVerdict } from "@beep/better-auth/BetterAuth"

import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { AgentRun } from "@inventory/kernel/AgentRun"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { DisplayName } from "@inventory/kernel/Text"
import type { KnowledgeRefusalReason } from "@inventory/knowledge-contract/Knowledge.rejection"
import { KnowledgeRefused } from "@inventory/knowledge-contract/Knowledge.rejection"
import type { KnowledgeCredentialsShape } from "@inventory/knowledge-contract/KnowledgeCredentials.port"
import { KnowledgeCredentials } from "@inventory/knowledge-contract/KnowledgeCredentials.port"
import type { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import { KeyId } from "@inventory/knowledge-contract/values/KeyId.id"
import { KnowledgeCaller } from "@inventory/knowledge-contract/values/KnowledgeCaller.value"
import { KnowledgeNeed, agentCapFor, scopeFor } from "@inventory/knowledge-contract/values/KnowledgeNeed.value"
import type { PasskeyAssertion } from "@inventory/knowledge-contract/values/PasskeyAssertion.value"

import { mcpResourceOf } from "./McpIssuer.config.ts"
import { GrantClaims, McpRefused, grantedMember } from "./McpItems.http.ts"
import { findAuthRow } from "./internal/authRead.ts"
import { $I } from "./internal/identity.ts"
import { webHeadersOf } from "./internal/signedIn.ts"
import { readRefused, sessionRefused } from "./internal/storage.ts"

class StoredPasskey extends S.Opaque<StoredPasskey, { readonly brand: unique symbol }>()(
  S.Struct({
    userId: S.String.pipe(S.annotateKey({ description: "The account the passkey belongs to" })),
    credentialID: S.String.pipe(S.annotateKey({ description: "The credential ID, base64url" })),
    publicKey: S.String.pipe(S.annotateKey({ description: "The COSE public key, base64" })),
    counter: S.Finite.pipe(S.annotateKey({ description: "The signature counter last seen" }))
  }).pipe($I.annotate("StoredPasskey", { description: "A passkey row as the passkey plugin stores it" }))
) {}

const passkeyRows = { model: "passkey", one: S.decodeUnknownEffect(StoredPasskey) }

const refused = (reason: KnowledgeRefusalReason) => Effect.fail(KnowledgeRefused.make({ reason }))

/** A request carrying an `Authorization` header asks as a token, whatever its scheme: it is never read as a session. */
const asksWithToken = (headers: Headers.Headers): boolean => O.isSome(Headers.get(headers, "authorization"))

/** A rejected {@link McpBearerVerdict} means missing scope for HTTP 403 and an unreadable grant otherwise. */
const tokenRefusal = (response: Response): KnowledgeRefusalReason =>
  response.status === 403 ? "ScopeMissing" : "UnreadableGrant"

const agentOf = Effect.fn("KnowledgeCredentials.agent")(function* (call: {
  readonly auth: BetterAuthShape
  readonly headers: Headers.Headers
  readonly need: KnowledgeNeed
}): Effect.fn.Return<KnowledgeCaller, KnowledgeRefused | StorageUnavailable, MemberDirectory> {
  const scope = scopeFor(call.need)
  if (O.isNone(scope)) return yield* refused("ScopeMissing")
  const served = O.fromUndefinedOr(call.auth.mcpBearer)
  if (O.isNone(served)) return yield* refused("UnreadableGrant")
  const bearer = served.value
  const web = new Request(bearer.issuer, { headers: webHeadersOf(call.headers) })
  const verdict = yield* bearer
    .verify(web, { issuer: bearer.issuer, audience: mcpResourceOf(bearer.issuer), scope: scope.value })
    .pipe(sessionRefused)
  if (McpBearerVerdict.$is("Rejected")(verdict)) return yield* refused(tokenRefusal(verdict.response))
  const claims = yield* GrantClaims.decodeUnknownEffect(verdict.claims).pipe(Effect.option)
  if (O.isNone(claims)) return yield* refused("UnreadableGrant")
  const grant = claims.value
  const consent = yield* bearer
    .consentStands({ userId: grant.sub, clientId: grant.client_id, referenceId: grant.organization_id })
    .pipe(Effect.orElseSucceed(() => false))
  const member = yield* grantedMember({
    consent,
    userId: grant.sub,
    email: Redacted.value(grant.email),
    organizationId: grant.organization_id
  }).pipe(Effect.catchIf(McpRefused.is, (refusal) => refused(refusal.reason)))
  const agent = DisplayName.decodeOption(grant.client_id)
  if (O.isNone(agent)) return yield* refused("UnreadableGrant")
  return KnowledgeCaller.cases.Agent.make({
    organizationId: member.organizationId,
    memberId: member.id,
    role: member.role,
    run: AgentRun.make({ agent: agent.value, maxRole: agentCapFor(call.need) })
  })
})

const personOf = Effect.fn("KnowledgeCredentials.person")(function* (call: {
  readonly headers: Headers.Headers
  readonly need: KnowledgeNeed
}): Effect.fn.Return<KnowledgeCaller, KnowledgeRefused | StorageUnavailable, SessionLookup> {
  const sessions = yield* SessionLookup
  const verdict = yield* sessions
    .verdictOf(call.headers)
    .pipe(Effect.catchTag("NotSignedIn", () => refused("NoCredential")))
  // A ruling is the person's own: an operator signed in as somebody else never rules for them.
  if (KnowledgeNeed.is.Rule(call.need) && O.isSome(verdict.impersonator)) return yield* refused("NotThePerson")
  return KnowledgeCaller.cases.Person.make({
    organizationId: verdict.member.organizationId,
    memberId: verdict.member.id,
    role: verdict.member.role
  })
})

/** The WebAuthn challenge a ruling digest is carried as: its 32 bytes, base64url. */
const challengeOf = (digest: Digest): O.Option<string> =>
  Result.getSuccess(Hex.decode(digest)).pipe(O.map(Base64Url.encode))

/** The site a passkey answers for: the public origin, when one is configured. */
const siteOf = (auth: BetterAuthShape): O.Option<URL> => O.flatMap(auth.publicOrigin, S.decodeOption(S.URLFromString))

const verifies = Effect.fn("KnowledgeCredentials.verifies")(function* (call: {
  readonly key: StoredPasskey
  readonly assertion: PasskeyAssertion
  readonly challenge: string
  readonly site: URL
}): Effect.fn.Return<boolean> {
  const publicKey = Result.getSuccess(Base64.decode(call.key.publicKey))
  if (O.isNone(publicKey)) return false
  return yield* Effect.tryPromise({
    try: () =>
      verifyAuthenticationResponse({
        response: {
          id: call.assertion.id,
          rawId: call.assertion.rawId,
          type: call.assertion.type,
          clientExtensionResults: {},
          response: {
            clientDataJSON: call.assertion.response.clientDataJSON,
            authenticatorData: call.assertion.response.authenticatorData,
            signature: call.assertion.response.signature
          }
        },
        expectedChallenge: call.challenge,
        expectedOrigin: call.site.origin,
        expectedRPID: call.site.hostname,
        credential: {
          id: call.key.credentialID,
          publicKey: new Uint8Array(publicKey.value),
          counter: call.key.counter
        },
        requireUserVerification: true
      }),
    catch: () => "unverified"
  }).pipe(Effect.match({ onFailure: () => false, onSuccess: (result) => result.verified }))
})

/**
 * Implements `KnowledgeCredentials` over {@link BetterAuth}, {@link MemberDirectory} and {@link SessionLookup}.
 *
 * **Details**
 *
 * - A request with an `Authorization` header is an agent's: its token is verified for the scope the route needs
 *   (`scopeFor`), so a `knowledge:read` token cannot propose, a `knowledge:propose` token cannot read, an `items:read`
 *   token reaches neither, and no token reaches a ruling.
 *   {@link grantedMember} checks that consent and membership still stand.
 * - Any other request is a person's, judged by the session lookup as every model call is.
 * - A ruling's assertion is verified with the signed-in person's own passkey, the one it names, against the ruling
 *   digest as the challenge, on the site's public origin. A site with no public origin verifies none.
 *
 * **Gotchas**
 *
 * The passkey's counter is not moved forward here: the ruling's command id keeps a replayed assertion from acting
 * twice, as a resend under one id answers the first receipt.
 *
 * @category layers
 */
export const KnowledgeCredentialsLive = Layer.effect(
  KnowledgeCredentials,
  Effect.gen(function* () {
    const auth = yield* BetterAuth
    const directory = yield* MemberDirectory
    const sessions = yield* SessionLookup
    const identify: KnowledgeCredentialsShape["identify"] = Effect.fn("KnowledgeCredentials.identify")(
      function* (call): Effect.fn.Return<KnowledgeCaller, KnowledgeRefused | StorageUnavailable> {
        if (asksWithToken(call.headers)) {
          return yield* agentOf({ auth, headers: call.headers, need: call.need }).pipe(
            Effect.provideService(MemberDirectory, directory)
          )
        }
        return yield* personOf(call).pipe(Effect.provideService(SessionLookup, sessions))
      }
    )
    const signedBy: KnowledgeCredentialsShape["signedBy"] = Effect.fn("KnowledgeCredentials.signedBy")(
      function* (call): Effect.fn.Return<KeyId, KnowledgeRefused | StorageUnavailable> {
        if (asksWithToken(call.headers)) return yield* refused("ScopeMissing")
        const session = yield* auth.session(webHeadersOf(call.headers)).pipe(sessionRefused)
        if (O.isNone(session)) return yield* refused("NoCredential")
        if (O.isSome(session.value.impersonatorName)) return yield* refused("NotThePerson")
        const against = O.all({ site: siteOf(auth), challenge: challengeOf(call.digest) })
        if (O.isNone(against)) return yield* refused("AssertionRefused")
        const stored = yield* findAuthRow({
          adapter: auth.adapter,
          spec: passkeyRows,
          where: [
            { field: "userId", value: session.value.userId },
            { field: "credentialID", value: call.assertion.id }
          ]
        }).pipe(readRefused("KnowledgeCredentials.signedBy"))
        if (O.isNone(stored)) return yield* refused("AssertionRefused")
        const verified = yield* verifies({
          key: stored.value,
          assertion: call.assertion,
          challenge: against.value.challenge,
          site: against.value.site
        })
        if (!verified) return yield* refused("AssertionRefused")
        return KeyId.make(stored.value.credentialID)
      }
    )
    return KnowledgeCredentials.of({ identify, signedBy })
  })
)
