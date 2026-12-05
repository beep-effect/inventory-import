/**
 * Advisory hints for Effect filter idioms. Only concrete syntax from a successfully parsed file counts.
 * Each family produces at most one hint per edit. The reader of the hint decides whether behavior is preserved.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { Argument, CallExpression, Expression, Node, Statement } from "oxc-parser"
import { visitorKeys } from "oxc-parser"

import { parseIdiomSource } from "../IdiomHook/IdiomHook.rules.ts"
import { isVendored } from "../Laws/Kinds.schema.ts"
import { child, isNode, nameOf, nodesIn, syntaxNodeTypes } from "../Laws/internal/tryCode.ts"
import { isVendoredUi } from "../Laws/internal/uiPackages.ts"

const collectionHint =
  "For a unary Option reader, consider A.filterMap with Filter.fromPredicateOption. Preserve any index the reader needs."
const matchHint =
  "For ordered parsers, consider Match.whenFilter to pass each extracted value to its handler. Preserve fallbacks and diagnostic failures."
const pathHint =
  "For root-relative file selection, consider PathFilter.select with the include and exclude patterns. Check hidden paths and directory scope."

/** The namespace name of a call to the given method. */
const namespaceOf =
  (method: string) =>
  (arg: Argument | undefined): string | undefined => {
    if (arg?.type !== "CallExpression") return undefined
    const member = arg.callee
    return member.type === "MemberExpression" &&
      !member.computed &&
      member.object.type === syntaxNodeTypes.Identifier &&
      member.property.type === syntaxNodeTypes.Identifier &&
      member.property.name === method
      ? member.object.name
      : undefined
  }

const readBinding = (statement: Statement | undefined): string | undefined => {
  if (statement?.type !== "VariableDeclaration") return undefined
  const binding = statement.declarations[0]
  return binding?.id.type === syntaxNodeTypes.Identifier && binding.init?.type === "CallExpression"
    ? binding.id.name
    : undefined
}

const endsInReturn = (arm: Statement): boolean =>
  arm.type === "ReturnStatement" ||
  (arm.type === "BlockStatement" && O.exists(A.last(arm.body), (end) => end.type === "ReturnStatement"))

const usesValueOf =
  (binding: string) =>
  (arm: Statement): boolean =>
    isNode(arm) &&
    A.isReadonlyArrayNonEmpty(
      nodesIn({
        program: arm,
        pick: (node) =>
          node.type === "MemberExpression" &&
          node["computed"] === false &&
          O.exists(child(node, "object"), (object) => nameOf(object) === binding) &&
          O.exists(child(node, "property"), (property) => nameOf(property) === "value")
            ? O.some(true)
            : O.none()
      })
    )

const checkedBinding =
  (options: ReadonlyArray<string>) =>
  (test: Expression): string | undefined => {
    if (test.type !== "CallExpression" || !A.contains(options, namespaceOf("isSome")(test) ?? "")) return undefined
    const name = test.arguments[0]
    return name?.type === syntaxNodeTypes.Identifier ? name.name : undefined
  }

/** Whether two consecutive statements read a value and return early when it is present. */
const returnsReading =
  (options: ReadonlyArray<string>) =>
  (body: ReadonlyArray<Statement>, at: number): boolean => {
    const binding = readBinding(body[at])
    const branch = body[at + 1]
    if (binding === undefined || branch?.type !== "IfStatement" || branch.alternate !== null) return false
    return (
      checkedBinding(options)(branch.test) === binding &&
      endsInReturn(branch.consequent) &&
      usesValueOf(binding)(branch.consequent)
    )
  }

const isDirectoryLiteral = (arg: Argument | undefined): boolean =>
  arg?.type === syntaxNodeTypes.Literal && P.isString(arg.value) && Str.endsWith("/")(arg.value)

const prefixTarget =
  (strings: ReadonlyArray<string>) =>
  (call: CallExpression): string | undefined => {
    const target = call.arguments[0]
    const prefix = call.callee
    if (target?.type !== syntaxNodeTypes.Identifier || prefix.type !== "CallExpression") return undefined
    return A.contains(strings, namespaceOf("startsWith")(prefix) ?? "") && isDirectoryLiteral(prefix.arguments[0])
      ? target.name
      : undefined
  }

