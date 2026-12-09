/**
 * What the idiom-rules laws read in a file (goals/idiom-rules, I2 and I3; Benjamin, 2026-11-29). The one thing a
 * reader must not break: both read syntax only, so each place they name is one a person reads once, and neither
 * guesses at a type.
 *
 * **Details**
 *
 * - I2, an emptiness test: a `.length` (or `A.length(…)`, `Str.length(…)`) compared with `0`, or with `1` by `>=` or
 *   `<`, either way round; one negated (`!xs.length`); one that is the test of an `if`, a `?:`, a `while`, a
 *   `do … while` or a `for`, an operand of `&&` or `||`, or the value of `Boolean(…)`; and any `===`, `!==`, `==` or
 *   `!=` with the literal `""`. An optional chain, parentheses, `!`, `as` and `satisfies` around the `.length` count
 *   the same.
 * - I3, a module's header: the first comment in the file, past a hashbang and a tool's directive comments
 *   (a TypeScript directive, `/// <reference …>`, `// oxlint-…`, `// eslint-…`), before any statement. A `//` or a `/* *\/` there is
 *   a break in any file. In a source module, no comment there is a break, and so is a JSDoc block with no
 *   `@packageDocumentation`. A comment after an opening `"use client"` is read as a header written in the wrong
 *   place. A header with no blank line after it is a break too (`docs/standards/imports.md`, IM-2): oxfmt keeps a
 *   comment with the import under it, so the header would move down when its first import does.
 * - ID-3, a native array method `@effect/tsgo` does not flag: a call of `.includes`, `.slice`, `.at`, `.indexOf`,
 *   `.lastIndexOf`, `.sort`, `.reverse` or `.concat` on any value, and `Array.from(…)` or `Array.of(…)`. The string
 *   methods of the same names are refused by the type-check's `preferEffectString` first, so what passes it and still
 *   calls one is a list, a typed array or a class of its own; the law names the place and the type-check settles which.
 *   Only TypeScript is read: the plain `.mjs` scripts are outside the type-check and outside the rule.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import { ConfigFile, TestFile, TypeScriptFile } from "../../../Text.schema.ts"
import type { ListedSource } from "./listed.ts"
import { nodesOf } from "./shapesCode.ts"
import type { Node } from "./tryCode.ts"
import { isNode, nodes, stringValueOf, syntaxNodeTypes } from "./tryCode.ts"
import { isVendoredUi } from "./uiPackages.ts"

/** What `.length` is compared with to test for emptiness: every comparison. */
const comparisons: ReadonlyArray<string> = ["===", "!==", "==", "!=", ">", "<", ">=", "<="]

/** What `""` is compared with to test for emptiness: the equalities. */
const equalities: ReadonlyArray<string> = ["===", "!==", "==", "!="]

/** The Effect modules whose `length` reads a list's or a text's length, under the names `imports:check` fixes. */
const lengthModules: ReadonlyArray<string> = ["A", "Str"]

/**
 * What a value is under parentheses, an optional chain, `!`, `as` or `satisfies`.
 *
 * **Example** (Reading the underlying expression of a parenthesized node)
 *
 * ```ts
 * import { bare } from "./idiomsCode.ts"
 *
 * const id = { type: "Identifier", name: "rows", start: 1, end: 5 }
 * bare({ type: "ParenthesizedExpression", start: 0, end: 6, expression: id }) // => id
 * ```
 *
 * @category getters
 */
export const bare = (node: unknown): unknown =>
  isNode(node) &&
  (node.type === "ParenthesizedExpression" ||
    node.type === "ChainExpression" ||
    node.type === "TSNonNullExpression" ||
    node.type === "TSAsExpression" ||
    node.type === "TSSatisfiesExpression")
    ? bare(node["expression"])
    : node

/**
 * Whether a node is an identifier with one of `names`.
 *
 * @category predicates
 */
