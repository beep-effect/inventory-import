/**
 * The `try` statements of one file: in its code, read from the syntax tree, and in the code examples of its doc
 * comments (an `@example`, or a fenced block of code), each parsed on its own, or, when it does not parse as a
 * module, scanned with the code's strings, regular expressions and comments skipped. The reading is shared
 * (`readStatements`): the `throw` law (`throwCode.ts`) reads its statements the same way. It ends on any input: the scan
 * before parsing (`budget.ts`) refuses what the parser cannot survive; the walk keeps its own list, so no file nests
 * it past the stack, and visits each node once; the fragment scan moves forward at every turn. So it takes no step
 * budget: its work grows with the file's length and no faster. A file, or an example, that the scan or the parser
 * refuses is refused at the place being read: never passed in silence.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Filter from "effect/Filter"
import { dual, identity } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { parseSync } from "oxc-parser"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../../internal/identity.ts"
import type { Stopped } from "./budget.ts"
import { LawRead, Unread, parseFailure, unreadable } from "./budget.ts"
import { linesOf } from "./lines.ts"

/**
 * A node of the syntax tree.
 *
 * @category models
 */
export type Node = R.ReadonlyRecord<string, unknown> & {
  readonly type: string
  readonly start: number
  readonly end: number
}

/**
 * Whether a value is a node of the syntax tree.
 *
 * @category predicates
 */
export const isNode = (value: unknown): value is Node =>
  P.isObject(value) && P.isString(value["type"]) && P.isNumber(value["start"]) && P.isNumber(value["end"])
/**
 * The name of an identifier or identifier-name node, if its name is a string.
 *
 * @category getters
 */
export const identifierName = (node: unknown): O.Option<string> =>
  isNode(node) &&
  (node.type === syntaxNodeTypes.Identifier || node.type === "IdentifierName") &&
  P.isString(node["name"])
    ? O.some(node["name"])
    : O.none()

/**
 * The nodes of a field that holds a list; none for anything else.
 *
 * @category getters
 */
export const nodes = (value: unknown): ReadonlyArray<Node> => (A.isArray(value) ? A.filter(value, isNode) : [])
/**
 * The node under one key, if it holds one.
 *
 * @category getters
 */
export const child: {
  /**
   * Data-last. Ignoring a scalar property when looking for a child node.
   *
   * **Example** (Ignoring a scalar property when looking for a child node)
   *
   * ```ts
   * import { child } from "./tryCode.ts"
   * import * as O from "effect/Option"
   *
   * const name = { type: "Identifier", name: "sku", start: 0, end: 3 }
   *
   * O.isNone(child("name")(name)) // => true
   * ```
   */
  (key: string): (node: Node) => O.Option<Node>
  /**
   * Data-first. Reading the callee of a call expression.
   *
   * **Example** (Reading the callee of a call expression)
   *
   * ```ts
   * import { child } from "./tryCode.ts"
   * import * as O from "effect/Option"
   *
   * const name = { type: "Identifier", name: "sku", start: 0, end: 3 }
   * const call = { type: "CallExpression", start: 0, end: 5, callee: name, arguments: [] }
   *
   * O.map(child(call, "callee"), (node) => node.type) // => O.some("Identifier")
   * ```
   */
  (node: Node, key: string): O.Option<Node>
} = dual(2, (node: Node, key: string): O.Option<Node> => O.liftPredicate(node[key], isNode))
/**
 * The string in a syntax record's named field, including an empty string.
 *
 * @category getters
 */
export const stringField: {
  /**
   * Data-last. Reading a string from a syntax record without source offsets.
   *
   * **Example** (Reading an empty string literal)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { stringField } from "./tryCode.ts"
   *
   * stringField("value")({ type: "Literal", value: "" }) // => O.some("")
   * ```
   */
  (key: string): (node: R.ReadonlyRecord<string, unknown>) => O.Option<string>
  /**
   * Data-first. Ignoring a numeric literal when looking for text.
   *
   * **Example** (Reading a numeric literal as text)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { stringField } from "./tryCode.ts"
   *
   * stringField({ type: "Literal", value: 3 }, "value") // => O.none()
   * ```
   */
  (node: R.ReadonlyRecord<string, unknown>, key: string): O.Option<string>
} = dual(2, (node: R.ReadonlyRecord<string, unknown>, key: string): O.Option<string> =>
  O.liftPredicate(node[key], P.isString)
)

/**
 * The string in one field of the node under one key: `childString(node, "id", "name")` is the name of a
 * declaration's identifier.
 *
 * @category getters
 */
export const childString: {
  /**
   * Data-last: the key and the field first, for a pipe.
   *
   * **Example** (Reading a declaration's name in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { childString } from "./tryCode.ts"
   *
   * const id = { type: "Identifier", name: "sku", start: 6, end: 9 }
   * pipe({ type: "VariableDeclarator", id, start: 6, end: 13 }, childString("id", "name")) // => O.some("sku")
   * ```
   */
  (key: string, field: string): (node: Node) => O.Option<string>
  /**
   * Data-first: the node, the key and the field.
   *
   * **Example** (Reading an import's module)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { childString } from "./tryCode.ts"
   *
   * const source = { type: "Literal", value: "effect/Array", start: 7, end: 21 }
   * childString({ type: "ImportDeclaration", source, start: 0, end: 22 }, "source", "value") // => O.some("effect/Array")
   * ```
   */
  (node: Node, key: string, field: string): O.Option<string>
} = dual(3, (node: Node, key: string, field: string): O.Option<string> =>
  O.flatMap(child(node, key), (found) => stringField(found, field))
)

/**
 * A name as an import or an export writes it under one key: an identifier's, or a string's (`export { a as "b" }`).
 *
 * @category getters
 */
