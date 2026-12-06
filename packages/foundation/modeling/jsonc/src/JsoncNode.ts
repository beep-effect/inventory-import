/**
 * The recursive JSONC AST node and the path vocabulary used to navigate it.
 *
 * **Details**
 *
 * `JsoncNode` is a `S.Class` with a `S.suspend` self-reference for `children`;
 * it deliberately carries no parent pointers (circular references would break
 * structural equality, serialization and Schema encode/decode). Navigation
 * methods walk `children` locally and return `Option`, never a `NotFound`
 * error. Value extraction (`toValue`) is a pure total function.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { thunkNull, thunkUndefined } from "@beep/utils/thunk"

import { $I } from "./internal/identity.ts"
import { MAX_NESTING_DEPTH } from "./internal/limits.ts"

/**
 * One step of a JSONC path: an object key or a non-negative array index.
 *
 * **Details**
 *
 * A single path segment: a `string` for object property keys or a non-negative integer for array indices.
 *
 * **Example** (Guard a segment kind)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { JsoncSegment } from "@beep/jsonc/JsoncNode"
 *
 * S.is(JsoncSegment)("port") // => true
 * S.is(JsoncSegment)(1.5) // => false
 * ```
 *
 * @category models
 */
export const JsoncSegment = S.Union([S.String, S.Natural]).pipe(
  $I.annotate("JsoncSegment", {
    description: "One step of a JSONC path: an object key or a non-negative array index."
  })
)

export type JsoncSegment = typeof JsoncSegment.Type
export declare namespace JsoncSegment {
  /**
   * `JsoncSegment` as it is encoded.
   *
   * @category models
   */
  export type Encoded = string | number
}

/**
 * An ordered list of segments locating a value inside a JSONC document.
 *
 * **Details**
 *
 * An ordered sequence of {@link JsoncSegment} values describing a location within a JSONC document tree. The empty
 * path names the document root.
 *
 * **Example** (Validate a path)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { JsoncPath } from "@beep/jsonc/JsoncNode"
 *
 * S.is(JsoncPath)(["servers", 0, "port"]) // => true
 * S.is(JsoncPath)([-1]) // => false
 * ```
 *
 * @category models
 */
export const JsoncPath = S.Array(JsoncSegment).pipe(
  $I.annotate("JsoncPath", {
    description: "An ordered list of segments locating a value inside a JSONC document."
  })
)

export type JsoncPath = typeof JsoncPath.Type
export declare namespace JsoncPath {
  /**
   * `JsoncPath` as it is encoded.
   *
   * @category models
   */
  export type Encoded = readonly (string | number)[]
}

/**
 * The kind of a JSONC AST node.
 *
 * **Details**
 *
 * Discriminator values for JSONC AST node types: the JSON value types, the structural types `object` and `array`,
 * and the `property` key-value pair.
 *
 * **Example** (Branch on a node type with the kit matcher)
 *
 * ```ts
 * import { JsoncNodeType } from "@beep/jsonc/JsoncNode"
 *
 * const describe = JsoncNodeType.match({
 *   object: () => "container",
 *   array: () => "container",
 *   property: () => "pair",
 *   string: () => "leaf",
 *   number: () => "leaf",
 *   boolean: () => "leaf",
 *   null: () => "leaf",
 * })
 *
 * describe("array") // => "container"
 * ```
 *
 * @category models
 */
// literal-case: jsonc-parser's node type names, which the oracle tests compare
export const JsoncNodeType = LiteralKit(["object", "array", "property", "string", "number", "boolean", "null"]).pipe(
  $I.annotate("JsoncNodeType", {
    description: "The kind of a JSONC AST node."
  })
)

export type JsoncNodeType = typeof JsoncNodeType.Type
export declare namespace JsoncNodeType {
  /**
   * `JsoncNodeType` as it is encoded.
   *
   * @category models
   */
  export type Encoded = "string" | "number" | "boolean" | "object" | "array" | "property" | "null"
}

