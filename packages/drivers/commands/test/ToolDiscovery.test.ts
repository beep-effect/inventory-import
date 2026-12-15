import { assert, describe, it } from "@effect/vitest"
import { assertFalse, assertInstanceOf, assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as ChildProcess from "effect/process/ChildProcess"

import { ExecContext, LocalExec, LocalExecError } from "@beep/commands/LocalExec"
import type { SpawnScript } from "@beep/commands/ScriptedSpawner"
import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"
import { MismatchPolicy, Tool, ToolSource, VersionFlag, VersionJson, VersionNone } from "@beep/commands/Tool"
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

const pnpmLocal = LocalExec.layerContext(
  ExecContext.make({
    label: "pnpm",
    prefix: ["pnpm", "exec"],
    dlxPrefix: ["pnpm", "dlx"],
    scriptPrefix: ["pnpm", "run"],
    directory: "/repo"
  })
)

/** What each copy of a tool prints for its version; an absent copy is not installed. */
interface World {
  readonly global?: string | undefined
  readonly local?: string | undefined
}

/** A copy that prints the text when it is installed, and is not found when it is not. */
const installed = (copy: { readonly command: string; readonly stdout: O.Option<string> }) =>
  O.match(copy.stdout, {
    onNone: () => ScriptedSpawner.notFound(copy.command),
    onSome: (stdout) => ({ stdout, exit: 0 })
  })

/** The script of a machine where the global and the project-local copies print what the world says. */
const world =
  (options: World): SpawnScript =>
  ({ command }) =>
    command === "pnpm"
      ? installed({ command: "pnpm", stdout: O.fromUndefinedOr(options.local) })
      : installed({ command, stdout: O.fromUndefinedOr(options.global) })

/** A discovery program, the script its spawns meet, and the project-local context it sees. */
interface Harness<A, E> {
  readonly program: Effect.Effect<A, E, ToolDiscovery>
  readonly script: SpawnScript
  readonly local: Layer.Layer<LocalExec>
}

/** Runs the program against real discovery over a scripted spawner and the given local context. */
const runWith = <A, E>(harness: Harness<A, E>) => {
  const spawner = ScriptedSpawner.make(harness.script)
  const layer = ToolDiscovery.layer.pipe(Layer.provide(Layer.mergeAll(spawner.layer, harness.local)))
  return { effect: harness.program.pipe(providedBy(layer)), spawner }
}

/** Runs the program in a pnpm project. */
const run = <A, E>(harness: Omit<Harness<A, E>, "local">) =>
  runWith({ program: harness.program, script: harness.script, local: pnpmLocal })

const resolve = Effect.fn("resolve")(function* (
  tool: Tool
): Effect.fn.Return<ResolvedTool, ToolResolutionFailure, ToolDiscovery> {
  const discovery = yield* ToolDiscovery
  return yield* discovery.resolve(tool)
})

describe("ToolDiscovery.resolve — source requirements", () => {
  it.effect(
    "prefers the local tool when both exist",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const resolved = yield* run({
        program: resolve(Tool.named("biome")),
        script: world({ global: "1.0.0", local: "2.0.0" })
      }).effect
      assertInstanceOf(resolved, ResolvedTool)
      assert.strictEqual(resolved.source, ResolvedSource.Enum.Local)
      assertSome(resolved.version, "2.0.0")
      assertSome(resolved.globalVersion, "1.0.0")
      assertSome(resolved.localVersion, "2.0.0")
      assertTrue(resolved.mismatch)
    })
  )

  it.effect(
    "falls back to the global tool when there is no local one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const resolved = yield* run({ program: resolve(Tool.named("biome")), script: world({ global: "1.0.0" }) }).effect
      assert.strictEqual(resolved.source, ResolvedSource.Enum.Global)
      assertFalse(resolved.mismatch)
    })
  )

  it.effect(
    "fails with ToolNotFoundError when the tool is nowhere",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(run({ program: resolve(Tool.named("biome")), script: world({}) }).effect)
      assertInstanceOf(error, ToolNotFoundError)
      assert.strictEqual(error.tool, "biome")
      assert.deepStrictEqual([...error.searched], ["Global", "Local"])
    })
  )

  it.effect(
    "source Local refuses a tool that exists only globally",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(
        run({
          program: resolve(Tool.named("biome", { source: ToolSource.Enum.Local })),
          script: world({ global: "1.0.0" })
        }).effect
      )
      assertInstanceOf(error, ToolNotFoundError)
      assert.deepStrictEqual([...error.searched], ["Local"])
    })
  )

  it.effect(
    "source Global refuses a tool that exists only locally",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(
        run({
          program: resolve(Tool.named("biome", { source: ToolSource.Enum.Global })),
          script: world({ local: "2.0.0" })
        }).effect
      )
      assertInstanceOf(error, ToolNotFoundError)
    })
  )

  it.effect(
    "source Both requires both",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const ok = yield* run({
        program: resolve(Tool.named("biome", { source: ToolSource.Enum.Both })),
        script: world({ global: "1.0.0", local: "1.0.0" })
      }).effect
      assert.strictEqual(ok.source, ResolvedSource.Enum.Local)
      const error = yield* Effect.flip(
        run({
          program: resolve(Tool.named("biome", { source: ToolSource.Enum.Both })),
          script: world({ global: "1.0.0" })
        }).effect
      )
      assertInstanceOf(error, ToolNotFoundError)
    })
  )

  it.effect(
    "with no LocalExec context, only the global tool is consulted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const resolved = yield* runWith({
        program: resolve(Tool.named("biome")),
        script: world({ global: "1.0.0", local: "2.0.0" }),
        local: LocalExec.layerNone
      }).effect
      assert.strictEqual(resolved.source, ResolvedSource.Enum.Global)
      assertNone(resolved.localVersion)
    })
  )
})

