/**
 * Translate missing and stale catalog entries, and write only after every answer passes the catalog checks.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { Parser, Store } from "n3"
import { ts } from "ts-morph"

import { OpenRouter } from "@beep/openrouter/OpenRouter"
import { ModelPolicy, OpenRouterSettings } from "@beep/openrouter/OpenRouterConfig"
import { ModelId, ModelPrompt } from "@beep/openrouter/OpenRouterModel"
import { UnknownValue } from "@beep/schema/Wire"

import { App } from "../../App.service.ts"
import { CommandFailed } from "../../Cli.errors.ts"
import type { MissingRow } from "./Catalog.task.ts"
import { catalogFailure, catalogRows, readCatalogFile, setTranslation } from "./Catalog.task.ts"
import { publishTranslations } from "./Publish.task.ts"
import { checkTranslation } from "./Translation.rules.ts"

const labels = "http://www.w3.org/2004/02/skos/core#prefLabel"

interface Term {
  readonly english: string
  readonly translated: string
}

const termList = Effect.fn("I18n.termList")(function* (): Effect.fn.Return<
  ReadonlyArray<Term>,
  CommandFailed,
  App | FileSystem.FileSystem
> {
  const app = yield* App
  const documents = yield* Effect.forEach(
    ["packages/ontology/generated/inventory.owl.ttl", "packages/ontology/generated/inventory.skos.ttl"],
    (path) =>
      readCatalogFile(app.file("..", "..", path)).pipe(
        Effect.flatMap((turtle) =>
          Effect.try({
            try: () => new Parser().parse(turtle),
            catch: () => catalogFailure({ path, message: "The ontology could not be read as Turtle" })
          })
        )
      ),
    { concurrency: 1 }
  )
  const graph = new Store(A.flatten(documents))
  return A.flatMap(graph.getQuads(null, labels, null, null), (quad) => {
    if (quad.object.termType !== "Literal" || quad.object.language !== "en") return []
    return A.flatMap(graph.getObjects(quad.subject, labels, null), (term) =>
      term.termType === "Literal" && term.language === "es"
        ? [{ english: quad.object.value, translated: term.value }]
        : []
    )
  })
})

/** Check each provider key, message and term before the caller writes any source file. */
export const applyBatch = Effect.fn("I18n.applyBatch")(function* (input: {
  readonly batch: ReadonlyArray<MissingRow>
  readonly terms: ReadonlyArray<Term>
  readonly answer: ReadonlyArray<{ readonly key: string; readonly text: string }>
  readonly model: string
  readonly on: string
}): Effect.fn.Return<void, CommandFailed | S.SchemaError> {
  const { batch } = input
  if (input.answer.length !== batch.length)
    return yield* catalogFailure({
      path: batch[0]?.key ?? "i18n fill",
      message: "The translation batch returned the wrong number of rows"
    })
  for (const [index, row] of batch.entries()) {
    const returned = A.filter(input.answer, (entry) => entry.key === String(index))
    if (!A.isReadonlyArrayNonEmpty(returned) || returned.length !== 1)
      return yield* catalogFailure({ path: row.key, message: "The translation answer omitted or repeated this key" })
    const text = yield* Effect.fromResult(
      checkTranslation({ ...row, translated: returned[0].text, terms: input.terms })
    ).pipe(Effect.mapError((message) => catalogFailure({ path: row.key, message })))
    yield* setTranslation({ row, text, model: input.model, on: input.on })
  }
})

const translate = Effect.fn("I18n.translate")(function* (input: {
  readonly rows: ReadonlyArray<MissingRow>
  readonly terms: ReadonlyArray<Term>
}): Effect.fn.Return<void, CommandFailed | S.SchemaError, OpenRouter> {
  const router = yield* OpenRouter
  const now = yield* DateTime.now
  const on = DateTime.formatIsoDateUtc(now)
  for (const batch of A.chunksOf(input.rows, 12)) {
    const rows = A.map(batch, (row, index) => ({
      key: String(index),
      context: row.book,
      message: row.name,
      english: row.english
    }))
    const prompt = yield* UnknownValue.FromJson.encodeEffect({ terms: input.terms, rows })
    const question = ModelPrompt.make({
      name: "SpanishCatalog",
      system: O.some(
        "Translate user-facing inventory software messages into natural Spanish. Use formal address consistently when speaking to the reader. Preserve MessageFormat 2 variables, functions, options, selectors and plural branches exactly. Preserve literal identifiers, item codes and keyboard shortcuts. Keep the accepted file values true and false exactly as lowercase English tokens wherever the input mentions them. Use the approved Spanish terms. Return each numbered key exactly once with the translated text."
      ),
      prompt
    })
    const answer = yield* router
      .generateObject(question, S.Struct({ rows: S.Array(S.Struct({ key: S.String, text: S.String })) }))
      .pipe(
        Effect.mapError((failure) =>
          catalogFailure({
            path: batch[0].key,
            message: `OpenRouter could not translate this batch (${failure.trouble})`
          })
        )
      )
    yield* applyBatch({ batch, terms: input.terms, answer: answer.value.rows, model: answer.answered.model, on })
  }
})

