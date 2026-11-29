/**
 * `dev https`'s two decisions that need no server: which words reach Vite (`bun run dev:https -- --port 5174` hands
 * `--port 5174` on, and the CLI's own help stays the CLI's), and which certificate it uses (your own pair only when
 * both files are named).
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import { passedThrough } from "../src/Cli.rules.ts"
import { chosenPair } from "../src/commands/Dev/Https.rules.ts"

const made = { cert: "/app/.wrangler/certs/localhost.pem", key: "/app/.wrangler/certs/localhost-key.pem" }

describe("dev https", () => {
  it("hands Vite's own words on after `--`, and leaves every other command and the CLI's help alone", () => {
    expect(passedThrough(["dev", "https", "--port", "5174", "--strictPort"])).toEqual([
      "dev",
      "https",
      "--",
      "--port",
      "5174",
      "--strictPort"
    ])
    expect(passedThrough(["dev", "https"])).toEqual(["dev", "https"])
    expect(passedThrough(["dev", "https", "--help"])).toEqual(["dev", "https", "--help"])
    expect(passedThrough(["dev", "https", "--", "--port", "1"])).toEqual(["dev", "https", "--", "--port", "1"])
    expect(passedThrough(["db", "migrate"])).toEqual(["db", "migrate"])
  })

  it("uses your own certificate only when both files are named, and otherwise the one it makes", () => {
    expect(chosenPair({ cert: O.some("c.pem"), key: O.some("k.pem"), made })).toEqual({
      pair: { cert: "c.pem", key: "k.pem" },
      own: true
    })
    expect(chosenPair({ cert: O.some("c.pem"), key: O.none(), made })).toEqual({ pair: made, own: false })
    expect(chosenPair({ cert: O.none(), key: O.none(), made })).toEqual({ pair: made, own: false })
  })
})
