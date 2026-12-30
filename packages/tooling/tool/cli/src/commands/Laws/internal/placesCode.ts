/**
 * The places one file names from where it stands, read from its syntax tree: a `new URL` whose base is
 * `import.meta.url`, an `import.meta.glob`, a call that is given `import.meta.dirname` and then a text, as
 * `path.resolve` is, and a template that starts with `import.meta.dirname`. What a file imports is not among them
 * (`readImports` reads that), nor is a path the file puts together in any other way.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { parseSync } from "oxc-parser"

import type { Node } from "./tryCode.ts"
import { child, childString, isNode, nodes, nodesIn, quasiTexts, writtenText } from "./tryCode.ts"

/** The start of a path a node holds, and whether that is all of it. */
interface PathHead {
  readonly text: string
  readonly whole: boolean
}

/** A path as far as its last folder: what is left of one whose last name is made at run time. */
const folderOf = (text: string): string =>
  O.match(Str.lastIndexOf("/")(text), { onNone: () => "", onSome: (at) => Str.slice(0, at + 1)(text) })

/** The path a node writes: a text's own, or a template's as far as the folder before the first value put into it. */
const headOf = (node: Node): O.Option<PathHead> =>
  writtenText(node).pipe(
    O.map((text): PathHead => ({ text, whole: true })),
    O.orElse(() =>
      node.type === "TemplateLiteral"
        ? O.map(A.head(quasiTexts(node)), (text): PathHead => ({ text: folderOf(text), whole: false }))
        : O.none()
    )
  )

/** The name a node reads off `import.meta`: `url` of `import.meta.url`. */
const metaName = (node: Node): O.Option<string> =>
  node.type === "MemberExpression" && O.exists(child(node, "object"), (object) => object.type === "MetaProperty")
    ? childString(node, "property", "name")
    : O.none()

const isFolder = (node: Node): boolean => O.exists(metaName(node), (name) => name === "dirname" || name === "dir")

/** The path of a `new URL` whose base is this file. */
const urlPlaces = (node: Node): ReadonlyArray<string> => {
  if (node.type !== "NewExpression" || !O.contains(childString(node, "callee", "name"), "URL")) return []
  const [path, base] = nodes(node["arguments"])
  if (path === undefined || base === undefined || !O.contains(metaName(base), "url")) return []
  return headOf(path).pipe(
    O.map(({ text }) => text),
    O.toArray
  )
}

/** The pattern of an `import.meta.glob`, and each of a list of them: the folder before the first name that is no plain one. */
const globPlaces = (node: Node): ReadonlyArray<string> => {
  if (!O.exists(child(node, "callee"), (callee) => O.contains(metaName(callee), "glob"))) return []
  return pipe(
    A.take(nodes(node["arguments"]), 1),
    A.flatMap((first) => (first.type === "ArrayExpression" ? nodes(first["elements"]) : [first])),
    A.filterMap(Filter.fromPredicateOption(writtenText)),
    A.map((glob) =>
      O.match(Str.search(/[*?{[(]/u)(glob), { onNone: () => glob, onSome: (at) => folderOf(Str.slice(0, at)(glob)) })
    )
  )
}

/** The texts that follow the file's folder in a call's list of values, up to the first that is made at run time. */
const joined = (values: ReadonlyArray<Node>): ReadonlyArray<string> => {
  const heads = A.map(values, headOf)
  const whole = A.takeWhile(
    heads,
    O.exists(({ whole }) => whole)
  )
  const next = O.flatten(A.get(heads, whole.length))
  const texts = A.map(A.getSomes([...whole, next]), ({ text }) => text)
  return A.isReadonlyArrayNonEmpty(texts) ? [A.join(texts, "/")] : []
}

/** What any call, `path.resolve` for one, is given after the file's folder. */
const callPlaces = (node: Node): ReadonlyArray<string> =>
  pipe(
    nodes(node["arguments"]),
    A.dropWhile((value) => !isFolder(value)),
    A.drop(1),
    joined
  )

/** A template that starts with the file's folder and goes on with a written path. */
const templatePlaces = (node: Node): ReadonlyArray<string> => {
  if (!O.exists(A.head(nodes(node["expressions"])), isFolder)) return []
  const [before, after] = quasiTexts(node)
  if (before === undefined || Str.isNonEmpty(before) || after === undefined) return []
  return [nodes(node["expressions"]).length === 1 ? after : folderOf(after)]
}

const placesOf = (node: Node): ReadonlyArray<string> => {
  if (node.type === "CallExpression") return [...globPlaces(node), ...callPlaces(node)]
  return node.type === "TemplateLiteral" ? templatePlaces(node) : urlPlaces(node)
}

/**
 * Every place `source` names from where it stands, as written, in the order of the source.
 *
 * **Details**
 *
 * A path whose end is made at run time is given as far as its last written folder.
 *
 * **Example** (Reading a folder and a file whose name is made at run time)
 *
 * ```ts
 * import { readPlaces } from "./placesCode.ts"
 *
 * const source = 'const a = new URL("../sql/", import.meta.url); const b = new URL(`../seeds/${a}.sql`, import.meta.url)'
 * readPlaces({ file: "a.ts", source }) // => ["../sql/", "../seeds/"]
 * ```
 *
 * @category converting
 */
export const readPlaces = (input: { readonly file: string; readonly source: string }): ReadonlyArray<string> => {
  // Each of the four forms writes it, and most files do not: those are not parsed.
  if (!Str.includes("import.meta")(input.source)) return []
  const { program } = parseSync(input.file, input.source)
  if (!isNode(program)) return []
  return A.flatMap(
    nodesIn({ program, pick: (node) => O.liftPredicate(placesOf(node), A.isReadonlyArrayNonEmpty) }),
    ({ form }) => form
  )
}
