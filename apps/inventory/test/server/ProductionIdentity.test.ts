/**
 * The production identity check's list (src/build/ProductionIdentity.rules.ts), held without a build: a bundle
 * text that carries a model's test session is refused, and one that carries none is let through; and Better Auth's
 * Test Utils plugin, as the installed package ships it, carries a string the check refuses. A test session gives
 * a member with no sign-in, so the one thing not to break is that the site's build fails on it.
 *
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"

import { markers, markersIn, testUtilsMarker } from "../../src/build/ProductionIdentity.rules.ts"

/** Minified code as a bundle holds it: names shortened, the strings a Layer carries when it runs kept. */
const bundled = (carried: string) => `const a=(e)=>t.pipe(n("session","${carried}"));export{a as b}`

describe("the production identity check", () => {
  it("refuses a bundle that carries a session given by a test", () => {
    expect(markersIn(bundled("session given by a test, with no sign-in"))).toEqual([
      "session given by a test, with no sign-in"
    ])
  })

  it("refuses a bundle that carries the header a test session reads", () => {
    expect(markersIn(bundled("x-test-person"))).toEqual(["x-test-person"])
  })

  it("lets through a bundle that carries none of its markers", () => {
    expect(markersIn(bundled("Sign in to continue."))).toEqual([])
  })

  it("refuses each marker of its list", () => {
    expect(A.flatMap(markers, (marker) => markersIn(bundled(marker)))).toEqual(markers)
  })
})

layer(NodeFileSystem.layer)("the production identity check on the installed Better Auth", (it) => {
  it.effect(
    "refuses Better Auth's Test Utils plugin by a string its installed code holds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, FileSystem.FileSystem> {
      const fs = yield* FileSystem.FileSystem
      // The plugin as the installed package ships it, beside the plugins entry the app's code imports.
      const plugin = new URL("./test-utils/index.mjs", import.meta.resolve("better-auth/plugins"))
      const source = yield* Effect.orDie(fs.readFileString(plugin.pathname))
      expect(source).toContain('id: "test-utils"')
      expect(markersIn(source)).toEqual([testUtilsMarker])
    })
  )
})
