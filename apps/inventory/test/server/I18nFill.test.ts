/**
 * A translation must remain a valid message for the same inputs and keep the approved Spanish terms.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as S from "effect/Schema"

import { Project, SyntaxKind } from "ts-morph"

import { sourceHashOf } from "@beep/locale/Entry"
import { Shipped } from "@beep/locale/LocaleTag"

import type { CommandFailed } from "../../cli/src/Cli.errors.ts"
import { catalogFailure } from "../../cli/src/commands/I18n/Catalog.task.ts"
import { applyBatch } from "../../cli/src/commands/I18n/Fill.task.ts"
import { checkTranslation } from "../../cli/src/commands/I18n/Translation.rules.ts"

describe("i18n fill", () => {
  const row = {
    key: "Review.UnitCost",
    english: "Unit cost for {$name}",
    terms: [{ english: "unit cost", translated: "costo unitario" }]
  }
  it("checks whole terms in literal text and allows the variables to move", () => {
    const translated = "{$name} (costo unitario)"
    assertSuccess(checkTranslation({ ...row, translated }), translated)
    assertFailure(
      checkTranslation({ ...row, translated: "Costoso unitario de {$name}" }),
      'Review.UnitCost needs the approved term "costo unitario" for "unit cost"'
    )
    assertSuccess(
      checkTranslation({
        ...row,
        english: "Read {$cost}",
        translated: "Lee {$cost}",
        terms: [{ english: "cost", translated: "costo" }]
      }),
      "Lee {$cost}"
    )
  })
  it("keeps the literal boolean values a reader can enter in an inventory file", () => {
    const row = { key: "InvalidBoolean", english: "{$cell} is not true or false.", terms: [] }
    const translated = "{$cell} no es true ni false."
    assertSuccess(checkTranslation({ ...row, translated }), translated)
    assertFailure(
      checkTranslation({ ...row, translated: "{$cell} no es verdadero ni falso." }),
      "InvalidBoolean must keep the accepted file spelling true"
    )
    assertFailure(
      checkTranslation({ ...row, translated: "{$cell} no es true ni False." }),
      "InvalidBoolean must keep the accepted file spelling false"
    )
  })
  it("refuses invalid messages and an added or missing variable", () => {
    for (const translated of ["{", ""]) {
      assertFailure(
        checkTranslation({ ...row, translated }),
        "Review.UnitCost needs a nonempty MessageFormat 2 translation"
      )
    }
    for (const translated of ["Costo unitario", "Costo unitario de {$name} con {$price}"]) {
      assertFailure(checkTranslation({ ...row, translated }), "Review.UnitCost needs the English variables: name")
    }
  })
})

const fixture = () => {
  const original = 'export const book = { es: { saved: "keep", "a\\u0020key": "stale" } }'
  const file = new Project({ useInMemoryFileSystem: true }).createSourceFile("/catalog.ts", original)
  const book = file
    .getVariableDeclarationOrThrow("book")
    .getInitializerIfKindOrThrow(SyntaxKind.ObjectLiteralExpression)
  const spanish = book
    .getPropertyOrThrow(Shipped.Enum.es)
    .asKindOrThrow(SyntaxKind.PropertyAssignment)
    .getInitializerIfKindOrThrow(SyntaxKind.ObjectLiteralExpression)
  const english = "Read {$name}"
  const row = {
    key: "book.a key",
    original,
    name: "a key",
    english,
    sourceHash: sourceHashOf(english),
    book: "book",
    file,
    spanish
  }
  return { row, spanish, file }
}

it.effect(
  "updates an escaped stale key once, keeps its neighbors and records the responding model",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandFailed | S.SchemaError> {
    const { row, file, spanish } = fixture()
    const input = {
      batch: [row],
      terms: [],
      model: "vendor/model",
      on: "2026-12-03",
      answer: [{ key: "0", text: "Lee {$name}" }]
    }
    yield* applyBatch(input)
    const once = file.getFullText()
    yield* applyBatch(input)
    expect(file.getFullText()).toBe(once)
    expect(spanish.getProperties()).toHaveLength(2)
    expect(spanish.getPropertyOrThrow("saved").getText()).toBe('saved: "keep"')
    expect(once).toContain('"reviewed":false')
    expect(once).toContain('"model":"vendor/model"')
    expect(once).toContain(row.sourceHash)
  })
)

it.effect(
  "rejects missing, unexpected and duplicate keys before returning a completed batch",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const wrongCount = "The translation batch returned the wrong number of rows"
    const trials = [
      { keys: [], message: wrongCount },
      { keys: ["0", "0"], message: wrongCount },
      { keys: ["1"], message: "The translation answer omitted or repeated this key" }
    ]
    for (const { keys, message } of trials) {
      const { row } = fixture()
      const result = yield* Effect.result(
        applyBatch({
          batch: [row],
          terms: [],
          on: "2026-12-03",
          model: "vendor/model",
          answer: A.map(keys, (key) => ({ key, text: "Lee {$name}" }))
        })
      )
      assertFailure(
        result,
        catalogFailure({
          path: row.key,
          message
        })
      )
    }
  })
)