/**
 * An immutable JSONC AST node with a tight source span and optional children.
 *
 * **Details**
 *
 * An immutable JSONC AST node produced by `Jsonc.parseTree`.
 *
 * The `parent` field present in Microsoft's `jsonc-parser` is intentionally
 * omitted: circular references would break structural equality, serialization
 * and Schema encode/decode. Child relationships are expressed through
 * `children`, and the recursive type is handled with `S.suspend`.
 *
 * - `type` is the {@link JsoncNodeType} discriminator.
 * - `offset` and `length` give the node's span in the source. Spans are tight:
 *   they never swallow trailing whitespace or comments.
 * - `value` holds the decoded value for leaf nodes and is omitted for
 *   structural nodes.
 * - `colonOffset` is the offset of the `:` separator on `property` nodes.
 * - `children` lists child nodes for `object`, `array` and `property` nodes.
 *
 * **Gotchas**
 *
 * Construct with `JsoncNode.make(...)`. Constructing a deep tree by hand
 * re-validates every subtree per level, so prefer `Jsonc.parseTree` for real
 * documents.
 *
 * **Example** (Navigate a parsed tree)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 * import { Jsonc } from "@beep/jsonc/Jsonc"
 *
 * const root = Jsonc.parseTreeResult('{ "a": [10, 20] }').pipe(Result.getOrThrow, O.getOrThrow)
 *
 * O.map(root.find(["a", 1]), (node) => node.value) // => O.some(20)
 * root.pathAt(9) // => O.some(["a", 0])
 * ```
 *
 * @category models
 */
export class JsoncNode extends S.Class<JsoncNode, { readonly brand: unique symbol }>($I.id("JsoncNode"))(
  {
    type: JsoncNodeType,
    offset: S.Finite,
    length: S.Finite,
    value: S.optionalKey(S.Unknown),
    colonOffset: S.optionalKey(S.Finite),
    children: S.suspend((): S.Codec<JsoncNode, JsoncNode.Encoded> => JsoncNode).pipe(S.Array, S.optionalKey)
  },
  {
    description: "An immutable JSONC AST node with a tight source span and optional children."
  }
) {
  /**
   * Find a descendant node by path.
   *
   * **Details**
   *
   * String segments navigate object properties; number segments navigate
   * array indices. Returns `O.none()` when any segment cannot be resolved,
   * including a number segment that is not a non-negative integer (`0.5`,
   * `-1`), which never addresses an element.
   *
   * **Example** (Resolve a nested array element)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import { Jsonc } from "@beep/jsonc/Jsonc"
   *
   * const root = Jsonc.parseTreeResult('{ "a": { "b": [10, 20] } }').pipe(Result.getOrThrow, O.getOrThrow)
   *
   * O.map(root.find(["a", "b", 1]), (node) => node.value) // => O.some(20)
   * root.find(["missing"]) // => O.none()
   * ```
   */
  find(path: JsoncPath): O.Option<JsoncNode> {
    return A.reduce(path, O.some<JsoncNode>(this), (current, segment) => O.flatMap(current, childAt(segment)))
  }

  /**
   * Find the innermost node whose span covers `offset`.
   *
   * **Example** (Locate the node under a cursor)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import { Jsonc } from "@beep/jsonc/Jsonc"
   * import * as Str from "effect/String"
   *
   * const text = '{ "a": { "b": 42 } }'
   * const root = Jsonc.parseTreeResult(text).pipe(Result.getOrThrow, O.getOrThrow)
   *
   * O.map(root.findAtOffset(O.getOrThrow(Str.indexOf("42")(text))), (node) => node.type) // => O.some("number")
   * ```
   */
  findAtOffset(offset: number): O.Option<JsoncNode> {
    return findAtOffsetImpl(this, offset, 0)
  }

  /**
   * Return the JSON path to the innermost node covering `offset`. The inverse
   * of {@link JsoncNode.find}.
   *
   * **Example** (Recover the path under a cursor)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import { Jsonc } from "@beep/jsonc/Jsonc"
   * import * as Str from "effect/String"
   *
   * const text = '{ "a": { "b": 42 } }'
   * const root = Jsonc.parseTreeResult(text).pipe(Result.getOrThrow, O.getOrThrow)
   *
   * root.pathAt(O.getOrThrow(Str.indexOf("42")(text))) // => O.some(["a", "b"])
   * ```
   */
  pathAt(offset: number): O.Option<JsoncPath> {
    return buildPath(this, offset, A.empty(), 0)
  }

  /**
   * Reconstruct the plain JavaScript value represented by this subtree. Pure
   * and total.
   *
   * **Example** (Evaluate a subtree)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import { Jsonc } from "@beep/jsonc/Jsonc"
   *
   * const root = Jsonc.parseTreeResult('{ "x": [1, { "y": true }] }').pipe(Result.getOrThrow, O.getOrThrow)
   *
   * root.toValue() // => { x: [1, { y: true }] }
   * ```
   */
  toValue(): unknown {
    return evaluateNode(this, 0)
  }
}

