import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"

import { CommandFailedError, CommandOutput, CommandOutputError, Run, RunOptions } from "@beep/commands/Run"
import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"
import { providedBy } from "@beep/layer-tests/ProvidedBy"
import { roundTrips } from "@beep/schema-tests/RoundTrips"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../src/internal/identity.ts"
import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

type RunFailure = CommandFailedError | CommandOutputError

/** A JSON value as the text a command prints. */
const JsonText = S.fromJsonString(S.Json).pipe(withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) })))

/** The text a captured stream reads as once its edge whitespace is dropped, as `Run.text` reads it. */
const stripEdges = Str.replace(/^\s+|\s+$/g, "")

describe("Run schema property floor", () => {
  roundTrips({ name: "CommandOutput", schema: CommandOutput })
  roundTrips({ name: "CommandFailedError", schema: CommandFailedError })
  roundTrips({ name: "CommandOutputError", schema: CommandOutputError })
})

/** Run options whose timeout and byte budget are generated as finite millisecond and byte counts. */
class RunOptionsSample extends S.Opaque<RunOptionsSample, { readonly brand: unique symbol }>()(
  S.Struct({
    timeout: S.optionalKey(S.Finite),
    redact: S.optionalKey(S.String.pipe(S.Redacted, S.Array)),
    maxOutputBytes: S.optionalKey(S.Finite)
  }).pipe($I.annotate("RunOptionsSample", { description: "Generated run options with numeric policies." }))
) {}

it.effect.prop(
  "RunOptions: encoded policies decode without changing duration, budget or secrets",
  [Arbitrary.schema(RunOptionsSample)],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
    const options = RunOptions.make(value)
    const encoded = yield* S.encodeEffect(RunOptions)(options)
    const decoded = yield* S.decodeEffect(RunOptions)(encoded)
    assertTrue(S.toEquivalence(RunOptions)(decoded, options))
    const reencoded = yield* S.encodeEffect(RunOptions)(decoded)
    assert.deepStrictEqual(reencoded, encoded)
  }),
  runs
)

it.effect.prop(
  "JSON parsing preserves JSON values through stringify and repeated decoding",
  [Arbitrary.schema(S.Json)],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError | RunFailure> {
    const text = yield* JsonText.encodeEffect(value)
    const spawner = ScriptedSpawner.make(() => ({ stdout: text }))
    const parsed = yield* Run.json(ChildProcess.make("json"), S.Json).pipe(providedBy(spawner.layer))
    const rendered = yield* JsonText.encodeEffect(parsed)
    const reparsed = yield* Run.json(ChildProcess.make("json"), S.Json).pipe(
      providedBy(ScriptedSpawner.make(() => ({ stdout: rendered })).layer)
    )
    assertTrue(S.toEquivalence(S.Json)(parsed, value))
    assertTrue(S.toEquivalence(S.Json)(reparsed, parsed))
    const reencoded = yield* JsonText.encodeEffect(reparsed)
    assert.strictEqual(reencoded, rendered)
  }),
  runs
)

it.effect.prop(
  "jsonLine keeps the last valid payload despite child logging and a failing exit",
  [Arbitrary.schema(S.Json)],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError | RunFailure> {
    const payload = yield* JsonText.encodeEffect(value)
    const command = ChildProcess.make("protocol")
    const output = `starting\n${payload}\nfinished\n`
    const parsed = yield* Run.jsonLine(command, S.Json).pipe(
      providedBy(ScriptedSpawner.make(() => ({ stdout: output, exit: 7 })).layer)
    )
    const encoded = yield* JsonText.encodeEffect(parsed)
    const reparsed = yield* Run.jsonLine(command, S.Json).pipe(
      providedBy(ScriptedSpawner.make(() => ({ stdout: encoded })).layer)
    )
    assertTrue(S.toEquivalence(S.Json)(parsed, value))
    assertTrue(S.toEquivalence(S.Json)(reparsed, parsed))
    const reencoded = yield* JsonText.encodeEffect(reparsed)
    assert.strictEqual(reencoded, encoded)
  }),
  runs
)

it.effect.prop(
  "text normalization is idempotent and lines preserve the ordered non-empty trimmed lines",
  [Arbitrary.schema(S.String)],
  Effect.fnUntraced(function* ([stdout]): Effect.fn.Return<void, RunFailure> {
    const command = ChildProcess.make("text")
    const spawner = ScriptedSpawner.make(() => ({ stdout }))
    const transmitted = new TextDecoder().decode(new TextEncoder().encode(stdout))
    const text = yield* Run.text(command).pipe(providedBy(spawner.layer))
    assert.strictEqual(text, stripEdges(transmitted))
    const again = yield* Run.text(command).pipe(providedBy(ScriptedSpawner.make(() => ({ stdout: text })).layer))
    assert.strictEqual(again, text)
    const lines = yield* Run.lines(command).pipe(providedBy(spawner.layer))
    assert.deepStrictEqual(lines, A.filter(A.map(Str.split(/\r?\n/)(transmitted), stripEdges), Str.isNonEmpty))
    const reparsed = yield* Run.lines(command).pipe(
      providedBy(ScriptedSpawner.make(() => ({ stdout: A.join(lines, "\n") })).layer)
    )
    assert.deepStrictEqual(reparsed, lines)
  }),
  runs
)