/** The path variable in an exclusion written as a negated, curried directory-prefix test. */
const excludedRoot =
  (strings: ReadonlyArray<string>) =>
  (node: Expression): string | undefined => {
    if (node.type !== "UnaryExpression" || node.operator !== "!" || node.argument.type !== "CallExpression")
      return undefined
    return prefixTarget(strings)(node.argument)
  }

/** A function expression can also consume the index through its arguments object. */
const mayUseIndex = (reader: Argument | undefined): boolean =>
  reader?.type === "FunctionExpression" ||
  (reader?.type === "ArrowFunctionExpression" && (reader.params.length > 1 || reader.params[0]?.type === "RestElement"))

// The parser's visitor keys give the same child order as Visitor, including type arguments.
const syntaxNodes = function* (program: Node): IterableIterator<Node> {
  const isSyntaxNode = (value: unknown): value is Node => isNode(value)
  const children = (node: Node) =>
    Iterable.flatMap(visitorKeys[node.type] ?? [], (key) => {
      const value: unknown = node[key as keyof Node]
      return A.isArray(value) ? Iterable.filter(value, isSyntaxNode) : isSyntaxNode(value) ? [value] : []
    })
  const frames: Array<Iterator<Node>> = [[program][Symbol.iterator]()]
  while (A.isReadonlyArrayNonEmpty(frames)) {
    const next = A.lastNonEmpty(frames).next()
    if (next.done === true) {
      frames.pop()
    } else {
      yield next.value
      frames.push(children(next.value)[Symbol.iterator]())
    }
  }
}

/**
 * Suggestions for one edited TypeScript file. An import determines which module a namespace names.
 *
 * **Details**
 *
 * The path is relative to the checkout. Generated or vendored source and syntax errors produce no suggestions.
 *
 * @category getters
 */
export const filterIdiomHints = (input: { readonly file: string; readonly source: string }): ReadonlyArray<string> => {
  if (
    isVendored(input.source) ||
    isVendoredUi(input.file) ||
    /(?:^|\/)generated\/|(?:^|\/)Generated\.data\.ts$/.test(input.file)
  )
    return []
  const parsed = parseIdiomSource(input.file, input.source)
  if (A.isReadonlyArrayNonEmpty(parsed.errors)) return []
  const namespaces = (path: string) =>
    A.flatMap(parsed.program.body, (statement) =>
      statement.type === "ImportDeclaration" && statement.importKind !== "type" && statement.source.value === path
        ? A.filterMap(statement.specifiers, (entry) =>
            entry.type === "ImportNamespaceSpecifier" ? Result.succeed(entry.local.name) : Result.failVoid
          )
        : []
    )
  const arrays = namespaces("effect/Array")
  const options = namespaces("effect/Option")
  const strings = namespaces("effect/String")
  const reads = returnsReading(options)
  const rootOf = excludedRoot(strings)
  return A.dedupe(
    Iterable.filterMap(syntaxNodes(parsed.program), (node) => {
      if (node.type === "CallExpression") {
        const module = namespaceOf("getSomes")(node)
        const inner = node.arguments[0]
        return inner?.type === "CallExpression" &&
          !mayUseIndex(inner.arguments[1]) &&
          module !== undefined &&
          A.contains(arrays, module) &&
          namespaceOf("map")(inner) === module
          ? Result.succeed(collectionHint)
          : Result.failVoid
      }
      if (node.type === "BlockStatement") {
        const { body } = node
        return A.some(body, (_, index) => reads(body, index) && reads(body, index + 2))
          ? Result.succeed(matchHint)
          : Result.failVoid
      }
      if (node.type === "LogicalExpression" && node.operator === "&&") {
        const right = rootOf(node.right)
        const left = node.left.type === "LogicalExpression" && node.left.operator === "&&" ? node.left.right : node.left
        if (right !== undefined && right === rootOf(left)) return Result.succeed(pathHint)
      }
      return Result.failVoid
    })
  )
}