export const writtenName: {
  /**
   * Data-last: the key first, for a pipe.
   *
   * **Example** (Reading a string export name in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { writtenName } from "./tryCode.ts"
   *
   * const exported = { type: "Literal", value: "b", start: 14, end: 17 }
   * pipe({ type: "ExportSpecifier", exported, start: 9, end: 17 }, writtenName("exported")) // => O.some("b")
   * ```
   */
  (key: string): (node: Node) => O.Option<string>
  /**
   * Data-first: the node and the key.
   *
   * **Example** (Reading an identifier's name)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { writtenName } from "./tryCode.ts"
   *
   * const local = { type: "Identifier", name: "a", start: 9, end: 10 }
   * writtenName({ type: "ExportSpecifier", local, start: 9, end: 10 }, "local") // => O.some("a")
   * ```
   */
  (node: Node, key: string): O.Option<string>
} = dual(2, (node: Node, key: string): O.Option<string> =>
  O.orElse(childString(node, key, "name"), () => childString(node, key, "value"))
)

/**
 * The texts of a template between the values put into it, in the order written: one text when nothing is put in.
 *
 * @category getters
 */
export const quasiTexts = (template: Node): ReadonlyArray<string> =>
  A.filterMap(
    nodes(template["quasis"]),
    Filter.fromPredicateOption((quasi) =>
      O.flatMap(O.liftPredicate(quasi["value"], P.isObject), (value) => O.liftPredicate(value["cooked"], P.isString))
    )
  )

/**
 * The text a node writes out: a string, or a template with nothing put into it (`` `a word` ``).
 *
 * **Example** (Reading a template with nothing put into it)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { writtenText } from "./tryCode.ts"
 *
 * const quasi = { type: "TemplateElement", value: { cooked: "./x.ts" }, start: 1, end: 7 }
 * writtenText({ type: "TemplateLiteral", expressions: [], quasis: [quasi], start: 0, end: 8 }) // => O.some("./x.ts")
 * ```
 *
 * @category getters
 */
export const writtenText = (node: Node): O.Option<string> =>
  node.type === "TemplateLiteral"
    ? A.isReadonlyArrayEmpty(nodes(node["expressions"]))
      ? A.head(quasiTexts(node))
      : O.none()
    : stringField(node, "value")
/**
 * The `name` of a node (an identifier's), or "" when it has none.
 *
 * @category getters
 */
export const nameOf = (node: Node): string => O.getOrElse(stringField(node, "name"), () => "")
/** A node that holds a text `value`: a string literal, an import's source. */
class StringValued extends S.Opaque<StringValued, { readonly brand: unique symbol }>()(
  S.Struct({ value: S.String }).pipe(
    $I.annotate("StringValued", { description: "A node of the syntax tree whose value is a text" })
  )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(StringValued)
}

/**
 * The text `value` of a node, read through its schema; none when the node holds no text there. It is the one reader of
 * a node's value, so no law writes its own typeof wall.
 *
 * @category getters
 */
export const stringValueOf = (node: Node): O.Option<string> =>
  O.map(StringValued.decodeUnknownOption(node), ({ value }) => value)

/**
 * A module specifier's text, or "" when the node holds none.
 *
 * @category getters
 */
export const sourceOf = (statement: Node): string =>
  child(statement, "source").pipe(
    O.flatMap(stringValueOf),
    O.getOrElse(() => "")
  )

/**
 * A name a specifier gives or reads: an identifier's, or a string literal's (`export { a as "b" }`).
 *
 * @category getters
 */
export const specifierName = (node: O.Option<Node>): string =>
  O.match(node, {
    onNone: () => "",
    onSome: (named) =>
      named.type === syntaxNodeTypes.Literal ? O.getOrElse(stringValueOf(named), () => "") : nameOf(named)
  })
/**
 * The text a node writes out: a string, or a template with nothing put into it.
 *
 * **Example** (Reading a template with nothing put into it)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { textOf } from "./tryCode.ts"
 *
 * const quasi = { type: "TemplateElement", value: { raw: "then", cooked: "then" }, start: 1, end: 5 }
 * textOf({ type: "TemplateLiteral", expressions: [], quasis: [quasi], start: 0, end: 6 }) // => O.some("then")
 * ```
 *
 * @category getters
 */
export const textOf = (node: Node): O.Option<string> => {
  if (node.type === syntaxNodeTypes.Literal) return O.liftPredicate(node["value"], P.isString)
  if (node.type !== "TemplateLiteral" || !A.isReadonlyArrayEmpty(nodes(node["expressions"]))) return O.none()
  return O.flatMap(A.head(nodes(node["quasis"])), (quasi) =>
    P.isObject(quasi["value"]) && P.isString(quasi["value"]["cooked"]) ? O.some(quasi["value"]["cooked"]) : O.none()
  )
}

/** The name a namespace specifier binds (`* as X`), or none for any other specifier. */
const namespaceName = (specifier: Node): ReadonlyArray<string> => {
  const local = specifier["local"]
  return specifier.type === "ImportNamespaceSpecifier" && isNode(local) && P.isString(local["name"])
    ? [local["name"]]
    : []
}

/**
 * The names a module's top-level statements bind with `import * as X from "…"`: a call on one is a module's function,
 * never a method.
 *
 * **Example** (Reading the namespace a module imports)
 *
 * ```ts
 * import { namespaceImports } from "./tryCode.ts"
 *
 * const local = { type: "Identifier", name: "A", start: 12, end: 13 }
 * const specifier = { type: "ImportNamespaceSpecifier", local, start: 7, end: 13 }
 * namespaceImports([{ type: "ImportDeclaration", specifiers: [specifier], start: 0, end: 34 }]) // => ["A"]
 * ```
 *
 * @category getters
 */