describe("ToolDiscovery.resolve — mismatch policy", () => {
  const both = world({ global: "1.0.0", local: "2.0.0" })

  it.effect(
    "PreferLocal (the default) reports the mismatch and picks local",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const resolved = yield* run({ program: resolve(Tool.named("biome")), script: both }).effect
      assert.strictEqual(resolved.source, ResolvedSource.Enum.Local)
      assertTrue(resolved.mismatch)
    })
  )

  it.effect(
    "PreferGlobal picks global",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const resolved = yield* run({
        program: resolve(Tool.named("biome", { onMismatch: MismatchPolicy.Enum.PreferGlobal })),
        script: both
      }).effect
      assert.strictEqual(resolved.source, ResolvedSource.Enum.Global)
      assertSome(resolved.version, "1.0.0")
    })
  )

  it.effect(
    "Fail refuses a mismatch with both versions on the error",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(
        run({ program: resolve(Tool.named("biome", { onMismatch: MismatchPolicy.Enum.Fail })), script: both }).effect
      )
      assertInstanceOf(error, ToolVersionMismatchError)
      assert.strictEqual(error.globalVersion, "1.0.0")
      assert.strictEqual(error.localVersion, "2.0.0")
    })
  )

  it.effect(
    "matching versions are not a mismatch, whatever the policy",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const resolved = yield* run({
        program: resolve(Tool.named("biome", { onMismatch: MismatchPolicy.Enum.Fail })),
        script: world({ global: "1.0.0", local: "1.0.0" })
      }).effect
      assertFalse(resolved.mismatch)
    })
  )
})

