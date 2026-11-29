/**
 * What `collections:check` reads in a file (Benjamin, 2026-11-29, "Effect's collections, round one"): every use of the
 * native `Map` or `Set`, as a value or as a type. The one thing a reader must not break: it reads syntax only, by the
 * global's name, so a place is one a person reads once and `WeakMap`, `WeakSet` and Effect's own `HashMap.HashMap`
 * (a qualified name) never count.
 *
 * - A value: `new Map(…)`, `Map(…)`, a member of the global (`Map.groupBy`, `Set.prototype`), `x instanceof Set`, and
 *   the global read off `globalThis`, `window` or `self` (`globalThis.Map`).
 * - A type: a reference named `Map`, `Set`, `ReadonlyMap` or `ReadonlySet`, in an annotation, a generic argument, a
 *   prop or an `implements` clause.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as P from "effect/Predicate"
import { nodesOf } from "./shapesCode.ts"
import { isNode } from "./tryCode.ts"
import type { Node } from "./tryCode.ts"

/** The native collections as values. */
const valueNames: ReadonlyArray<string> = ["Map", "Set"]

/** The native collections as types, their readonly views included. */
const typeNames: ReadonlyArray<string> = ["Map", "Set", "ReadonlyMap", "ReadonlySet"]

/** The names the global object goes by. */
const globalObjects: ReadonlyArray<string> = ["globalThis", "window", "self"]

/** What a value is under parentheses, `!`, `as` or `satisfies`. */
const bare = (node: unknown): unknown =>
  isNode(node) &&
  (node.type === "ParenthesizedExpression" ||
    node.type === "TSNonNullExpression" ||
    node.type === "TSAsExpression" ||
    node.type === "TSSatisfiesExpression")
    ? bare(node["expression"])
    : node

const isNamed = (node: unknown, names: ReadonlyArray<string>): boolean =>
  isNode(node) && node.type === "Identifier" && P.isString(node["name"]) && A.contains(names, node["name"])

/** Whether a node is the native `Map` or `Set` as a value: the bare global, or the global read off `globalThis`. */
const isNativeValue = (value: unknown): boolean => {
  const node = bare(value)
  if (isNamed(node, valueNames)) return true
  return (
    isNode(node) &&
    node.type === "MemberExpression" &&
    node["computed"] !== true &&
    isNamed(bare(node["object"]), globalObjects) &&
    isNamed(node["property"], valueNames)
  )
}

/**
 * The offsets of every use of the native `Map` or `Set` in a file's tree, as a value or as a type.
 *
 * @example nativeCollections(program) // [offset of `new Map()`, offset of `ReadonlySet<string>`]
 */
export const nativeCollections = (program: Node): ReadonlyArray<number> =>
  A.flatMap(nodesOf(program), (node): ReadonlyArray<number> => {
    switch (node.type) {
      case "NewExpression":
      case "CallExpression":
        return isNativeValue(node["callee"]) ? [node.start] : []
      case "MemberExpression": {
        // `Map.groupBy`, `Set.prototype`; the callee of `new globalThis.Map()` is said once, by its call.
        const object = bare(node["object"])
        if (node["computed"] !== true && isNamed(object, globalObjects) && isNamed(node["property"], valueNames)) {
          return []
        }
        return isNativeValue(object) && isNode(object) ? [object.start] : []
      }
      case "BinaryExpression":
        return node["operator"] === "instanceof" && isNativeValue(node["right"]) ? [node.start] : []
      case "TSTypeReference":
        return isNamed(node["typeName"], typeNames) ? [node.start] : []
      case "TSClassImplements":
      case "TSInterfaceHeritage":
        return isNamed(node["expression"], typeNames) ? [node.start] : []
      default:
        return []
    }
  })

/**
 * The offsets of `globalThis.Map` and the like read as a value but neither called nor constructed nor a member's
 * object: passed on, assigned, compared.
 *
 * @example nativeCollectionsPassedOn(program) // [offset of `globalThis.Set` in `const S = globalThis.Set`]
 */
export const nativeCollectionsPassedOn = (program: Node): ReadonlyArray<number> => {
  const all = nodesOf(program)
  // A node by where it starts and ends: an object starts where the member around it does.
  const spanOf = (node: Node) => `${node.start}:${P.isNumber(node["end"]) ? node["end"] : -1}`
  const used = A.flatMap(all, (node): ReadonlyArray<string> => {
    const operand =
      node.type === "NewExpression" || node.type === "CallExpression"
        ? bare(node["callee"])
        : node.type === "MemberExpression"
          ? bare(node["object"])
          : node.type === "BinaryExpression"
            ? bare(node["right"])
            : undefined
    return isNode(operand) ? [spanOf(operand)] : []
  })
  return A.flatMap(all, (node): ReadonlyArray<number> =>
    node.type === "MemberExpression" &&
    node["computed"] !== true &&
    isNamed(bare(node["object"]), globalObjects) &&
    isNamed(node["property"], valueNames) &&
    !A.contains(used, spanOf(node))
      ? [node.start]
      : []
  )
}

/**
 * Every place `collections:check` refuses: a native collection used as a value or named as a type.
 *
 * @example collectionPlaces(program) // [offset of `new Set(xs)`]
 */
export const collectionPlaces = (program: Node): ReadonlyArray<number> =>
  A.appendAll(nativeCollections(program), nativeCollectionsPassedOn(program))