export const isNamed: {
  /**
   * Data-last. Matching a name only on an identifier node.
   *
   * **Example** (Matching a name only on an identifier node)
   *
   * ```ts
   * import { isNamed } from "./idiomsCode.ts"
   *
   * isNamed(["A", "Str"])({ type: "Identifier", name: "A", start: 0, end: 1 }) // => true
   * isNamed(["A", "Str"])({ type: "Literal", value: "A", start: 0, end: 3 }) // => false
   * ```
   */
  (names: ReadonlyArray<string>): (node: unknown) => boolean
  /**
   * Data-first. Matching a name only on an identifier node.
   *
   * **Example** (Matching a name only on an identifier node)
   *
   * ```ts
   * import { isNamed } from "./idiomsCode.ts"
   *
   * isNamed({ type: "Identifier", name: "A", start: 0, end: 1 }, ["A", "Str"]) // => true
   * isNamed({ type: "Literal", value: "A", start: 0, end: 3 }, ["A", "Str"]) // => false
   * ```
   */
  (node: unknown, names: ReadonlyArray<string>): boolean
} = dual(
  2,
  (node: unknown, names: ReadonlyArray<string>): boolean =>
    isNode(node) &&
    node.type === syntaxNodeTypes.Identifier &&
    P.isString(node["name"]) &&
    A.contains(names, node["name"])
)

/** Whether a value reads a length: `xs.length`, `xs?.length`, `A.length(xs)` or `Str.length(s)`. */
const readsLength = (value: unknown): boolean => {
  const node = bare(value)
  if (!isNode(node)) return false
  if (node.type === "MemberExpression") return node["computed"] !== true && isNamed(node["property"], ["length"])
  return node.type === "CallExpression" && callsLength(bare(node["callee"]))
}

/** Whether a callee is the length function of `effect/Array` or `effect/String`: `A.length`, `Str.length`. */
const callsLength = (callee: unknown): boolean =>
  isNode(callee) &&
  callee.type === "MemberExpression" &&
  isNamed(callee["object"], lengthModules) &&
  isNamed(callee["property"], ["length"])

const isNumber: {
  (number: number): (value: unknown) => boolean
  (value: unknown, number: number): boolean
} = dual(2, (value: unknown, number: number): boolean => {
  const node = bare(value)
  return isNode(node) && node.type === syntaxNodeTypes.Literal && node["value"] === number
})

const isEmptyText = (value: unknown): boolean => {
  const node = bare(value)
  return isNode(node) && node.type === syntaxNodeTypes.Literal && O.exists(stringValueOf(node), Str.isEmpty)
}

const operatorOf = (node: Node): string => (P.isString(node["operator"]) ? node["operator"] : "")

/** Whether a comparison tests a length against zero, or against one by `>=` or `<`, either way round. */
const comparesLength = (node: Node): boolean => {
  const operator = operatorOf(node)
  const left = node["left"]
  const right = node["right"]
  if (!A.contains(comparisons, operator)) return false
  return (
    lengthAgainst({ length: left, number: right, bound: 0 }) ||
    lengthAgainst({ length: right, number: left, bound: 0 }) ||
    (lengthAgainst({ length: left, number: right, bound: 1 }) && A.contains([">=", "<"], operator)) ||
    (lengthAgainst({ length: right, number: left, bound: 1 }) && A.contains(["<=", ">"], operator))
  )
}

/** Whether one side of a comparison reads a length and the other is the given number. */
const lengthAgainst = ({
  length,
  number,
  bound
}: {
  readonly length: unknown
  readonly number: unknown
  readonly bound: number
}): boolean => readsLength(length) && isNumber(number, bound)

/** The values a node uses as a condition: a statement's or a `?:`'s test, `&&` and `||` operands, `Boolean(…)`. */
const conditionsOf = (node: Node): ReadonlyArray<unknown> =>
  Match.value(node.type).pipe(
    Match.whenOr("IfStatement", "ConditionalExpression", "WhileStatement", "DoWhileStatement", "ForStatement", () => [
      node["test"]
    ]),
    Match.when("LogicalExpression", () =>
      operatorOf(node) === "&&" || operatorOf(node) === "||" ? [node["left"], node["right"]] : []
    ),
    Match.when("CallExpression", () =>
      isNamed(bare(node["callee"]), ["Boolean"]) && A.isArray(node["arguments"]) ? A.take(node["arguments"], 1) : []
    ),
    Match.orElse(() => [])
  )

/**
 * The offsets of every emptiness test in a file's tree that is not a predicate of `effect/Array` or `effect/String`
 * (I2).
 *
 * **Example** (Locating length and empty-string comparisons)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import * as O from "effect/Option"
 * import { parsedAs } from "./tryCode.ts"
 * import { emptinessTests } from "./idiomsCode.ts"
 *
 * const file = "sample.ts"
 * const source = "const empty = rows.length === 0; const named = name !== \"\";"
 * const parsed = parsedAs({ file, source })
 * const program = O.getOrThrow(parsed.program)
 * const offsets = new Set(emptinessTests(program))
 * offsets.has(O.getOrThrow(Str.indexOf("rows")(source))) && offsets.has(O.getOrThrow(Str.lastIndexOf("name")(source))) // => true
 * offsets.size // => 2
 * ```
 *
 * @category getters
 */