describe("ToolDiscovery.resolve — version extraction", () => {
  it.effect(
    "extracts a version from noisy --version output",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const resolved = yield* run({
        program: resolve(Tool.named("biome")),
        script: () => ({
          stdout: "Version: 2.3.1 (build abc)",
          exit: 0
        })
      }).effect
      assertSome(resolved.version, "2.3.1")
    })
  )

  it.effect(
    "extracts a prerelease version",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const resolved = yield* run({
        program: resolve(Tool.named("node")),
        script: () => ({ stdout: "v22.1.0-nightly.3", exit: 0 })
      }).effect
      assertSome(resolved.version, "22.1.0-nightly.3")
    })
  )

  it.effect(
    "honours a caller-supplied capture pattern",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const tool = Tool.named("weird", { version: VersionFlag.make({ flag: "-V", pattern: "build-(\\w+)" }) })
      const resolved = yield* run({ program: resolve(tool), script: () => ({ stdout: "build-deadbeef", exit: 0 }) })
        .effect
      assertSome(resolved.version, "deadbeef")
    })
  )

  it.effect(
    "extracts from JSON at a dotted path",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const tool = Tool.named("deno", { version: VersionJson.make({ flag: "info --json", path: "deno.version" }) })
      const resolved = yield* run({
        program: resolve(tool),
        script: () => ({
          stdout: '{"deno":{"version":"1.44.0"}}',
          exit: 0
        })
      }).effect
      assertSome(resolved.version, "1.44.0")
    })
  )

  it.effect(
    "a tool that reports no parseable version still resolves, with no version",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const resolved = yield* run({
        program: resolve(Tool.named("tar")),
        script: () => ({ stdout: "bsdtar (unknown)", exit: 0 })
      }).effect
      assertNone(resolved.version)
      assert.strictEqual(resolved.source, ResolvedSource.Enum.Local)
    })
  )

  it.effect(
    "VersionNone skips extraction entirely but still proves presence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const tool = Tool.named("tar", { version: VersionNone.make({}) })
      const resolved = yield* run({ program: resolve(tool), script: () => ({ stdout: "", exit: 0 }) }).effect
      assertNone(resolved.version)
    })
  )

  it.effect(
    "a non-zero exit still proves the tool EXISTS",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const resolved = yield* run({
        program: resolve(Tool.named("weird")),
        script: () => ({ stderr: "usage", exit: 1 })
      }).effect
      assertInstanceOf(
        resolved,
        ResolvedTool,
        "a non-zero --version exit means the tool ran; absence is a spawn failure"
      )
    })
  )
})

describe("ResolvedTool.command", () => {
  it.effect(
    "a global tool runs bare",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const resolved = yield* run({ program: resolve(Tool.named("biome")), script: world({ global: "1.0.0" }) }).effect
      const command = resolved.command("check", ".")
      if (!ChildProcess.isStandardCommand(command)) assert.fail("expected a standard command")
      assert.deepStrictEqual([command.command, ...command.args], ["biome", "check", "."])
    })
  )

  it.effect(
    "a local tool runs through the launcher prefix, in its directory",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const resolved = yield* run({ program: resolve(Tool.named("biome")), script: world({ local: "2.0.0" }) }).effect
      const command = resolved.command("check")
      if (!ChildProcess.isStandardCommand(command)) assert.fail("expected a standard command")
      assert.deepStrictEqual([command.command, ...command.args], ["pnpm", "exec", "biome", "check"])
      assert.strictEqual(command.options.cwd, "/repo")
    })
  )
})

describe("ToolDiscovery — the option-injection guard", () => {
  it.effect(
    "refuses an option-like tool name BEFORE any spawn",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const harness = run({
        program: resolve(Tool.named("--version")),
        script: () => ScriptedSpawner.notFound("the guard must refuse before any spawn")
      })
      const error = yield* Effect.flip(harness.effect)
      assertInstanceOf(error, ToolRefusedError)
      assert.lengthOf(harness.spawner.spawns, 0, "nothing may be spawned for a refused name")
    })
  )

  it.effect(
    "refuses an empty tool name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const error = yield* Effect.flip(run({ program: resolve(Tool.named("")), script: () => ({ exit: 0 }) }).effect)
      assertInstanceOf(error, ToolRefusedError)
    })
  )
})

