import { assert, describe, it, vi } from "@effect/vitest"
import { assertSome, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Tracer from "effect/Tracer"
import type * as CryptoError from "effect/crypto/CryptoError"
import * as TestClock from "effect/testing/TestClock"

import type { GitHubAppError, GitHubAppShape, TokenRequest } from "@beep/github/GitHubApp"
import {
  AppIdentity,
  BotIdentity,
  GitHubApp,
  GitHubAppOptions,
  InstallationToken,
  assertPermissions
} from "@beep/github/GitHubApp"
import type { GitHubClientShape } from "@beep/github/GitHubClient"
import { GitHubClient } from "@beep/github/GitHubClient"
import type { RateLimitObservation, RateLimitSinkShape } from "@beep/github/Resilience"
import { RateLimitSink, RetryPolicy } from "@beep/github/Resilience"

import { appKeys, installationClientLayer, sentBodies, tokenReply, withApp } from "./support/GitHubApp.ts"
import type { ScriptedFetch } from "./support/fixtures.ts"
import { defectMessage, rateLimitHeaders, scriptedFetch } from "./support/fixtures.ts"

const REVIEWER_SCOPE = {
  repositories: ["beep-effect"],
  permissions: { checks: "write", pull_requests: "write", issues: "write", contents: "read", metadata: "read" }
} as const

const NO_RETRY = RetryPolicy.none

const methodsOf = (script: ScriptedFetch): ReadonlyArray<string> => A.map(script.calls, (call) => call.method)

const pathsOf = (script: ScriptedFetch): ReadonlyArray<string> => A.map(script.calls, (call) => call.path)

/**
 * One recorded call of a scripted fetch.
 */
interface CallAt {
  readonly script: ScriptedFetch
  readonly index: number
}

const authorizationAt = (at: CallAt): O.Option<string> =>
  A.get(at.script.calls, at.index).pipe(O.flatMap((call) => R.get(call.headers, "authorization")))

const repoRead = (client: GitHubClientShape) => client.request("GET /repos/{owner}/{repo}", { owner: "o", repo: "r" })

/**
 * An installation client built in a scope of its own, and the way to close that scope.
 */
interface ScopedClientShape {
  /** The installation client. */
  readonly client: GitHubClientShape
  /** Close its scope, as releasing the layer would. */
  readonly close: Effect.Effect<void>
}

class ScopedClient extends Context.Service<ScopedClient, ScopedClientShape>()(
  "@beep/github/test/GitHubApp.test/ScopedClient"
) {}

const scopedClientLayer = (
  fetch: typeof globalThis.fetch
): Layer.Layer<ScopedClient, GitHubAppError | CryptoError.CryptoError> =>
  Layer.effect(
    ScopedClient,
    Effect.gen(function* () {
      const { installation } = yield* appKeys
      const childScope = yield* Effect.acquireRelease(Scope.make(), (scope) => Scope.close(scope, Exit.void))
      const context = yield* Layer.buildWithScope(
        GitHubApp.clientLayer(installation, { fetch, retry: NO_RETRY }),
        childScope
      )
      const client: ScopedClientShape["client"] = Context.get(context, GitHubClient)
      const close: ScopedClientShape["close"] = Scope.close(childScope, Exit.void)
      return ScopedClient.of({ client, close })
    })
  )

/**
 * A fetch that leaves the first call of one method after the mint unanswered until its signal aborts.
 */
interface BlockingFetch {
  readonly fetch: typeof globalThis.fetch
  readonly started: Deferred.Deferred<AbortSignal>
  readonly calls: () => number
}

/**
 * The scripted fetch a blocking fetch passes every other call to, and the method it blocks.
 */
interface Blocking {
  readonly script: ScriptedFetch
  readonly method: string
}

const blockingFetch = (blocking: Blocking): BlockingFetch => {
  let calls = 0
  let blocked = false
  const started = Deferred.makeUnsafe<AbortSignal>()
  const fetch = vi.fn<typeof globalThis.fetch>()
  fetch.mockImplementation((input, init) => {
    calls += 1
    const signal = init?.signal
    if (calls > 1 && !blocked && init?.method === blocking.method && P.isNotNullish(signal)) {
      blocked = true
      Deferred.doneUnsafe(started, Effect.succeed(signal))
      return vi.waitUntil(() => (signal.aborted ? new Response(null, { status: 499 }) : false), {
        timeout: 10_000,
        interval: 5
      })
    }
    return blocking.script.fetch(input, init)
  })
  return { fetch, started, calls: () => calls }
}

describe("GitHubApp.token", () => {
  {
    const script = scriptedFetch([tokenReply()])
    withApp({
      name: "mints an installation token against a known installation",
      script,
      use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
        const { installation } = yield* appKeys
        const token = yield* app.token(installation)
        assert.strictEqual(Redacted.value(token.token), "ghs_installation")
        assert.strictEqual(token.installationId, 42)
        assert.deepStrictEqual(token.permissions, { contents: "write", metadata: "read" })
        assert.deepStrictEqual(
          pathsOf(script),
          ["/app/installations/42/access_tokens"],
          "a known id needs no discovery"
        )
      })
    })
  }

  withApp({
    name: "returns a typed token error for a null mint response",
    script: scriptedFetch([{ status: 201, body: null }]),
    use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { installation } = yield* appKeys
      const error = yield* Effect.flip(app.token(installation))
      assert.strictEqual(error.kind, "Token")
    })
  })

  const malformedInstallations: ReadonlyArray<readonly [string, unknown]> = [
    ["fractional installation id", { id: 1.5, account: { login: "acme" } }],
    ["invalid account login", { id: 1, account: { login: 42 } }],
    ["null installation", null],
    ["invalid account object", { id: 1, account: "acme" }]
  ]
  for (const [field, body] of malformedInstallations) {
    withApp({
      name: `returns a typed installation error for ${field}`,
      script: scriptedFetch([{ status: 200, body: [body] }]),
      use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
        const { credentials } = yield* appKeys
        const error = yield* Effect.flip(app.installations(credentials))
        assert.strictEqual(error.kind, "Installation")
      })
    })
  }

  withApp({
    name: "preserves own __proto__ and ordinary string grants during token normalization",
    script: scriptedFetch([
      {
        status: 201,
        body: {
          token: "ghs_permissions",
          expires_at: "2099-01-01T00:00:00Z",
          permissions: R.fromEntries([
            ["__proto__", "read"],
            ["contents", "write"],
            ["metadata", "read"],
            ["invalid", 42]
          ])
        }
      }
    ]),
    use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { installation } = yield* appKeys
      const token = yield* app.token(installation)
      assertTrue(R.has(token.permissions, "__proto__"), "the special grant must be an own property")
      assertSome(R.get(token.permissions, "__proto__"), "read")
      assertSome(R.get(token.permissions, "contents"), "write")
      assertSome(R.get(token.permissions, "metadata"), "read")
      assert.isFalse(R.has(token.permissions, "invalid"))
    })
  })

  {
    const script = scriptedFetch([tokenReply()])
    withApp({
      name: "authenticates the mint with a JWT bearer, not a token",
      script,
      use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
        const { installation } = yield* appKeys
        yield* app.token(installation)
        const authorization = yield* Effect.fromOption(authorizationAt({ script, index: 0 }))
        assertTrue(Str.startsWith("bearer ")(authorization), authorization)
        assert.lengthOf(
          pipe(authorization, Str.slice(7), Str.split(".")),
          3,
          "octokit auth-token emits bearer for a three-segment JWT, so no separate auth strategy exists"
        )
      })
    })
  }

  {
    const script = scriptedFetch([
      {
        status: 200,
        body: [
          { id: 7, account: { login: "Acme" } },
          { id: 9, account: { login: "other" } }
        ]
      },
      tokenReply()
    ])
    withApp({
      name: "discovers the installation for an owner",
      script,
      use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
        const { credentials } = yield* appKeys
        const token = yield* app.token(Struct.assign(credentials, { owner: "acme" }))
        assert.strictEqual(
          token.installationId,
          7,
          "owner matching is case-insensitive; GitHub login casing is display casing"
        )
        assert.deepStrictEqual(pathsOf(script), ["/app/installations", "/app/installations/7/access_tokens"])
      })
    })
  }

  withApp({
    name: "names the available installations when the owner has none",
    script: scriptedFetch([{ status: 200, body: [{ id: 7, account: { login: "acme" } }] }]),
    use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { credentials } = yield* appKeys
      const error = yield* Effect.flip(app.token(Struct.assign(credentials, { owner: "nobody" })))
      assert.strictEqual(error.kind, "Installation")
      assert.include(error.reason, "nobody")
      assert.include(error.reason, "acme")
    })
  })

  withApp({
    name: "uses the sole installation when neither id nor owner is given",
    script: scriptedFetch([{ status: 200, body: [{ id: 5, account: { login: "solo" } }] }, tokenReply()]),
    use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { credentials } = yield* appKeys
      const token = yield* app.token(credentials)
      assert.strictEqual(token.installationId, 5)
    })
  })

  withApp({
    name: "refuses to guess between several installations",
    script: scriptedFetch([
      {
        status: 200,
        body: [
          { id: 1, account: { login: "a" } },
          { id: 2, account: { login: "b" } }
        ]
      }
    ]),
    use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { credentials } = yield* appKeys
      const error = yield* Effect.flip(app.token(credentials))
      assert.strictEqual(error.kind, "Installation")
      assert.include(error.reason, "2 installations")
    })
  })

  withApp({
    name: "reports no installations honestly",
    script: scriptedFetch([{ status: 200, body: [] }]),
    use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { credentials } = yield* appKeys
      const error = yield* Effect.flip(app.token(credentials))
      assert.include(error.reason, "no installations")
    })
  })

  withApp({
    name: "surfaces a mint rejection as a token failure",
    script: scriptedFetch([{ status: 404, body: { message: "Not Found" } }]),
    use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { installation } = yield* appKeys
      const error = yield* Effect.flip(app.token(installation))
      assert.strictEqual(error.kind, "Token")
    })
  })

  withApp({
    name: "fails as a jwt error on an unusable private key",
    script: scriptedFetch([tokenReply()]),
    use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(
        app.token({ appId: "x", privateKey: Redacted.make("not a key"), installationId: 1 })
      )
      assert.strictEqual(error.kind, "Jwt")
    })
  })
})

