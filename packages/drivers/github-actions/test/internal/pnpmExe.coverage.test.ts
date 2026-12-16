import { assert, it, vi } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"

import { throwInTest } from "@beep/test-throw"

import { detectMusl, strongestSri } from "../../src/internal/pnpmExe.ts"

/** One libc probe: the host platform, the diagnostic report node would give and the answer expected from it. */
interface Probe {
  readonly platform: string
  readonly report: unknown
  readonly expected: boolean
}

const probe = (given: Probe): void => {
  vi.stubGlobal("process", { ...process, report: { getReport: () => given.report } })
  assert.strictEqual(detectMusl(given.platform), given.expected)
  vi.unstubAllGlobals()
}

it.effect("libc detection handles every report shape and probe failure", () =>
  Effect.sync(() => {
    probe({ platform: "darwin", report: undefined, expected: false })
    probe({ platform: "linux", report: undefined, expected: false })
    probe({ platform: "linux", report: { header: null }, expected: false })
    probe({ platform: "linux", report: { header: {} }, expected: true })
    probe({ platform: "linux", report: { header: { glibcVersionRuntime: undefined } }, expected: true })
    probe({ platform: "linux", report: { header: { glibcVersionRuntime: "" } }, expected: true })
    probe({ platform: "linux", report: { header: { glibcVersionRuntime: "2.40" } }, expected: false })
    vi.stubGlobal("process", { ...process, report: undefined })
    assert.strictEqual(detectMusl("linux"), false)
    vi.stubGlobal("process", {
      ...process,
      report: { getReport: () => throwInTest(new RangeError("probe")) }
    })
    assert.strictEqual(detectMusl("linux"), false)
  }).pipe(
    Effect.ensuring(Effect.sync(() => vi.unstubAllGlobals())),
    Effect.andThen(
      Effect.sync(() => {
        assertNone(strongestSri("-YQ=="))
        assertSome(strongestSri("SHA256-YQ==?option\nignored"), { algorithm: "sha256", hex: "61" })
      })
    )
  )
)
