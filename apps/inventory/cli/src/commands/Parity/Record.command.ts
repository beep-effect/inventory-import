/**
 * `parity record csv` and `parity record xlsx`: the readers' snapshots recorded again with the current reader, for an
 * intentional change of what a reader gives. Review the diff against the historical reader's snapshots before
 * committing it (packages/catalog/web/test/Reading/csvDifferential.test.ts and xlsxParity.test.ts compare them).
 *
 * The corpus modules read their files through a function they are given (`readFileSync` in the old scripts, vite's
 * inline data in the tests), so every file of the fixture folders is read first, and that function only looks it up.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"

import { SpreadsheetTable } from "@inventory/catalog-domain/values/SpreadsheetTable.value"
import { csvCorpus } from "@inventory/catalog-web/CsvCorpus"
import { readCsv } from "@inventory/catalog-web/Reading/Csv.rules"
import { readXlsx } from "@inventory/catalog-web/Reading/Xlsx.rules"
import { xlsxParityCases } from "@inventory/catalog-web/XlsxParityCases"

import { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"

/** A snapshot as it is written: the table the reader gave, or the problem it found. */
const Snapshot = S.fromJsonString(S.Unknown)

/** catalog-web's fixture folder: beside its exported corpus module, as that module finds its own files. */
const fixtures = Effect.gen(function* () {
  const path = yield* Path.Path
  const corpus = yield* Effect.try({
    try: () => import.meta.resolve("@inventory/catalog-web/CsvCorpus"),
    catch: (cause) =>
      CommandFailed.make({ message: `@inventory/catalog-web could not be found: ${Formatter.format(cause)}` })
  })
  return yield* path
    .fromFileUrl(new URL("./fixtures/", corpus))
    .pipe(
      Effect.mapError((cause) =>
        CommandFailed.make({ file: corpus, message: `${corpus} is not a file: ${cause.message}` })
      )
    )
})

/** Every file of `folder`, by its file URL's text (as the corpus asks for it) and by its name. */
const filesIn = Effect.fn("parity.filesIn")(
  function* (
    folder: string
  ): Effect.fn.Return<
    HashMap.HashMap<string, Uint8Array>,
    PlatformError.PlatformError | PlatformError.BadArgument,
    FileSystem.FileSystem | Path.Path
  > {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const names = yield* fs.readDirectory(folder)
    const read = yield* Effect.forEach(
      names,
      Effect.fnUntraced(function* (name): Effect.fn.Return<
        ReadonlyArray<readonly [string, Uint8Array]>,
        PlatformError.PlatformError | PlatformError.BadArgument
      > {
        const file = path.join(folder, name)
        const bytes = yield* fs.readFile(file)
        const url = yield* path.toFileUrl(file)
        return [
          [url.href, bytes],
          [name, bytes]
        ]
      }),
      { concurrency: 1 }
    )
    return HashMap.fromIterable(A.flatten(read))
  },
  (effect, folder) =>
    Effect.mapError(effect, (cause) =>
      CommandFailed.make({ file: folder, message: `${folder} could not be read: ${cause.message}` })
    )
)

/** The bytes a corpus asks for, by its key: none for a key that is not a file, which the reader then refuses. */
const lookup =
  (files: HashMap.HashMap<string, Uint8Array>) =>
  (key: string): Uint8Array =>
    files.pipe(
      HashMap.get(key),
      O.getOrElse(() => new Uint8Array())
    )

