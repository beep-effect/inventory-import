/**
 * {@link KnowledgeCredentialsLive} checks the token's scopes ({@link McpScope}) against the requested
 * {@link KnowledgeNeed}. `knowledge:propose` proposes and never rules, `knowledge:read` reads and never proposes,
 * and `items:read` reaches only the items route on {@link McpRoute}. A token is never a ruling credential,
 * whatever its scopes.
 *
 * @packageDocumentation
 */

import { expect, it, layer } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Headers from "effect/http/Headers"
import * as HttpRouter from "effect/http/HttpRouter"

import type { BetterAuthShape } from "@beep/better-auth/BetterAuth"
import { BetterAuth, McpBearerVerdict } from "@beep/better-auth/BetterAuth"
import { BetterAuthTest } from "@beep/better-auth/BetterAuthTest"

import { AccessMemoryRef } from "@inventory/access-domain/AccessState.memory"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { KnowledgeCredentialsLive } from "@inventory/access-host/KnowledgeCredentials"
import type { McpItemSourceShape } from "@inventory/access-host/McpItems"
import { McpItemSource, McpRoute } from "@inventory/access-host/McpItems"
import { McpScope, ScopeText } from "@inventory/access-host/McpScopes"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { Role } from "@inventory/kernel/Role"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, noOperator } from "@inventory/kernel/SessionLookup"
import { KnowledgeRefused } from "@inventory/knowledge-contract/Knowledge.rejection"
import { KnowledgeCredentials } from "@inventory/knowledge-contract/KnowledgeCredentials.port"
import { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import { agentRunOf } from "@inventory/knowledge-contract/values/KnowledgeCaller.value"
import type { KnowledgeNeed } from "@inventory/knowledge-contract/values/KnowledgeNeed.value"
import { KnowledgeScope } from "@inventory/knowledge-contract/values/KnowledgeScope.value"
import { AssertionResponse, PasskeyAssertion } from "@inventory/knowledge-contract/values/PasskeyAssertion.value"

import { dana, danaAccount, danaMembership } from "./support/dana.ts"

const issuer = "http://localhost"

/** One token as the fake issuer knows it: the header that carries it and the scopes it was granted. */
interface Grant {
  readonly header: string
  readonly scopes: ReadonlyArray<McpScope>
}

const itemsToken: Grant = { header: "Bearer items-token", scopes: [McpScope.Enum["items:read"]] }
const proposeToken: Grant = { header: "Bearer propose-token", scopes: [McpScope.Enum["knowledge:propose"]] }
const readToken: Grant = { header: "Bearer read-token", scopes: [McpScope.Enum["knowledge:read"]] }
const grants = [itemsToken, proposeToken, readToken]

const claims = {
  sub: danaAccount.userId,
  client_id: "Claude",
  organization_id: dana.organizationId,
  email: danaAccount.email
}

const verdictFor = (check: { readonly authorization: O.Option<string>; readonly scope: string }): McpBearerVerdict =>
  check.authorization.pipe(
    O.flatMap((header) => A.findFirst(grants, (grant) => grant.header === header)),
    O.match({
      onNone: () => McpBearerVerdict.Rejected({ response: new Response(null, { status: 401 }) }),
      onSome: (grant) =>
        A.some(grant.scopes, (scope) => scope === check.scope)
          ? McpBearerVerdict.Verified({ claims })
          : McpBearerVerdict.Rejected({ response: new Response(null, { status: 403 }) })
    })
  )

type McpBearer = NonNullable<BetterAuthShape["mcpBearer"]>

const verify: McpBearer["verify"] = dual(
  2,
  (request: Request, options: { readonly scope: string }): Effect.Effect<McpBearerVerdict> =>
    Effect.succeed(
      verdictFor({ authorization: O.fromNullishOr(request.headers.get("authorization")), scope: options.scope })
    )
)

/** A signed-out {@link BetterAuth} whose MCP issuer knows all three tokens and honors every consent. */
const issuing = Layer.effect(
  BetterAuth,
  Effect.gen(function* () {
    const base = yield* BetterAuth
    const handle: BetterAuthShape["handle"] = base.handle
    const endpoint: BetterAuthShape["endpoint"] = base.endpoint
    const session: BetterAuthShape["session"] = base.session
    const api: BetterAuthShape["api"] = base.api
    const adapter: BetterAuthShape["adapter"] = base.adapter
    const publicOrigin: BetterAuthShape["publicOrigin"] = base.publicOrigin
    const consentStands: McpBearer["consentStands"] = () => Effect.succeed(true)
    const mcpBearer: BetterAuthShape["mcpBearer"] = { issuer, verify, consentStands }
    return BetterAuth.of({ handle, endpoint, session, api, adapter, publicOrigin, mcpBearer })
  })
).pipe(Layer.provide(BetterAuthTest.signedOut))

const nobodySignedIn = Layer.sync(SessionLookup, () => {
  const verdictOf: SessionLookupShape["verdictOf"] = () =>
    Effect.fail(NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }))
  const memberNow: SessionLookupShape["memberNow"] = () => Effect.succeedNone
  const operatorOf: SessionLookupShape["operatorOf"] = noOperator
  return SessionLookup.of({ verdictOf, memberNow, operatorOf })
})

