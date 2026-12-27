/**
 * The declaration files of installed packages, parsed without their documentation comments. A pass over the workspace
 * reads tens of thousands of them for their types, and next to none for what their comments say.
 *
 * **Details**
 *
 * - A comment is still found when one is asked for: a dual can be typed with the signatures of an installed package,
 *   and their blocks are then its own. The file is parsed a second time, with its comments, the first time that
 *   happens.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { ts } from "ts-morph"

/**
 * Whether a file is a declaration of an installed package or of the compiler's own library.
 *
 * @category predicates
 */
export const isInstalledDeclaration = (file: string): boolean =>
  Str.includes("/node_modules/")(file) && /\.d\.[cm]?ts$/.test(file)

const modes = new WeakMap<ts.SourceFile, ts.CreateSourceFileOptions>()

const commented = new WeakMap<ts.SourceFile, ts.SourceFile>()

/**
 * An installed declaration file parsed without its comments. Its nodes have no parents until the compiler binds it.
 *
 * @category converting
 */
export const parseInstalled = (input: {
  readonly fileName: string
  readonly text: string
  readonly mode: ts.ScriptTarget | ts.CreateSourceFileOptions
}): ts.SourceFile => {
  const { fileName, text, mode } = input
  const options = typeof mode === "number" ? { languageVersion: mode } : mode
  const parsed = ts.createSourceFile(fileName, text, {
    ...options,
    jsDocParsingMode: ts.JSDocParsingMode.ParseNone
  })
  modes.set(parsed, options)
  return parsed
}

const withComments = (file: ts.SourceFile): O.Option<ts.SourceFile> =>
  O.map(O.fromNullishOr(modes.get(file)), (options) => {
    const known = commented.get(file)
    if (known !== undefined) return known
    const mode = { ...options, jsDocParsingMode: ts.JSDocParsingMode.ParseAll }
    const parsed = ts.createSourceFile(file.fileName, file.text, mode, true)
    commented.set(file, parsed)
    return parsed
  })

const holds = (outer: ts.Node) => (inner: ts.Node) => outer.pos <= inner.pos && inner.end <= outer.end

/** The node of the same kind at the same place in another parse of its file. */
const sameNode =
  (node: ts.Node) =>
  (within: ts.Node): O.Option<ts.Node> =>
    within.kind === node.kind && within.pos === node.pos && within.end === node.end
      ? O.some(within)
      : O.flatMap(
          O.fromNullishOr(ts.forEachChild(within, (child) => (holds(child)(node) ? child : undefined))),
          sameNode(node)
        )

/**
 * The documentation blocks a node carries, first to last, read from a second parse of its file when the first left
 * them out.
 *
 * @category getters
 */
export const docBlocksOf = (node: ts.Node): ReadonlyArray<ts.JSDoc> => {
  const read = withComments(node.getSourceFile()).pipe(
    O.flatMap(sameNode(node)),
    O.getOrElse(() => node)
  )
  return A.filter(ts.getJSDocCommentsAndTags(read), ts.isJSDoc)
}