export const emptinessTests = (program: Node): ReadonlyArray<number> => A.flatMap(nodesOf(program), emptinessTestsAt)

/** Whether a comparison tests text against the empty string by equality. */
const comparesEmptyText = (node: Node): boolean =>
  A.contains(equalities, operatorOf(node)) && (isEmptyText(node["left"]) || isEmptyText(node["right"]))

/** The offset of a condition that tests a length for truth, if it does. */
const lengthCondition = (condition: unknown): ReadonlyArray<number> => {
  const tested = bare(condition)
  return isNode(tested) && readsLength(tested) ? [tested.start] : []
}

/** The emptiness tests one node of the tree makes: a comparison, a `!` of a length, or a length as a condition. */
const emptinessTestsAt = (node: Node): ReadonlyArray<number> => {
  if (node.type === "BinaryExpression") return comparesLength(node) || comparesEmptyText(node) ? [node.start] : []
  if (node.type === "UnaryExpression")
    return operatorOf(node) === "!" && readsLength(node["argument"]) ? [node.start] : []
  return A.flatMap(conditionsOf(node), lengthCondition)
}

/** The array methods `preferEffectArray` leaves alone, each with its `effect/Array` twin. */
const nativeArrayMethods: ReadonlyArray<string> = [
  "includes",
  "slice",
  "at",
  "indexOf",
  "lastIndexOf",
  "sort",
  "reverse",
  "concat"
]

/** The constructors of the global `Array` the law refuses: `Array.from` and `Array.of`. */
const nativeArrayStatics: ReadonlyArray<string> = ["from", "of"]

/** A TypeScript file, the only kind ID-3 reads: the `.mjs` scripts are outside the type-check. */

/**
 * The offsets of every call of a native array method `@effect/tsgo` does not flag (ID-3): `xs.includes(x)`,
 * `xs.slice(…)`, `xs.at(i)`, `xs.indexOf(x)`, `xs.lastIndexOf(x)`, `xs.sort(…)`, `xs.reverse()`, `xs.concat(ys)`,
 * `Array.from(…)` and `Array.of(…)`, through an optional chain too. A computed member (`xs["at"]`), a call on a
 * namespace import (`A.sort(…)`, `Str.slice(…)`) and a tagged union's guard (`X.guards.sort(change)`) are not read.
 *
 * @category getters
 */
export const nativeArrayCalls: {
  /**
   * Data-last. Locating a native array membership call.
   *
   * **Example** (Locating a native array membership call)
   *
   * ```ts
   * import * as Str from "effect/String"
   * import * as O from "effect/Option"
   * import { parsedAs } from "./tryCode.ts"
   * import { nativeArrayCalls } from "./idiomsCode.ts"
   *
   * const file = "sample.ts"
   * const source = "const kept = xs.includes(x)"
   * const parsed = parsedAs({ file, source })
   * const program = O.getOrThrow(parsed.program)
   * nativeArrayCalls({ file, source, comments: parsed.comments })(program) // => [O.getOrThrow(Str.indexOf("xs")(source))]
   * ```
   */
  (read: ListedSource): (program: Node) => ReadonlyArray<number>
  /**
   * Data-first. Locating a native array membership call.
   *
   * **Example** (Locating a native array membership call)
   *
   * ```ts
   * import * as Str from "effect/String"
   * import * as O from "effect/Option"
   * import { parsedAs } from "./tryCode.ts"
   * import { nativeArrayCalls } from "./idiomsCode.ts"
   *
   * const file = "sample.ts"
   * const source = "const kept = xs.includes(x)"
   * const parsed = parsedAs({ file, source })
   * const program = O.getOrThrow(parsed.program)
   * nativeArrayCalls(program, { file, source, comments: parsed.comments }) // => [O.getOrThrow(Str.indexOf("xs")(source))]
   * ```
   */
  (program: Node, read: ListedSource): ReadonlyArray<number>
} = dual(2, (program: Node, read: ListedSource): ReadonlyArray<number> => {
  if (!TypeScriptFile.is(read.file)) return []
  const modules = namespaceImports(program)
  return A.flatMap(nodesOf(program), (node): ReadonlyArray<number> =>
    A.some(memberCallees(node), (callee) => isNativeArrayMember(callee, modules)) ? [node.start] : []
  )
})

