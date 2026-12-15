/**
 * Writes OWL, SKOS, the thread graph and the catalog shapes. Generated.data and CatalogShapes determine
 * the bytes. The command only writes the results and reports their triple counts.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as S from "effect/Schema"
import * as Command from "effect/cli/Command"

import { catalogShapes } from "../CatalogShapes.rules.ts"
import { example } from "../Door.data.ts"
import { generatedFiles } from "../Generated.data.ts"
import type { LiftRefused } from "../Lift.rules.ts"
import type { TurtleRefused } from "../Turtle.rules.ts"
import { WriteRefused } from "../Write.rules.ts"

/**
 * The generated files written into the package, one line printed for each.
 *
 * @category programs
 */
export const write = Effect.fn("ontology.write")(function* (): Effect.fn.Return<
  void,
  PlatformError.BadArgument | PlatformError.PlatformError | S.SchemaError | LiftRefused | TurtleRefused | WriteRefused,
  FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const root = yield* path.fromFileUrl(new URL("../../", import.meta.url))
  const files = yield* generatedFiles()
  const shapes = yield* catalogShapes.pipe(
    Effect.catchTag("NoSuchElementError", () =>
      Effect.fail(
        WriteRefused.make({ reason: "catalog shapes require one stored target, Vendor and a dimensions object" })
      )
    )
  )
  yield* Effect.forEach(
    files,
    Effect.fnUntraced(function* (file): Effect.fn.Return<void, PlatformError.PlatformError> {
      const target = path.join(root, file.path)
      yield* fs.makeDirectory(path.dirname(target), { recursive: true })
      yield* fs.writeFileString(target, file.text)
      yield* Console.log(`wrote packages/ontology/${file.path}: ${file.triples.length} triples`)
    }),
    { concurrency: 1, discard: true }
  )
  yield* fs.writeFileString(path.join(root, "generated/inventory.shacl.ttl"), shapes.text)
  yield* Console.log(`wrote packages/ontology/generated/inventory.shacl.ttl: ${shapes.triples.length} triples`)
})

/**
 * `write`.
 *
 * @category programs
 */
export const writeCommand = Command.make("write", {}, () => write()).pipe(
  Command.withDescription("Write the generated Turtle files into the package from the kernel's vocabulary"),
  example({ does: "Writes the four generated files and says how many triples each holds" })
)