export const namespaceImports = (body: ReadonlyArray<Node>): ReadonlyArray<string> =>
  A.flatMap(body, (statement) =>
    statement.type === "ImportDeclaration" ? A.flatMap(nodes(statement["specifiers"]), namespaceName) : []
  )

/**
 * A member's name: an identifier after a dot, or a string or a template with nothing put into it in brackets
 * (`x["then"]`, ``x[`then`]``).
 *
 * **Example** (Reading a property written in brackets)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { memberProperty } from "./tryCode.ts"
 *
 * const property = { type: "Literal", value: "then", start: 2, end: 8 }
 * memberProperty({ type: "MemberExpression", computed: true, property, start: 0, end: 9 }) // => O.some("then")
 * ```
 *
 * @category getters
 */
export const memberProperty = (member: Node): O.Option<string> =>
  O.flatMap(child(member, "property"), (property) =>
    member["computed"] === true ? textOf(property) : identifierName(property)
  )

/**
 * A member's name read after a dot (`x.then`); none for a bracketed member or anything else.
 *
 * **Example** (Reading the property of a dotted member)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { dottedProperty } from "./tryCode.ts"
 *
 * const property = { type: "Identifier", name: "then", start: 2, end: 6 }
 * dottedProperty({ type: "MemberExpression", computed: false, property, start: 0, end: 6 }) // => O.some("then")
 * ```
 *
 * @category getters
 */
export const dottedProperty = (node: unknown): O.Option<string> =>
  isNode(node) && node.type === "MemberExpression" && node["computed"] !== true
    ? O.flatMap(child(node, "property"), (property) => stringField(property, "name"))
    : O.none()

/**
 * What a top-level statement declares: the declaration inside an `export`, or the statement itself.
 *
 * **Example** (Reading the declaration an export holds)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { declarationOf } from "./tryCode.ts"
 *
 * const declaration = { type: "VariableDeclaration", start: 7, end: 20 }
 * const statement = { type: "ExportNamedDeclaration", declaration, start: 0, end: 20 }
 * O.map(declarationOf(statement), (node) => node.type) // => O.some("VariableDeclaration")
 * ```
 *
 * @category getters
 */
export const declarationOf = (statement: Node): O.Option<Node> =>
  statement.type === "ExportNamedDeclaration" || statement.type === "ExportDefaultDeclaration"
    ? child(statement, "declaration")
    : O.some(statement)

/**
 * The kinds of node that wrap an expression without changing its value: brackets, `as`, `satisfies` and `!`.
 *
 * @category constants
 */
export const expressionWrappers: ReadonlyArray<string> = [
  "ParenthesizedExpression",
  "TSAsExpression",
  "TSNonNullExpression",
  "TSSatisfiesExpression"
]

/**
 * An expression without the brackets, `as`, `satisfies` and `!` around it.
 *
 * **Example** (Unwrapping a bracketed `as` expression)
 *
 * ```ts
 * import { unwrapped } from "./tryCode.ts"
 *
 * const name = { type: "Identifier", name: "sku", start: 1, end: 4 }
 * const cast = { type: "TSAsExpression", expression: name, start: 1, end: 14 }
 * unwrapped({ type: "ParenthesizedExpression", expression: cast, start: 0, end: 15 }).type // => "Identifier"
 * ```
 *
 * @category getters
 */
export const unwrapped = (node: Node): Node => {
  let at = node
  for (let inner = child(at, "expression"); A.contains(expressionWrappers, at.type) && O.isSome(inner);) {
    at = inner.value
    inner = child(at, "expression")
  }
  return at
}

/**
 * Whether a callee is `<something>.pipe`, read after a dot.
 *
 * @category predicates
 */
export const isPipe = (callee: unknown): callee is Node =>
  isNode(callee) &&
  callee.type === "MemberExpression" &&
  callee["computed"] !== true &&
  O.exists(child(callee, "property"), (name) => nameOf(name) === "pipe")

/**
 * Whether a callee is an identifier named one of `names`; a member such as `x.expect` is not.
 *
 * **Example** (Matching a callee by its name)
 *
 * ```ts
 * import { calledAs } from "./tryCode.ts"
 *
 * const callee = { type: "Identifier", name: "expect", start: 0, end: 6 }
 * calledAs(["expect"])(callee) // => true
 * ```
 *
 * @category predicates
 */
export const calledAs =
  (names: ReadonlyArray<string>) =>
  (callee: unknown): boolean =>
    isNode(callee) && callee.type === syntaxNodeTypes.Identifier && A.contains(names, nameOf(callee))

/**
 * ESTree node and comment types shared by parser readers.
 *
 * @category constants
 */
export const syntaxNodeTypes = {
  Block: "Block",
  Identifier: "Identifier",
  Literal: "Literal",
  Property: "Property"
} as const

/**
 * Whether a node is of one of these types.
 *
 * @category predicates
 */
export const typeIs: {
  /**
   * Data-last. Excluding an identifier from a literal-only pass.
   *
   * **Example** (Excluding an identifier from a literal-only pass)
   *
   * ```ts
   * import { typeIs } from "./tryCode.ts"
   *
   * const name = { type: "Identifier", name: "sku", start: 0, end: 3 }
   *
   * typeIs(["Literal"])(name) // => false
   * ```
   */
  (types: ReadonlyArray<string>): (node: Node) => boolean
  /**
   * Data-first. Matching any of the requested syntax kinds.
   *
   * **Example** (Matching any of the requested syntax kinds)
   *
   * ```ts
   * import { typeIs } from "./tryCode.ts"
   *
   * const name = { type: "Identifier", name: "sku", start: 0, end: 3 }
   *
   * typeIs(name, ["Literal", "Identifier"]) // => true
   * ```
   */
  (node: Node, types: ReadonlyArray<string>): boolean
} = dual(2, (node: Node, types: ReadonlyArray<string>): boolean => A.contains(types, node.type))