describe("GitHubApp.revoke and scopedToken", () => {
  withApp({
    name: "returns nothing after an HTTP 204 revocation",
    script: scriptedFetch([{ status: 204 }]),
    use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
      const value = yield* app.revoke(Redacted.make("ghs_installation"))
      assert.isUndefined(value)
    })
  })

  {
    const script = scriptedFetch([{ status: 204 }])
    withApp({
      name: "revokes with a token credential, not a bearer",
      script,
      use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
        yield* app.revoke(Redacted.make("ghs_installation"))
        assert.deepStrictEqual(methodsOf(script), ["DELETE"])
        assert.deepStrictEqual(pathsOf(script), ["/installation/token"])
        assertSome(authorizationAt({ script, index: 0 }), "token ghs_installation")
      })
    })
  }

  {
    const script = scriptedFetch([tokenReply(), { status: 204 }])
    withApp({
      name: "scopedToken revokes when the scope closes",
      script,
      use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
        yield* Effect.scoped(
          Effect.gen(function* () {
            const { installation } = yield* appKeys
            const token = yield* app.scopedToken(installation)
            assert.strictEqual(Redacted.value(token.token), "ghs_installation")
            assert.strictEqual(script.count(), 1, "not revoked while the scope is open")
          })
        )
        assert.deepStrictEqual(methodsOf(script), ["POST", "DELETE"])
      })
    })
  }

  withApp({
    name: "a failed revoke does not fail the scope: revocation of an hour-long token is best-effort",
    script: scriptedFetch([tokenReply(), { status: 500, body: { message: "boom" } }]),
    use: (app) =>
      appKeys.pipe(
        Effect.flatMap(({ installation }) => app.scopedToken(installation)),
        Effect.asVoid
      )
  })
})

