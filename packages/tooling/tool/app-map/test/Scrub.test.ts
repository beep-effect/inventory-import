/**
 * Synthetic session values never leave the test process.
 *
 * @packageDocumentation
 */

import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Redacted from "effect/Redacted"

import { valueCheck } from "../src/Scrub.rules.ts"
import { CaptureInput } from "../src/Scrub.schema.ts"
import { scrub } from "../src/Scrub.task.ts"

const secret = ["test only", "/canary", "?=42"].join("")
const check = valueCheck([secret])
const capture = (stream: string) =>
  CaptureInput.make({
    secrets: [Redacted.make(secret)],
    har: {
      log: {
        entries: [
          {
            request: {
              url: "https://fixture.test/items?sig=" + encodeURIComponent(secret),
              cookies: [{ name: "sid", value: secret }],
              headers: [{ name: "Authorization", value: "Bearer " + secret }]
            }
          }
        ]
      }
    },
    streams: [stream]
  })

describe("output value check", () => {
  it("reports the byte offset and digest for a literal hit", () => {
    const hit = check({ file: "har", text: "é" + secret })
    expect(hit?.offset).toBe(2)
    expect(hit?.sha256).toMatch(/^[a-f0-9]{64}$/)
    expect(hit?.message.includes(secret)).toBe(false)
  })
  it("detects percent encoding and form spaces", () => {
    const encoded = encodeURIComponent(secret)
    expect(check({ file: "har", text: encoded })).toBeDefined()
    expect(check({ file: "har", text: encoded.replaceAll("%20", "+").replaceAll("%2F", "%2f") })).toBeDefined()
  })
  for (const offset of [0, 1, 2]) {
    it("detects base64 at alignment " + offset, () => {
      const bytes = Buffer.concat([Buffer.alloc(offset, 255), Buffer.from(secret), Buffer.from([255, 42])])
      expect(check({ file: "stream-0", text: bytes.toString("base64") })).toBeDefined()
      expect(check({ file: "stream-0", text: bytes.toString("base64url") })).toBeDefined()
    })
  }
  it.effect("returns the cleaned bundle with cookie, header and signed query values removed", () =>
    Effect.gen(function* () {
      const output = yield* scrub(capture("item " + secret))
      expect(output.includes(secret)).toBe(false)
      expect(output.includes(encodeURIComponent(secret))).toBe(false)
      expect(output.includes("Bearer ")).toBe(false)
      expect(output.includes("REDACTED")).toBe(true)
    })
  )
  it.effect("withholds all output on a residual encoded value and reports only its location and hash", () =>
    Effect.gen(function* () {
      const encoded = encodeURIComponent(secret)
      const failure = yield* Effect.flip(scrub(capture(encoded)))
      expect(failure._tag).toBe("ScrubHit")
      expect(String(failure).includes(secret)).toBe(false)
      expect(String(failure).includes(encoded)).toBe(false)
    })
  )
})

// Exercise the real CLI boundary: on a late rejection stdout must still be empty.
it("keeps a refused capture out of stdout and stderr", () => {
  const encoded = encodeURIComponent(secret)
  const child = spawnSync(
    "bun",
    [
      fileURLToPath(new URL("../src/bin.main.ts", import.meta.url)),
      "scrub",
      "--target",
      fileURLToPath(new URL("../targets/inventory.json", import.meta.url))
    ],
    {
      input: JSON.stringify({
        har: { log: { entries: [] } },
        streams: ["safe first file", encoded],
        secrets: [secret]
      }),
      encoding: "utf8"
    }
  )
  expect(child.status).toBe(1)
  expect(child.stdout.length).toBe(0)
  expect(child.stderr.includes("stream-1")).toBe(true)
  expect(child.stderr.includes(secret) || child.stderr.includes(encoded)).toBe(false)
})
