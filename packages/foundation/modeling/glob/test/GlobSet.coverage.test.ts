import { it, vi } from "@effect/vitest"
import { assertExitFailure } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"

import { GlobSet } from "@beep/glob/GlobSet"

import { InvalidPattern } from "../src/internal/assertValidPattern.ts"
import { Minimatch } from "../src/internal/minimatch.ts"

it.effect(
  "GlobSet schema construction preserves unexpected engine defects",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const defect = InvalidPattern.make({ message: "engine wiring defect" })
    const spy = vi.spyOn(Minimatch.prototype, "make").mockImplementationOnce(() => {
      throw defect
    })
    try {
      const exit1 = yield* Effect.exit(Effect.sync(() => GlobSet.make({ patterns: ["valid"] })))
      assertExitFailure(
        exit1,
        Cause.die(new Error("Constructor adapter can only throw schema issues", { cause: Cause.die(defect) }))
      )
    } finally {
      spy.mockRestore()
    }
  })
)

it.effect(
  "GlobSet compileResult preserves unexpected engine defects",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const defect = InvalidPattern.make({ message: "engine wiring defect" })
    const spy = vi.spyOn(Minimatch.prototype, "make").mockImplementationOnce(() => {
      throw defect
    })
    try {
      const exit2 = yield* Effect.exit(Effect.sync(() => GlobSet.compileResult(["valid"])))
      assertExitFailure(exit2, Cause.die(defect))
    } finally {
      spy.mockRestore()
    }
  })
)
