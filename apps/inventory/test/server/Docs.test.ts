import { expect, layer } from "@effect/vitest"
import { assertDefined, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as Base64 from "effect/encoding/Base64"

import { ModelId } from "@beep/openrouter/OpenRouterModel"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"

import { TestFetch, inMemoryApp, noNetwork, send, testSettings } from "./support/app.ts"
import { dana } from "./support/members.ts"

// The API reference page a development build serves at /api/v1/docs: Scalar, from the bundled script (no CDN), under
// a content security policy that allows exactly the page's two inline scripts by hash and nothing from elsewhere.
// That it renders without a policy violation was checked in a real browser (headless Chromium) on `bun run dev`.

const encoder = new TextEncoder()

/** A script's SHA-256, base64, as a content security policy names it. */
const sha256 = Effect.fnUntraced(function* (text: string): Effect.fn.Return<string, never, Digest.Digest> {
  const digest = yield* Digest.Digest
  const bytes = yield* digest.digest(Digest.sha256, encoder.encode(text))
  return Base64.encode(bytes)
})

layer(
  Layer.merge(
    TestFetch.layer(
      inMemoryApp({
        http: noNetwork,
        settings: testSettings,
        member: dana,
        ai: OpenRouterTest.off("NoKey", ModelId.make("test/model")),
        docs: true
      })
    ),
    Digest.layerWebCrypto
  )
)("the API reference page", (it) => {
  it.effect(
    "is served with a policy that allows its own two scripts by hash and nothing else",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, TestFetch | Digest.Digest> {
      const page = yield* send({ method: "GET", body: O.none(), actingAs: O.none(), headers: {}, path: "/api/v1/docs" })
      expect(page.status).toBe(200)
      expect(page.headers.get("content-type")).toContain("text/html")
      const scripts = A.map(A.fromIterable(Str.matchAll(/<script>([\s\S]*?)<\/script>/g)(page.text)), (match) => {
        const script = match[1]
        assertDefined(script)
        return script
      })
      expect(scripts.length).toBe(2)
      const hashes = yield* Effect.forEach(scripts, sha256, { concurrency: 1 })
      const policy = page.headers.get("content-security-policy")
      assertTrue(P.isString(policy), "expected policy to be present")
      expect(policy).toContain(
        `script-src ${A.join(
          A.map(hashes, (hash) => `'sha256-${hash}'`),
          " "
        )};`
      )
      expect(policy).not.toContain("unsafe-eval")
      expect(policy).toContain("connect-src 'self'")
      // No source other than this origin: in the browser the page made no request elsewhere (checked headless).
      expect(policy).not.toMatch(/https?:/)
      // The rest of the API keeps its own policy.
      const status = yield* send({
        method: "GET",
        body: O.none(),
        actingAs: O.none(),
        headers: {},
        path: "/api/v1/system/status"
      })
      expect(status.headers.get("content-security-policy")).toBe("default-src 'none'; frame-ancestors 'none'")
    })
  )
})
