/**
 * Locate the source object for each message book and keep its English, provenance and editable Spanish entries together.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { ObjectLiteralExpression, SourceFile } from "ts-morph"
import { Node, Project, VariableDeclarationKind } from "ts-morph"

import { Entry, sourceHashOf } from "@beep/locale/Entry"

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

const decodeBook = S.decodeUnknownEffect(
  S.Struct({ en: S.Record(S.String, S.NonEmptyString), es: S.Record(S.String, Entry) })
)

export interface MissingRow {
  readonly key: string
  readonly english: string
  readonly sourceHash: string
  readonly book: string
  readonly name: string
  readonly original: string
  readonly file: SourceFile
  readonly spanish: ObjectLiteralExpression
}

const unwrapped = (node: Node | undefined): Node | undefined => {
  if (Node.isSatisfiesExpression(node) || Node.isParenthesizedExpression(node) || Node.isAsExpression(node))
    return unwrapped(node.getExpression())
  return node
}

const bookObjects = (source: SourceFile) =>
  A.flatMap(source.getVariableDeclarations(), (declaration) => {
    const value = unwrapped(declaration.getInitializer())
    if (
      !Node.isObjectLiteralExpression(value) ||
      value.getProperty("cases") === undefined ||
      value.getProperty("en") === undefined
    )
      return []
    const es = value.getProperty("es")
    const binding = Node.isShorthandPropertyAssignment(es)
      ? es.getNameNode()
      : Node.isPropertyAssignment(es)
        ? unwrapped(es.getInitializer())
        : undefined
    const local = Node.isIdentifier(binding) ? source.getVariableDeclaration(binding.getText()) : undefined
    const spanish =
      local?.getVariableStatement()?.getDeclarationKind() === VariableDeclarationKind.Const
        ? unwrapped(local.getInitializer())
        : binding
    return [{ book: declaration.getName(), spanish }]
  })

/** Read only the message books in repository source. A book with computed English is read through its exported value. */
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
  const rows: Array<MissingRow> = []
  for (const path of files) {
    const absolute = app.file("..", "..", path)
    const original = yield* readCatalogFile(absolute)
    const file = project.createSourceFile(absolute, original)
    const books = bookObjects(file)
    if (A.isReadonlyArrayEmpty(books)) continue
    const module: Record<string, unknown> = yield* Effect.tryPromise({
      try: () => import(absolute + "?catalog=" + sourceHashOf(original)),
      catch: () => catalogFailure({ path, message: "Could not load the module containing this catalog" })
    })
    for (const { book, spanish } of books) {
      if (!Node.isObjectLiteralExpression(spanish))
        return yield* catalogFailure({
          path,
          message: `Give the Spanish entries of ${book} an object literal or a local constant object literal`
        })
      const current = yield* decodeBook(module[book]).pipe(
        Effect.mapError((error) =>
          catalogFailure({
            path,
            message: `Export the book ${book} with its English and Spanish entries: ${error.message}`
          })
        )
      )
      for (const [name, english] of R.toEntries(current.en)) {
        const sourceHash = sourceHashOf(english)
        if (current.es[name]?.sourceHash === sourceHash) continue
        rows.push({ key: `${path}#${book}.${name}`, name, english, sourceHash, book, original, file, spanish })
      }
    }
  }
  return rows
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
  const encode = S.encodeEffect(S.fromJsonString(S.Unknown))
  const data = yield* encode({
    text: input.text,
    sourceHash: row.sourceHash,
    model: input.model,
    on: input.on,
    reviewed: false
  })
  const name = yield* encode(row.name)
  const initializer = `modelEntry(${data})`
  const existing = A.findFirst(row.spanish.getProperties(), (property) => {
    if (!Node.isPropertyAssignment(property)) return false
    const key = property.getNameNode()
    return (Node.isStringLiteral(key) ? key.getLiteralValue() : key.getText()) === row.name
  })
  if (O.isSome(existing) && Node.isPropertyAssignment(existing.value)) existing.value.setInitializer(initializer)
  else row.spanish.addPropertyAssignment({ name, initializer })
})