export declare namespace JsoncNode {
  /**
   * Plain-record form of a node, with `children` as plain records too.
   *
   * @category models
   */
  export interface Encoded {
    readonly type: JsoncNodeType
    readonly offset: number
    readonly length: number
    readonly value?: unknown
    readonly colonOffset?: number
    readonly children?: ReadonlyArray<JsoncNode.Encoded>
  }
}

/**
 * Construct a trusted parser node without revalidating its recursive children.
 *
 * **Details**
 *
 * Constructing a `JsoncNode` through `make` re-parses the recursive `children`
 * field, and each element parse re-runs the class transformation, so
 * construction cost doubles per nesting level. The parser guarantees validity
 * by construction (every field comes straight off a scanner token), so it
 * skips the validating parse. Public callers construct through
 * `JsoncNode.make`.
 *
 * **Gotchas**
 *
 * Absent optional fields must be omitted, never passed as an explicit
 * `undefined`.
 *
 * **Example** (Build a leaf without validation)
 *
 * ```ts
 * import { makeNodeUnsafe } from "@beep/jsonc/JsoncNode"
 *
 * const leaf = makeNodeUnsafe({ type: "number", offset: 0, length: 2, value: 42 })
 *
 * leaf.toValue() // => 42
 * ```
 *
 * @category constructors
 */
export const makeNodeUnsafe = (props: JsoncNode.Encoded): JsoncNode => JsoncNode.make(props, { disableChecks: true })

const propertyKey = (prop: JsoncNode): O.Option<JsoncSegment> =>
  JsoncNodeType.is.property(prop.type)
    ? O.fromUndefinedOr(prop.children).pipe(
        O.flatMap(A.head),
        O.map((keyNode) => keyNode.value),
        O.filter((value): value is JsoncSegment => P.isString(value) || P.isNumber(value))
      )
    : O.none()

const covers: {
  (node: JsoncNode, offset: number): boolean
  (offset: number): (node: JsoncNode) => boolean
} = dual(2, (node: JsoncNode, offset: number): boolean => offset >= node.offset && offset < node.offset + node.length)

const isNonNegativeIntegerIndexThatAGetWouldNotFloor = S.is(S.Natural)

