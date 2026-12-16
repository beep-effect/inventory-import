import { expect, it } from "@effect/vitest"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { TraceSamplingSetting, traceSamplingRate } from "@inventory/model-app/TraceSampling"

const read = (settings: R.ReadonlyRecord<string, string>) =>
  traceSamplingRate.parse(ConfigProvider.fromUnknown(settings, { preserveEmptyStrings: true }))

it.effect("samples every trace with the setting missing", () =>
  read({}).pipe(Effect.map((rate) => expect(rate).toBe(1)))
)

it.effect.each([
  { setting: "", expected: 1 },
  { setting: "0", expected: 0 },
  { setting: "0.25", expected: 0.25 },
  { setting: "1", expected: 1 }
])("reads the sample rate $setting as $expected", ({ setting, expected }) =>
  read({ TELEMETRY_TRACE_SAMPLING_RATE: setting }).pipe(Effect.map((rate) => expect(rate).toBe(expected)))
)

it.effect.each([" ", "bad", "NaN", "Infinity", "-0.01", "1.01"])("rejects the sample rate %j", (setting) =>
  read({ TELEMETRY_TRACE_SAMPLING_RATE: setting }).pipe(
    Effect.flip,
    Effect.map((error) => expect(error).toBeInstanceOf(Config.ConfigError))
  )
)

it.effect.each([-0.01, 1.01])("rejects %s on the decoded side of the codec", (rate) =>
  TraceSamplingSetting.Decoded.decodeEffect(rate).pipe(
    Effect.flip,
    Effect.map((error) => expect(error).toBeInstanceOf(S.SchemaError))
  )
)

const asserts = new TestSchema.Asserts(TraceSamplingSetting)

it("generates valid TraceSamplingSetting values", () => {
  asserts.arbitrary().verifyGeneration()
})

it.effect("decodes the empty setting to the default rate", () => asserts.decoding().succeedEffect("", 1))

it.effect.each([1, 0.25])("encodes %s as a number", (rate) => asserts.encoding().succeedEffect(rate, rate))
