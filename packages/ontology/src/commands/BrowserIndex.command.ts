/**
 * Publishes the public vocabulary snapshot for the standalone browser build.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { Taxonomy } from "@beep/vocabulary/Taxonomy"

import { publicIndex } from "../BrowserIndex.rules.ts"
import { example } from "../Door.data.ts"

const writeOutput = Effect.fn("ontology.writeBrowserIndex")(function* (input: {
  readonly destination: string
  readonly content: string
}): Effect.fn.Return<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const directory = path.dirname(input.destination)
  yield* fs.makeDirectory(directory, { recursive: true })
  yield* Effect.scoped(
    Effect.gen(function* () {
      const temporary = yield* fs.makeTempFileScoped({ directory, prefix: ".taxonomy-" })
      yield* fs.writeFileString(temporary, input.content)
      yield* fs.rename(temporary, input.destination)
    })
  )
})

/**
 * Print the public snapshot or atomically replace the browser's build input.
 *
 * @category programs
 */
export const browserIndexCommand = Command.make(
  "browser-index",
  {
    output: Flag.String("output").pipe(
      Flag.withDescription("Write the index to this file instead of standard output"),
      Flag.optional
    )
  },
  ({ output }) =>
    publicIndex.pipe(
      Effect.flatMap(S.encodeEffect(S.fromJsonString(Taxonomy))),
      Effect.flatMap((content) =>
        O.match(output, {
          onNone: () => Console.log(content),
          onSome: (destination) => writeOutput({ destination, content })
        })
      )
    )
).pipe(
  Command.withDescription("Generate the public ERP taxonomy index as JSON for the standalone reference app"),
  example({ does: "Prints the English terms and directed relationships for the browser" })
)
