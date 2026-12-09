/**
 * What `build report` reads in the visualizer's data and prints: one line per chunk of the browser's build over 2 kB,
 * largest first, with its brotli size and the packages (or app folders) that make it up, and where the treemap is.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { CommandFailed } from "../../Cli.errors.ts"

/** The parts of `rollup-plugin-visualizer`'s raw data the report reads; the rest of the file is ignored. */
const VisualizerData = S.fromJsonString(
  S.Struct({
    nodeMetas: S.Record(
      S.String,
      S.Struct({
        id: S.String.pipe(S.annotateKey({ description: "The module's path, or a virtual module's name" })),
        moduleParts: S.Record(S.String, S.String).pipe(
          S.annotateKey({ description: "Each chunk the module is in, with its part's id there" })
        )
      })
    ).pipe(S.annotateKey({ description: "Every module of the build, by its id" })),
    nodeParts: S.Record(
      S.String,
      S.Struct({
        rendered: S.Int.pipe(S.annotateKey({ description: "The part's bytes in its chunk" })),
        brotli: S.Int.pipe(S.annotateKey({ description: "The part's bytes, brotli-compressed" }))
      }).pipe(S.encodeKeys({ rendered: "renderedLength", brotli: "brotliLength" }))
    ).pipe(S.annotateKey({ description: "Every part of a module in a chunk, by its id, read as its sizes" }))
  })
).pipe(withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) })))

/** Bytes rendered and bytes after brotli. */
interface Sizes {
  readonly rendered: number
  readonly brotli: number
}

/** The sizes and their first encounter, which breaks ties in the report. */
interface RankedSizes extends Sizes {
  readonly first: number
}

interface Chunk extends RankedSizes {
  readonly owners: HashMap.HashMap<string, RankedSizes>
}

/**
 * The folder where the visualizer writes, from the app's folder.
 *
 * @category constants
 */
export const bundleFolder = ".scratch/bundle"

/**
 * The last line: where the treemap is.
 *
 * @category constants
 */
export const treemapLine = "Treemap: .scratch/bundle/client.html"

/**
 * Bytes in kilobytes, one decimal: 2048 bytes read "2.0 kB".
 *
 * @category rules
 */
export const kb = (bytes: number): string => `${(bytes / 1024).toFixed(1)} kB`

/**
 * Groups a module by its package name or by the first two folders beneath the app source root.
 *
 * **Details**
 *
 * A module under `node_modules` is grouped by its package, a scoped one such as `@tanstack/react-table` by both
 * parts. A module of the app's own source is grouped by its first two folders, such as the web's `Activity` folder.
 *
 * @category rules
 */
export const ownerOf = (id: string): string => {
  const clean = Str.replace(/^\0/, "")(id)
  const modules = "/node_modules/"
  const inPackage = O.map(Str.lastIndexOf(modules)(clean), (at) =>
    Str.split("/")(Str.slice(at + Str.length(modules))(clean))
  )
  if (O.isSome(inPackage)) {
    const parts = inPackage.value
    return O.match(A.head(parts), {
      onNone: () => clean,
      onSome: (first) => (Str.startsWith("@")(first) ? A.join(A.take(parts, 2), "/") : first)
    })
  }
  return O.match(Str.indexOf("/src/")(clean), {
    onNone: () => A.join(A.takeRight(Str.split("/")(clean), 2), "/"),
    onSome: (src) => A.join(A.take(Str.split("/")(Str.slice(src + 1)(clean)), 3), "/")
  })
}

const largestFirst = <K>() =>
  Order.combine(
    Order.flip(Order.mapInput(Order.Number, ([, sizes]: readonly [K, RankedSizes]) => sizes.rendered)),
    Order.mapInput(Order.Number, ([, sizes]: readonly [K, RankedSizes]) => sizes.first)
  )

const nothing: Sizes = { rendered: 0, brotli: 0 }

const added: { (part: Sizes): (sizes: Sizes) => Sizes; (sizes: Sizes, part: Sizes): Sizes } = dual(
  2,
  (sizes: Sizes, part: Sizes): Sizes => ({
    rendered: sizes.rendered + part.rendered,
    brotli: sizes.brotli + part.brotli
  })
)

/**
 * The report's lines from the visualizer's data: the chunks whose name holds `filter` and that are over 2 kB, largest
 * first, each with its eight largest owners, then the treemap's line.
 *
 * @category rules
 */
export const reportLines = Effect.fn("build.reportLines")(function* (input: {
  readonly text: string
  readonly filter: string
}): Effect.fn.Return<ReadonlyArray<string>, CommandFailed> {
  const data = yield* VisualizerData.decodeEffect(input.text).pipe(
    Effect.mapError((cause) =>
      CommandFailed.make({
        file: bundleFolder,
        message: `${bundleFolder}/client.json is not the visualizer's data: ${cause.message}`
      })
    )
  )
  const chunks = A.reduce(R.values(data.nodeMetas), HashMap.empty<string, Chunk>(), (chunks, meta) =>
    A.reduce(R.toEntries(meta.moduleParts), chunks, (chunks, [name, partUid]) => {
      const found = O.filter(R.get(data.nodeParts, partUid), (part) => part.rendered > 0)
      if (O.isNone(found)) return chunks
      const part = found.value
      const chunk = chunks.pipe(
        HashMap.get(name),
        O.getOrElse((): Chunk => ({
          ...nothing,
          first: HashMap.size(chunks),
          owners: HashMap.empty()
        }))
      )
      const owner = ownerOf(meta.id)
      const owners = HashMap.modifyAt(chunk.owners, owner, (known) => {
        const sum = O.getOrElse(known, () => ({ ...nothing, first: HashMap.size(chunk.owners) }))
        return O.some({ ...added(sum, part), first: sum.first })
      })
      return HashMap.set(chunks, name, { ...added(chunk, part), first: chunk.first, owners })
    })
  )
  const rows = chunks.pipe(
    A.fromIterable,
    A.filter(([name, chunk]) => Str.includes(input.filter)(name) && chunk.rendered > 2048),
    A.sort(largestFirst<string>())
  )
  return [
    ...A.map(rows, ([name, chunk]) => {
      const owners = chunk.owners.pipe(
        A.fromIterable,
        A.sort(largestFirst<string>()),
        A.take(8),
        A.map(([owner, sum]) => `${owner} ${kb(sum.rendered)}`),
        A.join(", ")
      )
      return `${name}  ${kb(chunk.rendered)} (brotli ${kb(chunk.brotli)}): ${owners}`
    }),
    treemapLine
  ]
})
