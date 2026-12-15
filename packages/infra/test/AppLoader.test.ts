/**
 * Run the same contract against memory and the repository port.
 *
 * @packageDocumentation
 */

import { expect, it, layer } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestClock from "effect/testing/TestClock"

import { AppId, AppVersion, HistoryUnavailable } from "@beep/infra/AppHistory"
import type { SandboxExecutor } from "@beep/infra/AppLoader"
import { AppLoader } from "@beep/infra/AppLoader"
import { PublishedApp, SandboxLimits, SandboxRefused } from "@beep/infra/AppSandbox"

const app = AppId.make("fixture")
const one = PublishedApp.make({ app, version: AppVersion.make(Str.repeat("a", 40)) })
const two = PublishedApp.make({ app, version: AppVersion.make(Str.repeat("b", 40)) })
const limits = SandboxLimits.make({ cpuMs: 10, subRequests: 2, timeMs: 500 })

it.effect(
  "round trips pins and limits and refuses mutable refs and invalid budgets",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const pin = yield* S.encodeEffect(PublishedApp)(one).pipe(Effect.flatMap(S.decodeEffect(PublishedApp)))
    expect(pin).toEqual(one)
    const policy = yield* S.encodeEffect(SandboxLimits)(limits).pipe(Effect.flatMap(S.decodeEffect(SandboxLimits)))
    expect(policy).toEqual(limits)
    assertNone(S.decodeOption(PublishedApp)({ app, version: "main" }))
    assertNone(S.decodeOption(SandboxLimits)({ cpuMs: 0, subRequests: 1, timeMs: 1 }))
    assertNone(S.decodeOption(SandboxLimits)({ cpuMs: 1, subRequests: 11, timeMs: 1 }))
    assertNone(S.decodeOption(SandboxLimits)({ cpuMs: 1, subRequests: 1, timeMs: 0.5 }))
  })
)

const executor: SandboxExecutor = {
  execute: (input) => {
    expect(input.limits).toEqual(limits)
    if (input.source === "wait") return Effect.never
    return Effect.succeed(`${input.key}/${input.source}`)
  }
}
const contract = Effect.gen(function* () {
  const loader = yield* AppLoader
  const second = yield* loader.published(two)
  expect(second).toBe(`${app}:${two.version}/second`)
  const first = yield* loader.published(one)
  expect(first).toBe(`${app}:${one.version}/first`)
  const missing = PublishedApp.make({ app: AppId.make("other"), version: one.version })
  const absent = yield* Effect.flip(loader.published(missing))
  expect(SandboxRefused.is(absent)).toBe(true)
  const agent = yield* loader.agent("first")
  expect(agent).toBe("null/first")
  const empty = yield* Effect.flip(loader.agent(""))
  expect(SandboxRefused.is(empty)).toBe(true)
  yield* TestClock.adjust(501).pipe(Effect.forkChild)
  const timeout = yield* Effect.flip(loader.agent("wait"))
  expect(SandboxRefused.is(timeout)).toBe(true)
})

layer(
  AppLoader.layerMemory({
    revisions: [
      [one, "first"],
      [two, "second"]
    ],
    limits,
    executor
  })
)((it) => {
  it.effect("runs the memory contract", () => contract)
})
layer(
  AppLoader.layer({
    repository: {
      source: (pin) =>
        pin.app !== app
          ? Effect.fail(HistoryUnavailable.make({ app: pin.app }))
          : Effect.succeed(pin.version === one.version ? "first" : "second")
    },
    limits,
    executor
  })
)((it) => {
  it.effect("runs the repository contract", () => contract)
})