describe("GitHubApp.identity", () => {
  const malformedApps: ReadonlyArray<readonly [string, unknown]> = [
    ["wrong-type name", { slug: "my-app", name: 42 }],
    ["wrong-type slug", { slug: 42, name: "My App" }],
    ["missing name", { slug: "my-app" }]
  ]
  for (const [field, body] of malformedApps) {
    const script = scriptedFetch([{ status: 200, body }])
    withApp({
      name: `returns a typed identity error for ${field}`,
      script,
      use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
        const { credentials } = yield* appKeys
        const error = yield* Effect.flip(app.identity(credentials))
        assert.strictEqual(error.kind, "Identity")
        assert.strictEqual(script.count(), 1, "reject app fields before the bot lookup")
      })
    })
  }

  const malformedBots: ReadonlyArray<readonly [string, unknown]> = [
    ["fractional bot id", { id: 1.5 }],
    ["wrong-type bot id", { id: "7" }],
    ["null bot", null]
  ]
  for (const [field, body] of malformedBots) {
    withApp({
      name: `returns a typed identity error for ${field}`,
      script: scriptedFetch([
        { status: 200, body: { slug: "my-app", name: "My App" } },
        { status: 200, body }
      ]),
      use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
        const { credentials } = yield* appKeys
        const error = yield* Effect.flip(app.identity(credentials))
        assert.strictEqual(error.kind, "Identity")
      })
    })
  }

  withApp({
    name: "defaults a missing slug and keeps the bot HTTP failure fallback",
    script: scriptedFetch([
      { status: 200, body: { name: "My App" } },
      { status: 403, body: { message: "forbidden" } }
    ]),
    use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { credentials } = yield* appKeys
      const identity = yield* app.identity(credentials)
      assert.deepStrictEqual(identity, AppIdentity.make({ slug: "", name: "My App" }))
    })
  })

  {
    const script = scriptedFetch([
      { status: 200, body: { slug: "my-app", name: "My App", id: 1 } },
      { status: 200, body: { id: 987654, login: "my-app[bot]" } }
    ])
    withApp({
      name: "resolves slug, name and bot user id",
      script,
      use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
        const { credentials } = yield* appKeys
        const identity = yield* app.identity(Struct.assign(credentials, { installationToken: Redacted.make("ghs_x") }))
        assert.deepStrictEqual(identity, AppIdentity.make({ slug: "my-app", name: "My App", userId: 987654 }))
        assert.deepStrictEqual(
          authorizationAt({ script, index: 1 }),
          O.some("token ghs_x"),
          "the bot-user lookup rejects an app JWT, so it bears the installation token"
        )
      })
    })
  }

  withApp({
    name: "degrades to slug and name when the bot user cannot be read",
    script: scriptedFetch([
      { status: 200, body: { slug: "my-app", name: "My App", id: 1 } },
      { status: 403, body: { message: "rate limited" } }
    ]),
    use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { credentials } = yield* appKeys
      const identity = yield* app.identity(credentials)
      assert.deepStrictEqual(identity, AppIdentity.make({ slug: "my-app", name: "My App" }))
    })
  })

  withApp({
    name: "surfaces a failure to read the app itself",
    script: scriptedFetch([{ status: 401, body: { message: "Bad credentials" } }]),
    use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { credentials } = yield* appKeys
      const error = yield* Effect.flip(app.identity(credentials))
      assert.strictEqual(error.kind, "Identity")
    })
  })
})

