/**
 * `write`: writes the three generated files of report 14 section 8 into this package, from the kernel's vocabulary
 * and the thread's graph. Everything that decides a byte is in `Generated.data.ts`; the command only puts the texts on
 * disk, through the file system service. Gate 1 fails until what it wrote is committed. It reads no clock and no
 * environment.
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

import { example } from "../Door.data.ts"
import { generatedFiles } from "../Generated.data.ts"
import type { LiftRefused } from "../Lift.rules.ts"
import type { TurtleRefused } from "../Turtle.rules.ts"
import type { WriteRefused } from "../Write.rules.ts"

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
})

/**
 * `write`.
 *
 * @category programs
 */
export const writeCommand = Command.make("write", {}, () => write()).pipe(
  Command.withDescription("Write the generated Turtle files into the package from the kernel's vocabulary"),
  example({ does: "Writes the three generated files and says how many triples each holds" })
)