const directory = MemberDirectory.memory.pipe(
  Layer.provide(AccessMemoryRef.seeded({ accounts: [danaAccount], memberships: [danaMembership] }))
)

const credentials = KnowledgeCredentialsLive.pipe(Layer.provide(Layer.mergeAll(issuing, directory, nobodySignedIn)))

const scopeMissing = KnowledgeRefused.make({ reason: "ScopeMissing" })

const identifying = (call: { readonly grant: Grant; readonly need: KnowledgeNeed }) =>
  KnowledgeCredentials.pipe(
    Effect.flatMap((service) =>
      service.identify({ headers: Headers.fromInput({ authorization: call.grant.header }), need: call.need })
    )
  )

/** The {@link KnowledgeRefused} value for a denied call, or `Identified` when the call succeeds. */
const refusalOf = (call: { readonly grant: Grant; readonly need: KnowledgeNeed }) =>
  identifying(call).pipe(Effect.match({ onFailure: (refusal) => refusal, onSuccess: () => "Identified" }))

layer(credentials)("the knowledge scopes of an agent's token", (it) => {
  it.effect(
    "a knowledge:propose token proposes as an editor-capped agent and is refused reads and rulings",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, KnowledgeCredentials> {
      const proposer = yield* identifying({ grant: proposeToken, need: "Propose" }).pipe(Effect.orDie)
      expect(proposer.memberId).toBe(dana.id)
      expect(proposer.organizationId).toBe(dana.organizationId)
      assertSome(
        O.map(agentRunOf(proposer), (run) => run.agent),
        "Claude"
      )
      assertSome(
        O.map(agentRunOf(proposer), (run) => run.maxRole),
        Role.Enum.editor
      )
      const read = yield* refusalOf({ grant: proposeToken, need: "Read" })
      expect(read).toEqual(scopeMissing)
      const rule = yield* refusalOf({ grant: proposeToken, need: "Rule" })
      expect(rule).toEqual(scopeMissing)
    })
  )

  it.effect(
    "a knowledge:read token reads as a viewer-capped agent and is refused proposals and rulings",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, KnowledgeCredentials> {
      const reader = yield* identifying({ grant: readToken, need: "Read" }).pipe(Effect.orDie)
      assertSome(
        O.map(agentRunOf(reader), (run) => run.maxRole),
        Role.Enum.viewer
      )
      const propose = yield* refusalOf({ grant: readToken, need: "Propose" })
      expect(propose).toEqual(scopeMissing)
      const rule = yield* refusalOf({ grant: readToken, need: "Rule" })
      expect(rule).toEqual(scopeMissing)
    })
  )

  it.effect(
    "an items:read token reaches no knowledge route",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, KnowledgeCredentials> {
      const propose = yield* refusalOf({ grant: itemsToken, need: "Propose" })
      expect(propose).toEqual(scopeMissing)
      const read = yield* refusalOf({ grant: itemsToken, need: "Read" })
      expect(read).toEqual(scopeMissing)
    })
  )

  it.effect(
    "a token never signs a ruling, whatever its scopes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, KnowledgeCredentials> {
      const assertion = PasskeyAssertion.make(
        {
          id: "credential",
          rawId: "credential",
          type: "public-key",
          response: AssertionResponse.make({ clientDataJSON: "e30", authenticatorData: "AA", signature: "AA" })
        },
        { disableChecks: true }
      )
      const service = yield* KnowledgeCredentials
      const refused = yield* service
        .signedBy({
          headers: Headers.fromInput({ authorization: proposeToken.header }),
          assertion,
          digest: Digest.make(Str.repeat("0", 64))
        })
        .pipe(Effect.match({ onFailure: (refusal) => refusal, onSuccess: () => "Signed" }))
      expect(refused).toEqual(scopeMissing)
    })
  )
})

it.effect(
  "the items route refuses a token that carries only knowledge scopes",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const items = Layer.sync(McpItemSource, () => {
      const list: McpItemSourceShape["list"] = Effect.fn("McpItemSource.list")(() => Effect.succeed([]))
      return McpItemSource.of({ list })
    })
    const mounted = McpRoute.pipe(Layer.provide(Layer.mergeAll(issuing, directory, items)))
    const statuses = yield* Effect.acquireUseRelease(
      Effect.sync(() => HttpRouter.toWebHandler(mounted, { disableLogger: true })),
      ({ handler }) =>
        Effect.forEach(
          [proposeToken, readToken],
          (grant) =>
            Effect.promise(() =>
              handler(new Request(`${issuer}/mcp`, { method: "POST", headers: { authorization: grant.header } }))
            ).pipe(Effect.map((response) => response.status)),
          { concurrency: 1 }
        ),
      ({ dispose }) => Effect.promise(() => dispose())
    )
    expect(statuses).toEqual([403, 403])
  })
)

it("every knowledge scope is one this site grants, and the scope text reads only granted words", () => {
  expect(A.every(KnowledgeScope.literals, (scope) => A.contains(McpScope.literals, scope))).toBe(true)
  assertSome(S.decodeOption(ScopeText)("items:read knowledge:propose"), [
    McpScope.Enum["items:read"],
    McpScope.Enum["knowledge:propose"]
  ])
  assertNone(S.decodeOption(ScopeText)("knowledge:write"))
  assertNone(S.decodeOption(ScopeText)("items:read  knowledge:read"))
})
