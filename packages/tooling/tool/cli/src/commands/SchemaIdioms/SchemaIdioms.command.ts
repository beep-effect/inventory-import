/**
 * `beep schema-idioms` command group: `index` regenerates or checks the
 * committed effect/Schema index, `lookup` prints one slice of it, and `hint`
 * prints the advisory name-tell hints of a file.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import type { RepoError } from "../../Cli.errors.ts"
import { CheckFailed } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { isSchemaIdiomHintPath } from "./SchemaIdiomHints.rules.ts"
import type { SchemaIndexDrift, SchemaIndexFile } from "./SchemaIdioms.schema.ts"
import { SchemaIdiomsLookupTopic } from "./SchemaIdioms.schema.ts"
import {
  diffSchemaIndexFiles,
  generateSchemaIndexFiles,
  hintSchemaIdiomsFile,
  readSchemaIndexSlice,
  writeSchemaIndexFiles
} from "./SchemaIdioms.task.ts"
import { SCHEMA_INDEX_DIRECTORY } from "./SchemaIdiomsRender.rules.ts"

const printLines = (lines: ReadonlyArray<string>) =>
  Effect.forEach(lines, (line) => Console.log(line), { concurrency: 1, discard: true })

const refuse = (message: string) => Console.error(message).pipe(Effect.andThen(CheckFailed.make({})))

const driftLine = (drift: SchemaIndexDrift): string => `${drift.change}: ${SCHEMA_INDEX_DIRECTORY}/${drift.file}`

const summaryLines = (files: ReadonlyArray<SchemaIndexFile>): ReadonlyArray<string> =>
  A.map(
    A.filter(files, (file) => file.file !== "README.md"),
    (file) => `${file.file}: ${file.entries} entries`
  )

const schemaIdiomsIndexCommand = Command.make(
  "index",
  {
    write: Flag.Boolean("write").pipe(
      Flag.withDefault(false),
      Flag.withDescription(`Regenerate ${SCHEMA_INDEX_DIRECTORY}`)
    ),
    check: Flag.Boolean("check").pipe(
      Flag.withDefault(false),
      Flag.withDescription("Exit non-zero when the committed index differs from the installed effect")
    )
  },
  Effect.fn("SchemaIdioms.indexCommand")(function* ({
    write,
    check
  }): Effect.fn.Return<void, CheckFailed | RepoError, FileSystem.FileSystem | Path.Path | Repo> {
    if (write && check) {
      return yield* refuse("beep schema-idioms index: pass --write or --check, not both.")
    }
    const repoRoot = (yield* Repo).root
    const files = yield* generateSchemaIndexFiles(repoRoot)
    if (write) {
      const repaired = yield* writeSchemaIndexFiles(repoRoot, files)
      return yield* printLines(
        A.isReadonlyArrayNonEmpty(repaired)
          ? [...A.map(repaired, driftLine), `schema-idioms index: wrote ${A.length(repaired)} file(s).`]
          : ["schema-idioms index: already current."]
      )
    }
    if (check) {
      const drift = yield* diffSchemaIndexFiles(repoRoot, files)
      if (A.isReadonlyArrayNonEmpty(drift)) {
        yield* printLines(A.map(drift, driftLine))
        return yield* refuse(
          "beep schema-idioms index --check: the committed index differs from the installed effect; run bun run beep schema-idioms index --write"
        )
      }
      return yield* printLines(["schema-idioms index: current."])
    }
    return yield* printLines(summaryLines(files))
  })
).pipe(
  Command.withDescription(
    "Summarise, regenerate (--write) or check (--check) the generated effect/Schema index under the schema-first skill"
  )
)

const schemaIdiomsLookupCommand = Command.make(
  "lookup",
  {
    topic: Argument.Literals("topic", SchemaIdiomsLookupTopic.literals).pipe(
      Argument.withDescription("Wire type (string, number, bigint, date, other) or collections, constructors, getters")
    )
  },
  Effect.fn("SchemaIdioms.lookupCommand")(function* ({
    topic
  }): Effect.fn.Return<void, RepoError, FileSystem.FileSystem | Path.Path | Repo> {
    const repoRoot = (yield* Repo).root
    const slice = yield* readSchemaIndexSlice(repoRoot, topic)
    yield* Console.log(slice)
  })
).pipe(Command.withDescription("Print the effect/Schema index slice for a wire type or role"))

const schemaIdiomsHintCommand = Command.make(
  "hint",
  {
    file: Argument.String("file").pipe(
      Argument.withDescription("TypeScript source file to read; test, generated and .d.ts files are not scanned")
    )
  },
  Effect.fn("SchemaIdioms.hintCommand")(function* ({ file }): Effect.fn.Return<void, RepoError, Repo> {
    if (!isSchemaIdiomHintPath(file)) {
      return yield* Console.log("[schema-idiom] Not scanned: test, generated, declaration or non-TypeScript path.")
    }
    const message = yield* hintSchemaIdiomsFile(file)
    yield* Console.log(O.match(message, { onNone: () => "[schema-idiom] No hints.", onSome: (text) => text }))
  })
).pipe(
  Command.withDescription(
    "Print advisory hints for schema fields whose name reads as a richer value; hints never fail the command"
  )
)

/**
 * `beep schema-idioms` command group.
 *
 * @category cli-commands
 */
export const schemaIdiomsCommand = Command.make("schema-idioms", {}, () =>
  printLines([
    "effect/Schema idiom commands:",
    "- bun run beep schema-idioms index [--write | --check]",
    "- bun run beep schema-idioms lookup <string|number|bigint|date|other|collections|constructors|getters>",
    "- bun run beep schema-idioms hint <file>"
  ])
).pipe(
  Command.withDescription("The generated effect/Schema index and advisory schema field hints (index, lookup, hint)"),
  Command.withSubcommands([schemaIdiomsIndexCommand, schemaIdiomsLookupCommand, schemaIdiomsHintCommand])
)