const childAt: {
  (node: JsoncNode, segment: JsoncSegment): O.Option<JsoncNode>
  (segment: JsoncSegment): (node: JsoncNode) => O.Option<JsoncNode>
} = dual(2, (node: JsoncNode, segment: JsoncSegment): O.Option<JsoncNode> => {
  const children = O.fromUndefinedOr(node.children)
  if (P.isString(segment)) {
    return JsoncNodeType.is.object(node.type)
      ? children.pipe(
          O.flatMap(A.findFirst((child) => O.contains(propertyKey(child), segment))),
          O.flatMap((prop) => O.flatMap(O.fromUndefinedOr(prop.children), A.get(1)))
        )
      : O.none()
  }
  return JsoncNodeType.is.array(node.type) && isNonNegativeIntegerIndexThatAGetWouldNotFloor(segment)
    ? O.flatMap(children, A.get(segment))
    : O.none()
})

const findAtOffsetImpl: {
  (node: JsoncNode, offset: number, depth: number): O.Option<JsoncNode>
  (offset: number, depth: number): (node: JsoncNode) => O.Option<JsoncNode>
} = dual(3, (node: JsoncNode, offset: number, depth: number): O.Option<JsoncNode> => {
  if (!covers(node, offset)) {
    return O.none()
  }
  if (depth >= MAX_NESTING_DEPTH) {
    return O.some(node)
  }
  return O.match(O.fromUndefinedOr(node.children), {
    onNone: () => O.some(node),
    onSome: (children) =>
      A.findFirst(children, covers(offset)).pipe(
        O.flatMap(findAtOffsetImpl(offset, depth + 1)),
        O.orElseSome(() => node)
      )
  })
})

const buildPath: {
  (node: JsoncNode, offset: number, currentPath: ReadonlyArray<JsoncSegment>, depth: number): O.Option<JsoncPath>
  (offset: number, currentPath: ReadonlyArray<JsoncSegment>, depth: number): (node: JsoncNode) => O.Option<JsoncPath>
} = dual(
  4,
  (node: JsoncNode, offset: number, currentPath: ReadonlyArray<JsoncSegment>, depth: number): O.Option<JsoncPath> => {
    if (!covers(node, offset)) {
      return O.none()
    }
    if (depth >= MAX_NESTING_DEPTH) {
      return O.some(currentPath)
    }
    return O.match(O.fromUndefinedOr(node.children), {
      onNone: () => O.some(currentPath),
      onSome: (children) => {
        if (JsoncNodeType.is.object(node.type)) {
          return pathThroughFirstCoveringKeyedProperty(children, offset, currentPath, depth)
        }
        return JsoncNodeType.is.array(node.type)
          ? pathThroughFirstCoveringElement(children, offset, currentPath, depth)
          : O.some(currentPath)
      }
    })
  }
)

const pathThroughFirstCoveringKeyedProperty: {
  (
    children: ReadonlyArray<JsoncNode>,
    offset: number,
    currentPath: ReadonlyArray<JsoncSegment>,
    depth: number
  ): O.Option<JsoncPath>
  (
    offset: number,
    currentPath: ReadonlyArray<JsoncSegment>,
    depth: number
  ): (children: ReadonlyArray<JsoncNode>) => O.Option<JsoncPath>
} = dual(
  4,
  (
    children: ReadonlyArray<JsoncNode>,
    offset: number,
    currentPath: ReadonlyArray<JsoncSegment>,
    depth: number
  ): O.Option<JsoncPath> =>
    O.match(
      A.findFirst(children, (prop) => O.isSome(propertyKey(prop)) && covers(prop, offset)),
      {
        onNone: () => O.some(currentPath),
        onSome: (prop) => {
          const valuePath = O.match(propertyKey(prop), {
            onNone: () => currentPath,
            onSome: (key) => A.append(currentPath, key)
          })
          return O.fromUndefinedOr(prop.children).pipe(
            O.flatMap(A.get(1)),
            O.filter(covers(offset)),
            O.flatMap(buildPath(offset, valuePath, depth + 1)),
            O.orElseSome(() => valuePath)
          )
        }
      }
    )
)