/** The nodes a field holds: the one that is its value, those of its list, or none. */
const nodesHeld = (value: unknown): ReadonlyArray<Node> => (isNode(value) ? [value] : nodes(value))

/**
 * What `pick` makes of each child of a node and the field it stands in, field by field, its parent left out. Every
 * law reaches every node through here, so a field that holds no object costs a look and no list.
 */
const childrenAs =
  <Picked>(pick: (next: Node, key: string) => Picked) =>
  (node: Node): ReadonlyArray<Picked> => {
    const picked: Array<Picked> = []
    for (const key of R.keys(node)) {
      const value = node[key]
      if (key !== "parent" && P.isObjectOrArray(value)) {
        for (const next of nodesHeld(value)) picked.push(pick(next, key))
      }
    }
    return picked
  }

/**
 * A node's children, each node of its fields, its parent left out.
 *
 * @category getters
 */
export const children: (node: Node) => ReadonlyArray<Node> = childrenAs(identity)

/**
 * A node's children, each with the field of it they stand in, its parent left out.
 *
 * **Example** (The fields of a member's children)
 *
 * ```ts
 * import * as A from "effect/Array"
 *
 * import { keyedChildren } from "./tryCode.ts"
 *
 * const name = (n: string, start: number) => ({ type: "Identifier", name: n, start, end: start + 1 })
 * const member = { type: "MemberExpression", object: name("a", 0), property: name("b", 2), start: 0, end: 3 }
 * A.map(keyedChildren(member), ([key]) => key)
 * // => ["object", "property"]
 * ```
 *
 * @category getters
 */
export const keyedChildren: (node: Node) => ReadonlyArray<readonly [string, Node]> = childrenAs(
  (next, key) => [key, next] as const
)

/**
 * Which clauses appear beside the try block
 *
 * **Details**
 *
 * What a `try` statement has beside its block: a `catch`, a `finally`, or both.
 *
 * @see {@link TryForm.Encoded} for the input alternatives including `"Catch"` and `"Finally"`
 * @category models
 */
export const TryForm = LiteralKit(["Catch", "Finally", "Both"]).pipe(
  $I.annotate("TryForm", { description: "Which clauses appear beside the try block" }),
  withStatics((schema) => ({
    formWords: schema.match({
      Catch: () => "with a catch",
      Finally: () => "with a finally",
      Both: () => "with a catch and a finally"
    })
  }))
)
export type TryForm = typeof TryForm.Type
export declare namespace TryForm {
  /**
   * The encoded value of `TryForm`, written out.
   *
   * @see {@link TryForm} for the schema that distinguishes the cases including `"Catch"` and `"Finally"`
   * @category models
   */
  export type Encoded = "Catch" | "Finally" | "Both"
}

/**
 * The scanner's form field carried into rule findings.
 *
 * @category constants
 */
export const formField = {
  form: TryForm.pipe(
    $I.annotate("Form", { description: "What the statement has beside its block: a catch, a finally, or both" }),
    S.annotateKey({ description: "What the statement has beside its block: a catch, a finally, or both" })
  )
}

/**
 * One statement a law looks for: its line, from 1, its form, and whether it is in a doc comment's example.
 *
 * @category models
 */
export interface StatementAt<Form> {
  readonly line: number
  readonly form: Form
  readonly inExample: boolean
}

/**
 * What reading one file gives: the statements, by line, or where and why the law stopped (`budget.ts`).
 *
 * @category models
 */
export type StatementsRead<Form> = LawRead<StatementAt<Form>>

/**
 * One statement found in a piece of code: its offset there, and its form.
 *
 * @category models
 */
export interface Statement<Form> {
  readonly at: number
  readonly form: Form
}

/**
 * How a law finds its statements: in a syntax tree, and in example code that does not parse, scanned. Each visits a
 * node, or moves forward a character, at every turn, so neither needs a step budget.
 *
 * @category models
 */
export interface Finder<Form> {
  readonly inTree: (program: Node) => ReadonlyArray<Statement<Form>>
  readonly inScan: (code: string) => ReadonlyArray<Statement<Form>>
}

/**
 * What reading one file for `try` gives: the statements, or where and why the law stopped.
 *
 * @category models
 */
export type TryRead = StatementsRead<TryForm>

/**
 * Visits roots and their descendants in pre-order without recursive calls.
 *
 * @category getters
 */
export const preorder: {
  /**
   * The data-last form supplies the children reader before the roots.
   *
   * **Example** (Visiting leaves)
   *
   * ```ts
   * import { preorder } from "./tryCode.ts"
   *
   * preorder((n: number) => n > 0 ? [n - 1] : [])([2])
   * ```
   */
  <Item>(childrenOf: (node: Item) => Iterable<Item>): (roots: Iterable<Item>) => IterableIterator<Item>
  /**
   * The data-first form takes the roots followed by their children reader.
   *
   * **Example** (Walking down from a root)
   *
   * ```ts
   * import { preorder } from "./tryCode.ts"
   *
   * preorder([2], (n) => n > 0 ? [n - 1] : [])
   * ```
   */
  <Item>(roots: Iterable<Item>, childrenOf: (node: Item) => Iterable<Item>): IterableIterator<Item>
} = dual(2, function* <
  Item
>(roots: Iterable<Item>, childrenOf: (node: Item) => Iterable<Item>): IterableIterator<Item> {
  const pending = [roots[Symbol.iterator]()]
  while (A.isArrayNonEmpty(pending)) {
    const current = A.lastNonEmpty(pending).next()
    if (current.done === true) {
      pending.pop()
    } else {
      yield current.value
      pending.push(childrenOf(current.value)[Symbol.iterator]())
    }
  }
})

/** A declaration or expression that opens a function's scope.
 *
 * @category predicates
 */
