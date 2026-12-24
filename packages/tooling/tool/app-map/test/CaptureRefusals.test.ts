/**
 * Which refusals a capture counts: the third of one kind ends the session, unless the kind is one that is only logged.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"

import type { CaptureRefusal } from "../src/CaptureRefusals.task.ts"
import { captureRefusals, ignoredSocket, signInClosed } from "../src/CaptureRefusals.task.ts"
import { offTargetReason } from "../src/RequestGuard.rules.ts"

const hosts = ["app.example.test"]
const quietHosts = ["errors.example.test"]

// Whether the same refusal, given three times, ends the session.
const endsAfterThree = Effect.fnUntraced(function* (refused: CaptureRefusal): Effect.fn.Return<boolean> {
  const control = yield* captureRefusals({ hosts, quietHosts })
  control.onRefusal(refused)
  control.onRefusal(refused)
  const afterTwo = control.isStopped()
  control.onRefusal(refused)
  return !afterTwo && control.isStopped()
})

describe("a capture's refusals", () => {
  it.effect(
    "records the first driver refusal and stops immediately",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const control = yield* captureRefusals({ hosts })
      control.refuseDriver("Unsupported command Network.loadNetworkResource")
      const receipt = yield* control.receipt.pipe(Effect.orDie)
      expect(control.isStopped()).toBe(true)
      expect(receipt).toContain("Network.loadNetworkResource")
      expect(receipt).toContain('"stopped":true')
      expect(receipt).toContain('"count":1')
    })
  )

  it.effect(
    "end the session at the third of one kind, on the target's hosts and for a write elsewhere",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const kinds: ReadonlyArray<CaptureRefusal> = [
        { key: "HTTP", reason: "Denied path", url: "https://app.example.test/admin", method: "GET" },
        { key: "HTTP", reason: offTargetReason, url: "https://elsewhere.test/x", method: "POST" },
        { key: "HTTP", reason: "Denied path", url: "https://elsewhere.test/x", method: "GET" },
        { key: "socket-upgrade", reason: "Refused", url: "not a url" },
        {
          key: "HTTP",
          reason: "Unsupported HTTP media type",
          url: "https://other.example.test/envelope",
          method: "POST"
        }
      ]
      const ends = yield* Effect.forEach(kinds, endsAfterThree, { concurrency: 1 })
      expect(ends).toEqual([true, true, true, true, true])
    })
  )

  it.effect(
    "never end it for an ignored socket, the closing sign-in browser, a read or upgrade refused only for its host, or a quiet host",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const logged: ReadonlyArray<CaptureRefusal> = [
        { key: ignoredSocket, reason: "Refused", url: "wss://app.example.test/" },
        { key: signInClosed, reason: "Refused", url: "https://app.example.test/api", method: "POST" },
        { key: "HTTP", reason: offTargetReason, url: "https://fonts.example.test/a.woff2", method: "GET" },
        { key: "HTTP", reason: offTargetReason, url: "https://fonts.example.test/a.woff2", method: "HEAD" },
        { key: "socket-upgrade", reason: "Refused", url: "wss://dev.example.test/hmr" },
        {
          key: "HTTP",
          reason: "Unsupported HTTP media type",
          url: "https://errors.example.test/envelope",
          method: "POST"
        },
        { key: "HTTP", reason: offTargetReason, url: "https://errors.example.test/envelope", method: "POST" }
      ]
      const ends = yield* Effect.forEach(logged, endsAfterThree, { concurrency: 1 })
      expect(ends).toEqual([false, false, false, false, false, false, false])
    })
  )

  it.effect(
    "count one kind by its origin and path, never its query",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const control = yield* captureRefusals({ hosts })
      for (const query of ["?a=1", "?a=2", "?a=3"])
        control.onRefusal({ key: "HTTP", reason: "Denied path", url: "https://app.example.test/admin" + query })
      expect(control.isStopped()).toBe(true)
    })
  )

  it.effect(
    "say each refusal in one line, with its origin and path and whether it counts, never its query",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const lines: Array<string> = []
      const control = yield* captureRefusals({ hosts, quietHosts, say: (line) => lines.push(line) })
      control.onRefusal({
        key: "HTTP",
        reason: "Denied path",
        url: "https://app.example.test/admin?token=x",
        method: "GET"
      })
      control.onRefusal({ key: "HTTP", reason: "Refused", url: "https://errors.example.test/envelope", method: "POST" })
      expect(lines).toEqual([
        "Refused HTTP GET https://app.example.test/admin: Denied path (1 of 3)",
        "Refused HTTP POST https://errors.example.test/envelope: Refused (1, not counted)"
      ])
    })
  )
})