describe("GitHubApp.clientLayer", () => {
  for (const blockedMethod of ["DELETE", "POST", "GET"]) {
    const script = scriptedFetch([
      tokenReply({ expiresAt: "1970-01-01T00:00:00Z", token: "ghs_first" }),
      { status: 204 },
      tokenReply({ token: "ghs_second" }),
      { status: 200, body: { default_branch: "main" } },
      { status: 204 }
    ])
    const blocking = blockingFetch({ script, method: blockedMethod })
    it.layer(scopedClientLayer(blocking.fetch), { timeout: "30 seconds" })((it) => {
      it.effect(
        `interrupts blocked ${blockedMethod} during refresh and retains token cleanup ownership`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ScopedClient> {
          const { client, close } = yield* ScopedClient
          const requesting = yield* repoRead(client).pipe(Effect.forkChild)
          const signal = yield* Deferred.await(blocking.started)
          yield* Fiber.interrupt(requesting)
          assertTrue(signal.aborted, "cancellation must abort the blocked HTTP request")
          const interrupted = yield* Fiber.await(requesting)
          assertTrue(Exit.hasInterrupts(interrupted), "the requesting fiber must terminate")
          const repo = yield* repoRead(client)
          assert.strictEqual(repo.default_branch, "main", "a later request acquires the released rotation permit")
          yield* close
          assert.deepStrictEqual(
            methodsOf(script),
            ["POST", "DELETE", "POST", "GET", "DELETE"],
            "an acquired replacement is reused rather than minted again"
          )
          assertSome(authorizationAt({ script, index: 1 }), "token ghs_first")
          assertSome(authorizationAt({ script, index: 3 }), "token ghs_second")
          assertSome(authorizationAt({ script, index: 4 }), "token ghs_second")
        })
      )
    })
  }

  for (const blockedMethod of ["DELETE", "POST"]) {
    const script = scriptedFetch([
      tokenReply({ expiresAt: "1970-01-01T00:00:00Z", token: "ghs_first" }),
      { status: 204 }
    ])
    const blocking = blockingFetch({ script, method: blockedMethod })
    it.layer(scopedClientLayer(blocking.fetch), { timeout: "30 seconds" })((it) => {
      it.effect(
        `scope closure aborts blocked ${blockedMethod} rotation before final revocation`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ScopedClient> {
          const { client, close } = yield* ScopedClient
          const requesting = yield* repoRead(client).pipe(Effect.forkChild)
          const signal = yield* Deferred.await(blocking.started)
          const waiting = yield* repoRead(client).pipe(Effect.forkChild)
          yield* close
          assertTrue(signal.aborted, "scope cleanup must abort the active rotation without caller cancellation")
          const active = yield* Fiber.await(requesting)
          assertTrue(Exit.hasInterrupts(active), "the active request must terminate")
          const queued = yield* Fiber.await(waiting)
          assertTrue(Exit.hasInterrupts(queued), "queued refreshes must stop after closure")
          assert.deepStrictEqual(methodsOf(script), ["POST", "DELETE"])
          assertSome(authorizationAt({ script, index: 1 }), "token ghs_first")
          assert.strictEqual(
            blocking.calls(),
            3,
            "only the observed initial credential is revoked, with one blocked attempt"
          )
        })
      )
    })
  }

  {
    const script = scriptedFetch([
      tokenReply({ expiresAt: "1970-01-01T00:00:00Z", token: "ghs_first" }),
      { status: 204 },
      tokenReply({ token: "ghs_observed" }),
      { status: 204 }
    ])
    let armed = false
    const fetch = vi.fn<typeof globalThis.fetch>()
    fetch.mockImplementation((input, init) => {
      if (script.count() === 2 && init?.method === "POST") {
        armed = true
      }
      return script.fetch(input, init)
    })
    const cancelOnMint = Tracer.make({
      span(options) {
        const span = Tracer.nativeTracer.span(options)
        if (options.name !== "GitHubApp.token") {
          return span
        }
        const end = span.end.bind(span)
        span.end = (endTime, exit) => {
          if (armed) {
            Fiber.getCurrent()?.interruptUnsafe()
          }
          end(endTime, exit)
        }
        return span
      }
    })
    it.layer(scopedClientLayer(fetch), { timeout: "30 seconds" })((it) => {
      it.effect(
        "revokes a received replacement when cancellation lands as its mint completes",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ScopedClient> {
          const { client, close } = yield* ScopedClient
          const requesting = yield* repoRead(client).pipe(
            Effect.provideService(Tracer.Tracer, cancelOnMint),
            Effect.forkChild
          )
          const interrupted = yield* Fiber.await(requesting)
          assertTrue(Exit.hasInterrupts(interrupted), "the requesting fiber must terminate")
          assert.strictEqual(script.count(), 3, "the replacement HTTP response was received before cancellation")
          yield* close
          assert.deepStrictEqual(
            methodsOf(script),
            ["POST", "DELETE", "POST", "DELETE"],
            "uninterruptible span ends deliver the interrupt after decoding, before the rotation hands the token on"
          )
          assertSome(authorizationAt({ script, index: 1 }), "token ghs_first")
          assert.deepStrictEqual(
            authorizationAt({ script, index: 3 }),
            O.some("token ghs_observed"),
            "only the credential the mint already owns is revoked"
          )
        })
      )
    })
  }

  it.effect(
    "revokes an observed credential when initial token decoding rejects the response",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const script = scriptedFetch([
        tokenReply({ token: "ghs_invalid_expiry", expiresAt: "not a date" }),
        { status: 204 }
      ])
      const acquisitionScope = yield* Scope.make()
      const { installation } = yield* appKeys
      const failure = yield* Layer.buildWithScope(
        GitHubApp.clientLayer(installation, { fetch: script.fetch, retry: NO_RETRY }),
        acquisitionScope
      ).pipe(Effect.flip)
      yield* Scope.close(acquisitionScope, Exit.void)
      assert.strictEqual(failure.kind, "Token")
      assert.deepStrictEqual(methodsOf(script), ["POST", "DELETE"])
      assertSome(authorizationAt({ script, index: 1 }), "token ghs_invalid_expiry")
    })
  )

  {
    const script = scriptedFetch([tokenReply(), { status: 200, body: { default_branch: "main" } }, { status: 204 }])
    it.layer(installationClientLayer({ fetch: script.fetch, retry: NO_RETRY }), {
      timeout: "30 seconds"
    })((it) => {
      it.effect(
        "mints on build and authenticates requests with the installation token",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitHubClient> {
          const client = yield* GitHubClient
          const repo = yield* repoRead(client)
          assert.strictEqual(repo.default_branch, "main")
          assertSome(authorizationAt({ script, index: 1 }), "token ghs_installation")
        })
      )
    })
  }

  {
    const script = scriptedFetch([tokenReply(), { status: 200, body: {} }, { status: 204 }])
    it.layer(scopedClientLayer(script.fetch), { timeout: "30 seconds" })((it) => {
      it.effect(
        "revokes the token when the layer's scope closes",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ScopedClient> {
          const { client, close } = yield* ScopedClient
          yield* repoRead(client)
          yield* close
          assert.deepStrictEqual(
            methodsOf(script),
            ["POST", "GET", "DELETE"],
            "the layer must not leave live credentials behind"
          )
          assert.deepStrictEqual(A.last(pathsOf(script)), O.some("/installation/token"))
        })
      )
    })
  }

  it.effect(
    "re-mints a token that has expired, revoking the old one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const script = scriptedFetch([
        tokenReply({ expiresAt: "1970-01-01T00:00:00.000Z", token: "ghs_first" }),
        { status: 204 },
        tokenReply({ expiresAt: "2099-01-01T00:00:00Z", token: "ghs_second" }),
        { status: 200, body: { default_branch: "main" } },
        { status: 204 }
      ])
      const { installation } = yield* appKeys
      const context = yield* Layer.build(GitHubApp.clientLayer(installation, { fetch: script.fetch, retry: NO_RETRY }))
      const client = Context.get(context, GitHubClient)
      yield* TestClock.adjust(Duration.seconds(1))
      yield* repoRead(client)
      assert.deepStrictEqual(
        A.get(methodsOf(script), 1),
        O.some("DELETE"),
        "the spent token is revoked before the replacement is minted"
      )
      assertSome(authorizationAt({ script, index: 3 }), "token ghs_second")
    }),
    30_000
  )

  it.effect(
    "fails layer construction with a GitHubAppError when credentials are bad",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const script = scriptedFetch([{ status: 401, body: { message: "Bad credentials" } }])
      const { installation } = yield* appKeys
      const failure = yield* Layer.build(
        GitHubApp.clientLayer(installation, { fetch: script.fetch, retry: NO_RETRY })
      ).pipe(Effect.flip)
      assert.strictEqual(
        failure.kind,
        "Token",
        "construction names what is wrong, not an opaque auth failure on first use"
      )
    })
  )

  {
    const script = scriptedFetch([
      tokenReply({ expiresAt: "1970-01-01T00:00:00Z", token: "ghs_first" }),
      { status: 204 },
      tokenReply({ token: "ghs_second" }),
      { status: 200, body: { default_branch: "main" } },
      { status: 200, body: { default_branch: "main" } },
      { status: 204 }
    ])
    it.layer(scopedClientLayer(script.fetch), { timeout: "30 seconds" })((it) => {
      it.effect(
        "concurrent expired-token requests share one replacement and revoke every minted token",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ScopedClient> {
          const { client, close } = yield* ScopedClient
          const values = yield* Effect.all([repoRead(client), repoRead(client)], { concurrency: 2 })
          yield* close
          assert.deepStrictEqual(
            A.map(values, (value) => value.default_branch),
            ["main", "main"]
          )
          assert.deepStrictEqual(
            methodsOf(script),
            ["POST", "DELETE", "POST", "GET", "GET", "DELETE"],
            "one initial mint, one rotation, two reads and two revocations"
          )
          assertSome(authorizationAt({ script, index: 1 }), "token ghs_first")
          assertSome(authorizationAt({ script, index: 3 }), "token ghs_second")
          assertSome(authorizationAt({ script, index: 4 }), "token ghs_second")
          assertSome(authorizationAt({ script, index: 5 }), "token ghs_second")
        })
      )
    })
  }
})

