/**
 * Read the saved script bundles of a folder, the ones `map stack` and `map routes` read for evidence.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"

const bundleFile = /\.[mc]?js$/

/**
 * Every `.js`, `.mjs` and `.cjs` file under the folder, with its text, in path order; none when no folder is given
 *
 * **Details**
 *
 * The folder is read whole, its subfolders too, and the files one at a time. A folder or a file that cannot be read
 * fails with the caller's error, told what could not be read.
 *
 * @category programs
 */
export const readBundleFiles = Effect.fn("Map.readBundleFiles")(function* <E>(input: {
  readonly folder: O.Option<string>
  readonly unreadable: (what: string) => () => E
}): Effect.fn.Return<
  ReadonlyArray<{ readonly file: string; readonly text: string }>,
  E,
  FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const names = yield* O.match(input.folder, {
    onNone: () => Effect.succeed<ReadonlyArray<string>>([]),
    onSome: (folder) =>
      fs.readDirectory(folder, { recursive: true }).pipe(
        Effect.mapBoth({
          onSuccess: (found) =>
            A.map(
              A.filter(found, (name) => bundleFile.test(name)),
              (name) => paths.join(folder, name)
            ),
          onFailure: input.unreadable("the bundles folder")
        })
      )
  })
  return yield* Effect.forEach(
    A.sort(names, Order.String),
    (file) =>
      fs
        .readFileString(file)
        .pipe(
          Effect.mapBoth({ onSuccess: (text) => ({ file, text }), onFailure: input.unreadable(`the bundle ${file}`) })
        ),
    { concurrency: 1 }
  )
})
