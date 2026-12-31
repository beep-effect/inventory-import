/**
 * Locate the source object for each message book and keep its English, provenance and editable Spanish entries together.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { ObjectLiteralExpression, SourceFile } from "ts-morph"
import { Node, Project, SyntaxKind, VariableDeclarationKind } from "ts-morph"

import { Entry, sourceHashOf } from "@beep/locale/Entry"
import { UnknownValue } from "@beep/schema/Wire"

import { $I } from "../../../../src/internal/identity.ts"
import { App } from "../../App.service.ts"
import { CommandFailed } from "../../Cli.errors.ts"

export const catalogFailure = (input: { readonly path: string; readonly message: string }): CommandFailed =>
  CommandFailed.make({ message: input.path + ": " + input.message })

export const readCatalogFile = Effect.fn("I18n.readCatalogFile")(function* (
  path: string
): Effect.fn.Return<string, CommandFailed, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  return yield* fs
    .readFileString(path)
    .pipe(Effect.mapError(() => catalogFailure({ path, message: "Could not read the file" })))
})

class CatalogBook extends S.Opaque<CatalogBook, { readonly brand: unique symbol }>()(
  S.Struct({ en: S.Record(S.String, S.NonEmptyString), es: S.Record(S.String, Entry) }).pipe(
    $I.annotate("CatalogBook", {
      description: "English source messages and the corresponding editable Spanish entries"
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(CatalogBook)
}

export interface MissingRow {
  readonly key: string
  readonly english: string
  readonly sourceHash: string
  readonly book: string
  readonly name: string
  readonly original: string
  readonly sources: ReadonlyArray<{ readonly path: string; readonly original: string }>
  readonly file: SourceFile
  readonly spanish: ObjectLiteralExpression
}

const unwrapped = (node: Node | undefined): Node | undefined => {
  if (Node.isSatisfiesExpression(node) || Node.isParenthesizedExpression(node) || Node.isAsExpression(node))
    return unwrapped(node.getExpression())
  return node
}

const propertyValue: {
  (name: string): (object: ObjectLiteralExpression) => Node | undefined
  (object: ObjectLiteralExpression, name: string): Node | undefined
} = dual(2, (object: ObjectLiteralExpression, name: string): Node | undefined => {
  const property = object.getProperty(name)
  if (Node.isShorthandPropertyAssignment(property)) return property.getNameNode()
  if (Node.isPropertyAssignment(property)) return unwrapped(property.getInitializer())
  return undefined
})

const localConstant: {
  (name: string): (source: SourceFile) => Node | undefined
  (source: SourceFile, name: string): Node | undefined
} = dual(2, (source: SourceFile, name: string): Node | undefined => {
  const local = source.getVariableDeclaration(name)
  if (local?.getVariableStatement()?.getDeclarationKind() === VariableDeclarationKind.Const)
    return unwrapped(local.getInitializer())
  return undefined
})

const localTable: {
  (binding: Node | undefined): (source: SourceFile) => Node | undefined
  (source: SourceFile, binding: Node | undefined): Node | undefined
} = dual(2, (source: SourceFile, binding: Node | undefined): Node | undefined =>
  Node.isIdentifier(binding) ? localConstant(source, binding.getText()) : binding
)

const propertyName = (key: Node): string | undefined => {
  if (Node.isStringLiteral(key)) return key.getLiteralValue()
  if (Node.isIdentifier(key)) return key.getText()
  return undefined
}

type ReadProperty = (value: Node | undefined) => Effect.Effect<unknown, CommandFailed>
interface ObjectReader {
  readonly read: ReadProperty
  readonly unsupported: CommandFailed
}

const readObject: {
  (
    reader: ObjectReader
  ): (object: ObjectLiteralExpression) => Effect.Effect<R.ReadonlyRecord<string, unknown>, CommandFailed>
  (
    object: ObjectLiteralExpression,
    reader: ObjectReader
  ): Effect.Effect<R.ReadonlyRecord<string, unknown>, CommandFailed>
} = dual(
  2,
  Effect.fnUntraced(function* (
    object: ObjectLiteralExpression,
    { read, unsupported }: ObjectReader
  ): Effect.fn.Return<R.ReadonlyRecord<string, unknown>, CommandFailed> {
    const { entries } = yield* Effect.reduce(
      object.getProperties(),
      () => ({ entries: Chunk.empty<readonly [string, unknown]>(), names: HashSet.empty<string>() }),
      Effect.fnUntraced(function* (state, property): Effect.fn.Return<
        { readonly entries: Chunk.Chunk<readonly [string, unknown]>; readonly names: HashSet.HashSet<string> },
        CommandFailed
      > {
        if (!Node.isPropertyAssignment(property)) return yield* unsupported
        const name = propertyName(property.getNameNode())
        if (name === undefined || name === "__proto__" || HashSet.has(state.names, name)) return yield* unsupported
        const value = yield* read(unwrapped(property.getInitializer()))
        return { entries: Chunk.append(state.entries, [name, value]), names: HashSet.add(state.names, name) }
      })
    )
    return R.fromEntries(entries)
  })
)

const readLiteral: {
  (unsupported: CommandFailed): (value: Node | undefined) => Effect.Effect<unknown, CommandFailed>
  (value: Node | undefined, unsupported: CommandFailed): Effect.Effect<unknown, CommandFailed>
} = dual(2, (value: Node | undefined, unsupported: CommandFailed): Effect.Effect<unknown, CommandFailed> => {
  if (Node.isStringLiteral(value) || Node.isNoSubstitutionTemplateLiteral(value))
    return Effect.succeed(value.getLiteralValue())
  if (value?.getKind() === SyntaxKind.TrueKeyword) return Effect.succeed(true)
  if (value?.getKind() === SyntaxKind.FalseKeyword) return Effect.succeed(false)
  if (Node.isObjectLiteralExpression(value)) return readObject(value, { read: readLiteral(unsupported), unsupported })
  return Effect.fail(unsupported)
})

interface SpanishReader {
  readonly imported: boolean
  readonly unsupported: CommandFailed
}

const readSpanishEntry: {
  (reader: SpanishReader): ReadProperty
  (value: Node | undefined, reader: SpanishReader): Effect.Effect<unknown, CommandFailed>
} = dual(
  2,
  Effect.fnUntraced(function* (
    value: Node | undefined,
    { imported, unsupported }: SpanishReader
  ): Effect.fn.Return<unknown, CommandFailed> {
    if (!Node.isCallExpression(value)) return yield* readLiteral(value, unsupported)
    const constructor = value.getExpression()
    const [data, ...rest] = value.getArguments()
    if (
      !imported ||
      !Node.isIdentifier(constructor) ||
      constructor.getText() !== "modelEntry" ||
      !Node.isObjectLiteralExpression(data) ||
      !A.isReadonlyArrayEmpty(rest)
    )
      return yield* unsupported
    const { text, sourceHash, reviewed, model, on } = yield* readObject(data, {
      read: readLiteral(unsupported),
      unsupported
    })
    return { text, sourceHash, reviewed, made: { _tag: "Model", model, on } }
  })
)

const fieldBooks: R.ReadonlyRecord<string, R.ReadonlyRecord<string, string>> = {
  "packages/catalog/contract/src/Import/RowReason.catalog.ts": { fieldBook: "fieldLabels" },
  "packages/catalog/contract/src/Import/ProposalEvidence.catalog.ts": { fieldInSentence: "fieldWords" }
}
const fieldPath = "packages/catalog/contract/src/values/Field.value.ts"

const bookObjects = (source: SourceFile) =>
  A.flatMap(source.getVariableDeclarations(), (declaration) => {
    const value = unwrapped(declaration.getInitializer())
    if (
      !Node.isObjectLiteralExpression(value) ||
      value.getProperty("cases") === undefined ||
      value.getProperty("en") === undefined
    )
      return []
    // Words that are only ever said in English have no Spanish to fill.
    if (propertyValue(value, "englishOnly")?.getKind() === SyntaxKind.TrueKeyword) return []
    return [{ book: declaration.getName(), value, declaration }]
  })

/**
 * Read catalog messages and provenance from source declarations without loading any discovered module.
 *
 * @category utilities
 */