describe("ToolDiscovery — caching", () => {
  it.effect(
    "a second resolve of the same tool spawns nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const harness = run({
        program: Effect.gen(function* () {
          const discovery = yield* ToolDiscovery
          yield* discovery.resolve(Tool.named("biome"))
          return yield* discovery.resolve(Tool.named("biome"))
        }),
        script: world({ global: "1.0.0", local: "1.0.0" })
      })
      yield* harness.effect
      assert.lengthOf(harness.spawner.spawns, 2, "one global probe and one local probe, not four")
    })
  )

  it.effect(
    "two CONCURRENT resolves probe once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const harness = run({
        program: Effect.gen(function* () {
          const discovery = yield* ToolDiscovery
          return yield* Effect.all([discovery.resolve(Tool.named("biome")), discovery.resolve(Tool.named("biome"))], {
            concurrency: "unbounded"
          })
        }),
        script: world({ global: "1.0.0", local: "1.0.0" })
      })
      yield* harness.effect
      assert.lengthOf(harness.spawner.spawns, 2, "concurrent resolves must share one probe")
    })
  )

  it.effect(
    "invalidate forces a re-probe",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const harness = run({
        program: Effect.gen(function* () {
          const discovery = yield* ToolDiscovery
          yield* discovery.resolve(Tool.named("biome"))
          yield* discovery.invalidate(Tool.named("biome"))
          return yield* discovery.resolve(Tool.named("biome"))
        }),
        script: world({ global: "1.0.0", local: "1.0.0" })
      })
      yield* harness.effect
      assert.lengthOf(harness.spawner.spawns, 4, "invalidation must re-probe both locations")
    })
  )

  it.effect(
    "invalidateAll forces a re-probe",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const harness = run({
        program: Effect.gen(function* () {
          const discovery = yield* ToolDiscovery
          yield* discovery.resolve(Tool.named("biome"))
          yield* discovery.invalidateAll
          return yield* discovery.resolve(Tool.named("biome"))
        }),
        script: world({ global: "1.0.0", local: "1.0.0" })
      })
      yield* harness.effect
      assert.lengthOf(harness.spawner.spawns, 4)
    })
  )

  it.effect(
    "the cache stores EVIDENCE, so a second Tool with different constraints is answered correctly",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const harness = run({
        program: Effect.gen(function* () {
          const discovery = yield* ToolDiscovery
          const lenient = yield* discovery.resolve(Tool.named("biome"))
          const strict = yield* Effect.flip(discovery.resolve(Tool.named("biome", { source: ToolSource.Enum.Both })))
          return { lenient, strict }
        }),
        script: world({ local: "2.0.0" })
      })
      const { lenient, strict } = yield* harness.effect
      assert.strictEqual(lenient.source, ResolvedSource.Enum.Local)
      assertInstanceOf(
        strict,
        ToolNotFoundError,
        "policy is applied per call, so the stricter Tool does not inherit the lenient one's answer"
      )
      assert.lengthOf(harness.spawner.spawns, 2, "the second resolve reuses the cached evidence")
    })
  )

  it.effect(
    "ABSENCE is not memoized — a tool installed mid-process is found",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const alive = MutableRef.make(false)
      const harness = run({
        program: Effect.gen(function* () {
          const discovery = yield* ToolDiscovery
          const first = yield* Effect.flip(discovery.resolve(Tool.named("biome")))
          MutableRef.set(alive, true)
          const second = yield* discovery.resolve(Tool.named("biome"))
          return { first, second }
        }),
        script: ({ command }) => installed({ command, stdout: MutableRef.get(alive) ? O.some("1.0.0") : O.none() })
      })
      const { first, second } = yield* harness.effect
      assertInstanceOf(first, ToolNotFoundError)
      assertInstanceOf(
        second,
        ResolvedTool,
        "not found is a successful lookup with negative evidence; memoized, a tool provisioned mid-process stays absent"
      )
    })
  )
})