export const isFunction = (node: Node): boolean =>
  typeIs(node, ["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"])

/** Nodes under a body in source order, visiting nested functions without descending into them.
 *
 * @category getters
 */
export const functionBodyNodes = (body: Node): Iterable<Node> =>
  preorder(children(body), (node) => (isFunction(node) ? [] : children(node)))

/**
 * Every node under `program` that `pick` answers for, each node visited once, from a list of its own rather than the
 * stack, in the order of the source.
 *
 * @category getters
 */
export const nodesIn = <Form>(input: {
  readonly program: Node
  readonly pick: (node: Node) => O.Option<Form>
}): ReadonlyArray<Statement<Form>> => {
  const { pick, program } = input
  return A.filterMap(
    preorder([program], children),
    Filter.fromPredicateOption((node) => O.map(pick(node), (form) => ({ at: node.start, form })))
  )
}

const formOf: {
  (final: boolean): (caught: boolean) => TryForm
  (caught: boolean, final: boolean): TryForm
} = dual(2, (caught: boolean, final: boolean): TryForm =>
  caught && final ? TryForm.Enum.Both : final ? TryForm.Enum.Finally : TryForm.Enum.Catch
)

/** Every `try` statement under `program`. */
const statementsIn = (program: Node): ReadonlyArray<Statement<TryForm>> =>
  nodesIn({
    program,
    pick: (node) =>
      node.type === "TryStatement" ? O.some(formOf(isNode(node["handler"]), isNode(node["finalizer"]))) : O.none()
  })

/** The languages a fenced block is code in, by its first word; a fence with none is code too. */
const codeFences = ["", "ts", "tsx", "js", "jsx", "mts", "mjs", "cts", "cjs", "typescript", "javascript"]

/**
 * The block tags of JSDoc and TSDoc: one of them on its own line ends an `@example`. Any other `@name` there is code (a
 * decorator), so a method under `@dec` is read with its example.
 */
const blockTags = [
  "abstract",
  "access",
  "alias",
  "alpha",
  "augments",
  "author",
  "beta",
  "borrows",
  "callback",
  "category",
  "class",
  "constant",
  "constructor",
  "copyright",
  "default",
  "defaultValue",
  "deprecated",
  "description",
  "enum",
  "event",
  "eventProperty",
  "example",
  "experimental",
  "exports",
  "extends",
  "file",
  "fileoverview",
  "fires",
  "function",
  "generator",
  "ignore",
  "implements",
  "inheritDoc",
  "interface",
  "internal",
  "license",
  "listens",
  "memberof",
  "module",
  "namespace",
  "overload",
  "override",
  "packageDocumentation",
  "param",
  "privateRemarks",
  "property",
  "remarks",
  "requires",
  "returns",
  "return",
  "satisfies",
  "see",
  "since",
  "summary",
  "template",
  "this",
  "throws",
  "todo",
  "type",
  "typedef",
  "typeParam",
  "version",
  "yields"
]

/** One code example of a doc comment: its text, and the line of the file its first line is on. */
interface Example {
  readonly code: string
  readonly line: number
}

/** A fence that opens a block: its mark (three or more backticks or tildes), and the language its first word names. */
const fenceOpening = (text: string): O.Option<{ readonly mark: string; readonly code: boolean }> =>
  O.map(Str.match(/^\s*(`{3,}|~{3,})\s*([^\s{:,;`]*)/)(text), (found) => ({
    mark: `${found[1]}`,
    code: A.contains(codeFences, Str.toLowerCase(`${found[2]}`))
  }))

