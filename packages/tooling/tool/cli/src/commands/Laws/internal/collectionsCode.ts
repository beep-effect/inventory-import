/**
 * What `collections:check` reads in a file (Benjamin, 2026-11-29, "Effect's collections, round one"): every use of the
 * native `Map` or `Set`, as a value or as a type. The one thing a reader must not break: it reads syntax only, by the
 * global's name, so a place is one a person reads once and `WeakMap`, `WeakSet` and Effect's own `HashMap.HashMap`
 * (a qualified name) never count.
 *
 * **Details**
 *
 * - A value: `new Map(…)`, `Map(…)`, a member of the global (`Map.groupBy`, `Set.prototype`), `x instanceof Set`, and
 *   the global read off `globalThis`, `window` or `self` (`globalThis.Map`), passed on or used.
 * - A type: a reference named `Map`, `Set`, `ReadonlyMap` or `ReadonlySet`, in an annotation, a generic argument, a
 *   prop or an `extends` or `implements` clause.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"

import { bare, isNamed } from "./idiomsCode.ts"
import { nodesOf } from "./shapesCode.ts"
import type { Node } from "./tryCode.ts"
import { isNode } from "./tryCode.ts"

/** The native collections as values. */
const valueNames: ReadonlyArray<string> = ["Map", "Set"]

/** The native collections as types, their readonly views included. */
const typeNames: ReadonlyArray<string> = ["Map", "Set", "ReadonlyMap", "ReadonlySet"]

/** The names the global object goes by. */
const globalObjects: ReadonlyArray<string> = ["globalThis", "window", "self"]

/** Whether a node reads the global off the global object: `globalThis.Map`, `window.Set`. */
const isGlobalRead = (value: unknown): boolean => {
  const node = bare(value)
  return (
    isNode(node) &&
    node.type === "MemberExpression" &&
    node["computed"] !== true &&
    isNamed(bare(node["object"]), globalObjects) &&
    isNamed(node["property"], valueNames)
  )
}

/** Whether a node is the native `Map` or `Set` as a value: the bare global, or the global read off `globalThis`. */
const isNativeValue = (value: unknown): boolean => isNamed(bare(value), valueNames) || isGlobalRead(value)

/** The operand a node uses the global through: a call's or a construction's callee, a member's object, `instanceof`'s right. */
const operandOf = (node: Node): unknown =>
  Match.value(node.type).pipe(
    Match.whenOr("NewExpression", "CallExpression", () => bare(node["callee"])),
    Match.when("MemberExpression", () => bare(node["object"])),
    Match.when("BinaryExpression", () => (node["operator"] === "instanceof" ? bare(node["right"]) : undefined)),
    Match.orElse(() => undefined)
  )

/** A member of the global, `Map.groupBy`: said at the global; `new globalThis.Map()` is said once, by its call. */
const memberPlace = (node: Node): ReadonlyArray<number> => {
  const object = operandOf(node)
  return !isGlobalRead(node) && isNode(object) && isNativeValue(object) ? [object.start] : []
}

/** How each kind of node that can use a native collection is read, by its type. */
const readers: Readonly<Record<string, (node: Node) => ReadonlyArray<number>>> = {
  NewExpression: (node) => (isNativeValue(operandOf(node)) ? [node.start] : []),
  CallExpression: (node) => (isNativeValue(operandOf(node)) ? [node.start] : []),
  BinaryExpression: (node) => (isNativeValue(operandOf(node)) ? [node.start] : []),
  MemberExpression: memberPlace,
  TSTypeReference: (node) => (isNamed(node["typeName"], typeNames) ? [node.start] : []),
  TSClassImplements: (node) => (isNamed(node["expression"], typeNames) ? [node.start] : []),
  TSInterfaceHeritage: (node) => (isNamed(node["expression"], typeNames) ? [node.start] : [])
}

/**
 * The offsets of every use of the native `Map` or `Set` in a file's tree that a call, a construction, a member or
 * `instanceof` makes, and every type that names one.
 *
 * **Example** (Locating a native map constructor)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { nativeCollections } from "./collectionsCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = "const rows = new Map()"
 * const { program } = parsedAs({ file: "reader.ts", source })
 * const tree = O.getOrThrow(program)
 * nativeCollections(tree)
 * // => [13]
 * ```
 *
 * @category getters
 */
export const nativeCollections = (program: Node): ReadonlyArray<number> =>
  A.flatMap(nodesOf(program), (node) =>
    O.match(R.get(readers, node.type), { onNone: () => [], onSome: (read) => read(node) })
  )

/** A node by where it starts and ends: an object starts where the member around it does. */
const spanOf = (node: Node) => `${node.start}:${P.isNumber(node["end"]) ? node["end"] : -1}`

/**
 * The offsets of `globalThis.Map` and the like read as a value but neither called nor constructed nor a member's
 * object: passed on, assigned, compared.
 *
 * **Example** (Locating a set constructor passed by value)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { nativeCollectionsPassedOn } from "./collectionsCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = "const Alias = globalThis.Set"
 * const { program } = parsedAs({ file: "reader.ts", source })
 * const tree = O.getOrThrow(program)
 * nativeCollectionsPassedOn(tree)
 * // => [14]
 * ```
 *
 * @category getters
 */
export const nativeCollectionsPassedOn = (program: Node): ReadonlyArray<number> => {
  const all = nodesOf(program)
  const used = A.flatMap(all, (node): ReadonlyArray<string> => {
    const operand = operandOf(node)
    return isNode(operand) ? [spanOf(operand)] : []
  })
  return A.flatMap(all, (node): ReadonlyArray<number> =>
    isGlobalRead(node) && !A.contains(used, spanOf(node)) ? [node.start] : []
  )
}

/**
 * Every place `collections:check` refuses: a native collection used as a value or named as a type.
 *
 * **Example** (Locating a native set construction)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { collectionPlaces } from "./collectionsCode.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = "new Set(rows)"
 * const { program } = parsedAs({ file: "reader.ts", source })
 * const tree = O.getOrThrow(program)
 * collectionPlaces(tree)
 * // => [0]
 * ```
 *
 * @category getters
 */
export const collectionPlaces = (program: Node): ReadonlyArray<number> =>
  A.appendAll(nativeCollections(program), nativeCollectionsPassedOn(program))