const pathThroughFirstCoveringElement: {
  (
    children: ReadonlyArray<JsoncNode>,
    offset: number,
    currentPath: ReadonlyArray<JsoncSegment>,
    depth: number
  ): O.Option<JsoncPath>
  (
    offset: number,
    currentPath: ReadonlyArray<JsoncSegment>,
    depth: number
  ): (children: ReadonlyArray<JsoncNode>) => O.Option<JsoncPath>
} = dual(
  4,
  (
    children: ReadonlyArray<JsoncNode>,
    offset: number,
    currentPath: ReadonlyArray<JsoncSegment>,
    depth: number
  ): O.Option<JsoncPath> =>
    O.match(A.findFirstIndex(children, covers(offset)), {
      onNone: () => O.some(currentPath),
      onSome: (index) => O.flatMap(A.get(children, index), buildPath(offset, A.append(currentPath, index), depth + 1))
    })
)

const propertyEntry = (prop: JsoncNode): O.Option<readonly [JsoncSegment, JsoncNode]> =>
  O.all([
    propertyKey(prop),
    O.fromUndefinedOr(prop.children).pipe(
      O.filter((pair) => pair.length === 2),
      O.flatMap(A.get(1))
    )
  ])

const objectOf: {
  (props: ReadonlyArray<JsoncNode>, depth: number): Record<string, unknown>
  (depth: number): (props: ReadonlyArray<JsoncNode>) => Record<string, unknown>
} = dual(2, (props: ReadonlyArray<JsoncNode>, depth: number): Record<string, unknown> => {
  const obj = R.empty<string, unknown>()
  for (const [key, valueNode] of A.getSomes(A.map(props, propertyEntry))) {
    Object.defineProperty(obj, `${key}`, {
      value: evaluateNode(valueNode, depth + 1),
      writable: true,
      enumerable: true,
      configurable: true
    })
  }
  return obj
})

const evaluateNode: {
  (node: JsoncNode, depth: number): unknown
  (depth: number): (node: JsoncNode) => unknown
} = dual(2, (node: JsoncNode, depth: number): unknown => {
  if (depth >= MAX_NESTING_DEPTH) {
    return JsoncNodeType.match(node.type, {
      object: R.empty,
      array: A.empty<unknown>,
      property: thunkNull,
      string: thunkNull,
      number: thunkNull,
      boolean: thunkNull,
      null: thunkNull
    })
  }
  const children = O.fromUndefinedOr(node.children)
  const thunkNodeValue = () => node.value
  return JsoncNodeType.match(node.type, {
    object: () => O.match(children, { onNone: () => R.empty<string, unknown>(), onSome: objectOf(depth) }),
    array: () => O.match(children, { onNone: A.empty<unknown>, onSome: A.map(evaluateNode(depth + 1)) }),
    property: () =>
      children.pipe(O.flatMap(A.get(1)), O.match({ onNone: thunkUndefined, onSome: evaluateNode(depth + 1) })),
    string: thunkNodeValue,
    number: thunkNodeValue,
    boolean: thunkNodeValue,
    null: thunkNodeValue
  })
})

/**
 * The JSONC container kind a path segment addresses.
 *
 * **Details**
 *
 * The container kind a path segment addresses: a string key enters an object, a number enters an array.
 *
 * **Example** (Guard a container kind)
 *
 * ```ts
 * import { NavigateContainer } from "@beep/jsonc/JsoncNode"
 *
 * NavigateContainer.is.object("object") // => true
 * NavigateContainer.is.object("array") // => false
 * ```
 *
 * @category models
 */
// literal-case: jsonc-parser's container node types, the words of `JsoncNodeType`
export const NavigateContainer = LiteralKit(["object", "array"]).pipe(
  $I.annotate("NavigateContainer", { description: "The JSONC container kind a path segment addresses." })
)

export type NavigateContainer = typeof NavigateContainer.Type
export declare namespace NavigateContainer {
  /**
   * `NavigateContainer` as it is encoded.
   *
   * @category models
   */
  export type Encoded = "object" | "array"
}