export const catalogRows = Effect.fn("I18n.catalogRows")(function* (): Effect.fn.Return<
  ReadonlyArray<MissingRow>,
  CommandFailed,
  App | FileSystem.FileSystem
> {
  const app = yield* App
  const found = yield* app
    .capture({
      command: "git",
      args: [
        "-C",
        app.file("..", ".."),
        "grep",
        "--untracked",
        "-l",
        "-z",
        "-F",
        "es-MX",
        "--",
        "packages/**/src/*.ts",
        "apps/**/src/*.ts"
      ],
      env: {}
    })
    .pipe(Effect.mapError(() => catalogFailure({ path: "git grep", message: "Could not enumerate catalog files" })))
  if (found.code > 1) return yield* catalogFailure({ path: "git grep", message: found.stderr })
  const project = new Project({ useInMemoryFileSystem: true, skipAddingFilesFromTsConfig: true })
  const files = A.filter(Str.split(found.stdout, "\0"), Str.isNonEmpty)
  const byFile = yield* Effect.forEach(
    files,
    Effect.fnUntraced(function* (path): Effect.fn.Return<
      ReadonlyArray<MissingRow>,
      CommandFailed,
      FileSystem.FileSystem
    > {
      const absolute = app.file("..", "..", path)
      const original = yield* readCatalogFile(absolute)
      const file = project.getSourceFile(absolute) ?? project.createSourceFile(absolute, original)
      const books = bookObjects(file)
      if (A.isReadonlyArrayEmpty(books)) return []
      const imported = A.some(file.getImportDeclarations(), (declaration) => {
        const from = declaration.getModuleSpecifierValue()
        return (
          (from === "@beep/locale/Entry" || from === "./Entry.schema.ts") &&
          A.some(
            declaration.getNamedImports(),
            (binding) => binding.getName() === "modelEntry" && binding.getAliasNode() === undefined
          )
        )
      })
      const importsField = (fieldBinding: string) =>
        A.some(
          file.getImportDeclaration("../values/Field.value.ts")?.getNamedImports() ?? [],
          (binding) => binding.getName() === fieldBinding && binding.getAliasNode() === undefined
        )
      const readEnglish = Effect.fnUntraced(function* ({
        book,
        value
      }: {
        readonly book: string
        readonly value: ObjectLiteralExpression
      }): Effect.fn.Return<
        { readonly english: Node | undefined; readonly sources: MissingRow["sources"] },
        CommandFailed,
        FileSystem.FileSystem
      > {
        const englishBinding = propertyValue(value, "en")
        // The field names are shared with non-catalog screens. Read that explicit source binding as data as well.
        const fieldBinding = fieldBooks[path]?.[book]
        if (
          fieldBinding !== undefined &&
          Node.isIdentifier(englishBinding) &&
          englishBinding.getText() === fieldBinding &&
          importsField(fieldBinding)
        ) {
          const fieldSourcePath = app.file("..", "..", fieldPath)
          const fieldSource = yield* readCatalogFile(fieldSourcePath)
          const fieldFile =
            project.getSourceFile(fieldSourcePath) ?? project.createSourceFile(fieldSourcePath, fieldSource)
          return {
            english: localConstant(fieldFile, fieldBinding),
            sources: [{ path: fieldSourcePath, original: fieldSource }]
          }
        }
        return { english: localTable(file, englishBinding), sources: [] }
      })
      const byBook = yield* Effect.forEach(
        books,
        Effect.fnUntraced(function* ({
          book,
          value,
          declaration
        }): Effect.fn.Return<ReadonlyArray<MissingRow>, CommandFailed, FileSystem.FileSystem> {
          if (
            !declaration.isExported() ||
            declaration.getVariableStatement()?.getDeclarationKind() !== VariableDeclarationKind.Const
          )
            return yield* catalogFailure({ path, message: `Declare the book ${book} as an exported constant` })
          const spanish = localTable(file, propertyValue(value, "es"))
          if (!Node.isObjectLiteralExpression(spanish))
            return yield* catalogFailure({
              path,
              message: `Give the Spanish entries of ${book} an object literal or a local constant object literal`
            })
          const { english, sources } = yield* readEnglish({ book, value })
          const unsupportedEnglish = catalogFailure({
            path,
            message: `Give the English entries of ${book} an object of literal messages, inline or in a local constant`
          })
          if (!Node.isObjectLiteralExpression(english)) return yield* unsupportedEnglish
          const unsupportedSpanish = catalogFailure({
            path,
            message: `Give the Spanish entries of ${book} literal provenance or modelEntry calls with literal arguments`
          })
          const en = yield* readObject(english, {
            read: readLiteral(unsupportedEnglish),
            unsupported: unsupportedEnglish
          })
          const es = yield* readObject(spanish, {
            read: readSpanishEntry({ imported, unsupported: unsupportedSpanish }),
            unsupported: unsupportedSpanish
          })
          const current = yield* CatalogBook.decodeUnknownEffect({ en, es }).pipe(
            Effect.mapError((error) =>
              catalogFailure({ path, message: `Invalid entries for ${book}: ${error.message}` })
            )
          )
          return pipe(
            R.collect(current.en, (name, english) => {
              const sourceHash = sourceHashOf(english)
              return current.es[name]?.sourceHash === sourceHash
                ? []
                : [
                    {
                      key: `${path}#${book}.${name}`,
                      name,
                      english,
                      sourceHash,
                      book,
                      original,
                      sources,
                      file,
                      spanish
                    }
                  ]
            }),
            A.flatten
          )
        }),
        { concurrency: 1 }
      )
      return A.flatten(byBook)
    }),
    { concurrency: 1 }
  )
  return A.flatten(byFile)
})