/** A call's callee when it is a plain member (`x.name`, `x?.name`), none for a computed one or any other node. */
const memberCallees = (node: Node): ReadonlyArray<Node> => {
  if (node.type !== "CallExpression") return []
  const callee = bare(node["callee"])
  return isNode(callee) && callee.type === "MemberExpression" && callee["computed"] !== true ? [callee] : []
}

/** A member ID-3 refuses: one of the list methods on a value, or `Array.from`/`Array.of`; never a module's function. */
const isNativeArrayMember: {
  (modules: ReadonlyArray<string>): (callee: Node) => boolean
  (callee: Node, modules: ReadonlyArray<string>): boolean
} = dual(2, (callee: Node, modules: ReadonlyArray<string>): boolean => {
  const property = callee["property"]
  const object = bare(callee["object"])
  if (isNamed(object, modules) || isGuards(object)) return false
  return isNamed(property, nativeArrayMethods) || (isNamed(property, nativeArrayStatics) && isNamed(object, ["Array"]))
})

/** `X.guards`: a tagged union's guards, keyed by its case names, so `X.guards.sort(…)` tests for the `sort` case. */
const isGuards = (object: unknown): boolean =>
  isNode(object) &&
  object.type === "MemberExpression" &&
  object["computed"] !== true &&
  isNamed(object["property"], ["guards"])

/** The name a namespace specifier binds (`* as X`), or none for any other specifier. */
const namespaceName = (specifier: Node): ReadonlyArray<string> => {
  const local = specifier["local"]
  return specifier.type === "ImportNamespaceSpecifier" && isNode(local) && P.isString(local["name"])
    ? [local["name"]]
    : []
}

/** The names a file's `import * as X from "…"` binds: a call on one is a module's function, never a method. */
const namespaceImports = (program: Node): ReadonlyArray<string> =>
  A.flatMap(nodes(program["body"]), (statement) =>
    statement.type === "ImportDeclaration" ? A.flatMap(nodes(statement["specifiers"]), namespaceName) : []
  )

/**
 * One comment of a file, as `oxc-parser` gives it.
 *
 * **Details**
 *
 * `type` is `Line` for a `//` comment and `Block` for a `/* *\/` one. `value` is the text between the markers, the
 * line end left out. `start` and `end` are offsets into the text that was parsed, `end` the offset after the comment.
 *
 * @category models
 */
export interface SourceComment {
  /** `Line` or `Block`. */
  readonly type: string
  /** The text between the markers. */
  readonly value: string
  /** Where the comment starts. */
  readonly start: number
  /** The offset after its last character. */
  readonly end: number
}

const asComment = (value: unknown): O.Option<SourceComment> =>
  P.isObject(value) &&
  P.isString(value["type"]) &&
  P.isString(value["value"]) &&
  P.isNumber(value["start"]) &&
  P.isNumber(value["end"])
    ? O.some({ type: value["type"], value: value["value"], start: value["start"], end: value["end"] })
    : O.none()

/**
 * Every comment the parser gave for a file, in the order of the source.
 *
 * **Example** (Reading a file's comments in order)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { commentsOf } from "./idiomsCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const file = "a.ts"
 * const source = "// a\n/* b *\/\nexport {}"
 * const parsed = parsedAs({ file, source })
 * A.map(commentsOf({ file, source, comments: parsed.comments }), (comment) => comment.type) // => ["Line", "Block"]
 * ```
 *
 * @category getters
 */
export const commentsOf = (read: ListedSource): ReadonlyArray<SourceComment> =>
  A.sort(
    A.filterMap(read.comments, Filter.fromPredicateOption(asComment)),
    Order.mapInput(Order.Number, (comment: SourceComment) => comment.start)
  )

/**
 * Whether a comment is a tool's directive, which may come before a header: a TypeScript directive,
 * `/// <reference …>`, `// oxlint-…`, `// eslint-…`.
 *
 * **Example** (Telling a TypeScript directive from a plain comment)
 *
 * ```ts
 * import { isToolDirective } from "./idiomsCode.ts"
 *
 * isToolDirective({ type: "Line", value: " @ts-nocheck", start: 0, end: 14 }) // => true
 * isToolDirective({ type: "Line", value: " The module.", start: 0, end: 14 }) // => false
 * ```
 *
 * @category predicates
 */