/** Every node under one, in source order. */
const descendants = (input: { readonly node: ts.Node; readonly file: ts.SourceFile }): ReadonlyArray<ts.Node> =>
  A.flatMap(input.node.getChildren(input.file), (node) => A.prepend(descendants({ node, file: input.file }), node))

/** The text an expression binds when it is a `bindings.text("...")` call. */
const boundText = (expression: ts.Expression): O.Option<string> => {
  if (!ts.isCallExpression(expression) || !ts.isPropertyAccessExpression(expression.expression)) return O.none()
  if (expression.expression.name.text !== "text") return O.none()
  const value = expression.arguments[0]
  return value !== undefined && ts.isStringLiteral(value) ? O.some(value.text) : O.none()
}

/** One `NAME: bindings.text("...")` property as its name and text, or nothing for any other node. */
const textBinding = (node: ts.Node): ReadonlyArray<readonly [string, string]> => {
  if (!ts.isPropertyAssignment(node) || !ts.isIdentifier(node.name)) return []
  const name = node.name.text
  return boundText(node.initializer).pipe(
    O.map((text) => [name, text] as const),
    O.toArray
  )
}

/** The settings cloudflare.config.ts binds as text (`AI_MODEL: bindings.text("...")`), by name; read, never run. */
const textBindings = (input: { readonly path: string; readonly source: string }): Record<string, string> => {
  const file = ts.createSourceFile(input.path, input.source, ts.ScriptTarget.Latest, true)
  return R.fromEntries(A.flatMap(descendants({ node: file, file }), textBinding))
}

const configuredModel = Effect.fn("I18n.configuredModel")(function* (): Effect.fn.Return<
  Layer.Layer<OpenRouter>,
  CommandFailed,
  App | FileSystem.FileSystem
> {
  const app = yield* App
  const path = app.file("cloudflare.config.ts")
  const source = yield* readCatalogFile(path)
  const vars = yield* S.decodeUnknownEffect(S.Struct({ AI_MODEL: ModelId, AI_FALLBACK_MODELS: S.String }))(
    textBindings({ path, source })
  ).pipe(Effect.mapError(() => catalogFailure({ path, message: "The inventory model settings could not be read" })))
  const key = yield* Config.Redacted("OPENROUTER_API_KEY").pipe(
    Effect.mapError(() =>
      catalogFailure({
        path: "OPENROUTER_API_KEY",
        message: "OpenRouter needs its configured key to fill missing entries"
      })
    )
  )
  const fallbackModels = yield* ModelId.Collection.decodeEffect(
    A.filter(A.map(Str.split(vars.AI_FALLBACK_MODELS, ","), Str.trim), Str.isNonEmpty)
  ).pipe(Effect.mapError(() => catalogFailure({ path, message: "Invalid fallback model identifier" })))
  return OpenRouter.layerFetch(
    OpenRouterSettings.make({ model: vars.AI_MODEL, fallbackModels, apiKey: O.some(key) }),
    ModelPolicy.default
  )
})

/** Fill the repository's Spanish catalogs using the model configured for the inventory application. */
export const fillSpanish = Effect.fn("I18n.fillSpanish")(function* (
  model: Effect.Effect<Layer.Layer<OpenRouter>, CommandFailed, App | FileSystem.FileSystem> = configuredModel()
): Effect.fn.Return<void, CommandFailed | S.SchemaError, App | FileSystem.FileSystem | Path.Path | Scope.Scope> {
  const rows = yield* catalogRows()
  if (A.isReadonlyArrayEmpty(rows)) return yield* Console.log("Spanish is current. No files changed.")
  const terms = yield* termList()
  const files = HashMap.fromIterable(A.map(rows, (row) => [row.file.getFilePath(), row] as const))
  const layer = yield* model
  const context = yield* Layer.build(layer)
  yield* translate({ rows, terms }).pipe(Effect.provideContext(context))
  yield* publishTranslations({
    files: files.pipe(
      A.fromIterable,
      A.map(([path, row]) => ({
        path,
        original: row.original,
        translated: row.file.getFullText()
      }))
    ),
    sources: A.dedupe(A.flatMap(rows, (row) => row.sources))
  })
  yield* Console.log(`Filled ${rows.length} Spanish entries in ${HashMap.size(files)} files.`)
})
