import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { runProbe } from "./TsMorphProbe.ts"

// The experiment's folder is scratchpad/experiments/ts-morph-probe; the repository is three folders up.
const root = join(import.meta.dirname, "..", "..", "..")

describe("ts-morph-probe", () => {
  it.effect(
    "reads every own source file of every package",
    () =>
      Effect.gen(function* () {
        const result = yield* runProbe(root)
        const state = join(import.meta.dirname, ".state")
        mkdirSync(state, { recursive: true })
        writeFileSync(join(state, "result.json"), `${JSON.stringify(result, null, 2)}\n`)
        expect(result.files).toBeGreaterThan(0)
        expect(result.readings.length + result.failures.length).toBeGreaterThanOrEqual(result.files)
      }),
    { timeout: 30 * 60_000 }
  )
})
