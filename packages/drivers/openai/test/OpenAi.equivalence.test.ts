/**
 * Two option values with the same fields are the same options; a different model or vector size makes them two.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"

import { OpenAiEmbeddingModelOptions, OpenAiLanguageModelOptions } from "@beep/openai/OpenAiConfig"

describe("OpenAI declared-field equivalence", () => {
  it("compares embedding options by model and dimensions", () => {
    const a = OpenAiEmbeddingModelOptions.make({ dimensions: 1536 })
    const b = OpenAiEmbeddingModelOptions.make({ dimensions: 1536 })
    const c = OpenAiEmbeddingModelOptions.make({ dimensions: 3072 })

    assertTrue(OpenAiEmbeddingModelOptions.equivalence(a, b))
    assertFalse(OpenAiEmbeddingModelOptions.equivalence(a, c))
  })

  it("compares language options by model", () => {
    const a = OpenAiLanguageModelOptions.make({ model: "gpt-4o-mini" })
    const b = OpenAiLanguageModelOptions.make({ model: "gpt-4o-mini" })
    const c = OpenAiLanguageModelOptions.make({ model: "gpt-4.1-mini" })

    assertTrue(OpenAiLanguageModelOptions.equivalence(a, b))
    assertFalse(OpenAiLanguageModelOptions.equivalence(a, c))
  })
})
