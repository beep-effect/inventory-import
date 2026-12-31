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
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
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
import { catalogFailure, catalogRows } from "../../cli/src/commands/I18n/Catalog.task.ts"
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
    sources: [],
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
const en = { Current: "Already current", Stale: "New text", Missing: "Read {$name}" }
export const book = { cases: {}, en, es, "es-MX": {} }
`

const namedBookFixture = { catalog: catalogPath, sources: R.singleton(catalogPath, catalogSource) }

const namedCatalog = Effect.fnUntraced(function* (input: {
  readonly catalog: string
  readonly sources: R.ReadonlyRecord<string, string>
}): Effect.fn.Return<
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
      ...input.sources,
      "packages/ontology/generated/inventory.owl.ttl": "",
      "packages/ontology/generated/inventory.skos.ttl": ""
    }
  })
  const capture: AppShape["capture"] = () => Effect.succeed({ stdout: input.catalog + "\0", stderr: "", code: 0 })
  const app = App.pipe(
    Effect.map((app) => App.of({ ...app, capture })),
    Layer.effect(App),
    Layer.provide(App.inFolder(path.join(root, "apps/inventory")))
  )
  return { path: path.join(root, input.catalog), app }
})

const scripted = (text: string) =>
  OpenRouterTest.scripted([{ text, modelId: O.some("vendor/fallback") }], {
    model: ModelId.make("vendor/preferred"),
    fallbackModels: [ModelId.make("vendor/fallback")],
    policy: ModelPolicy.default
  })

layer(NodeServices.layer)("filling a named Spanish table", (it) => {
  it.effect(
    "rejects an untracked catalog with computed English without running its module",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | S.SchemaError,
      NodeServices.NodeServices | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "inventory-catalog-discovery-" })
      const folder = path.join(root, "apps/inventory")
      const marker = path.join(root, "decoy-ran")
      const decoyPath = "packages/example/src/Decoy.catalog.ts"
      const quotedMarker = yield* S.encodeEffect(S.fromJsonString(S.String))(marker)
      const decoy = `import { writeFileSync } from "node:fs"
writeFileSync(${quotedMarker}, "decoy ran")
const words = () => ({ Ready: "Ready" })
export const book = { cases: {}, en: words(), es: {}, "es-MX": {} }
`
      yield* planted({ root, tree: { "apps/inventory/.keep": "", [decoyPath]: decoy } })
      const app = App.inFolder(folder)
      const init = yield* Effect.flatMap(App, ({ capture }) =>
        capture({ command: "git", args: ["-C", root, "init", "--quiet"], env: {} })
      ).pipe(built(app), Effect.orDie)
      expect(init.code).toBe(0)
      const result = yield* catalogRows().pipe(built(app), Effect.result)
      assertFailure(
        result,
        catalogFailure({
          path: decoyPath,
          message: "Give the English entries of book an object of literal messages, inline or in a local constant"
        })
      )
      const markerExists = yield* fs.exists(marker)
      expect(markerExists).toBe(false)
    })
  )
  it.effect(
    "passes over a book that is only said in English, exported or not",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandFailed, NodeServices.NodeServices | Scope.Scope> {
      const { app } = yield* namedCatalog({
        catalog: catalogPath,
        sources: {
          [catalogPath]: `const role = { cases: {}, en: { admin: "an Admin" }, englishOnly: true, es: {}, "es-MX": {} }
export const mail = { cases: {}, en: { Added: "You were added" }, englishOnly: true, es: {}, "es-MX": {} }
export const screen = { cases: {}, en: { Ready: "Ready" }, es: {}, "es-MX": {} }
`
        }
      })
      const rows = yield* catalogRows().pipe(built(app))
      expect(A.map(rows, ({ key }) => key)).toEqual([catalogPath + "#screen.Ready"])
    })
  )
  it.effect(
    "reads every catalog of this repository, so a fill never stops at one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandFailed, NodeServices.NodeServices | Scope.Scope> {
      const rows = yield* catalogRows().pipe(built(App.inFolder(new URL("../..", import.meta.url).pathname)))
      expect(A.filter(rows, ({ key }) => Str.includes("Notice.catalog.ts#noticeTexts")(key))).toEqual([])
    })
  )
  it.effect(
    "reads an edited shared field table and retains its exact source for publication",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandFailed, NodeServices.NodeServices | Scope.Scope> {
      const paths = yield* Path.Path
      const catalog = "packages/catalog/contract/src/Import/RowReason.catalog.ts"
      const field = "packages/catalog/contract/src/values/Field.value.ts"
      const original = 'export const fieldLabels = { sku: "Item code" }'
      const book = `import { fieldLabels } from "../values/Field.value.ts"
import { modelEntry } from "@beep/locale/Entry"
export const fieldBook = { cases: {}, en: fieldLabels, es: {
  sku: modelEntry({ text: "SKU", sourceHash: "${sourceHashOf("SKU")}", model: "human/previous", on: "2026-12-01", reviewed: true })
}, "es-MX": {} }
`
      const { path, app } = yield* namedCatalog({ catalog, sources: { [catalog]: book, [field]: original } })
      const rows = yield* catalogRows().pipe(built(app))
      expect(rows).toHaveLength(1)
      expect(rows[0]).toMatchObject({
        english: "Item code",
        sourceHash: sourceHashOf("Item code"),
        sources: [{ path: paths.join(paths.dirname(path), "../values/Field.value.ts"), original }]
      })
    })
  )
  it.effect(
    "writes missing and stale entries once and keeps the current reviewed entry",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      CommandFailed | S.SchemaError | PlatformError.PlatformError,
      NodeServices.NodeServices | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const { path, app } = yield* namedCatalog(namedBookFixture)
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
      const { path, app } = yield* namedCatalog(namedBookFixture)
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
