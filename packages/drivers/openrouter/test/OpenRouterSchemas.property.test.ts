/**
 * Every exported schema generates only values it accepts (schema-first rule SF-7), and the provider's cost rounds a
 * half-millionth of a dollar up.
 *
 * @packageDocumentation
 */

import { describe, expect, expectTypeOf, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { ModelPolicy, OpenRouterSettings } from "@beep/openrouter/OpenRouterConfig"
import { ModelUnavailable } from "@beep/openrouter/OpenRouterError"
import {
  ModelAccess,
  ModelAnswered,
  ModelId,
  ModelName,
  ModelPrompt,
  ModelStatus,
  ModelTrouble,
  ModelUsage,
  OffReason,
  ReportedTokenCount,
  ReportedTokenTotals,
  Trouble,
  isFallbackOf,
  modelAccessOf,
  modelStatusOf
} from "@beep/openrouter/OpenRouterModel"

import { attemptCodecs, providerCodecs } from "../src/internal/plan.ts"

const runs = { arbitrary: { runs: 50 } }

/** `schema` generates only values it accepts. */
const generatesOnlyValid: {
  (name: string): <Schema extends S.Top>(schema: Schema) => void
  <Schema extends S.Top>(schema: Schema, name: string): void
} = dual(2, <Schema extends S.Top>(schema: Schema, name: string): void =>
  it.prop(
    name,
    [Arbitrary.schema(schema)],
    ([value]) => {
      expect(S.is(schema)(value)).toBe(true)
    },
    runs
  )
)

describe("every schema generates only valid values", () => {
  generatesOnlyValid(attemptCodecs.timedOut, "AttemptTimedOut")
  generatesOnlyValid(ModelId, "ModelId")
  generatesOnlyValid(ModelName, "ModelName")
  generatesOnlyValid(OffReason, "OffReason")
  generatesOnlyValid(ModelAccess, "ModelAccess")
  generatesOnlyValid(ModelUnavailable, "ModelUnavailable")
  generatesOnlyValid(ModelStatus, "ModelStatus")
  generatesOnlyValid(ModelTrouble, "ModelTrouble")
  generatesOnlyValid(Trouble, "Trouble")
  generatesOnlyValid(ModelPrompt, "ModelPrompt")
  generatesOnlyValid(providerCodecs.costUsd, "ProviderCostUsd")
  generatesOnlyValid(providerCodecs.errorBody, "ProviderErrorBody")
  generatesOnlyValid(ReportedTokenCount, "ReportedTokenCount")
  generatesOnlyValid(ReportedTokenTotals, "ReportedTokenTotals")
  generatesOnlyValid(ModelUsage, "ModelUsage")
  generatesOnlyValid(ModelAnswered, "ModelAnswered")
  generatesOnlyValid(ModelPolicy, "ModelPolicy")
  generatesOnlyValid(OpenRouterSettings, "OpenRouterSettings")
})

describe("a trouble", () => {
  it.effect(
    "is the kind and the retry that ModelUnavailable carries, on the same wire",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const busy = Trouble.make({ trouble: "busy", retryable: true })
      yield* new TestSchema.Asserts(Trouble).decoding().succeedEffect({ trouble: "busy", retryable: true }, busy)
      const wire = yield* S.encodeEffect(ModelUnavailable)(ModelUnavailable.make(busy))
      expect(wire).toMatchObject({ trouble: "busy", retryable: true })
    })
  )
})

describe("a fallback", () => {
  it("is a model whose reported name starts with a fallback's id", () => {
    const asked = { model: ModelId.make("anthropic/claude"), fallbackModels: [ModelId.make("openai/gpt-4o-mini")] }
    expect(isFallbackOf(ModelName.make("openai/gpt-4o-mini-2024-07-18"), asked)).toBe(true)
    expect(isFallbackOf(ModelName.make("anthropic/claude"), asked)).toBe(false)
  })

  it("is never the model asked, even when a fallback's id is the start of its name", () => {
    const asked = { model: ModelId.make("openai/gpt-4o-mini"), fallbackModels: [ModelId.make("openai/gpt-4o")] }
    expect(isFallbackOf(ModelName.make("openai/gpt-4o-mini"), asked)).toBe(false)
    expect(isFallbackOf(ModelName.make("openai/gpt-4o-mini-2024-07-18"), asked)).toBe(false)
    expect(isFallbackOf(ModelName.make("openai/gpt-4o-2024-08-06"), asked)).toBe(true)
  })
})

describe("the provider's cost", () => {
  // The day's model spend is counted in millionths, read from the provider's dollars through a float: an exact
  // half-millionth is the tie the rounding decides, and it rounds up.
  it.effect("reads half a millionth of a dollar as one millionth", () =>
    new TestSchema.Asserts(providerCodecs.costUsd).decoding().succeedEffect(0.0000005, 1)
  )
})

describe("provider token totals", () => {
  it.effect(
    "defaults missing, undefined and NULL totals while preserving zero and reported counts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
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
      const encoded = yield* Effect.forEach(totals, (total) => S.encodeEffect(ReportedTokenTotals)(total), {
        concurrency: 1
      })
      const expected = [
        { inputTokens: 0, outputTokens: 0 },
        { inputTokens: 0, outputTokens: 0 },
        { inputTokens: 0, outputTokens: 0 },
        { inputTokens: 0, outputTokens: 0 },
        { inputTokens: 12, outputTokens: 5 }
      ]
      expect(totals).toEqual(expected)
      expect(encoded).toEqual(expected)
      const decode = S.decodeUnknownOption(ReportedTokenTotals)
      assertNone(decode({ inputTokens: -1 }))
      assertNone(decode({ outputTokens: -1 }))
    })
  )

  it("describes both token totals in the JSON Schema", () => {
    const document = S.toJsonSchemaDocument(ReportedTokenTotals)
    expect(document.definitions["@beep/openrouter/OpenRouterModel/ReportedTokenTotals"]).toMatchObject({
      properties: {
        inputTokens: { allOf: [{ description: "Tokens sent, zero when not reported" }] },
        outputTokens: { allOf: [{ description: "Tokens answered, zero when not reported" }] }
      }
    })
  })
})

