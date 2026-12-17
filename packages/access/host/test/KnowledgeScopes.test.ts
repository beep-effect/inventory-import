/**
 * The scopes an agent's token carries decide which routes it reaches: `knowledge:propose` proposes and never rules,
 * `knowledge:read` reads and never proposes, and `items:read` reaches the items route only. A token is never a
 * ruling credential, whatever its scopes.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Headers from "effect/http/Headers"
import * as HttpRouter from "effect/http/HttpRouter"

import type { BetterAuthShape } from "@beep/better-auth/BetterAuth"
import { BetterAuth, McpBearerVerdict } from "@beep/better-auth/BetterAuth"
import { BetterAuthTest } from "@beep/better-auth/BetterAuthTest"

import { accessMemory } from "@inventory/access-domain/Access.memory"
import { KnowledgeCredentialsLive } from "@inventory/access-host/KnowledgeCredentials"
import type { McpItemSourceShape } from "@inventory/access-host/McpItems"
import { McpItemSource, McpRoute } from "@inventory/access-host/McpItems"
import { McpScope, ScopeText } from "@inventory/access-host/McpScopes"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { Role } from "@inventory/kernel/Role"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { KnowledgeRefused } from "@inventory/knowledge-contract/Knowledge.rejection"
import { KnowledgeCredentials } from "@inventory/knowledge-contract/KnowledgeCredentials.port"
import { Digest } from "@inventory/knowledge-contract/values/Digest.value"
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
  O.match(
    O.flatMap(check.authorization, (header) => A.findFirst(grants, (grant) => grant.header === header)),
    {
      onNone: () => McpBearerVerdict.Rejected({ response: new Response(null, { status: 401 }) }),
      onSome: (grant) =>
        A.some(grant.scopes, (scope) => scope === check.scope)
          ? McpBearerVerdict.Verified({ claims })
          : McpBearerVerdict.Rejected({ response: new Response(null, { status: 403 }) })
    }
  )

type McpBearer = NonNullable<BetterAuthShape["mcpBearer"]>

const verify: McpBearer["verify"] = dual(
  2,
  (request: Request, options: { readonly scope: string }): Effect.Effect<McpBearerVerdict> =>
    Effect.succeed(
      verdictFor({ authorization: O.fromNullishOr(request.headers.get("authorization")), scope: options.scope })
    )
)

/** A Better Auth with no session, whose MCP issuer knows the three tokens above and every consent still stands. */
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
  return SessionLookup.of({ verdictOf })
})

const directory = accessMemory({ accounts: [danaAccount], memberships: [danaMembership] })

const credentials = KnowledgeCredentialsLive.pipe(Layer.provide(Layer.mergeAll(issuing, directory, nobodySignedIn)))

const scopeMissing = KnowledgeRefused.make({ reason: "ScopeMissing" })

const identifying = (call: { readonly grant: Grant; readonly need: KnowledgeNeed }) =>
  KnowledgeCredentials.pipe(
    Effect.flatMap((service) =>
      service.identify({ headers: Headers.fromInput({ authorization: call.grant.header }), need: call.need })
    ),
    Effect.provide(credentials)
  )

it.effect(
  "a knowledge:propose token proposes as an editor-capped agent and is refused reads and rulings",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const proposer = yield* identifying({ grant: proposeToken, need: "Propose" }).pipe(Effect.orDie)
    expect(proposer.memberId).toBe(dana.id)
    expect(proposer.organizationId).toBe(dana.organizationId)
    expect(proposer).toMatchObject({ _tag: "Agent", run: { agent: "Claude", maxRole: Role.Enum.editor } })
    const read = yield* Effect.flip(identifying({ grant: proposeToken, need: "Read" }))
    expect(read).toEqual(scopeMissing)
    const rule = yield* Effect.flip(identifying({ grant: proposeToken, need: "Rule" }))
    expect(rule).toEqual(scopeMissing)
  })
)

it.effect(
  "a knowledge:read token reads as a viewer-capped agent and is refused proposals and rulings",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const reader = yield* identifying({ grant: readToken, need: "Read" }).pipe(Effect.orDie)
    expect(reader).toMatchObject({ _tag: "Agent", run: { maxRole: Role.Enum.viewer } })
    const propose = yield* Effect.flip(identifying({ grant: readToken, need: "Propose" }))
    expect(propose).toEqual(scopeMissing)
    const rule = yield* Effect.flip(identifying({ grant: readToken, need: "Rule" }))
    expect(rule).toEqual(scopeMissing)
  })
)

it.effect(
  "an items:read token reaches no knowledge route",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const propose = yield* Effect.flip(identifying({ grant: itemsToken, need: "Propose" }))
    expect(propose).toEqual(scopeMissing)
    const read = yield* Effect.flip(identifying({ grant: itemsToken, need: "Read" }))
    expect(read).toEqual(scopeMissing)
  })
)

it.effect(
  "a token never signs a ruling, whatever its scopes",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const assertion = PasskeyAssertion.make(
      {
        id: "credential",
        rawId: "credential",
        type: "public-key",
        response: AssertionResponse.make({ clientDataJSON: "e30", authenticatorData: "AA", signature: "AA" })
      },
      { disableChecks: true }
    )
    const signing = KnowledgeCredentials.pipe(
      Effect.flatMap((service) =>
        service.signedBy({
          headers: Headers.fromInput({ authorization: proposeToken.header }),
          assertion,
          digest: Digest.make("0".repeat(64))
        })
      ),
      Effect.provide(credentials)
    )
    const refused = yield* Effect.flip(signing)
    expect(refused).toEqual(scopeMissing)
  })
)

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
  assertSome(S.decodeUnknownOption(ScopeText)("items:read knowledge:propose"), [
    McpScope.Enum["items:read"],
    McpScope.Enum["knowledge:propose"]
  ])
  assertNone(S.decodeUnknownOption(ScopeText)("knowledge:write"))
  assertNone(S.decodeUnknownOption(ScopeText)("items:read  knowledge:read"))
})
