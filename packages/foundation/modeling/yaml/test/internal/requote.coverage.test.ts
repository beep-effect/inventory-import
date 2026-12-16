import { it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"

import { RequoteScalarInput, requoteScalarText } from "../../src/internal/requote.ts"

it.effect("rejects escape-producing conservative swaps and unrepresentable single quotes", () =>
  Effect.sync(() => {
    assertNone(
      requoteScalarText(
        "'a\\b'",
        RequoteScalarInput.make({ value: "a\\b", style: "single-quoted", offset: 0, length: 5 }),
        '"',
        "Conservative"
      )
    )
    assertNone(
      requoteScalarText(
        "plain",
        RequoteScalarInput.make({ value: "plain", style: "plain", offset: 0, length: 5 }),
        "'",
        "Escaping"
      )
    )
    assertNone(
      requoteScalarText(
        '"a\\nb"',
        RequoteScalarInput.make({ value: "a\nb", style: "double-quoted", offset: 0, length: 6 }),
        "'",
        "Conservative"
      )
    )
    assertNone(
      requoteScalarText(
        '"already"',
        RequoteScalarInput.make({ value: "already", style: "double-quoted", offset: 0, length: 9 }),
        '"',
        "Escaping"
      )
    )
    for (const value of ["\t", "\n", "\r", "\u0001", "\u007f", "\u0080", "\u009f"]) {
      assertNone(
        requoteScalarText(
          '"escaped"',
          RequoteScalarInput.make({ value, style: "double-quoted", offset: 0, length: 9 }),
          "'",
          "Escaping"
        )
      )
    }
  })
)
