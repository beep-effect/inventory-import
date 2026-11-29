import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { vi } from "vitest"

const runtime = vi.hoisted(() => ({ runMain: vi.fn() }))
vi.mock("@effect/platform-bun/BunRuntime", () => ({ runMain: runtime.runMain }))

it.effect("hands the hook program to BunRuntime.runMain with error reporting off", () =>
  Effect.gen(function* () {
    yield* Effect.promise(() => import("../src/commands/SchemaIdioms/SchemaIdiomsHook.main.ts"))
    expect(runtime.runMain).toHaveBeenCalledOnce()
    const [main, options] = O.getOrThrow(A.head(runtime.runMain.mock.calls))
    expect(Effect.isEffect(main)).toBe(true)
    expect(options).toEqual({ disableErrorReporting: true })
  })
)