export const isToolDirective = (comment: SourceComment): boolean =>
  /^\s*(?:@ts-|oxlint-|eslint-)/.test(comment.value) ||
  (comment.type === "Line" && /^\/\s*<(?:reference|amd-module)\b/.test(comment.value))

/**
 * Whether a comment is a JSDoc block: `/** … *\/`.
 *
 * **Example** (Telling a JSDoc block from a plain block)
 *
 * ```ts
 * import { isJsDoc } from "./idiomsCode.ts"
 *
 * isJsDoc({ type: "Block", value: "* A doc. ", start: 0, end: 13 }) // => true
 * isJsDoc({ type: "Block", value: " A note. ", start: 0, end: 13 }) // => false
 * ```
 *
 * @category predicates
 */
export const isJsDoc = (comment: SourceComment): boolean =>
  comment.type === syntaxNodeTypes.Block && Str.startsWith("*")(comment.value)

/**
 * Whether a comment is a header in I3's form: a JSDoc block closed by `@packageDocumentation`.
 *
 * **Example** (Telling a module header from a declaration's doc)
 *
 * ```ts
 * import { isHeader } from "./idiomsCode.ts"
 *
 * isHeader({ type: "Block", value: "* A lead.\n * @packageDocumentation ", start: 0, end: 40 }) // => true
 * isHeader({ type: "Block", value: "* A doc. ", start: 0, end: 13 }) // => false
 * ```
 *
 * @category predicates
 */
export const isHeader = (comment: SourceComment): boolean =>
  isJsDoc(comment) && /@packageDocumentation\b/.test(comment.value)

/** Whether a statement is a directive, such as `"use client"`. */
const isDirectiveStatement = (statement: Node): boolean => P.isString(statement["directive"])

/**
 * Where a test, by its path from the root, is: a `test/` or `tests/` folder, or a `.test.` or `.spec.` file.
 *
 * **Example** (Identifying a package test file)
 *
 * ```ts
 * import { isTest } from "./idiomsCode.ts"
 *
 * isTest("packages/client/test/SayError.test.ts") // => true
 * ```
 *
 * @category predicates
 */
export const isTest = TestFile.is

/** A tool's configuration file: `vite.config.ts`, `vitest.config.ts`, `oxlint.config.ts` and the like. */

/**
 * Whether a file is one of our own source modules, which must open with a header (I3): not a test, a config file or
 * a vendored ui component, each of which may go without one.
 *
 * **Example** (Identifying a source module in a domain package)
 *
 * ```ts
 * import { isSourceModule } from "./idiomsCode.ts"
 *
 * isSourceModule("packages/catalog/domain/src/Import/Imports.handler.ts") // => true
 * ```
 *
 * @category predicates
 */
export const isSourceModule = (file: string): boolean => !isTest(file) && !ConfigFile.is(file) && !isVendoredUi(file)

/**
 * The offset of a file's header that breaks I3, of its first line when a source module has none, or of the header's
 * end when no blank line follows it (IM-2).
 *
 * @category getters
 */
export const headersBroken: {
  /**
   * Data-last. Finding a plain comment in place of a module header.
   *
   * **Example** (Finding a plain comment in place of a module header)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { parsedAs } from "./tryCode.ts"
   * import { headersBroken } from "./idiomsCode.ts"
   *
   * const file = "sample.ts"
   * const source = "// a\nexport {}"
   * const parsed = parsedAs({ file, source })
   * const program = O.getOrThrow(parsed.program)
   * headersBroken({ file, source, comments: parsed.comments })(program) // => [0]
   * ```
   */
  (read: ListedSource): (program: Node) => ReadonlyArray<number>
  /**
   * Data-first. Finding a plain comment in place of a module header.
   *
   * **Example** (Finding a plain comment in place of a module header)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { parsedAs } from "./tryCode.ts"
   * import { headersBroken } from "./idiomsCode.ts"
   *
   * const file = "sample.ts"
   * const source = "// a\nexport {}"
   * const parsed = parsedAs({ file, source })
   * const program = O.getOrThrow(parsed.program)
   * headersBroken(program, { file, source, comments: parsed.comments }) // => [0]
   * ```
   */
  (program: Node, read: ListedSource): ReadonlyArray<number>
} = dual(2, (program: Node, read: ListedSource): ReadonlyArray<number> => {
  const { statements, before, firstStatement } = headerFacts({ program, read })
  const source = isSourceModule(read.file)
  return O.match(A.head(before(firstStatement)), {
    onSome: (opening) =>
      isHeader(opening) ? blankAfter(opening, read.source) : !source && isJsDoc(opening) ? [] : [opening.start],
    onNone: () => misplacedHeader({ statements, comments: before, firstStatement, source, length: read.source.length })
  })
})

