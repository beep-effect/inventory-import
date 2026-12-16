import { assert, describe, it } from "@effect/vitest"
import { assertExitFailure } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import type { DetachedProcessError } from "@beep/github-actions/DetachedProcess"
import {
  DetachedLogUnavailableError,
  DetachedNotReadyError,
  DetachedProcess,
  DetachedSignalFailedError,
  DetachedSpawnFailedError,
  InvalidPidError
} from "@beep/github-actions/DetachedProcess"

import { UnstubbedMemberError } from "../src/internal/testDouble.ts"

describe("DetachedProcess coverage", () => {
  it("errors identify the failed resource and operation", () => {
    assert.strictEqual(
      DetachedLogUnavailableError.make({ path: "/log" }).message,
      'Could not open the detached log file "/log"'
    )
    assert.strictEqual(DetachedSpawnFailedError.make({}).message, "The detached child did not start")
    assert.strictEqual(
      InvalidPidError.make({ pid: 0 }).message,
      "Refusing to signal pid 0: a non-positive pid targets a process group, not a process"
    )
    assert.strictEqual(DetachedSignalFailedError.make({ pid: 42 }).message, "Could not signal pid 42")
    assert.strictEqual(DetachedNotReadyError.make({}).message, "The detached child never became ready")
  })

  it.effect(
    "all unstubbed ops die with their own operation name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const ops = DetachedProcess.makeTestOps()
      const operations: ReadonlyArray<readonly [string, Effect.Effect<unknown, DetachedProcessError>]> = [
        ["spawn", ops.spawn({ command: "unused", logFile: "/unused" })],
        ["awaitReady", ops.awaitReady(Effect.succeed(true), {})],
        ["reap", ops.reap(42, "SIGTERM")]
      ]
      for (const [name, operation] of operations) {
        const exit = yield* operation.pipe(Effect.exit)
        assertExitFailure(
          exit,
          Cause.die(
            UnstubbedMemberError.make({
              message: `DetachedProcess.makeTestOps: ${name}() was called but not stubbed — pass a \`${name}\` override.`
            })
          )
        )
      }
    })
  )
})

// A response whose status is below the range `Response` accepts as a constructor argument.
class InformationalResponse extends Response {
  override readonly status = 199
}

const respondingWith = (status: number): Layer.Layer<HttpClient.HttpClient> =>
  Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request) =>
      Effect.succeed(
        HttpClientResponse.fromWeb(
          request,
          status === 199 ? new InformationalResponse(null) : new Response(null, { status })
        )
      )
    )
  )

for (const status of [199, 200, 299, 300, 503]) {
  it.layer(respondingWith(status))((it) => {
    it.effect(
      `http readiness classifies ${status}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, HttpClient.HttpClient> {
        const ready = yield* DetachedProcess.httpProbe("https://probe.test")
        assert.strictEqual(ready, status >= 200 && status < 300)
      })
    )
  })
}

it.layer(respondingWith(200))((it) => {
  it.effect(
    "http readiness collapses client errors to false",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, HttpClient.HttpClient> {
      const ready = yield* DetachedProcess.httpProbe("not a valid URL")
      assert.isFalse(ready)
    })
  )
})
