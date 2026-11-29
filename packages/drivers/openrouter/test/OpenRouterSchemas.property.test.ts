/**
 * Every exported schema generates only values it accepts (schema-first rule SF-7).
 *
 * @packageDocumentation
 */
import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import { ModelUnavailable } from "@beep/openrouter/OpenRouterError"
import { ModelPolicy, OpenRouterSettings } from "@beep/openrouter/OpenRouterConfig"
import {
  ModelAccess,
  modelAccessOf,
  modelStatusOf,
  ModelAnswered,
  ModelId,
  ModelName,
  ModelPrompt,
  ModelStatus,
  ModelTrouble,
  ModelUsage,
  OffReason,
  ReportedTokenCount,
  ReportedTokenTotals
} from "@beep/openrouter/OpenRouterModel"

const runs = { arbitrary: { runs: 50 } }

/** `schema` generates only values it accepts. */
const generatesOnlyValid = <Schema extends S.Top>(name: string, schema: Schema) =>
  it.prop(
    name,
    [Arbitrary.schema(schema)],
    ([value]) => {
      expect(S.is(schema)(value)).toBe(true)
    },
    runs
  )

describe("every schema generates only valid values", () => {
  generatesOnlyValid("ModelId", ModelId)
  generatesOnlyValid("ModelName", ModelName)
  generatesOnlyValid("OffReason", OffReason)
  generatesOnlyValid("ModelAccess", ModelAccess)
  generatesOnlyValid("ModelUnavailable", ModelUnavailable)
  generatesOnlyValid("ModelStatus", ModelStatus)
  generatesOnlyValid("ModelTrouble", ModelTrouble)
  generatesOnlyValid("ModelPrompt", ModelPrompt)
  generatesOnlyValid("ReportedTokenCount", ReportedTokenCount)
  generatesOnlyValid("ReportedTokenTotals", ReportedTokenTotals)
  generatesOnlyValid("ModelUsage", ModelUsage)
  generatesOnlyValid("ModelAnswered", ModelAnswered)
  generatesOnlyValid("ModelPolicy", ModelPolicy)
  generatesOnlyValid("OpenRouterSettings", OpenRouterSettings)
})

describe("provider token totals", () => {
  it.effect("defaults missing, undefined and NULL totals while preserving zero and reported counts", () =>
    Effect.gen(function* () {
      const totals = yield* Effect.forEach(
        [
          {},
          { inputTokens: undefined, outputTokens: undefined },
          { inputTokens: null, outputTokens: null },
          { inputTokens: 0, outputTokens: 0 },
          { inputTokens: 12, outputTokens: 5 }
        ],
        (input) => S.decodeEffect(ReportedTokenTotals)(input),
        { concurrency: 1 }
      )
      expect(totals).toEqual([
        { inputTokens: 0, outputTokens: 0 },
        { inputTokens: 0, outputTokens: 0 },
        { inputTokens: 0, outputTokens: 0 },
        { inputTokens: 0, outputTokens: 0 },
        { inputTokens: 12, outputTokens: 5 }
      ])
    })
  )
})

it("projects access to status with the same models and off reasons", () => {
  const model = ModelId.make("test/primary")
  const fallbackModels = [ModelId.make("test/fallback")]
  const apiKey = O.some(Redacted.make("test-key"))

  const on = modelStatusOf(modelAccessOf(OpenRouterSettings.make({ model, fallbackModels, apiKey })))
  expect(on).toEqual({ kind: "on", model, fallbackModels })
  expect(on).not.toHaveProperty("apiKey")

  const noKey = modelStatusOf(modelAccessOf(OpenRouterSettings.make({ model })))
  expect(noKey).toEqual({ kind: "off", model, why: "noKey" })

  const disabled = modelStatusOf(modelAccessOf(OpenRouterSettings.make({ model, apiKey, enabled: false })))
  expect(disabled).toEqual({ kind: "off", model, why: "disabled" })
})
