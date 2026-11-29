/**
 * What the failure laws read in a file (goals/failures-said; Benjamin, 2026-11-29, "laws for the mechanical"). The one
 * thing a reader must not break: each reads syntax only, under the one name `imports:check` gives a module, so a place
 * it names is one a person reads once, and neither guesses at a type.
 *
 * - A squashed cause: `Cause.squash`, called or passed (`cause.pipe(Cause.squash)`), anywhere but a test. Squashing
 *   turns an interrupt into an error and drops a defect that stands beside a failure.
 * - A cause made text by `String`: `String(cause)` and `${cause}` in a template, where the value is a name `cause` or
 *   a member `.cause`, anywhere but a test. An object reads "[object Object]" and a nested cause is lost.
 * - A swallow with no log: `Effect.ignore` or `Effect.ignoreCause` that is not called with options naming `log`
 *   (`Effect.ignore({ log: "Warn" })`, `Effect.ignore(effect, { log: "Debug" })`), and a promise's `.catch` given a
 *   function that does nothing (`.catch(() => {})`, `.catch(() => undefined)`), anywhere but a test.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"

import { bare, isNamed, isTest } from "./idiomsCode.ts"
import type { ListedSource } from "./listed.ts"
import { nodesOf } from "./shapesCode.ts"
import type { Node } from "./tryCode.ts"
import { isNode } from "./tryCode.ts"

/** A plain member (`x.name`, `x?.name`) whose property is one of `names`. */
const isMemberNamed: {
  (names: ReadonlyArray<string>): (node: unknown) => node is Node
  (node: unknown, names: ReadonlyArray<string>): node is Node
} = dual(
  2,
  (node: unknown, names: ReadonlyArray<string>): node is Node =>
    isNode(node) && node.type === "MemberExpression" && node["computed"] !== true && isNamed(node["property"], names)
)

/**
 * The offset of each `Cause.squash` in a file that is not a test.
 *
 * @example squashes(program, { file: "a.ts", source, comments }) // [offset of `Cause.squash`]
 */
export const squashes: {
  (read: ListedSource): (program: Node) => ReadonlyArray<number>
  (program: Node, read: ListedSource): ReadonlyArray<number>
} = dual(2, (program: Node, read: ListedSource): ReadonlyArray<number> => {
  if (isTest(read.file)) return []
  return A.flatMap(nodesOf(program), (node): ReadonlyArray<number> =>
    isMemberNamed(node, ["squash"]) && isNamed(bare(node["object"]), ["Cause"]) ? [node.start] : []
  )
})

/** A value that is a cause by its name: `cause`, or a member `.cause`. */
const isCauseByName = (value: unknown): boolean => {
  const node = bare(value)
  return isNamed(node, ["cause"]) || isMemberNamed(node, ["cause"])
}

/** The nodes a field of a node holds, when it holds a list: a call's arguments, a template's expressions. */
const listIn: {
  (key: string): (node: Node) => ReadonlyArray<unknown>
  (node: Node, key: string): ReadonlyArray<unknown>
} = dual(2, (node: Node, key: string): ReadonlyArray<unknown> => {
  const value = node[key]
  return A.isArray(value) ? value : []
})

/**
 * The offset of each cause made text by `String(…)` or in a template, in a file that is not a test.
 *
 * @example causeStrings(program, { file: "a.ts", source, comments }) // [offset of `String(cause)`]
 */
export const causeStrings: {
  (read: ListedSource): (program: Node) => ReadonlyArray<number>
  (program: Node, read: ListedSource): ReadonlyArray<number>
} = dual(2, (program: Node, read: ListedSource): ReadonlyArray<number> => {
  if (isTest(read.file)) return []
  return A.flatMap(nodesOf(program), (node): ReadonlyArray<number> => {
    if (node.type === "CallExpression" && isNamed(bare(node["callee"]), ["String"])) {
      return A.some(listIn(node, "arguments"), isCauseByName) ? [node.start] : []
    }
    if (node.type === "TemplateLiteral") {
      return A.flatMap(listIn(node, "expressions"), (expression) =>
        isCauseByName(expression) && isNode(expression) ? [expression.start] : []
      )
    }
    return []
  })
})

/** An object literal with a key `log`: the options that name a swallow's log level. */
const namesLog = (value: unknown): boolean => {
  const node = bare(value)
  return (
    isNode(node) &&
    node.type === "ObjectExpression" &&
    A.some(listIn(node, "properties"), (property) => isNode(property) && isNamed(property["key"], ["log"]))
  )
}

/** `Effect.ignore` or `Effect.ignoreCause`, as a plain member. */
const isIgnore = (value: unknown): boolean => {
  const node = bare(value)
  return isMemberNamed(node, ["ignore", "ignoreCause"]) && isNamed(bare(node["object"]), ["Effect"])
}

/** A function that does nothing: an empty block, or an arrow that answers `undefined` or `void 0`. */
const doesNothing = (value: unknown): boolean => {
  const node = bare(value)
  if (!isNode(node) || (node.type !== "ArrowFunctionExpression" && node.type !== "FunctionExpression")) return false
  const body = bare(node["body"])
  if (!isNode(body)) return false
  if (body.type === "BlockStatement") return A.isReadonlyArrayEmpty(listIn(body, "body"))
  return isNamed(body, ["undefined"]) || body.type === "UnaryExpression"
}

/**
 * The offset of each swallow that names no log level, in a file that is not a test.
 *
 * @example swallows(program, { file: "a.ts", source, comments }) // [offset of `Effect.ignore`]
 */
export const swallows: {
  (read: ListedSource): (program: Node) => ReadonlyArray<number>
  (program: Node, read: ListedSource): ReadonlyArray<number>
} = dual(2, (program: Node, read: ListedSource): ReadonlyArray<number> => {
  if (isTest(read.file)) return []
  const nodes = nodesOf(program)
  // Each `Effect.ignore` that is called with options naming `log`, by where it starts.
  const logged = A.flatMap(nodes, (node): ReadonlyArray<number> => {
    const callee = bare(node["callee"])
    return node.type === "CallExpression" &&
      isNode(callee) &&
      isIgnore(callee) &&
      A.some(listIn(node, "arguments"), namesLog)
      ? [callee.start]
      : []
  })
  return A.flatMap(nodes, (node): ReadonlyArray<number> => {
    if (isIgnore(node)) return A.contains(logged, node.start) ? [] : [node.start]
    if (node.type !== "CallExpression") return []
    const callee = bare(node["callee"])
    return isMemberNamed(callee, ["catch"]) &&
      !isNamed(bare(callee["object"]), ["Effect"]) &&
      A.some(listIn(node, "arguments"), doesNothing)
      ? [node.start]
      : []
  })
})
