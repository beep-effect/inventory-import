/**
 * The `throw` statements of one file, and where it imports the one helper that may throw (`@beep/test-throw`): in its
 * code, read from the syntax tree, and in the code examples of its doc comments, each parsed on its own or, when it
 * does not parse as a module, scanned with the code's strings, regular expressions and comments skipped. The reading
 * is the `try` law's (`tryCode.ts`, `readStatements`), with its budget: a file the parser cannot survive is refused at
 * the place being read, never passed in silence.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../../internal/identity.ts"
import type { Node, Statement, StatementsRead } from "./tryCode.ts"
import { isNode, nodesIn, readStatements, wordsOf } from "./tryCode.ts"

/**
 * The package whose one function holds the one `throw` a test double may need.
 *
 * @category constants
 */
export const throwHelper = "@beep/test-throw"

/**
 * The statement or helper reference found by the throw scanner
 *
 * **Details**
 *
 * What is found: a `throw` statement, or a module that names the helper (an import, a re-export, an `import()`).
 *
 * @see {@link ThrowForm.Encoded} for the input alternatives `"Throw"` and `"Helper"`
 * @category models
 */
export const ThrowForm = LiteralKit(["Throw", "Helper"]).pipe(
  $I.annotate("ThrowForm", { description: "The statement or helper reference found by the throw scanner" })
)
export type ThrowForm = typeof ThrowForm.Type
export declare namespace ThrowForm {
  /**
   * The encoded value of `ThrowForm`, written out.
   *
   * @see {@link ThrowForm} for the schema that distinguishes the cases `"Throw"` and `"Helper"`
   * @category models
   */
  export type Encoded = "Throw" | "Helper"
}

/** The nodes that name a module they read from. */
const moduleReaders: ReadonlyArray<string> = [
  "ImportDeclaration",
  "ExportAllDeclaration",
  "ExportNamedDeclaration",
  "ImportExpression"
]

/** Whether a node names `throwHelper` as the module it reads from. */
const namesHelper = (node: Node): boolean => {
  const source = node["source"]
  return (
    A.contains(moduleReaders, node.type) &&
    isNode(source) &&
    P.isString(source["value"]) &&
    (source["value"] === throwHelper || Str.startsWith(`${throwHelper}/`)(source["value"]))
  )
}

const inTree = (program: Node): ReadonlyArray<Statement<ThrowForm>> =>
  nodesIn({
    program,
    pick: (node): O.Option<ThrowForm> =>
      node.type === "ThrowStatement"
        ? O.some(ThrowForm.Enum.Throw)
        : namesHelper(node)
          ? O.some(ThrowForm.Enum.Helper)
          : O.none()
  })

/** In example code that does not parse: the word `throw`, not a member's name (`generator.throw`). */
const inScan = (code: string): ReadonlyArray<Statement<ThrowForm>> =>
  A.fromIterable(
    Iterable.flatMap(wordsOf(code), ({ at, before, word }) =>
      word === "throw" && before !== "." ? [{ at, form: ThrowForm.Enum.Throw }] : []
    )
  )

/**
 * Every `throw` statement of `source` and every place it names the helper, in its code and in its doc comments'
 * examples, or where and why it was not read.
 *
 * **Example** (Locating a thrown exception in source)
 *
 * ```ts
 * import { LawRead } from "./budget.ts"
 * import { readThrow } from "./throwCode.ts"
 *
 * const report = readThrow({ file: "Root.ts", source: 'throw new Error("no root")' })
 * const findings = LawRead.$is("Read")(report) ? report.found : []
 * findings // => [{ line: 1, form: "Throw", inExample: false }]
 * ```
 *
 * @category getters
 */
export const readThrow = (input: { readonly file: string; readonly source: string }): StatementsRead<ThrowForm> =>
  readStatements({ ...input, find: { inTree, inScan } })