describe("GitHubApp.token down-scope", () => {
  {
    const script = scriptedFetch([tokenReply()])
    withApp({
      name: "sends no body when the request narrows nothing",
      script,
      use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
        const { installation } = yield* appKeys
        yield* app.token(installation)
        const bodies = yield* sentBodies(script)
        assert.deepStrictEqual(bodies, [undefined], "the plain mint is byte-identical to the pre-down-scoping wire")
      })
    })
  }

  {
    const script = scriptedFetch([
      {
        status: 201,
        body: {
          token: "ghs_scoped",
          expires_at: "2099-01-01T00:00:00Z",
          permissions: REVIEWER_SCOPE.permissions,
          repository_selection: "selected"
        }
      }
    ])
    withApp({
      name: "sends permissions and repositories as the access_tokens body",
      script,
      use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
        const { installation } = yield* appKeys
        const token = yield* app.token(Struct.assign(installation, REVIEWER_SCOPE))
        assert.strictEqual(Redacted.value(token.token), "ghs_scoped")
        assert.deepStrictEqual(methodsOf(script), ["POST"])
        assert.deepStrictEqual(pathsOf(script), ["/app/installations/42/access_tokens"])
        const bodies = yield* sentBodies(script)
        assert.deepStrictEqual(bodies, [
          { repositories: ["beep-effect"], permissions: Struct.assign(REVIEWER_SCOPE.permissions, {}) }
        ])
        yield* assertPermissions(token, REVIEWER_SCOPE.permissions)
      })
    })
  }

  {
    const script = scriptedFetch([tokenReply()])
    withApp({
      name: "sends repository ids under GitHub's spelling",
      script,
      use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
        const { installation } = yield* appKeys
        yield* app.token(Struct.assign(installation, { repositoryIds: [1, 2] }))
        const bodies = yield* sentBodies(script)
        assert.deepStrictEqual(bodies, [{ repository_ids: [1, 2] }])
      })
    })
  }

  withApp({
    name: "fails closed when GitHub grants less than was required",
    script: scriptedFetch([
      {
        status: 201,
        body: {
          token: "ghs_narrowed",
          expires_at: "2099-01-01T00:00:00Z",
          permissions: { pull_requests: "write", issues: "write", contents: "read", metadata: "read" }
        }
      }
    ]),
    use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { installation } = yield* appKeys
      const token = yield* app.token(Struct.assign(installation, REVIEWER_SCOPE))
      const failure = yield* Effect.flip(
        assertPermissions(token, Struct.assign(REVIEWER_SCOPE.permissions, { contents: "write" as const }))
      )
      assert.strictEqual(failure.kind, "Insufficient")
      assert.deepStrictEqual(
        A.map(failure.result.missing, (gap) => `${gap.permission}:${gap.required}`),
        ["checks:write", "contents:write"],
        "GitHub intersects the request with the installation: no checks, contents only read"
      )
      const kept = yield* assertPermissions({ contents: "read" })(token)
      assert.strictEqual(kept, token, "narrower than asked is accepted when the caller needs only what was granted")
    })
  })

  {
    const script = scriptedFetch([tokenReply()])
    withApp({
      name: "refuses repositories by both name and id before any call",
      script,
      use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
        const { installation } = yield* appKeys
        const failure = yield* Effect.flip(
          app.token(Struct.assign(installation, { repositories: ["beep-effect"], repositoryIds: [1] }))
        )
        assert.strictEqual(failure.kind, "Request")
        assert.include(failure.reason, "Expected repositories or repositoryIds, not both")
        assert.strictEqual(script.count(), 0, "an invalid request never signs a JWT or reaches GitHub")
      })
    })
  }

  const invalidRequests: ReadonlyArray<
    readonly [string, Pick<TokenRequest.Encoded, "permissions" | "repositories" | "repositoryIds">]
  > = [
    ["an owner-qualified repository name", { repositories: ["beep-effect/beep-effect"] }],
    ["an empty repository name", { repositories: [""] }],
    ["a permission name GitHub would not spell that way", { permissions: { "Pull-Requests": "write" } }],
    ["a fractional repository id", { repositoryIds: [1.5] }]
  ]
  for (const [field, request] of invalidRequests) {
    const script = scriptedFetch([tokenReply()])
    withApp({
      name: `refuses ${field}`,
      script,
      use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
        const { installation } = yield* appKeys
        const failure = yield* Effect.flip(app.token(Struct.assign(installation, request)))
        assert.strictEqual(failure.kind, "Request")
        assert.include(failure.reason, "invalid token request")
        assert.strictEqual(script.count(), 0)
      })
    })
  }

  {
    const script = scriptedFetch([tokenReply(), { status: 204 }])
    withApp({
      name: "scopedToken mints through the same body builder",
      script,
      use: Effect.fnUntraced(function* (app: GitHubAppShape): Effect.fn.Return<void, unknown, Scope.Scope> {
        const { installation } = yield* appKeys
        yield* Effect.scoped(app.scopedToken(Struct.assign(installation, REVIEWER_SCOPE)))
        const bodies = yield* sentBodies(script)
        assert.deepStrictEqual(bodies, [
          { repositories: ["beep-effect"], permissions: Struct.assign(REVIEWER_SCOPE.permissions, {}) },
          undefined
        ])
        assert.deepStrictEqual(methodsOf(script), ["POST", "DELETE"])
      })
    })
  }
})