describe("answered model usage", () => {
  it("keeps the ModelUsage type and describes the key in JSON Schema", () => {
    expectTypeOf<ModelAnswered["usage"]>().toEqualTypeOf<ModelUsage>()
    const document = S.toJsonSchemaDocument(ModelAnswered)
    expect(document.definitions["@beep/openrouter/OpenRouterModel/ModelAnswered"]).toMatchObject({
      properties: {
        usage: { allOf: expect.arrayContaining([{ description: "What the call used" }]) }
      }
    })
  })

  it.effect(
    "round-trips an answer with or without reported cost",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const usage = { inputTokens: 12, outputTokens: 5 }
      for (const [wire, cost] of [
        [usage, O.none()],
        [{ ...usage, costMicroUsd: 42 }, O.some(42)]
      ] as const) {
        const input = { model: "test/primary", fallback: false, usage: wire }
        const decoded = yield* S.decodeEffect(ModelAnswered)(input)
        O.match(cost, {
          onNone: () => assertNone(decoded.usage.costMicroUsd),
          onSome: (expected) => assertSome(decoded.usage.costMicroUsd, expected)
        })
        const encoded = yield* S.encodeEffect(ModelAnswered)(decoded)
        expect(encoded).toEqual(input)
      }
    })
  )
})

it("describes the fallback list and its elements in each enabled case", () => {
  for (const field of [ModelAccess.cases.on.fields.fallbackModels, ModelStatus.cases.on.fields.fallbackModels]) {
    expect(S.resolveAnnotationsKey(field)?.description).toBe("OpenRouter's in-call fallback list")
    expect(S.resolveAnnotationsKey(field.value)?.description).toBe("One fallback vendor/model id")
  }
})

it("describes each access and status case as a union member", () => {
  expect(S.resolveAnnotationsKey(ModelAccess.cases.on)?.description).toBe(
    "AI is on: the key, the model and its fallbacks"
  )
  expect(S.resolveAnnotationsKey(ModelAccess.cases.off)?.description).toBe("AI is off, and why")
  expect(S.resolveAnnotationsKey(ModelStatus.cases.on)?.description).toBe("AI is on: the model and its fallbacks")
  expect(S.resolveAnnotationsKey(ModelStatus.cases.off)?.description).toBe("AI is off, and why")
})

it("supplies each access and status discriminator on construction and requires it on the wire", () => {
  const model = "test/primary"
  const fallbackModels = ["test/fallback"]
  const apiKey = Redacted.make("test-key")
  const on = { model: ModelId.make(model), fallbackModels: [ModelId.make("test/fallback")] }
  const off = { model: on.model, why: "noKey" } as const
  const access = ModelAccess.cases.on.make({ ...on, apiKey })
  expect(access.kind).toBe("on")
  expect(Formatter.format(access)).toContain("<redacted>")
  expect(Formatter.format(access)).not.toContain("test-key")
  expect(ModelAccess.cases.off.make(off).kind).toBe("off")
  expect(ModelStatus.cases.on.make(on).kind).toBe("on")
  expect(ModelStatus.cases.off.make(off).kind).toBe("off")
  assertNone(S.decodeUnknownOption(ModelAccess.cases.on)({ model, fallbackModels, apiKey }))
  assertNone(S.decodeUnknownOption(ModelAccess.cases.off)({ model, why: "noKey" }))
  assertNone(S.decodeUnknownOption(ModelStatus.cases.on)({ model, fallbackModels }))
  assertNone(S.decodeUnknownOption(ModelStatus.cases.off)({ model, why: "noKey" }))
})

it("decodes an empty or whitespace-only API key to no key, so AI is off, and never builds settings holding one", () => {
  const model = ModelId.make("test/primary")
  for (const text of ["", "   "]) {
    const apiKey = Redacted.make(text)
    expect(() => OpenRouterSettings.make({ model, apiKey: O.some(apiKey) })).toThrow()
    const decoded = S.decodeOption(OpenRouterSettings)({ model, apiKey })
    assertSome(decoded, OpenRouterSettings.make({ model }))
    expect(O.map(decoded, (settings) => modelStatusOf(modelAccessOf(settings)))).toEqual(
      O.some({ kind: "off", model, why: "noKey" })
    )
  }
})

it("keeps a key with text exactly, spaces around it included", () => {
  const model = ModelId.make("test/primary")
  const apiKey = Redacted.make("  sk-or-key  ")
  const decoded = S.decodeOption(OpenRouterSettings)({ model, apiKey })
  expect(O.map(decoded, (settings) => O.map(settings.apiKey, Redacted.value))).toEqual(O.some(O.some("  sk-or-key  ")))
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

it("refuses an infinite attempt timeout or deadline, and the refusal names the setting", () => {
  for (const name of ["attemptTimeout", "deadline"] as const) {
    const refused = S.decodeResult(ModelPolicy)({ [name]: Duration.infinity })
    const message = Result.match(refused, { onSuccess: () => "", onFailure: (error) => error.message })
    expect(message).toContain(name)
    expect(message).toContain("a finite duration, not infinity")
    expect(() => ModelPolicy.make({ [name]: Duration.infinity })).toThrow()
  }
  expect(ModelPolicy.make({ attemptTimeout: Duration.minutes(1), deadline: Duration.minutes(2) }).deadline).toEqual(
    Duration.minutes(2)
  )
})
