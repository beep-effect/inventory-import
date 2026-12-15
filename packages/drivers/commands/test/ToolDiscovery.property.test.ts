import { assert, describe, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"

import { LocalExec } from "@beep/commands/LocalExec"
import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"
import type { VersionProbe } from "@beep/commands/Tool"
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

import { $I } from "../src/internal/identity.ts"
import { fcRuns } from "./support/fcRuns.ts"
import { roundTrips } from "./support/roundTrips.ts"

const runs = { arbitrary: fcRuns(100) }

describe("ToolDiscovery schema property floor", () => {
  roundTrips({ name: "ResolvedSource", schema: ResolvedSource })
  roundTrips({ name: "ResolvedTool", schema: ResolvedTool })
  roundTrips({ name: "ToolNotFoundError", schema: ToolNotFoundError })
  roundTrips({ name: "ToolVersionMismatchError", schema: ToolVersionMismatchError })
  roundTrips({ name: "ToolRefusedError", schema: ToolRefusedError })
  roundTrips({ name: "ToolResolutionFailure", schema: ToolResolutionFailure })
})

/** What a probed tool prints, and the way its version is read. */
interface Probed {
  readonly stdout: string
  readonly version: VersionProbe
}

/** Resolves a global-only tool whose version probe prints the text. */
const discover = (probed: Probed): Effect.Effect<ResolvedTool, ToolResolutionFailure> => {
  const layer = ToolDiscovery.layer.pipe(
    Layer.provide(Layer.mergeAll(LocalExec.layerNone, ScriptedSpawner.make(() => ({ stdout: probed.stdout })).layer))
  )
  return Effect.flatMap(ToolDiscovery, (service) =>
    service.resolve(Tool.named("tool", { version: probed.version }))
  ).pipe(Effect.provide(layer))
}

const VersionComponent = S.Int.check(S.isBetween({ minimum: 0, maximum: 999 }))

/** A three-part version, each part between 0 and 999. */
class SemverSample extends S.Opaque<SemverSample, { readonly brand: unique symbol }>()(
  S.Struct({ major: VersionComponent, minor: VersionComponent, patch: VersionComponent }).pipe(
    $I.annotate("SemverSample", { description: "A generated major.minor.patch version." })
  )
) {}

/** A version report nested under the tool's name. */
class NestedVersion extends S.Opaque<NestedVersion, { readonly brand: unique symbol }>()(
  S.Struct({ tool: S.Struct({ version: S.String }) }).pipe(
    $I.annotate("NestedVersion", { description: "A JSON version report nested under the tool." })
  )
) {}

it.effect.prop(
  "flag version parsing is stable under canonical rendering and keeps every version component",
  [Arbitrary.schema(SemverSample)],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, ToolResolutionFailure> {
    const version = `${value.major}.${value.minor}.${value.patch}`
    const probe = VersionFlag.make({ flag: "--version" })
    const parsed = yield* discover({ stdout: `tool version ${version}\n`, version: probe })
    assertSome(parsed.version, version)
    const canonical = yield* discover({ stdout: version, version: probe })
    assertSome(canonical.version, version)
    assert.deepStrictEqual(canonical.version, parsed.version)
  }),
  runs
)

it.effect.prop(
  "JSON version parsing preserves nested strings through JSON stringify/parse fidelity",
  [Arbitrary.schema(S.String)],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, ToolResolutionFailure | S.SchemaError> {
    const codec = S.fromJsonString(NestedVersion)
    const probe = VersionJson.make({ flag: "info --json", path: "tool.version" })
    const text = yield* S.encodeEffect(codec)(NestedVersion.make({ tool: { version: value } }))
    const parsed = yield* discover({ stdout: text, version: probe })
    assertSome(parsed.version, value)
    const canonical = yield* S.encodeEffect(codec)(yield* S.decodeEffect(codec)(text))
    const recanonical = yield* S.encodeEffect(codec)(yield* S.decodeEffect(codec)(canonical))
    assert.strictEqual(recanonical, canonical)
    assertSome((yield* discover({ stdout: canonical, version: probe })).version, value)
  }),
  runs
)