describe("GitHubApp.clientLayer down-scope and refresh", () => {
  it.effect(
    "threads the down-scope into every mint and refreshes refreshSkew before expiry",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const script = scriptedFetch([
        tokenReply({ expiresAt: "1970-01-01T00:10:00Z", token: "ghs_first" }),
        { status: 200, body: { default_branch: "main" } },
        { status: 200, body: { default_branch: "main" } },
        { status: 204 },
        tokenReply({ expiresAt: "2099-01-01T00:00:00Z", token: "ghs_second" }),
        { status: 200, body: { default_branch: "main" } },
        { status: 204 }
      ])
      const { installation } = yield* appKeys
      const context = yield* Layer.build(
        GitHubApp.clientLayer(Struct.assign(installation, REVIEWER_SCOPE), {
          fetch: script.fetch,
          retry: NO_RETRY,
          refreshSkew: Duration.minutes(5)
        })
      )
      const client = Context.get(context, GitHubClient)
      yield* repoRead(client)
      yield* TestClock.adjust(Duration.minutes(4))
      yield* repoRead(client)
      assert.strictEqual(script.count(), 3, "four minutes in, the token has six minutes left and is kept")
      yield* TestClock.adjust(Duration.minutes(2))
      yield* repoRead(client)
      assert.deepStrictEqual(
        methodsOf(script),
        ["POST", "GET", "GET", "DELETE", "POST", "GET"],
        "the first token is revoked five minutes ahead of its expiry, then re-minted"
      )
      assertSome(authorizationAt({ script, index: 2 }), "token ghs_first")
      assertSome(authorizationAt({ script, index: 3 }), "token ghs_first")
      assertSome(authorizationAt({ script, index: 5 }), "token ghs_second")
      const scopedBody = { repositories: ["beep-effect"], permissions: Struct.assign(REVIEWER_SCOPE.permissions, {}) }
      const bodies = yield* sentBodies(script)
      assertSome(A.get(bodies, 0), scopedBody)
      assertSome(A.get(bodies, 4), scopedBody)
    }),
    30_000
  )

  it.effect(
    "refuses a refresh skew at or past thirty minutes before any request",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const script = scriptedFetch([])
      const { installation } = yield* appKeys
      const failure = yield* GitHubApp.clientLayer(installation, {
        fetch: script.fetch,
        retry: NO_RETRY,
        refreshSkew: Duration.minutes(30)
      }).pipe(Layer.build, Effect.flip)
      assert.strictEqual(failure.kind, "Request")
      assert.strictEqual(script.count(), 0)
    })
  )

  it("bounds the refresh skew in the options schema", () => {
    assertTrue(GitHubAppOptions.is(GitHubAppOptions.make({ refreshSkew: Duration.minutes(5) })))
    assert.isFalse(GitHubAppOptions.is({ refreshSkew: Duration.hours(1) }))
  })

  it.effect(
    "keeps the one-minute default skew when refreshSkew is omitted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const script = scriptedFetch([
        tokenReply({ expiresAt: "1970-01-01T00:10:00Z", token: "ghs_first" }),
        { status: 200, body: { default_branch: "main" } }
      ])
      const { installation } = yield* appKeys
      const context = yield* Layer.build(GitHubApp.clientLayer(installation, { fetch: script.fetch, retry: NO_RETRY }))
      const client = Context.get(context, GitHubClient)
      yield* TestClock.adjust(Duration.minutes(6))
      yield* repoRead(client)
      assert.deepStrictEqual(
        methodsOf(script),
        ["POST", "GET"],
        "a five-minute skew would have rotated here; the default does not"
      )
    })
  )

  it.effect(
    "concurrent requests on a live token mint once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const script = scriptedFetch([
        tokenReply({ token: "ghs_shared" }),
        { status: 200, body: { default_branch: "main" } },
        { status: 200, body: { default_branch: "main" } },
        { status: 200, body: { default_branch: "main" } }
      ])
      const { installation } = yield* appKeys
      const context = yield* Layer.build(
        GitHubApp.clientLayer(Struct.assign(installation, REVIEWER_SCOPE), { fetch: script.fetch, retry: NO_RETRY })
      )
      const client = Context.get(context, GitHubClient)
      const read = repoRead(client)
      yield* Effect.all([read, read, read], { concurrency: "unbounded" })
      assert.deepStrictEqual(
        methodsOf(script),
        ["POST", "GET", "GET", "GET"],
        "the permit serializes refresh checks, so a live token is never re-minted"
      )
    })
  )
})

