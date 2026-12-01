/**
 * The page's one runtime. The rule that would hurt if wrong: every package reads the same holder (the tests of its
 * other readers, in the client, access/web and catalog/web, install on it too), so the runtime the app installs once
 * is the one a timer, a chunk fetched ahead or a file handed over runs on; before the app installs one, work still
 * runs, on an empty runtime of the module's own.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as ManagedRuntime from "effect/ManagedRuntime"

import { installPageRuntime, pageRuntime } from "@beep/browser/PageRuntime.runtime"

describe("the page's runtime", () => {
  it("runs an Effect before the app installs one, on the module's own empty runtime", () => {
    expect(pageRuntime().runSync(Effect.succeed("ran"))).toBe("ran")
  })

  it("is the one the app installed, from then on, and the last one installed wins", () => {
    const before = pageRuntime()
    const installed = ManagedRuntime.make(Layer.empty)
    installPageRuntime(installed)
    expect(pageRuntime()).toBe(installed)
    expect(pageRuntime()).not.toBe(before)
    const again = ManagedRuntime.make(Layer.empty)
    installPageRuntime(again)
    expect(pageRuntime()).toBe(again)
    expect(pageRuntime().runSync(Effect.succeed(1))).toBe(1)
  })
})