/** What I3 reads of a file: its statements, its comments before an offset (no tool's directive), its first statement. */
interface HeaderFacts {
  readonly statements: ReadonlyArray<Node>
  readonly before: (at: number) => ReadonlyArray<SourceComment>
  readonly firstStatement: number
}

/** What I3 reads of a file, read once for the law and for the header it names. */
const headerFacts = (file: { readonly program: Node; readonly read: ListedSource }): HeaderFacts => {
  const statements = A.isArray(file.program["body"]) ? A.filter(file.program["body"], isNode) : []
  const comments = A.filter(commentsOf(file.read), (comment) => !isToolDirective(comment))
  const before = (at: number) => A.filter(comments, (comment) => comment.start < at)
  const firstStatement = O.match(A.head(statements), { onNone: () => file.read.source.length, onSome: (s) => s.start })
  return { statements, before, firstStatement }
}

/**
 * The comment I3 reads as a file's header: the first before the first statement, past a hashbang and the tool's
 * directive comments; none when no comment comes before the first statement.
 *
 * **Example** (Reading the header past a TypeScript directive)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { openingComment } from "./idiomsCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const file = "a.ts"
 * const source = "// @ts-nocheck\n// The module.\n\nexport {}"
 * const parsed = parsedAs({ file, source })
 * const read = { file, source, comments: parsed.comments }
 * O.map(openingComment({ program: O.getOrThrow(parsed.program), read }), (comment) => comment.value) // => O.some(" The module.")
 * ```
 *
 * @category getters
 */
export const openingComment = (file: {
  readonly program: Node
  readonly read: ListedSource
}): O.Option<SourceComment> => {
  const { before, firstStatement } = headerFacts(file)
  return A.head(before(firstStatement))
}

/**
 * Whether a blank line follows an offset of a text, or only white space does (IM-2).
 *
 * **Example** (Telling a header a blank line follows)
 *
 * ```ts
 * import { followedByBlank } from "./idiomsCode.ts"
 *
 * followedByBlank({ source: "// a\n\nexport {}", end: 4 }) // => true
 * followedByBlank({ source: "// a\nexport {}", end: 4 }) // => false
 * ```
 *
 * @category predicates
 */
export const followedByBlank = (at: { readonly source: string; readonly end: number }): boolean => {
  const rest = Str.slice(at.end)(at.source)
  return Str.isEmpty(Str.trim(rest)) || /^[ \t]*\r?\n[ \t]*\r?\n/.test(rest)
}

/** A header's end, when the line after it is not blank and the file goes on (IM-2). */
const blankAfter: {
  (source: string): (header: SourceComment) => ReadonlyArray<number>
  (header: SourceComment, source: string): ReadonlyArray<number>
} = dual(2, (header: SourceComment, source: string): ReadonlyArray<number> => {
  const end = header.start + Str.length(header.value) + 4
  return followedByBlank({ source, end }) ? [] : [end]
})

/** No comment before the first statement: one that follows an opening "use client" is a header in the wrong place. */
const misplacedHeader = (file: {
  readonly statements: ReadonlyArray<Node>
  readonly comments: (at: number) => ReadonlyArray<SourceComment>
  readonly firstStatement: number
  readonly source: boolean
  readonly length: number
}): ReadonlyArray<number> => {
  const { statements, comments: before, firstStatement, source } = file
  const directives = A.takeWhile(statements, isDirectiveStatement)
  const afterDirectives = O.match(A.get(statements, A.length(directives)), {
    onNone: () => file.length,
    onSome: (s) => s.start
  })
  const misplaced = A.head(
    A.filter(
      before(afterDirectives),
      (comment) => A.isReadonlyArrayNonEmpty(directives) && comment.start >= firstStatement
    )
  )
  return O.match(misplaced, {
    onNone: () => (source ? [0] : []),
    onSome: (comment) => (source || isHeader(comment) || !isJsDoc(comment) ? [comment.start] : [])
  })
}