describe("InstallationToken", () => {
  const token = InstallationToken.make({
    token: Redacted.make("ghs_x"),
    expiresAt: DateTime.makeUnsafe("2026-01-01T00:00:00Z"),
    installationId: 1,
    permissions: { contents: "write" }
  })
  const before = (lead: Duration.Duration): number =>
    token.expiresAt.pipe(DateTime.subtractDuration(lead), DateTime.toEpochMillis)
  const after = (lag: Duration.Duration): number =>
    token.expiresAt.pipe(DateTime.addDuration(lag), DateTime.toEpochMillis)

  it("is expired once the clock passes its expiry, minus the skew", () => {
    assert.isFalse(token.isExpired({ nowMillis: before(Duration.minutes(2)) }))
    assertTrue(
      token.isExpired({ nowMillis: before(Duration.seconds(30)) }),
      "the skew re-mints before GitHub starts refusing"
    )
    assertTrue(token.isExpired({ nowMillis: after(Duration.millis(1)) }))
  })

  it("honors a caller-supplied skew", () => {
    assertTrue(token.isExpired({ nowMillis: before(Duration.minutes(2)), skew: Duration.minutes(5) }))
  })

  it.effect(
    "encodes to JSON a process boundary can carry",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const encoded = yield* InstallationToken.encodeEffect(token)
      assert.deepStrictEqual(
        encoded,
        {
          token: "ghs_x",
          expiresAt: "2026-01-01T00:00:00.000Z",
          installationId: 1,
          permissions: { contents: "write" }
        },
        "GITHUB_STATE is plaintext by protocol, so the token is a raw string on the wire"
      )
      const decoded = yield* InstallationToken.decodeEffect(encoded)
      assert.strictEqual(Redacted.value(decoded.token), "ghs_x")
      assertTrue(DateTime.Equivalence(decoded.expiresAt, token.expiresAt), "the expiry survives the boundary")
    })
  )

  it.effect.prop(
    "round-trips every schema-derived token through its JSON boundary",
    [Arbitrary.schema(InstallationToken)],
    Effect.fnUntraced(function* ([generated]): Effect.fn.Return<void, unknown> {
      const encoded = yield* InstallationToken.encodeEffect(generated)
      const decoded = yield* InstallationToken.decodeEffect(encoded)
      const reencoded = yield* InstallationToken.encodeEffect(decoded)
      assert.deepStrictEqual(reencoded, encoded, "re-encoding the decoded value reproduces the wire form exactly")
      assert.strictEqual(Redacted.value(decoded.token), Redacted.value(generated.token))
    })
  )

  it("derives the github-actions identity when the app is unidentified", () => {
    assert.deepStrictEqual(token.botIdentity(), BotIdentity.githubActions)
  })

  it("derives the app's identity when it is known", () => {
    const identified = InstallationToken.make(Struct.assign(token, { appSlug: "my-app", appUserId: 42 }))
    assert.deepStrictEqual(
      identified.botIdentity(),
      BotIdentity.make({ name: "my-app[bot]", email: "42+my-app[bot]@users.noreply.github.com" })
    )
  })
})