/** A reader's result as its snapshot's text, and the snapshot written with a line break at its end. */
const written = Effect.fn("parity.written")(function* <E>(input: {
  readonly result: Result.Result<SpreadsheetTable, E>
  readonly file: string
}): Effect.fn.Return<void, CommandFailed, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const failed = (cause: { readonly message: string }) =>
    CommandFailed.make({ file: input.file, message: `${input.file} could not be written: ${cause.message}` })
  const wire = yield* Result.match(input.result, {
    onSuccess: (table) =>
      S.encodeEffect(SpreadsheetTable)(table).pipe(
        Effect.mapBoth({
          onSuccess: (encoded): { readonly table: unknown } | { readonly problem: E } => ({ table: encoded }),
          onFailure: failed
        })
      ),
    onFailure: (problem) => Effect.succeed({ problem })
  })
  const text = yield* S.encodeEffect(Snapshot)(wire).pipe(Effect.mapError(failed))
  yield* fs.writeFileString(input.file, `${text}\n`).pipe(Effect.mapError(failed))
})

/**
 * Every CSV input of the corpus read with the current reader, its snapshot written to `csv-expected/`.
 *
 * @category commands
 */
export const recordCsv = Effect.fn("parity.recordCsv")(function* (): Effect.fn.Return<
  void,
  CommandFailed,
  FileSystem.FileSystem | Path.Path
> {
  const path = yield* Path.Path
  const folder = yield* fixtures
  const spreadsheets = yield* filesIn(path.join(folder, "spreadsheet"))
  const samples = yield* filesIn(path.join(folder, "samples"))
  const files = HashMap.union(spreadsheets, samples)
  yield* Effect.forEach(
    csvCorpus((url) => lookup(files)(url.href)),
    Effect.fnUntraced(function* (input): Effect.fn.Return<void, CommandFailed, FileSystem.FileSystem> {
      const result = yield* readCsv({
        fileName: input.name,
        bytes: input.bytes,
        notes: [],
        pieceChars: 256 * 1024,
        onProgress: () => {}
      }).pipe(Effect.result)
      yield* written({ result, file: path.join(folder, "csv-expected", `${input.name}.json`) })
    }),
    { concurrency: 1, discard: true }
  )
})

/**
 * Every workbook and sheet case read with the current reader, its snapshot written to `xlsx-expected/`.
 *
 * @category commands
 */
export const recordXlsx = Effect.fn("parity.recordXlsx")(function* (): Effect.fn.Return<
  void,
  CommandFailed,
  FileSystem.FileSystem | Path.Path
> {
  const path = yield* Path.Path
  const folder = yield* fixtures
  const files = yield* filesIn(path.join(folder, "spreadsheet"))
  yield* files.pipe(
    lookup,
    xlsxParityCases,
    Effect.forEach(
      Effect.fnUntraced(function* (item): Effect.fn.Return<void, CommandFailed, FileSystem.FileSystem> {
        const bytes = yield* item.bytes
        const result = yield* readXlsx({
          onProgress: () => {},
          fileName: item.name,
          bytes,
          sheet: item.sheet,
          notes: []
        }).pipe(Effect.result)
        yield* written({ result, file: path.join(folder, "xlsx-expected", `${item.name}.json`) })
      }),
      { concurrency: 1, discard: true }
    )
  )
})

/**
 * `parity record csv` and `parity record xlsx`.
 *
 * @category commands
 */
export const parityCommand = Command.make("parity").pipe(
  Command.withDescription("The spreadsheet readers' snapshots"),
  example({ words: "--help", does: "Lists the snapshot commands" }),
  Command.withSubcommands([
    Command.make("record").pipe(
      Command.withDescription("Record the snapshots again with the current reader, for a change you mean to make"),
      example({ words: "--help", does: "Lists what can be recorded again" }),
      Command.withSubcommands([
        Command.make("csv", {}, () => recordCsv()).pipe(
          Command.withDescription("Record csv-expected/ from every CSV input of the corpus"),
          example({ does: "Records csv-expected/ again from every CSV input of the corpus" })
        ),
        Command.make("xlsx", {}, () => recordXlsx()).pipe(
          Command.withDescription("Record xlsx-expected/ from every workbook and sheet case"),
          example({ does: "Records xlsx-expected/ again from every workbook and sheet case" })
        )
      ])
    )
  ])
)
