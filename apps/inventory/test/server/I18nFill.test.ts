/**
 * A translation must remain a valid message for the same inputs and keep the approved Spanish terms.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as TestConsole from "effect/testing/TestConsole"

import { Project, SyntaxKind } from "ts-morph"

import { sourceHashOf } from "@beep/locale/Entry"
import { Shipped } from "@beep/locale/LocaleTag"
import { ModelPolicy } from "@beep/openrouter/OpenRouterConfig"
import { ModelId } from "@beep/openrouter/OpenRouterModel"
import { OpenRouterTest } from "@beep/openrouter/OpenRouterTest"

import type { AppShape } from "../../cli/src/App.service.ts"
import { App } from "../../cli/src/App.service.ts"
import type { CommandFailed } from "../../cli/src/Cli.errors.ts"
import { catalogFailure } from "../../cli/src/commands/I18n/Catalog.task.ts"
import { applyBatch, fillSpanish } from "../../cli/src/commands/I18n/Fill.task.ts"
import { checkTranslation } from "../../cli/src/commands/I18n/Translation.rules.ts"
import { built, planted } from "../../cli/test/support/folder.ts"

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
  it("preserves plural branches, formatted expressions and repeated placeholders, allowing reordering", () => {
    const row = {
      key: "Count",
      english:
        ".input {$count :integer useGrouping=never minimumIntegerDigits=1}\n.match $count\n1 {{one item for {$name}}}\n* {{{$count} items for {$name} at {$name}}}",
      terms: []
    }
    const translated =
      ".input {$count :integer minimumIntegerDigits=1 useGrouping=never}\n.match $count\n* {{Para {$name}, {$count} artículos en {$name}}}\n1 {{Para {$name}, un artículo}}"
    assertSuccess(checkTranslation({ ...row, translated }), translated)
    for (const invalid of [
      "Para {$name}, {$count} artículos",
      ".input {$count :integer useGrouping=never minimumIntegerDigits=1}\n.match $count\n* {{Para {$name}, {$count} artículos en {$name}}}",
      ".input {$count :integer useGrouping=never minimumIntegerDigits=1}\n.match $count\n* {{Para {$name}, {$count} artículos en {$name}}}\n2 {{Para {$name}, un artículo}}",
      ".input {$count :integer minimumIntegerDigits=1}\n.match $count\n* {{Para {$name}, {$count} artículos en {$name}}}\n1 {{Para {$name}, un artículo}}",
      ".input {$count :integer useGrouping=never minimumIntegerDigits=1}\n.match $count\n* {{Para {$name}, {$count} artículos}}\n1 {{Para {$name}, un artículo}}"
    ]) {
      assertFailure(
        checkTranslation({ ...row, translated: invalid }),
        "Count must keep the English message structure and placeholders"
      )
    }
  })
  it("keeps the accepted boolean spelling in each branch that names it", () => {
    assertFailure(
      checkTranslation({
        key: "InvalidBoolean",
        english: ".input {$count :integer}\n.match $count\n1 {{Enter true}}\n* {{Enter true or false}}",
        translated: ".input {$count :integer}\n.match $count\n1 {{Escriba verdadero}}\n* {{Escriba true o false}}",
        terms: []
      }),
      "InvalidBoolean must keep the accepted file spelling true"
    )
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

const catalogPath = "packages/example/src/Named.catalog.ts"
const catalogSource = `import { modelEntry } from "@beep/locale/Entry"
const es = {
  Current: modelEntry({ text: "Ya está al día", sourceHash: "${sourceHashOf("Already current")}", model: "human/previous", on: "2026-12-01", reviewed: true }),
  Stale: modelEntry({ text: "Texto anterior", sourceHash: "${sourceHashOf("Old text")}", model: "human/previous", on: "2026-12-01", reviewed: true })
} satisfies Record<string, unknown>
export const book = { cases: {}, en: { Current: "Already current", Stale: "New text", Missing: "Read {$name}" }, es, "es-MX": {} }
`

const namedCatalog = Effect.fnUntraced(function* (): Effect.fn.Return<
  { readonly path: string; readonly app: Layer.Layer<App, never, NodeServices.NodeServices> },
  never,
  FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = yield* fs.makeTempDirectoryScoped({ prefix: "inventory-catalog-" }).pipe(Effect.orDie)
  yield* planted({
    root,
    tree: {
      [catalogPath]: catalogSource,
      "packages/ontology/generated/inventory.owl.ttl": "",
      "packages/ontology/generated/inventory.skos.ttl": ""
    }
  })
  const modules = yield* path.fromFileUrl(new URL("../../../../node_modules", import.meta.url)).pipe(Effect.orDie)
  yield* fs.symlink(modules, path.join(root, "node_modules")).pipe(Effect.orDie)
  const capture: AppShape["capture"] = () => Effect.succeed({ stdout: catalogPath + "\0", stderr: "", code: 0 })
  const app = Layer.effect(
    App,
    Effect.map(App, (app) => App.of({ ...app, capture }))
  ).pipe(Layer.provide(App.inFolder(path.join(root, "apps/inventory"))))
  return { path: path.join(root, catalogPath), app }
})

const scripted = (text: string) =>
  OpenRouterTest.scripted([{ text, modelId: O.some("vendor/fallback") }], {
    model: ModelId.make("vendor/preferred"),
    fallbackModels: [ModelId.make("vendor/fallback")],
    policy: ModelPolicy.default
  })

layer(NodeServices.layer)("filling a named Spanish table", (it) => {
  it.effect(
    "writes missing and stale entries once and keeps the current reviewed entry",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      CommandFailed | S.SchemaError | PlatformError.PlatformError,
      NodeServices.NodeServices | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const { path, app } = yield* namedCatalog()
      const model = scripted('{"rows":[{"key":"0","text":"Texto nuevo"},{"key":"1","text":"Lea {$name}"}]}')
      const modelLayer = Effect.succeed(model.layer)
      const run = fillSpanish(modelLayer).pipe(built(app))
      yield* run
      const once = yield* fs.readFileString(path)
      expect(once).toContain('text: "Ya está al día"')
      expect(once).toContain('model: "human/previous", on: "2026-12-01", reviewed: true')
      expect(once).toContain('"text":"Texto nuevo"')
      expect(once).toContain('"text":"Lea {$name}"')
      expect(once).toContain('"model":"vendor/fallback"')
      expect(once).toContain('"reviewed":false')
      expect(once).toContain(sourceHashOf("New text"))
      expect(once).toContain(sourceHashOf("Read {$name}"))
      yield* run
      expect(model.calls()).toBe(1)
      const twice = yield* fs.readFileString(path)
      const lines = yield* TestConsole.logLines
      expect(twice).toBe(once)
      expect(lines).toContain("Spanish is current. No files changed.")
    })
  )
  it.effect(
    "keeps the file byte for byte when a later answer changes a placeholder",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError,
      NodeServices.NodeServices | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const { path, app } = yield* namedCatalog()
      const model = scripted('{"rows":[{"key":"0","text":"Texto nuevo"},{"key":"1","text":"Lea {$name :unknown}"}]}')
      const modelLayer = Effect.succeed(model.layer)
      const result = yield* fillSpanish(modelLayer).pipe(built(app), Effect.result)
      assertFailure(
        result,
        catalogFailure({
          path: catalogPath + "#book.Missing",
          message: catalogPath + "#book.Missing must keep the English message structure and placeholders"
        })
      )
      const written = yield* fs.readFileString(path)
      expect(written).toBe(catalogSource)
    })
  )
})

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
