import { fileURLToPath } from "node:url"
/**
 * Synthetic session values never leave the test process.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import type * as PlatformError from "effect/PlatformError"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as CliError from "effect/cli/CliError"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { JsonValue } from "@beep/schema/Wire"

import { valueCheck } from "../src/Scrub.rules.ts"
import { CaptureInput, ScrubHit } from "../src/Scrub.schema.ts"
import { scrub } from "../src/Scrub.task.ts"

const secret = "test only" + "/canary" + "?=42"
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
    expect(hit?.message).toBe(`Withheld har at byte 2 (SHA-256 ${hit?.sha256})`)
  })
  it("detects percent encoding and form spaces", () => {
    const encoded = encodeURIComponent(secret)
    expect(check({ file: "har", text: encoded })).toBeDefined()
    expect(
      check({ file: "har", text: Str.replaceAll(Str.replaceAll(encoded, "%20", "+"), "%2F", "%2f") })
    ).toBeDefined()
  })
  for (const offset of [0, 1, 2]) {
    it("detects base64 at alignment " + offset, () => {
      const bytes = Buffer.from([...Buffer.alloc(offset, 255), ...Buffer.from(secret), 255, 42])
      expect(check({ file: "stream-0", text: bytes.toString("base64") })).toBeDefined()
      expect(check({ file: "stream-0", text: bytes.toString("base64url") })).toBeDefined()
    })
  }
  it.effect(
    "returns the cleaned bundle with cookie, header and signed query values removed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | ScrubHit> {
      const output = yield* scrub(capture("item " + secret))
      expect(Str.includes(output, secret)).toBe(false)
      expect(Str.includes(output, encodeURIComponent(secret))).toBe(false)
      expect(Str.includes(output, "Bearer ")).toBe(false)
      expect(Str.includes(output, "REDACTED")).toBe(true)
    })
  )
  it.effect(
    "withholds all output on a residual encoded value and reports only its location and hash",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, string | S.SchemaError> {
      const encoded = encodeURIComponent(secret)
      const failure = yield* Effect.flip(scrub(capture(encoded)))
      assertTrue(ScrubHit.is(failure))
      const report: ScrubHit.Encoded = yield* ScrubHit.encodeEffect(failure)
      const decoded = yield* ScrubHit.decodeEffect(report)
      expect(CliError.getUserMessage(decoded)).toBe(
        `Withheld ${report.file} at byte ${report.offset} (SHA-256 ${report.sha256})`
      )
      expect(report.file).toBe("stream-0")
      expect(report.offset).toBeGreaterThanOrEqual(0)
      expect(Str.includes(String(failure), secret)).toBe(false)
      expect(Str.includes(String(failure), encoded)).toBe(false)
    })
  )
})

layer(NodeServices.layer)("scrub CLI", (it) => {
  it.effect(
    "keeps a refused capture out of stdout and stderr",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | PlatformError.PlatformError,
      Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const encoded = encodeURIComponent(secret)
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const input = yield* JsonValue.FromJson.encodeEffect({
        har: { log: { entries: [] } },
        streams: ["safe first file", encoded],
        secrets: [secret]
      })
      const child = yield* spawner.spawn(
        ChildProcess.make(
          "bun",
          [
            fileURLToPath(new URL("../src/bin.main.ts", import.meta.url)),
            "scrub",
            "--target",
            fileURLToPath(new URL("../targets/inventory.json", import.meta.url))
          ],
          { stdin: Stream.make(input).pipe(Stream.encodeText) }
        )
      )
      const [code, out, err] = yield* Effect.all(
        [
          child.exitCode,
          child.stdout.pipe(Stream.decodeText(), Stream.mkString),
          child.stderr.pipe(Stream.decodeText(), Stream.mkString)
        ],
        { concurrency: "unbounded" }
      )
      expect(code).toBe(1)
      expect(out.length).toBe(0)
      expect(Str.includes(err, "stream-1")).toBe(true)
      expect(Str.includes(err, secret) || Str.includes(err, encoded)).toBe(false)
    }, Effect.scoped)
  )
})
