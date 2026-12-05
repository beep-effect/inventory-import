/**
 * The XML of a workbook's parts, read with Effect's XML reader. This is the only file that imports
 * `effect/encoding/Xml`. That reader reports names as written and has no namespace option, so elements and
 * attributes are matched by their local name: `x:row` is `row`. It expands no entity declared in a DOCTYPE and
 * reads no outside resource.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Xml from "effect/encoding/Xml"

import type { XlsxFatal } from "../XlsxDiagnostic.schema.ts"
import { DamagedXml, LimitExceeded } from "../XlsxDiagnostic.schema.ts"
import { stop } from "./container.ts"

/**
 * One event of a part's XML.
 *
 * @category models
 */
export type XmlEvent = Xml.Event

/**
 * A small part read whole: an element with its attributes and children.
 *
 * @category models
 */
export type XmlElement = Xml.Element

/** A name without its namespace prefix.
 *
 * @category getters
 */
export const localName = (name: string): string => {
  // Read for every element of every sheet: a loop that allocates nothing when there is no prefix.
  for (let i = name.length - 1; i >= 0; i -= 1) if (name[i] === ":") return Str.slice(i + 1)(name)
  return name
}

/** An attribute by its local name, whatever prefix the file gave it.
 *
 * @category getters
 */
export const attribute = (input: {
  readonly attributes: Readonly<Record<string, string>>
  readonly name: string
}): O.Option<string> =>
  O.orElse(R.get(input.attributes, input.name), () =>
    A.findFirst(R.toEntries(input.attributes), ([key, value]) =>
      localName(key) === input.name ? O.some(value) : O.none()
    )
  )

/** Whether an attribute says yes, as `1` or `true`.
 *
 * @category predicates
 */
export const isTrue = (value: string | undefined): boolean => value === "1" || value === "true"

const path1024 = Str.slice(0, 1024)

const failure =
  (path: string) =>
  (error: Xml.XmlError | XlsxFatal): XlsxFatal =>
    Xml.isXmlError(error)
      ? error.kind === "Limit"
        ? stop(LimitExceeded.make({ limit: "Xml", path: path1024(path) }))
        : stop(
            DamagedXml.make({
              path: path1024(path),
              line: error.line ?? 0,
              column: error.column ?? 0,
              reason: Str.slice(0, 255)(error.message)
            })
          )
      : error

/** How large one XML token may be and how deep elements may nest, from the cap on a cell's characters. */
const decodeOptions = (cellChars: number): Xml.DecodeOptions => ({
  maxTokenSize: Math.max(cellChars * 8, 65_536),
  maxDepth: 256,
  positions: true
})

/** The events of a part's XML, from the stream of its bytes.
 *
 * @category converting
 */
export const eventsOf = <E extends XlsxFatal>(input: {
  readonly path: string
  readonly body: Stream.Stream<Uint8Array, E>
  readonly cellChars: number
}): Stream.Stream<XmlEvent, XlsxFatal> =>
  input.body.pipe(
    Stream.pipeThroughChannel(Xml.decode(decodeOptions(input.cellChars))),
    Stream.mapError(failure(input.path))
  )

/** A small part read whole into its root element.
 *
 * @category programs
 */
export const rootOf = Effect.fnUntraced(function* (input: {
  readonly path: string
  readonly bytes: Uint8Array
  readonly cellChars: number
}): Effect.fn.Return<XmlElement, XlsxFatal> {
  return yield* Stream.make(input.bytes).pipe(
    Stream.pipeThroughChannel(Xml.decode(decodeOptions(input.cellChars))),
    Stream.pipeThroughChannel(Xml.elements(["*"], { maxElementSize: Number.POSITIVE_INFINITY })),
    Stream.mapError(failure(input.path)),
    Stream.runCollect,
    Effect.flatMap((roots) => Effect.fromOption(A.head(roots))),
    Effect.catchTag("NoSuchElementError", () =>
      Effect.fail(
        stop(
          DamagedXml.make({ path: path1024(input.path), line: 0, column: 0, reason: "the part has no root element" })
        )
      )
    )
  )
})