/** Whether `text` closes a block its `mark` opened: the same character, at least as many, and nothing after. */
const closesFence: {
  (mark: string): (text: string) => boolean
  (text: string, mark: string): boolean
} = dual(2, (text: string, mark: string): boolean =>
  O.exists(Str.match(/^\s*(`{3,}|~{3,})\s*$/)(text), (found) => {
    const closing = `${found[1]}`
    return Str.startsWith(Str.slice(0, 1)(mark))(closing) && closing.length >= mark.length
  })
)

/** Where a line outside a fence is: in prose, or in an `@example`. */
type Section = Data.TaggedEnum<{
  readonly Prose: {}
  readonly Example: {}
}>
const Section = Data.taggedEnum<Section>()

/**
 * Where the scan of a doc comment is: in prose, in an `@example`, or in a fence (its mark, whether it holds code, and
 * the section it returns to when it closes).
 */
type ScanState = Data.TaggedEnum<{
  readonly Prose: {}
  readonly Example: {}
  readonly Fence: { readonly mark: string; readonly code: boolean; readonly after: Section }
}>
const ScanState = Data.taggedEnum<ScanState>()

/**
 * The code examples of one doc comment, whose text (what is between its opening and closing marks) starts on `line`:
 * each fenced block of code (three or more backticks or tildes, its language the first word after them, an attribute
 * such as `ts:line-numbers` or `ts title="x"` set aside), and what follows an `@example` tag up to the next block tag,
 * a fence between and the code after it included, each line with its leading `*` and one space taken off.
 */
const examplesOf: {
  (line: number): (value: string) => ReadonlyArray<Example>
  (value: string, line: number): ReadonlyArray<Example>
} = dual(2, (value: string, line: number): ReadonlyArray<Example> => {
  type Position = { readonly scan: ScanState; readonly first: number }
  type ExampleLine = { readonly line: number; readonly text: string }
  const start: Position = { scan: ScanState.Prose(), first: line }
  const [, read] = A.mapAccum(
    Str.split("\n")(value),
    start,
    (position, raw, index): readonly [Position, O.Option<ExampleLine>] => {
      const text = Str.replace(/^\s*\*? ?/, "")(raw)
      const here = line + index
      const part = (text: string) => O.some({ line: position.first, text })
      const outside = (section: Section): readonly [Position, O.Option<ExampleLine>] => {
        const opening = fenceOpening(text)
        if (O.isSome(opening)) {
          return [{ scan: ScanState.Fence({ ...opening.value, after: section }), first: here + 1 }, O.none()]
        }
        const tag = Str.match(/^\s*@(\w+)/)(text)
        if (O.isSome(tag) && (Section.$is("Prose")(section) || A.contains(blockTags, `${tag.value[1]}`))) {
          return tag.value[1] === "example"
            ? [
                { scan: ScanState.Example(), first: here },
                O.some({ line: here, text: Str.replace(/^\s*@example\s?/, "")(text) })
              ]
            : [{ scan: ScanState.Prose(), first: here + 1 }, O.none()]
        }
        return [position, Section.$is("Example")(section) ? part(text) : O.none()]
      }
      return ScanState.$match(position.scan, {
        Fence: (fence): readonly [Position, O.Option<ExampleLine>] => {
          if (closesFence(text, fence.mark)) return [{ scan: fence.after, first: here + 1 }, O.none()]
          return [position, fence.code ? part(text) : O.none()]
        },
        Prose: () => outside(Section.Prose()),
        Example: () => outside(Section.Example())
      })
    }
  )
  const groups = Iterable.groupWith(A.getSomes(read), (first, next) => first.line === next.line)
  return A.filterMap(groups, (group) => {
    const lines = A.map(group, (part) => part.text)
    return A.some(lines, (text) => Str.isNonEmpty(Str.trim(text)))
      ? Result.succeed({ code: A.join(lines, "\n"), line: A.headNonEmpty(group).line })
      : Result.failVoid
  })
})

/** The ranges of plain characters a word is made of, each its first and last. */
const wordRanges: ReadonlyArray<readonly [string, string]> = [
  ["0", "9"],
  ["A", "Z"],
  ["a", "z"],
  ["_", "_"],
  ["$", "$"]
]

const isWordChar = (char: string): boolean =>
  A.some(wordRanges, ([first, last]) => char >= first && char <= last) || char > "\x7f"
const isSpace = (char: string): boolean => char === " " || char === "\t" || char === "\r" || char === "\n"

/** What a `/` may follow to start a regular expression, not a division: a mark that opens or joins, or a keyword. */
const marksBeforeRegex = [
  "",
  "(",
  ",",
  "=",
  ":",
  "[",
  "!",
  "&",
  "|",
  "?",
  "{",
  "}",
  ";",
  "+",
  "-",
  "*",
  "%",
  "<",
  ">",
  "~",
  "^",
  "…"
]
const wordsBeforeRegex = [
  "return",
  "typeof",
  "instanceof",
  "in",
  "of",
  "new",
  "delete",
  "void",
  "throw",
  "case",
  "do",
  "else",
  "yield",
  "await"
]

/**
 * One word of scanned code: the word, its offset, what came before it ("." for a member), and its end.
 *
 * @category models
 */
export interface Word {
  readonly word: string
  readonly at: number
  readonly before: string
  readonly after: number
}

/** Where a scan stands: its offset, the mark before it ("w" after a word), and the last word it passed. */
interface ScanAt {
  readonly at: number
  readonly before: string
  readonly lastWord: string
}

const charAt: {
  (offset: number): (code: string) => string
  (code: string, offset: number): string
} = dual(2, (code: string, offset: number): string => code[offset] ?? "")

/** The first offset from `at` where `stop` holds, or the code's end. */
const forwardTo: {
  (at: number, stop: (offset: number) => boolean): (code: string) => number
  (code: string, at: number, stop: (offset: number) => boolean): number
} = dual(3, (code: string, at: number, stop: (offset: number) => boolean): number => {
  let offset = at
  while (offset < code.length && !stop(offset)) offset += 1
  return offset
})

/** Past a block comment that opens at `at`, its closing star and slash included. */
const pastBlock: {
  (at: number): (code: string) => number
  (code: string, at: number): number
} = dual(
  2,
  (code: string, at: number): number =>
    forwardTo(code, at + 2, (offset) => charAt(code, offset) === "*" && charAt(code, offset + 1) === "/") + 2
)

/** Whether a regular expression goes on at `offset`: not at the end, a line's end or a closing `/` outside a class. */
const regexGoesOn = ({
  code,
  offset,
  inClass
}: {
  readonly code: string
  readonly offset: number
  readonly inClass: boolean
}): boolean => offset < code.length && charAt(code, offset) !== "\n" && (inClass || charAt(code, offset) !== "/")

/**
 * Past a regular expression that opens at `at`: to its closing `/` outside a class (`[/]`), never past its line, so a
 * quote or a `try` in it is neither a string nor a statement.
 */
const pastRegex: {
  (at: number): (code: string) => number
  (code: string, at: number): number
} = dual(2, (code: string, at: number): number => {
  let offset = at + 1
  let inClass = false
  while (regexGoesOn({ code, offset, inClass })) {
    const char = charAt(code, offset)
    inClass = char === "[" || (inClass && char !== "]")
    offset += char === "\\" ? 2 : 1
  }
  return offset + 1
})

/** Past a string or template that opens at `at`: to its closing quote, a plain string never past its line. */
const pastString: {
  (at: number): (code: string) => number
  (code: string, at: number): number
} = dual(2, (code: string, at: number): number => {
  const quote = charAt(code, at)
  let offset = at + 1
  while (offset < code.length && charAt(code, offset) !== quote && (quote === "`" || charAt(code, offset) !== "\n")) {
    offset += charAt(code, offset) === "\\" ? 2 : 1
  }
  return offset + 1
})

/** Whether a `/` where the scan stands opens a regular expression, not a division. */
const opensRegex = (state: ScanAt): boolean =>
  A.contains(marksBeforeRegex, state.before) || (state.before === "w" && A.contains(wordsBeforeRegex, state.lastWord))

/** Where the scan stands past a comment, a regular expression, a string or a spread at its offset; none for other code. */
const skipped: {
  (state: ScanAt): (code: string) => O.Option<ScanAt>
  (code: string, state: ScanAt): O.Option<ScanAt>
} = dual(2, (code: string, state: ScanAt): O.Option<ScanAt> => {
  const { at } = state
  const char = charAt(code, at)
  const opening = Str.slice(at, at + 2)(code)
  if (opening === "//") return O.some({ ...state, at: forwardTo(code, at, (offset) => charAt(code, offset) === "\n") })
  if (opening === "/*") return O.some({ ...state, at: pastBlock(code, at) })
  if (char === "/" && opensRegex(state)) return O.some({ ...state, at: pastRegex(code, at), before: ")" })
  if (A.contains(["'", '"', "`"], char)) return O.some({ ...state, at: pastString(code, at), before: char })
  // A spread, or the `...` an example writes for what it leaves out, is no member's dot.
  if (Str.slice(at, at + 3)(code) === "...") return O.some({ ...state, at: at + 3, before: "…" })
  return O.none()
})

/**
 * The words of the unparsed fragment, skipping strings, templates, regular expressions and comments.
 *
 * @category getters
 */
export const wordsOf = function* (code: string): IterableIterator<Word> {
  let state: ScanAt = { at: 0, before: "", lastWord: "" }
  while (state.at < code.length) {
    const skip = skipped(code, state)
    if (O.isSome(skip)) {
      state = skip.value
      continue
    }
    const { at, before } = state
    const char = charAt(code, at)
    if (!isWordChar(char)) {
      state = { ...state, at: at + 1, before: isSpace(char) ? before : char }
      continue
    }
    const after = forwardTo(code, at, (offset) => !isWordChar(charAt(code, offset)))
    const word = Str.slice(at, after)(code)
    yield { word, at, before, after }
    state = { at: after, before: "w", lastWord: word }
  }
}

/**
 * Hands `visit` each word of example code that does not parse as a module, outside strings, templates, regular
 * expressions and comments. Each turn moves forward by a character at least.
 *
 * @category getters
 */
export const scanWords = (input: { readonly code: string; readonly visit: (word: Word) => void }): void => {
  for (const word of wordsOf(input.code)) input.visit(word)
}

/** A `try` found by the scan: its offset, and whether a `catch` and a `finally` followed it. */
interface Scanned {
  readonly at: number
  readonly caught: boolean
  readonly final: boolean
}

/**
 * Each `try` statement in example code that does not parse as a module: the word `try`, not a member's name
 * (`Effect.try`), with a `{` next. Its form is told by the `catch` and `finally` that follow it, before the next `try`.
 */
const scanned = (code: string): ReadonlyArray<Statement<TryForm>> => {
  type State = { readonly pending: O.Option<Scanned>; readonly completed: O.Option<Scanned> }
  const start: State = { pending: O.none(), completed: O.none() }
  const tagged = Iterable.append(Iterable.map(wordsOf(code), O.some), O.none<Word>())
  const states = Iterable.scan(tagged, start, ({ pending }, token): State => {
    if (O.isNone(token)) return { pending: O.none(), completed: pending }
    const { after, at, before, word } = token.value
    if (before === ".") return { pending, completed: O.none() }
    if (
      word === "try" &&
      charAt(
        code,
        forwardTo(code, after, (offset) => !isSpace(charAt(code, offset)))
      ) === "{"
    ) {
      return { pending: O.some({ at, caught: false, final: false }), completed: pending }
    }
    return {
      pending:
        word === "catch" || word === "finally"
          ? O.map(pending, (last) => ({ ...last, ...(word === "catch" ? { caught: true } : { final: true }) }))
          : pending,
      completed: O.none()
    }
  })
  return A.filterMap(
    states,
    Filter.fromPredicateOption(({ completed }) =>
      O.map(completed, ({ at, caught, final }) => ({ at, form: formOf(caught, final) }))
    )
  )
}

/**
 * What the parser makes of one module: its tree, its comments, and where it failed, if it did.
 *
 * @category models
 */
export interface Parsed {
  readonly program: O.Option<Node>
  readonly comments: ReadonlyArray<unknown>
  readonly failed: O.Option<Stopped>
}

/**
 * One module parsed: its tree, its comments, and where the parser failed, if it did.
 *
 * @category converting
 */
export const parsedAs = ({ file, source }: { readonly file: string; readonly source: string }): Parsed => {
  const result = parseSync(file, source)
  const program: unknown = result.program
  const tree = O.liftPredicate(program, isNode)
  return {
    program: tree,
    comments: result.comments,
    failed: parseFailure(result.errors)
  }
}

/**
 * One module's comments, without the cost of its syntax tree.
 *
 * @category converting
 */
export const commentsOf = ({
  file,
  source
}: {
  readonly file: string
  readonly source: string
}): ReadonlyArray<unknown> => parseSync(file, source).comments

/**
 * One module parsed within the source budget: its tree, if the parser gave one, and its comments, or the first
 * source-budget or parser failure.
 *
 * @category converting
 */
export const readParsed = (input: {
  readonly file: string
  readonly source: string
}): Result.Result<{ readonly program: O.Option<Node>; readonly comments: ReadonlyArray<unknown> }, Stopped> => {
  const refused = O.fromUndefinedOr(unreadable(input.source))
  if (O.isSome(refused)) return Result.fail(refused.value)
  const whole = parsedAs(input)
  return O.match(whole.failed, {
    onNone: () => Result.succeed({ program: whole.program, comments: whole.comments }),
    onSome: Result.fail
  })
}

/**
 * The syntax tree and comments for a law, or the first source-budget or parser failure.
 *
 * @category converting
 */
export const readProgram = (input: {
  readonly file: string
  readonly source: string
}): Result.Result<{ readonly program: Node; readonly comments: ReadonlyArray<unknown> }, Stopped> =>
  Result.flatMap(readParsed(input), ({ program, comments }) =>
    O.match(program, {
      onNone: () => Result.fail<Stopped>({ at: 0, unread: Unread.cases.Unparsed.make({ message: "no program" }) }),
      onSome: (tree) => Result.succeed({ program: tree, comments })
    })
  )

/**
 * A law's reading of one file: `read` given its syntax tree, its comments and the line of each offset, or `stopped`
 * given the line where the source budget or the parser stopped and why.
 *
 * @category converting
 */
export const lawReadOf = <R>(input: {
  readonly file: string
  readonly source: string
  readonly stopped: (at: { readonly line: number; readonly unread: Unread }) => R
  readonly read: (whole: {
    readonly program: Node
    readonly comments: ReadonlyArray<unknown>
    readonly lineAt: (offset: number) => number
  }) => R
}): R => {
  const lineAt = linesOf(input.source)
  return Result.match(readProgram(input), {
    onFailure: (stopped) => input.stopped({ line: lineAt(stopped.at), unread: stopped.unread }),
    onSuccess: ({ program, comments }) => input.read({ program, comments, lineAt })
  })
}

/**
 * A doc comment of the parser's list: a block comment whose text starts with `*`, with its text after `/*` and where
 * `/*` starts in the file.
 *
 * @category getters
 */
export const docComment = (comment: unknown): O.Option<{ readonly value: string; readonly start: number }> =>
  P.isObject(comment) &&
  comment["type"] === "Block" &&
  P.isString(comment["value"]) &&
  P.isNumber(comment["start"]) &&
  Str.startsWith("*")(comment["value"])
    ? O.some({ value: comment["value"], start: comment["start"] })
    : O.none()

const byLine = <Form>(): Order.Order<StatementAt<Form>> =>
  Order.mapInput(Order.Number, (found: StatementAt<Form>) => found.line)

/**
 * Every statement `find` looks for in `source`, in its code and in its doc comments' examples, or where and why it was
 * not read.
 *
 * @category converting
 */
export const readStatements = <Form>(input: {
  readonly file: string
  readonly source: string
  readonly find: Finder<Form>
}): StatementsRead<Form> => {
  const { file, find, source } = input
  const lineAt = linesOf(source)
  const unreadAt: {
    (options: { readonly line?: number }): (stopped: Stopped) => StatementsRead<Form>
    (stopped: Stopped, options: { readonly line?: number }): StatementsRead<Form>
  } = dual(2, (stopped: Stopped, { line = lineAt(stopped.at) }: { readonly line?: number }): StatementsRead<Form> =>
    LawRead.Stopped({ line, unread: stopped.unread })
  )
  const refused = unreadable(source)
  if (refused !== undefined) return unreadAt(refused, {})
  const whole = parsedAs({ file, source })
  if (O.isSome(whole.failed)) return unreadAt(whole.failed.value, {})
  // The parser gives a program for any text; were it ever to give none, the file is refused, not passed.
  if (O.isNone(whole.program))
    return unreadAt({ at: 0, unread: Unread.cases.Unparsed.make({ message: "no program" }) }, {})
  const top = A.map(find.inTree(whole.program.value), ({ at, form }) => ({
    line: lineAt(at),
    form,
    inExample: false
  }))
  const comments = Iterable.filterMap(whole.comments, Filter.fromPredicateOption(docComment))
  const examples = Iterable.flatMap(comments, (comment) => examplesOf(comment.value, lineAt(comment.start)))
  const parsed = Iterable.map(
    examples,
    (example): Result.Result<ReadonlyArray<StatementAt<Form>>, StatementsRead<Form>> => {
      const exampleLine = linesOf(example.code)
      // A place in the example, as a line of the file.
      const lineOf = (offset: number): number => example.line + exampleLine(offset) - 1
      const deep = unreadable(example.code)
      if (deep !== undefined) return Result.fail(unreadAt(deep, { line: lineOf(deep.at) }))
      // An example is a module of TypeScript, or of TSX when it writes an element; one that is neither is scanned.
      const asTs = parsedAs({ file: "example.ts", source: example.code })
      const module = O.isNone(asTs.failed)
        ? O.some(asTs)
        : O.liftPredicate(parsedAs({ file: "example.tsx", source: example.code }), (read) => O.isNone(read.failed))
      const statements = module.pipe(
        O.flatMap((read) => read.program),
        O.match({
          onNone: () => find.inScan(example.code),
          onSome: (program) => find.inTree(program)
        })
      )
      return Result.succeed(A.map(statements, ({ at, form }) => ({ line: lineOf(at), form, inExample: true })))
    }
  )
  return Result.match(Result.all(parsed), {
    onFailure: identity,
    onSuccess: (examples) => LawRead.Read({ found: A.sort(A.appendAll(top, A.flatten(examples)), byLine<Form>()) })
  })
}

/**
 * Every `try` statement of `source`, in its code and in its doc comments' examples, or where and why it was not read.
 *
 * **Example** (Locating a catch clause in an atoms module)
 *
 * ```ts
 * import { LawRead } from "./budget.ts"
 * import { readTry } from "./tryCode.ts"
 *
 * const report = readTry({ file: "Tab.atoms.ts", source: "try {\n  go()\n} catch {}" })
 * const findings = LawRead.$is("Read")(report) ? report.found : []
 * findings // => [{ line: 1, form: "Catch", inExample: false }]
 * ```
 *
 * @category converting
 */
export const readTry = (input: { readonly file: string; readonly source: string }): TryRead =>
  readStatements({ ...input, find: { inTree: statementsIn, inScan: scanned } })
