/**
 * Check the headers and widget markup served by the public challenge document.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"

import { turnstileFrame } from "../../src/server/TurnstileFrame.rules.ts"

const frame = new Request("https://inventory.example.test/api/sign-in-challenge")

it("serves the frame only for a configured key and a GET request", () => {
  expect(turnstileFrame(frame, undefined).status).toBe(404)
  expect(turnstileFrame(frame, 'invalid"key').status).toBe(404)
  const post = turnstileFrame(new Request(frame, { method: "POST" }), "public-key")
  expect(post.status).toBe(405)
  expect(post.headers.get("allow")).toBe("GET")
})

it.effect(
  "limits embedding to the site and includes the bound key and expected action",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const response = turnstileFrame(frame, "public-key")
    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toContain("text/html")
    expect(response.headers.get("cache-control")).toBe("no-store")
    expect(response.headers.get("content-security-policy")).toContain("frame-ancestors 'self'")
    expect(response.headers.get("x-frame-options")).toBe("SAMEORIGIN")
    const body = yield* Effect.promise(() => response.text())
    expect(body).toContain('data-sitekey="public-key"')
    expect(body).toContain('data-action="inventory_auth"')
  })
)
