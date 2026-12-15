import { assert, it } from "@effect/vitest"
import { assertNone, assertSome, assertTrue, assertUndefined } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as ChildProcess from "effect/process/ChildProcess"

import { LocalExec } from "@beep/commands/LocalExec"
import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"
import { Tool, VersionFlag, VersionJson } from "@beep/commands/Tool"
import {
  ResolvedSource,
  ResolvedTool,
  ToolDiscovery,
  ToolNotFoundError,
  ToolRefusedError,
  ToolResolutionFailure,
  ToolVersionMismatchError
} from "@beep/commands/ToolDiscovery"
import { providedBy } from "@beep/layer-tests/ProvidedBy"

it.effect(
  "test double members defect by name and layerTest applies overrides",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
    const service = ToolDiscovery.makeTest()
    const tool = Tool.named("tool")
    for (const [name, effect] of [
      ["resolve", service.resolve(tool)],
      ["isAvailable", service.isAvailable(tool)],
      ["invalidate", service.invalidate(tool)],
      ["invalidateAll", service.invalidateAll]
    ] as const) {
      const cause = yield* effect.pipe(Effect.sandbox, Effect.flip)
      const died = Cause.hasDies(cause)
      assertTrue(died)
      assert.include(Cause.pretty(cause), name)
      assert.include(Cause.pretty(cause), "not stubbed")
    }
    const available = yield* Effect.flatMap(ToolDiscovery, (discovery) => discovery.isAvailable(tool)).pipe(
      providedBy(ToolDiscovery.layerTest({ isAvailable: () => Effect.succeed(true) }))
    )
    assertTrue(available)
  })
)

it("resolution errors render useful names and local resolutions tolerate missing contexts", () => {
  assert.strictEqual(
    ToolNotFoundError.make({ tool: "tool", searched: [ResolvedSource.Enum.Global, ResolvedSource.Enum.Local] }).message,
    "Tool not found: tool (required Global and Local)"
  )
  assert.strictEqual(
    ToolVersionMismatchError.make({ tool: "tool", globalVersion: "1", localVersion: "2" }).message,
    "Version mismatch for tool: global 1 vs local 2"
  )
  assert.strictEqual(ToolRefusedError.make({ tool: "" }).message, "Refused an empty tool name")
  assert.include(ToolRefusedError.make({ tool: "--bad" }).message, "leading")
  const resolved = ResolvedTool.make({
    name: "tool",
    source: ResolvedSource.Enum.Local,
    version: O.none(),
    globalVersion: O.none(),
    localVersion: O.none(),
    mismatch: false
  })
  const command = resolved.command("arg")
  if (ChildProcess.isStandardCommand(command)) {
    assert.strictEqual(command.command, "tool")
    assert.deepStrictEqual(command.args, ["arg"])
    assertUndefined(command.options.cwd)
  } else assert.fail("expected a standard command")
})

it.effect(
  "version parsing tolerates unmatched regexes and JSON primitives while preserving presence",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, ToolResolutionFailure, Scope.Scope> {
    for (const [version, stdout] of [
      [VersionFlag.make({ flag: " --version  ", pattern: "nomatch" }), "1.2.3"],
      [VersionJson.make({ flag: "info --json", path: "version.value" }), "null"],
      [VersionJson.make({ flag: "info --json", path: "version.value" }), '{"version":1}']
    ] as const) {
      const layer = ToolDiscovery.layer.pipe(
        Layer.provide(Layer.mergeAll(LocalExec.layerNone, ScriptedSpawner.make(() => ({ stdout })).layer))
      )
      const resolved = yield* Effect.flatMap(ToolDiscovery, (service) =>
        service.resolve(Tool.named("tool", { version }))
      ).pipe(providedBy(layer))
      assertNone(resolved.version)
      assert.strictEqual(resolved.source, ResolvedSource.Enum.Global)
    }
  })
)

/** What resolving each explicitly required copy yields when the two copies disagree. */
const EXPLICIT_SOURCE_EXPECTATIONS = {
  Global: { version: "1.0.0", command: "tool", args: ["arg"] },
  Local: { version: "2.0.0", command: "pnpm", args: ["exec", "tool", "arg"] }
} as const

const assertExplicitSourceSelected = Effect.fnUntraced(function* (
  source: ResolvedSource
): Effect.fn.Return<void, ToolResolutionFailure, Scope.Scope> {
  const expected = EXPLICIT_SOURCE_EXPECTATIONS[source]
  const spawner = ScriptedSpawner.make(({ command }) => ({ stdout: command === "pnpm" ? "2.0.0" : "1.0.0" }))
  const layer = ToolDiscovery.layer.pipe(
    Layer.provide(Layer.mergeAll(LocalExec.layerFor("pnpm", { directory: "/project" }), spawner.layer))
  )
  const resolved = yield* Effect.flatMap(ToolDiscovery, (service) =>
    service.resolve(Tool.named("tool", { source }))
  ).pipe(providedBy(layer))
  assert.strictEqual(resolved.source, source)
  assertTrue(resolved.mismatch)
  assertSome(resolved.version, expected.version)
  const command = resolved.command("arg")
  if (!ChildProcess.isStandardCommand(command)) return assert.fail("expected a standard command")
  assert.strictEqual(command.command, expected.command)
  assert.deepStrictEqual(command.args, expected.args)
})

it.effect(
  "explicit global and local requirements select their requested copy even on mismatch",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, ToolResolutionFailure, Scope.Scope> {
    for (const source of ResolvedSource.literals) {
      yield* assertExplicitSourceSelected(source)
    }
  })
)