describe("ToolDiscovery.isAvailable", () => {
  it.effect(
    "true when the tool resolves",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const available = yield* run({
        program: Effect.gen(function* () {
          const discovery = yield* ToolDiscovery
          return yield* discovery.isAvailable(Tool.named("biome"))
        }),
        script: world({ global: "1.0.0" })
      }).effect
      assertTrue(available)
    })
  )

  it.effect(
    "false — never a failure — when it does not",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const available = yield* run({
        program: Effect.gen(function* () {
          const discovery = yield* ToolDiscovery
          return yield* discovery.isAvailable(Tool.named("biome"))
        }),
        script: world({})
      }).effect
      assertFalse(available)
    })
  )

  it.effect(
    "false for a refused name, rather than a defect",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const available = yield* run({
        program: Effect.gen(function* () {
          const discovery = yield* ToolDiscovery
          return yield* discovery.isAvailable(Tool.named("-rf"))
        }),
        script: () => ({ exit: 0 })
      }).effect
      assertFalse(available)
    })
  )
})

describe("ToolDiscovery test double", () => {
  it.effect(
    "layerTest answers stubbed members",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void, ToolResolutionFailure, ToolDiscovery> {
        const discovery = yield* ToolDiscovery
        const resolved = yield* discovery.resolve(Tool.named("biome"))
        assert.strictEqual(resolved.name, "stubbed")
      },
      providedBy(
        ToolDiscovery.layerTest({
          resolve: () =>
            Effect.succeed(
              ResolvedTool.make({
                name: "stubbed",
                source: ResolvedSource.Enum.Global,
                version: O.none(),
                globalVersion: O.none(),
                localVersion: O.none(),
                mismatch: false
              })
            )
        })
      )
    )
  )

  it.effect(
    "an unstubbed member dies loudly rather than lying",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ResolvedTool, ToolDiscovery> {
      const discovery = yield* ToolDiscovery
      const cause = yield* discovery.resolve(Tool.named("biome")).pipe(Effect.sandbox, Effect.flip)
      assertTrue(Cause.hasDies(cause), "expected a defect from an unstubbed member")
    }, providedBy(ToolDiscovery.layerTest()))
  )
})

it.effect(
  "VersionJson keeps presence but no version for malformed JSON and unusable paths",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
    for (const stdout of ["{", "null", "42", "{}", '{"deno":null}', '{"deno":{}}', '{"deno":{"version":42}}']) {
      const tool = Tool.named("deno", { version: VersionJson.make({ flag: "info --json", path: "deno.version" }) })
      const resolved = yield* runWith({
        program: resolve(tool),
        script: world({ global: stdout }),
        local: LocalExec.layerNone
      }).effect
      assert.strictEqual(resolved.source, ResolvedSource.Enum.Global)
      assertNone(resolved.version)
    }
    const inheritedFunction = Tool.named("deno", {
      version: VersionJson.make({ flag: "info --json", path: "toString.name" })
    })
    assertNone(
      (yield* runWith({
        program: resolve(inheritedFunction),
        script: world({ global: "{}" }),
        local: LocalExec.layerNone
      }).effect).version
    )
  })
)

it("ToolResolutionFailure owns exactly the four existing error variants", () => {
  for (const error of [
    ToolNotFoundError.make({ tool: "tool", searched: ["Global"] }),
    ToolVersionMismatchError.make({ tool: "tool", globalVersion: "1.0.0", localVersion: "2.0.0" }),
    ToolRefusedError.make({ tool: "-rf" }),
    LocalExecError.make({})
  ])
    assertTrue(S.is(ToolResolutionFailure)(error))
  const platformFailure = ScriptedSpawner.notFound("tool")
  assertFalse(S.is(ToolResolutionFailure)(platformFailure))
})