/** Set one translated entry in the in-memory source tree, leaving other entries and their review decisions intact. */
export const setTranslation = Effect.fn("I18n.setTranslation")(function* (input: {
  readonly row: MissingRow
  readonly text: string
  readonly model: string
  readonly on: string
}): Effect.fn.Return<void, S.SchemaError> {
  const { row } = input
  const moduleSpecifier = Str.includes("/packages/foundation/primitive/locale/src/")(row.file.getFilePath())
    ? "./Entry.schema.ts"
    : "@beep/locale/Entry"
  const entryImport = row.file.getImportDeclaration(moduleSpecifier)
  if (entryImport === undefined) row.file.addImportDeclaration({ namedImports: ["modelEntry"], moduleSpecifier })
  else if (!A.some(entryImport.getNamedImports(), (name) => name.getName() === "modelEntry"))
    entryImport.addNamedImport("modelEntry")

  const data = yield* UnknownValue.FromJson.encodeEffect({
    text: input.text,
    sourceHash: row.sourceHash,
    model: input.model,
    on: input.on,
    reviewed: false
  })
  const name = yield* UnknownValue.FromJson.encodeEffect(row.name)
  const initializer = `modelEntry(${data})`
  const existing = A.findFirst(row.spanish.getProperties(), (property) => {
    if (!Node.isPropertyAssignment(property)) return false
    const key = property.getNameNode()
    return (Node.isStringLiteral(key) ? key.getLiteralValue() : key.getText()) === row.name
  })
  if (O.isSome(existing) && Node.isPropertyAssignment(existing.value)) existing.value.setInitializer(initializer)
  else row.spanish.addPropertyAssignment({ name, initializer })
})
