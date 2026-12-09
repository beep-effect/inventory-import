/**
 * Reading a property node of a JSONC tree.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import type { JsoncNode } from "../JsoncNode.ts"

/**
 * The value node of a property node: its second child, when it has exactly a key and a value.
 *
 * **Details**
 *
 * A property still being typed (a key with no value yet) has one child and
 * yields `None`, as does a node with no children at all.
 *
 * **Example** (Read the value of a property)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 * import { Jsonc } from "@beep/jsonc/Jsonc"
 * import { valueOfProperty } from "./property.ts"
 *
 * const root = Jsonc.parseTreeResult('{"a": 1}').pipe(Result.getOrThrow, O.getOrThrow)
 * const property = O.fromUndefinedOr(root.children).pipe(O.flatMap(A.get(0)), O.getOrThrow)
 * valueOfProperty(property).pipe(O.map((value) => value.value)) // => O.some(1)
 * ```
 *
 * @category getters
 */
export const valueOfProperty = (property: JsoncNode): O.Option<JsoncNode> =>
  O.fromUndefinedOr(property.children).pipe(
    O.filter((pair) => pair.length === 2),
    O.flatMap(A.get(1))
  )
