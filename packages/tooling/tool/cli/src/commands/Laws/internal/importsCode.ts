/**
 * The modules one file imports, read from its syntax tree: `import … from "x"`, `export … from "x"`, `import "x"`,
 * `import x = require("x")`, `require("x")`, `import("x")` with a written-out name (a string, or a template with nothing
 * put into it, `import(\`x\`)`), and the type `import("x")` (`typeof import("x")`, `import("x").T`). A pattern over the text would
 * also take the word out of a comment, and an import planted in a test's fixture text for one of the file's own.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"

import { parseSync } from "oxc-parser"

import type { Node } from "./tryCode.ts"
import { children, isNode, nodes, syntaxNodeTypes } from "./tryCode.ts"

const importing = [
  "ImportDeclaration",
  "ExportNamedDeclaration",
  "ExportAllDeclaration",
  "ImportExpression",
  "TSImportType"
]

/** The name a specifier writes out: a string, or a template with nothing put into it (`\`./x.ts\``). */
const writtenOf = (source: Node): O.Option<string> =>
  source.type === "TemplateLiteral"
    ? A.isArray(source["expressions"]) && A.isReadonlyArrayEmpty(source["expressions"])
      ? O.flatMap(A.head(A.isArray(source["quasis"]) ? A.filter(source["quasis"], isNode) : []), (quasi) =>
          O.flatMap(O.liftPredicate(quasi["value"], P.isObject), (value) =>
            O.liftPredicate(value["cooked"], P.isString)
          )
        )
      : O.none()
    : O.liftPredicate(source["value"], P.isString)

/**
 * One import as written: the module it names, whether it is `import type`, which loads nothing, and whether it hands
 * what it names on (`export … from`, `export * from`).
 *
 * @category models
 */
export interface WrittenImport {
  readonly specifier: string
  readonly typeOnly: boolean
  readonly reexport: boolean
}

const reexporting = ["ExportNamedDeclaration", "ExportAllDeclaration"]

/** `import type … from`, `export type … from` and the type `import("x")`: read by the type-checker, never run. */
const isTypeOnly = (node: Node): boolean =>
  node.type === "TSImportType" || node["importKind"] === "type" || node["exportKind"] === "type"

/**
 * Every import or re-export of `source`, in the order written, each with whether it is type-only and whether it is a
 * re-export. An import that
 * marks each name `type` (`import { type A } from "x"`) is not: the module is still loaded.
 *
 * **Example** (Distinguishing a type import from a re-export)
 *
 * ```ts
 * import { readWrittenImports } from "./importsCode.ts"
 *
 * readWrittenImports({ file: "a.ts", source: 'import type { A } from "x"' }) // => [{ specifier: "x", typeOnly: true, reexport: false }]
 * ```
 *
 * @category converting
 */
export const readWrittenImports = (input: {
  readonly file: string
  readonly source: string
}): ReadonlyArray<WrittenImport> => {
  const { program } = parseSync(input.file, input.source)
  if (!isNode(program)) return []
  const found: Array<WrittenImport> = []
  const walk = (node: Node): void => {
    if (A.contains(importing, node.type)) {
      const named = O.liftPredicate(node["source"], isNode).pipe(O.flatMap(writtenOf))
      if (O.isSome(named)) {
        found.push({ specifier: named.value, typeOnly: isTypeOnly(node), reexport: A.contains(reexporting, node.type) })
      }
    }
    // `import x = require("x")`: TypeScript's own form, the module named inside its external reference.
    if (node.type === "TSImportEqualsDeclaration") {
      const required = O.liftPredicate(node["moduleReference"], isNode).pipe(
        O.filter((reference) => reference.type === "TSExternalModuleReference"),
        O.flatMap((reference) => O.liftPredicate(reference["expression"], isNode)),
        O.flatMap((literal) => O.liftPredicate(literal["value"], P.isString))
      )
      if (O.isSome(required)) found.push({ specifier: required.value, typeOnly: isTypeOnly(node), reexport: false })
    }
    // `require("x")`, CommonJS's own call, with one written-out name.
    if (node.type === "CallExpression") {
      const required = O.liftPredicate(node["callee"], isNode).pipe(
        O.filter((callee) => callee.type === syntaxNodeTypes.Identifier && callee["name"] === "require"),
        O.flatMap(() => A.head(nodes(node["arguments"]))),
        O.flatMap(writtenOf)
      )
      if (O.isSome(required)) found.push({ specifier: required.value, typeOnly: false, reexport: false })
    }
    for (const next of children(node)) walk(next)
  }
  walk(program)
  return found
}

/**
 * Every module specifier `source` imports or re-exports, in the order written.
 *
 * **Example** (Every module specifier source imports or re-exports, in the order written)
 *
 * ```ts
 * import { readImports } from "./importsCode.ts"
 *
 * readImports({ file: "a.ts", source: 'import * as A from "effect/Array"' }) // => ["effect/Array"]
 * ```
 *
 * @category converting
 */
export const readImports = (input: { readonly file: string; readonly source: string }): ReadonlyArray<string> =>
  A.map(readWrittenImports(input), (written) => written.specifier)
