/**
 * Checks one YAML stream or the YAML header of an edited Markdown document.
 * Parser errors and unresolved merge markers refuse an edit. Tags and aliases stay in the syntax tree,
 * and Markdown examples and MDX expressions stay outside the parser.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import { LineCounter, parseAllDocuments } from "yaml"

import { FileType } from "@beep/schema/FileType"
import * as Utf8 from "@beep/text/Utf8"

import type { EditRecord } from "./EditOnce.schema.ts"

const limit = 256 * 1024
const byteLimit = ByteSize.bytes(limit)

// A thematic break can open an ordinary Markdown page. Require a field before
// treating it as a header. Keep the opener so YAML positions are file positions.
type Reading = Result.Result<O.Option<string>, NonNullable<EditRecord.Encoded["skipReason"]>>

const markdownHeader = (text: string): Reading => {
  if (!/^---[ \t]*\r?\n(?:[ \t]*(?:#[^\n]*)?\r?\n)*[\w.-]+:(?:\s|$)/.test(text)) return Result.succeed(O.none())
  const lines = Str.split(/\r?\n/)(text)
  const header = O.map(
    A.findFirstIndex(A.drop(lines, 1), (line) => /^(?:---|\.\.\.)[ \t]*$/.test(line)),
    (index) => A.join(A.take(lines, index + 1), "\n")
  )
  return O.isSome(header) ? Result.succeed(header) : Result.fail("AmbiguousHeader")
}

// Templates can be invalid YAML until rendered. Parser exceptions (for example
// excessive nesting) also supply no reliable location for an edit refusal.
const yamlProblem = O.liftThrowable((source: string): O.Option<string> => {
  const counter = new LineCounter()
  const documents = parseAllDocuments(source, { lineCounter: counter, prettyErrors: false })
  const errors = A.flatMap(documents, (document) => document.errors)
  return A.head(errors).pipe(
    O.map((error) => {
      const { line, col } = counter.linePos(A.headNonEmpty(error.pos))
      return `${line}:${col}: Fix the YAML here. ${Str.slice(0, 160)(error.message)}`
    })
  )
})

// A conflict example inside a fenced code block is documentation, not an unresolved merge.
const openingFence = (line: string) =>
  Str.match(/^ {0,3}(`{3,}|~{3,})/)(line).pipe(
    O.map((opening) => Str.trim(opening[0])),
    O.getOrElse(() => "")
  )

const conflict = (text: string): O.Option<string> => {
  let fence = ""
  let line = 0
  for (const value of Str.split(/\r?\n/)(text)) {
    line++
    if (Str.isNonEmpty(fence)) {
      if (Str.startsWith(fence)(Str.trim(value))) fence = ""
      continue
    }
    fence = openingFence(value)
    if (/^<<<<<<< /.test(value)) return O.some(`${line}:1: Resolve the merge marker here.`)
  }
  return O.none()
}

const inspectText = (text: string): Reading => {
  const result = conflict(text)
  if (O.isSome(result)) return Result.succeed(result)
  return markdownHeader(text).pipe(
    Result.flatMap((header) => (O.isSome(header) ? inspectYaml(header.value) : Result.succeed(O.none<string>())))
  )
}

const inspectYaml = (source: string): Reading => {
  if (/\{[%#]|(?:^|[^$])\{\{/.test(source)) return Result.fail("Template")
  const parsed = yamlProblem(source)
  return O.isSome(parsed) ? Result.succeed(parsed.value) : Result.fail("Unreadable")
}

const inspectDocument = (file: string) => (/\.mdx?$/.test(file) ? inspectText : inspectYaml)

/**
 * Checks one absolute document path without following a link or reading a
 * large file. A bounded read whose size changed is never a syntax verdict.
 *
 * @category programs
 */
export const documentationEdit = Effect.fn("Hook.documentationEdit")(function* (
  file: string
): Effect.fn.Return<Reading, never, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const info = yield* fs.realPath(file).pipe(
    Effect.filterOrFail(
      (physical) => physical === file,
      () => "Unreadable" as const
    ),
    Effect.flatMap((physical) => fs.stat(physical)),
    Effect.option
  )
  if (O.isNone(info) || !FileType.is.File(info.value.type)) return Result.fail("Unreadable" as const)
  if (ByteSize.isGreaterThan(info.value.size, byteLimit)) return Result.fail("TooLarge" as const)
  const source = yield* fs
    .stream(file, { bytesToRead: ByteSize.bytes(limit + 1) })
    .pipe(Stream.decodeText, Stream.mkString, Effect.option)
  if (O.isNone(source)) return Result.fail("Unreadable" as const)
  if (ByteSize.Order(Utf8.size(source.value), info.value.size) !== 0) return Result.fail("ChangedUnder" as const)
  const result = inspectDocument(file)(source.value)
  return Result.map(
    result,
    O.map((problem: string) => `${file}:${problem}`)
  )
})