describe("BotIdentity", () => {
  it("builds the full identity from slug and user id", () => {
    const identity = BotIdentity.forApp({ appSlug: "my-app", appUserId: 42 })
    assert.strictEqual(identity.name, "my-app[bot]")
    assert.strictEqual(identity.email, "42+my-app[bot]@users.noreply.github.com")
  })

  it("omits the numeric prefix when the user id is unknown", () => {
    assert.strictEqual(BotIdentity.forApp({ appSlug: "my-app" }).email, "my-app[bot]@users.noreply.github.com")
  })

  it("knows the well-known github-actions identity", () => {
    assert.strictEqual(BotIdentity.githubActions.email, "41898282+github-actions[bot]@users.noreply.github.com")
  })

  it("is reachable with no layer, no client and no credentials", () => {
    assert.instanceOf(
      BotIdentity.forApp({ appSlug: "x" }),
      BotIdentity,
      "a consumer rendering a committer line needs none of the service machinery"
    )
  })

  it("renders its own DCO sign-off trailer", () => {
    assert.strictEqual(
      BotIdentity.githubActions.signoff,
      "Signed-off-by: github-actions[bot] <41898282+github-actions[bot]@users.noreply.github.com>",
      "Git Data API commits bypass git commit -s, so the trailer follows DCO 1.1 exactly"
    )
    assert.strictEqual(
      BotIdentity.forApp({ appSlug: "my-app", appUserId: 42 }).signoff,
      "Signed-off-by: my-app[bot] <42+my-app[bot]@users.noreply.github.com>"
    )
  })
})

describe("AppIdentity", () => {
  it("derives a bot identity", () => {
    const identity = AppIdentity.make({ slug: "my-app", name: "My App", userId: 7 })
    assert.strictEqual(identity.botIdentity().email, "7+my-app[bot]@users.noreply.github.com")
  })
})

describe("GitHubApp.makeTest", () => {
  it.effect(
    "answers a stubbed member",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubAppError | CryptoError.CryptoError> {
      const double = GitHubApp.makeTest({
        identity: () => Effect.succeed(AppIdentity.make({ slug: "s", name: "n" }))
      })
      const { credentials } = yield* appKeys
      const identity = yield* double.identity(credentials)
      assert.strictEqual(identity.slug, "s")
    })
  )

  it.effect(
    "dies loudly on an unstubbed member",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const { credentials } = yield* appKeys
      const message = yield* GitHubApp.makeTest({}).token(credentials).pipe(defectMessage)
      assert.match(message, /was called but not stubbed/)
    })
  )

  it.layer(GitHubApp.layerTest({ installations: () => Effect.succeed([]) }), { timeout: "30 seconds" })((it) => {
    it.effect(
      "layerTest provides the double",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubAppError | CryptoError.CryptoError, GitHubApp> {
        const app = yield* GitHubApp
        const { credentials } = yield* appKeys
        const observed = yield* app.installations(credentials)
        assert.deepStrictEqual(observed, [])
      })
    )
  })
})

describe("GitHubApp rate-limit observations", () => {
  const LABEL = "app:1/42"
  const headers = rateLimitHeaders({ remaining: 4_000, limit: 5_000, resource: "core" })

  const collecting = Effect.fnUntraced(function* (): Effect.fn.Return<{
    readonly sink: RateLimitSinkShape
    readonly projected: Effect.Effect<ReadonlyArray<readonly [string, O.Option<string>]>>
  }> {
    const seen = yield* Ref.make<ReadonlyArray<RateLimitObservation>>([])
    const sink: RateLimitSinkShape = { record: (observation) => Ref.update(seen, A.append(observation)) }
    const projected = Ref.get(seen).pipe(
      Effect.map(
        A.map((observation): readonly [string, O.Option<string>] => [observation.credential, observation.budgetLabel])
      )
    )
    return { sink, projected }
  })

  it.effect(
    "the JWT client and the installation client both carry the caller's label, unchanged",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const { sink, projected } = yield* collecting()
      const script = scriptedFetch([
        Struct.assign(tokenReply(), { headers }),
        { status: 200, body: { default_branch: "main" }, headers },
        { status: 204 }
      ])
      const { installation } = yield* appKeys
      const context = yield* Layer.build(
        GitHubApp.clientLayer(installation, { fetch: script.fetch, retry: NO_RETRY, budgetLabel: LABEL })
      ).pipe(Effect.provideService(RateLimitSink, sink))
      const client = Context.get(context, GitHubClient)
      yield* repoRead(client)
      const observed = yield* projected
      assert.deepStrictEqual(observed, [
        ["AppJwt", O.some(LABEL)],
        ["Token", O.some(LABEL)]
      ])
    })
  )

  const lookups: ReadonlyArray<readonly [string, O.Option<Redacted.Redacted<string>>, string]> = [
    ["without an installation token is unauthenticated", O.none(), "Unauthenticated"],
    ["with an installation token is a token", O.some(Redacted.make("ghs_x")), "Token"]
  ]
  for (const [name, installationToken, credential] of lookups) {
    it.effect(
      `the bot-user lookup ${name}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
        const { sink, projected } = yield* collecting()
        const script = scriptedFetch([
          { status: 200, body: { slug: "my-app", name: "My App", id: 1 }, headers },
          { status: 200, body: { id: 987654, login: "my-app[bot]" }, headers }
        ])
        const context = yield* Layer.build(
          GitHubApp.layerWith({ fetch: script.fetch, retry: NO_RETRY, budgetLabel: LABEL })
        )
        const app = Context.get(context, GitHubApp)
        const { credentials } = yield* appKeys
        const request = O.match(installationToken, {
          onNone: () => credentials,
          onSome: (bearer) => Struct.assign(credentials, { installationToken: bearer })
        })
        yield* app.identity(request).pipe(Effect.provideService(RateLimitSink, sink))
        const observed = yield* projected
        assert.deepStrictEqual(observed, [
          ["AppJwt", O.some(LABEL)],
          [credential, O.some(LABEL)]
        ])
      })
    )
  }
})