const hasLocalName =
  (name: string) =>
  (node: XmlElement | string): node is XmlElement =>
    !P.isString(node) && localName(node.name) === name

/** The child elements of an element with a local name.
 *
 * @category getters
 */
export const children = (input: { readonly of: XmlElement; readonly name: string }): ReadonlyArray<XmlElement> =>
  A.filter(input.of.children, hasLocalName(input.name))

/** The first child element with a local name.
 *
 * @category getters
 */
export const child = (input: { readonly of: XmlElement; readonly name: string }): O.Option<XmlElement> =>
  A.findFirst(input.of.children, hasLocalName(input.name))

/**
 * One relationship of a part: its id, what kind of part it points at, and that part's path in the archive.
 *
 * @category models
 */
export interface Relationship {
  readonly id: string
  readonly type: string
  readonly path: string
}

/** The folder of a part's path, with its trailing slash, or the empty text at the root. */
const folderOf = (path: string): string =>
  O.match(Str.lastIndexOf("/")(path), { onNone: () => "", onSome: (at) => Str.slice(0, at + 1)(path) })

/** The path a relationship's target names, from the part that holds the relationship. */
const resolve: {
  (from: string): (target: string) => string
  (target: string, from: string): string
} = dual(2, (target: string, from: string): string => {
  if (Str.startsWith("/")(target)) return Str.slice(1)(target)
  const [, parts] = A.mapAccum(A.reverse(Str.split("/")(`${folderOf(from)}${target}`)), 0, (parents, piece) => {
    if (piece === "..") return [parents + 1, O.none<string>()]
    if (Str.isEmpty(piece) || piece === ".") return [parents, O.none<string>()]
    return parents > 0 ? [parents - 1, O.none<string>()] : [parents, O.some(piece)]
  })
  return A.join(A.reverse(A.getSomes(parts)), "/")
})

/** Where a part keeps its relationships: `xl/workbook.xml` keeps them in `xl/_rels/workbook.xml.rels`.
 *
 * @category getters
 */
export const relationshipsPath = (part: string): string => {
  const folder = folderOf(part)
  return `${folder}_rels/${Str.slice(folder.length)(part)}.rels`
}

/** The relationships a `.rels` part lists, their targets resolved from the part they belong to.
 *
 * @category converting
 */
export const relationshipsOf = (input: {
  readonly root: XmlElement
  readonly part: string
}): ReadonlyArray<Relationship> =>
  A.map(children({ of: input.root, name: "Relationship" }), (element) => ({
    id: element.attributes["Id"] ?? "",
    type: element.attributes["Type"] ?? "",
    path: resolve(element.attributes["Target"] ?? "", input.part)
  }))

const escape = /_x([0-9A-Fa-f]{4})_/g

/**
 * The longest a cell's text may be as written in the XML: Excel writes a character XML cannot hold as `_xHHHH_`, seven
 * written for one read, so text that reads back within `maxCellChars` is at most seven times as long as written. The
 * limit applies after decoding.
 *
 * **Details**
 *
 * decision: 2026-12-01-a-cell-the-readers-cannot-read-faithfully-is-unreadable-with-its-reason
 *
 * @category converting
 */
export const writtenCellChars = (maxCellChars: number): number => maxCellChars * 7

/** Cell text as it is meant: Excel writes a character XML cannot hold as `_xHHHH_`.
 *
 * @category converting
 */
export const unescaped = (text: string): string => {
  if (!Str.includes("_x")(text)) return text
  const { out, at } = Iterable.reduce(Str.matchAll(escape)(text), { out: "", at: 0 }, ({ out, at }, found) => {
    const index = found.index ?? 0
    return {
      out: out + Str.slice(at, index)(text) + String.fromCharCode(Number.parseInt(found[1] ?? "0", 16)),
      at: index + found[0].length
    }
  })
  return out + Str.slice(at)(text)
}
