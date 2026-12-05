/**
 * Runs CSV and workbook snapshot recording against the catalog corpus. A stand-in file system captures all writes
 * so the fixtures stay intact. Each recorded snapshot is compared as JSON with its committed counterpart. This
 * preserves the check on cell values while allowing differences in formatting and object key order.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as MutableRef from "effect/MutableRef"
import * as Path from "effect/Path"
import * as Result from "effect/Result"

import { UnknownValue } from "@beep/schema/Wire"

import { parityCommand } from "../src/commands/Parity/Record.command.ts"
import { cliOf, ranIn } from "./support/folder.ts"

const parity = cliOf(parityCommand)

/** A snapshot as data: the JSON it holds, its spacing and its keys' order aside. */

/** A snapshot the stand-in file system was asked to write. */
interface Written {
  readonly path: string
  readonly text: string
}

/** What is committed where a snapshot was written, read once the command has run. */
interface Committed {
  readonly folders: ReadonlyArray<string>
  readonly texts: ReadonlyArray<unknown>
}

/** `parity record <reader>`, its snapshots kept: how it ended, what it printed, what it wrote and what is committed. */
// literal-case: the parity command reader arguments.
const recorded = Effect.fnUntraced(function* (reader: "csv" | "xlsx"): Effect.fn.Return<{
  readonly result: Result.Result<void, unknown>
  readonly printed: ReadonlyArray<string>
  readonly written: ReadonlyArray<unknown>
  readonly committed: Committed
}> {
  const kept = MutableRef.make(A.empty<Written>())
  const committed = MutableRef.make<Committed>({ folders: [], texts: [] })
  const read = Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const files = MutableRef.get(kept)
    const texts = yield* Effect.forEach(
      files,
      (file) => Effect.flatMap(fs.readFileString(file.path), UnknownValue.FromJson.decodeUnknownEffect),
      {
        concurrency: 1
      }
    )
    const folders = A.dedupe(A.map(files, (file) => path.basename(path.dirname(file.path))))
    MutableRef.set(committed, { folders, texts })
  }).pipe(Effect.orDie)
  const run = Effect.flatMap(FileSystem.FileSystem, (fs) => {
    const writeFileString: FileSystem.FileSystem["writeFileString"] = (path, text) =>
      Effect.sync(() => MutableRef.update(kept, A.append({ path, text })))
    return parity(["parity", "record", reader]).pipe(
      Effect.provideService(FileSystem.FileSystem, FileSystem.FileSystem.of({ ...fs, writeFileString })),
      Effect.ensuring(read)
    )
  })
  const ran = yield* ranIn({ tree: {}, run })
  const written = yield* Effect.forEach(
    MutableRef.get(kept),
    (file) => UnknownValue.FromJson.decodeUnknownEffect(file.text),
    { concurrency: 1 }
  ).pipe(Effect.orDie)
  return {
    result: ran.result,
    printed: A.appendAll(ran.out, ran.err),
    written,
    committed: MutableRef.get(committed)
  }
})

describe("parity record, run through its command line", () => {
  it.effect(
    "writes every CSV snapshot, 12, each the data that is committed, and prints nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const csv = yield* recorded("csv")
      expect(csv.result).toEqual(Result.succeed(undefined))
      expect(csv.printed).toEqual([])
      expect(csv.committed.folders).toEqual(["csv-expected"])
      expect(A.length(csv.written)).toBe(12)
      expect(csv.written).toEqual(csv.committed.texts)
    })
  )

  it.effect(
    "writes every workbook snapshot, 23, each the data that is committed, and prints nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const xlsx = yield* recorded("xlsx")
      expect(xlsx.result).toEqual(Result.succeed(undefined))
      expect(xlsx.printed).toEqual([])
      expect(xlsx.committed.folders).toEqual(["xlsx-expected"])
      expect(A.length(xlsx.written)).toBe(23)
      expect(xlsx.written).toEqual(xlsx.committed.texts)
    })
  )
})
