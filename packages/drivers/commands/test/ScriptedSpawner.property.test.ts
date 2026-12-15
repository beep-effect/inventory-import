import { assert, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import type * as ChildProcess from "effect/process/ChildProcess"

import { ScriptResult, ScriptedSpawner, SpawnRecord } from "@beep/commands/ScriptedSpawner"

import { $I } from "../src/internal/identity.ts"
import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

// literal-case: Node's child_process reads these stdio words as written
const StdioSample = S.Literals(["pipe", "ignore", "inherit", "overlapped"])

/** The plain-data command options a generated spawn record carries. */
class OptionsSample extends S.Opaque<OptionsSample, { readonly brand: unique symbol }>()(
  S.Struct({
    cwd: S.optionalKey(S.String),
    env: S.optionalKey(S.Record(S.String, S.UndefinedOr(S.String))),
    extendEnv: S.optionalKey(S.Boolean),
    shell: S.optionalKey(S.Union([S.Boolean, S.String])),
    detached: S.optionalKey(S.Boolean),
    windowsHide: S.optionalKey(S.Boolean),
    stdin: S.optionalKey(StdioSample),
    stdout: S.optionalKey(StdioSample),
    stderr: S.optionalKey(StdioSample)
  }).pipe($I.annotate("OptionsSample", { description: "Plain-data command options for generated spawn records." }))
) {}

/** A spawn record whose options are generated as plain data. */
class SpawnRecordSample extends S.Opaque<SpawnRecordSample, { readonly brand: unique symbol }>()(
  S.Struct({
    command: S.String,
    args: S.Array(S.String),
    cwd: S.UndefinedOr(S.String),
    env: S.UndefinedOr(S.Record(S.String, S.UndefinedOr(S.String))),
    extendEnv: S.UndefinedOr(S.Boolean),
    options: S.declare((input): input is ChildProcess.CommandOptions => S.is(OptionsSample)(input)).annotate({
      toCodecArbitrary: () =>
        S.link<ChildProcess.CommandOptions>()(OptionsSample, {
          decode: SchemaGetter.transform((value) => value),
          encode: SchemaGetter.forbiddenEncoding
        })
    }),
    unrefed: S.Boolean
  }).pipe($I.annotate("SpawnRecordSample", { description: "A spawn record with generated plain-data options." }))
) {}

it.effect.prop(
  "ScriptResult: encoding and decoding preserves platform failures by reference",
  [Arbitrary.schema(S.String)],
  Effect.fnUntraced(function* ([command]): Effect.fn.Return<void, S.SchemaError> {
    const value = ScriptedSpawner.notFound(command)
    const encoded = yield* S.encodeEffect(ScriptResult)(value)
    const decoded = yield* S.decodeEffect(ScriptResult)(encoded)
    assert.strictEqual(decoded, value)
    const reencoded = yield* S.encodeEffect(ScriptResult)(decoded)
    assert.strictEqual(reencoded, encoded)
  }),
  runs
)

it.effect.prop(
  "SpawnRecord: encoding and decoding preserves argv, environment and options",
  [Arbitrary.schema(SpawnRecordSample)],
  Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
    const record = SpawnRecord.make(value)
    const encoded = yield* S.encodeEffect(SpawnRecord)(record)
    const decoded = yield* S.decodeEffect(SpawnRecord)(encoded)
    assertTrue(S.toEquivalence(SpawnRecord)(decoded, record))
    const reencoded = yield* S.encodeEffect(SpawnRecord)(decoded)
    assert.deepStrictEqual(reencoded, encoded)
  }),
  runs
)
