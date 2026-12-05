/**
 * What one file declares for the whole program it is type-checked in, read from its syntax tree and its comments: the
 * modules it names in `declare module "x"` (an ambient module, or an augmentation of one), whether it declares
 * anything global (a `declare global` block, or any statement of a file with no `import` or `export`, which is a
 * script and puts what it declares in the global scope), and the files its `/// <reference path="…" />` lines pull in. A declaration written inside a
 * test's fixture text is a string, not a declaration, and is not read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import { parseSync } from "oxc-parser"

import type { Node } from "./tryCode.ts"
import { child, children, isNode, nodes, stringValueOf } from "./tryCode.ts"

/** What a file declares for every file of its program. */
export interface ProgramDeclarations {
  /** The names in its `declare module "x"` blocks, as written: `*?raw`, `effect/Schema`. */
  readonly modules: ReadonlyArray<string>
  /** Whether it declares anything global: a `declare global` block, or a statement of a script. */
  readonly global: boolean
  /** The paths of its `/// <reference path="…" />` lines, as written. */
  readonly references: ReadonlyArray<string>
}

const moduleDeclarations = (node: Node): ReadonlyArray<Node> =>
  A.appendAll(
    node.type === "TSModuleDeclaration" ? A.of(node) : A.empty<Node>(),
    A.flatMap(children(node), moduleDeclarations)
  )

/** `declare module "x"`: the one statement of a script that declares nothing global. */
const namesAModule = (statement: Node): boolean =>
  statement.type === "TSModuleDeclaration" && O.isSome(O.flatMap(child(statement, "id"), stringValueOf))

/** `/ <reference path="x" />`: a line comment's text after its two slashes. */
const referencePattern = /^\/\s*<reference\s+path\s*=\s*["']([^"']+)["']\s*\/>\s*$/

const referenceOf = (comment: unknown): O.Option<string> =>
  O.liftPredicate(comment, P.isObject).pipe(
    O.filter((line) => line["type"] === "Line"),
    O.flatMap((line) => O.liftPredicate(line["value"], P.isString)),
    O.flatMap((text) => O.fromNullishOr(referencePattern.exec(text))),
    O.flatMap((match) => O.fromNullishOr(match[1]))
  )

/**
 * The modules `source` declares, whether it declares a global, and the files it references.
 *
 * @example readDeclarations({ file: "raw.d.ts", source: 'declare module "*?raw" { const t: string; export default t }' }) // { modules: ["*?raw"], global: false, references: [] }
 */
export const readDeclarations = (input: { readonly file: string; readonly source: string }): ProgramDeclarations => {
  const parsed = parseSync(input.file, input.source)
  const declared = isNode(parsed.program) ? moduleDeclarations(parsed.program) : A.empty<Node>()
  const statements = isNode(parsed.program) ? nodes(parsed.program["body"]) : A.empty<Node>()
  const script = !parsed.module.hasModuleSyntax && A.some(statements, P.not(namesAModule))
  return {
    modules: A.getSomes(
      A.map(declared, (node) => (node["kind"] === "global" ? O.none() : O.flatMap(child(node, "id"), stringValueOf)))
    ),
    global: script || A.some(declared, (node) => node["kind"] === "global"),
    references: A.getSomes(A.map(A.isArray(parsed.comments) ? parsed.comments : [], referenceOf))
  }
}

/**
 * Whether a specifier is answered by a `declare module` name: the same text, or a name with one `*` whose two sides start
 * and end the specifier, as TypeScript matches an ambient module's pattern.
 *
 * @example answeredBy("../fixtures/a.ttl?raw", "*?raw") // true
 */
export const answeredBy: {
  (declared: string): (specifier: string) => boolean
  (specifier: string, declared: string): boolean
} = dual(2, (specifier: string, declared: string): boolean => {
  const [before = "", after] = Str.split("*")(declared)
  return after === undefined
    ? declared === specifier
    : specifier.length >= before.length + after.length &&
        Str.startsWith(before)(specifier) &&
        Str.endsWith(after)(specifier)
})
