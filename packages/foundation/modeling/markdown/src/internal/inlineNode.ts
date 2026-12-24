/**
 * Ported from commonmark.js@0.31.2 (https://github.com/commonmark/commonmark.js)
 *
 * **Details**
 *
 * Copyright (c) 2014-2023 John MacFarlane
 * License: BSD-2-Clause
 *
 * The mutable node list the inline pass builds into, and the sibling
 * operations upstream's `node` provides.
 *
 * It exists for one reason: `processEmphasis` reaches back to a text node it
 * recorded on the delimiter stack, truncates it, moves every node BETWEEN two
 * delimiters into a new emphasis node, and unlinks what is left empty. On an
 * array that is O(n) index lookups per match, which turns the pathological
 * emphasis corpus quadratic; on a doubly linked list every one of those steps
 * is O(1), which is the whole reason upstream uses one. `inlineParser.ts`
 * materializes the immutable, mdast-shaped classes once the list is final.
 *
 * Leaf module: imports only node-shape types.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as P from "effect/Predicate"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { BreakStyle, EmphasisChar, ReferenceType } from "../MarkdownNode.ts"
import { $I } from "./identity.ts"

/**
 * Inline node kinds built by the engine.
 *
 * @see {@link InlineNodeType.Encoded} for the input alternatives including `"text"` and `"inlineCode"`
 * @category models
 
 */
// literal-case: CommonMark, GFM, and mdast specification spellings
export const InlineNodeType = LiteralKit([
  "text",
  "inlineCode",
  "html",
  "break",
  "emphasis",
  "strong",
  "delete",
  "link",
  "image",
  "linkReference",
  "imageReference",
  "footnoteReference"
]).pipe($I.annotate("InlineNodeType", { description: "Inline node kinds built by the engine." }))

export type InlineNodeType = typeof InlineNodeType.Type

export declare namespace InlineNodeType {
  /**
   * The encoded form accepted by `InlineNodeType`.
   *
   * @see {@link InlineNodeType} for the schema that distinguishes the cases including `"text"` and `"inlineCode"`
   * @category models
   */
  export type Encoded =
    | "text"
    | "inlineCode"
    | "html"
    | "break"
    | "emphasis"
    | "strong"
    | "delete"
    | "link"
    | "image"
    | "linkReference"
    | "imageReference"
    | "footnoteReference"
}

/**
 * Per-kind fields, all optional and unset until a construct populates them.
 *
 * **Details**
 *
 * Mutable engine state (D-42): constructs fill these in after the node is
 * linked, and only materialization reads them.
 *
 * **Example** (Record an emphasis marker)
 *
 * ```ts
 * import { InlineNodeData } from "./inlineNode.ts"
 *
 * const data = new InlineNodeData()
 * data.markerChar = "_"
 * void [data.markerChar, data.url]
 * ```
 *
 * @category models
 */
export class InlineNodeData {
  private readonly _breakStyle = MutableRef.make<BreakStyle | undefined>(undefined)
  private readonly _escaped = MutableRef.make<boolean | undefined>(undefined)
  private readonly _identifier = MutableRef.make<string | undefined>(undefined)
  private readonly _label = MutableRef.make<string | undefined>(undefined)
  private readonly _markerChar = MutableRef.make<EmphasisChar | undefined>(undefined)
  private readonly _referenceType = MutableRef.make<ReferenceType | undefined>(undefined)
  private readonly _title = MutableRef.make<string | undefined>(undefined)
  private readonly _url = MutableRef.make<string | undefined>(undefined)

  get breakStyle(): BreakStyle | undefined {
    return MutableRef.get(this._breakStyle)
  }
  set breakStyle(value: BreakStyle | undefined) {
    MutableRef.set(this._breakStyle, value)
  }

  get escaped(): boolean | undefined {
    return MutableRef.get(this._escaped)
  }
  set escaped(value: boolean | undefined) {
    MutableRef.set(this._escaped, value)
  }

  get identifier(): string | undefined {
    return MutableRef.get(this._identifier)
  }
  set identifier(value: string | undefined) {
    MutableRef.set(this._identifier, value)
  }

  get label(): string | undefined {
    return MutableRef.get(this._label)
  }
  set label(value: string | undefined) {
    MutableRef.set(this._label, value)
  }

  get markerChar(): EmphasisChar | undefined {
    return MutableRef.get(this._markerChar)
  }
  set markerChar(value: EmphasisChar | undefined) {
    MutableRef.set(this._markerChar, value)
  }

  get referenceType(): ReferenceType | undefined {
    return MutableRef.get(this._referenceType)
  }
  set referenceType(value: ReferenceType | undefined) {
    MutableRef.set(this._referenceType, value)
  }

  get title(): string | undefined {
    return MutableRef.get(this._title)
  }
  set title(value: string | undefined) {
    MutableRef.set(this._title, value)
  }

  get url(): string | undefined {
    return MutableRef.get(this._url)
  }
  set url(value: string | undefined) {
    MutableRef.set(this._url, value)
  }
}

/**
 * A node under construction, with its sibling and child links.
 *
 * **Details**
 *
 * Mutable engine state (D-42): the doubly linked list `processEmphasis`
 * splices in O(1). `start` and `end` are local indices into the leaf's
 * content, resolved to source offsets at materialization; `value` is the
 * literal content, for the kinds that carry it.
 *
 * **Example** (Open a detached node)
 *
 * ```ts
 * import { InlineNode } from "./inlineNode.ts"
 *
 * const node = new InlineNode("text", 0, 5, "hello")
 * void [node.value, node.parent]
 * ```
 *
 * @category models
 */
export class InlineNode {
  readonly data = new InlineNodeData()
  private readonly _end: MutableRef.MutableRef<number>
  private readonly _firstChild = MutableRef.make<InlineNode | undefined>(undefined)
  private readonly _lastChild = MutableRef.make<InlineNode | undefined>(undefined)
  private readonly _next = MutableRef.make<InlineNode | undefined>(undefined)
  private readonly _parent = MutableRef.make<InlineNode | undefined>(undefined)
  private readonly _prev = MutableRef.make<InlineNode | undefined>(undefined)
  private readonly _start: MutableRef.MutableRef<number>
  readonly type: InlineNodeType
  private readonly _value: MutableRef.MutableRef<string>

  constructor(type: InlineNodeType, start: number, end: number, value: string) {
    this.type = type
    this._start = MutableRef.make(start)
    this._end = MutableRef.make(end)
    this._value = MutableRef.make(value)
  }

  get end(): number {
    return MutableRef.get(this._end)
  }
  set end(value: number) {
    MutableRef.set(this._end, value)
  }

  get firstChild(): InlineNode | undefined {
    return MutableRef.get(this._firstChild)
  }
  set firstChild(value: InlineNode | undefined) {
    MutableRef.set(this._firstChild, value)
  }

  get lastChild(): InlineNode | undefined {
    return MutableRef.get(this._lastChild)
  }
  set lastChild(value: InlineNode | undefined) {
    MutableRef.set(this._lastChild, value)
  }

  get next(): InlineNode | undefined {
    return MutableRef.get(this._next)
  }
  set next(value: InlineNode | undefined) {
    MutableRef.set(this._next, value)
  }

  get parent(): InlineNode | undefined {
    return MutableRef.get(this._parent)
  }
  set parent(value: InlineNode | undefined) {
    MutableRef.set(this._parent, value)
  }

  get prev(): InlineNode | undefined {
    return MutableRef.get(this._prev)
  }
  set prev(value: InlineNode | undefined) {
    MutableRef.set(this._prev, value)
  }

  get start(): number {
    return MutableRef.get(this._start)
  }
  set start(value: number) {
    MutableRef.set(this._start, value)
  }

  get value(): string {
    return MutableRef.get(this._value)
  }
  set value(value: string) {
    MutableRef.set(this._value, value)
  }
}

/**
 * Open a node with no links.
 *
 * @category constructors
 */
export const makeInlineNode: {
  /**
   * Data-first: pass the node type, local bounds, and optional literal value.
   *
   * **Example** (Create a detached text node)
   *
   * ```ts
   * import { makeInlineNode } from "./inlineNode.ts"
   *
   * const node = makeInlineNode("text", 0, 5, "hello")
   * void [node.value, node.parent]
   * ```
   */
  (type: InlineNodeType, start: number, end: number, value?: string): InlineNode
  /**
   * Data-last: bind the local bounds and optional literal value for a pipe.
   *
   * **Example** (Pipe a node kind into makeInlineNode)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import type { InlineNodeType } from "./inlineNode.ts"
   * import { makeInlineNode } from "./inlineNode.ts"
   *
   * const kind: InlineNodeType = "text"
   * const node = pipe(kind, makeInlineNode(0, 5, "hello"))
   * void [node.value, node.parent]
   * ```
   */
  (start: number, end: number, value?: string): (type: InlineNodeType) => InlineNode
} = dual(
  (args) => P.isString(args[0]),
  (type: InlineNodeType, start: number, end: number, value = ""): InlineNode => new InlineNode(type, start, end, value)
)

/**
 * Append `child` to `parent`'s children.
 *
 * @category combinators
 */
export const appendChild: {
  /**
   * Data-first: append `child` directly to `parent`.
   *
   * **Example** (Append a child to a container)
   *
   * ```ts
   * import { appendChild, makeInlineNode } from "./inlineNode.ts"
   *
   * const parent = makeInlineNode("emphasis", 0, 3)
   * const child = makeInlineNode("text", 1, 2, "a")
   * appendChild(parent, child)
   * void [parent.firstChild === child, child.parent === parent]
   * ```
   */
  (parent: InlineNode, child: InlineNode): void
  /**
   * Data-last: bind `child` for a pipe over `parent`.
   *
   * **Example** (Pipe a container into appendChild)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { appendChild, makeInlineNode } from "./inlineNode.ts"
   *
   * const parent = makeInlineNode("emphasis", 0, 3)
   * const child = makeInlineNode("text", 1, 2, "a")
   * pipe(parent, appendChild(child))
   * void [parent.firstChild === child, child.parent === parent]
   * ```
   */
  (child: InlineNode): (parent: InlineNode) => void
} = dual(2, (parent: InlineNode, child: InlineNode): void => {
  unlink(child)
  child.parent = parent
  child.prev = parent.lastChild
  child.next = undefined
  if (parent.lastChild === undefined) {
    parent.firstChild = child
  } else {
    parent.lastChild.next = child
  }
  parent.lastChild = child
})

/**
 * Insert `sibling` immediately after `node`.
 *
 * @category combinators
 */
export const insertAfter: {
  /**
   * Data-first: splice `sibling` right after `node`.
   *
   * **Example** (Insert a sibling between children)
   *
   * ```ts
   * import { appendChild, insertAfter, makeInlineNode } from "./inlineNode.ts"
   *
   * const parent = makeInlineNode("emphasis", 0, 4)
   * const first = makeInlineNode("text", 1, 2, "a")
   * const second = makeInlineNode("text", 2, 3, "b")
   * appendChild(parent, first)
   * insertAfter(first, second)
   * void [first.next === second, parent.lastChild === second]
   * ```
   */
  (node: InlineNode, sibling: InlineNode): void
  /**
   * Data-last: bind `sibling` for a pipe over `node`.
   *
   * **Example** (Pipe a node into insertAfter)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { appendChild, insertAfter, makeInlineNode } from "./inlineNode.ts"
   *
   * const parent = makeInlineNode("emphasis", 0, 4)
   * const first = makeInlineNode("text", 1, 2, "a")
   * const second = makeInlineNode("text", 2, 3, "b")
   * appendChild(parent, first)
   * pipe(first, insertAfter(second))
   * void [first.next === second, parent.lastChild === second]
   * ```
   */
  (sibling: InlineNode): (node: InlineNode) => void
} = dual(2, (node: InlineNode, sibling: InlineNode): void => {
  unlink(sibling)
  sibling.parent = node.parent
  sibling.prev = node
  sibling.next = node.next
  if (node.next === undefined) {
    if (node.parent !== undefined) {
      node.parent.lastChild = sibling
    }
  } else {
    node.next.prev = sibling
  }
  node.next = sibling
})

/**
 * Move `first` and every sibling after it, up to but excluding `stop`, to the
 * end of `parent`'s children, keeping their order.
 *
 * **Details**
 *
 * The splice every pairing construct ends with: emphasis and strikethrough
 * adopt the nodes between their two delimiters, and a link adopts everything
 * after its opener (`stop` is `undefined`).
 *
 * @category combinators
 */
export const moveSiblings: {
  /**
   * Data-first: move the sibling span `[first, stop)` into `parent`.
   *
   * **Example** (Wrap the nodes between two delimiters)
   *
   * ```ts
   * import { appendChild, childrenOf, makeInlineNode, moveSiblings } from "./inlineNode.ts"
   *
   * const root = makeInlineNode("text", 0, 3)
   * const open = makeInlineNode("text", 0, 1, "*")
   * const word = makeInlineNode("text", 1, 2, "a")
   * const close = makeInlineNode("text", 2, 3, "*")
   * for (const node of [open, word, close]) appendChild(root, node)
   * const emphasis = makeInlineNode("emphasis", 1, 2)
   * moveSiblings(emphasis, word, close)
   * void [childrenOf(emphasis).length, open.next === close]
   * ```
   */
  (parent: InlineNode, first: InlineNode | undefined, stop: InlineNode | undefined): void
  /**
   * Data-last: bind the sibling span `[first, stop)` for a pipe over `parent`.
   *
   * **Example** (Pipe a container into moveSiblings)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { appendChild, childrenOf, makeInlineNode, moveSiblings } from "./inlineNode.ts"
   *
   * const root = makeInlineNode("text", 0, 3)
   * const open = makeInlineNode("text", 0, 1, "*")
   * const word = makeInlineNode("text", 1, 2, "a")
   * const close = makeInlineNode("text", 2, 3, "*")
   * for (const node of [open, word, close]) appendChild(root, node)
   * const emphasis = makeInlineNode("emphasis", 1, 2)
   * pipe(emphasis, moveSiblings(word, close))
   * void [childrenOf(emphasis).length, open.next === close]
   * ```
   */
  (first: InlineNode | undefined, stop: InlineNode | undefined): (parent: InlineNode) => void
} = dual(3, (parent: InlineNode, first: InlineNode | undefined, stop: InlineNode | undefined): void => {
  let node = first
  while (node !== undefined && node !== stop) {
    const following = node.next
    appendChild(parent, node)
    node = following
  }
})

/**
 * Detach `node` from its siblings and parent.
 *
 * **Example** (Detach the only child)
 *
 * ```ts
 * import { appendChild, makeInlineNode, unlink } from "./inlineNode.ts";
 *
 * const parent = makeInlineNode("emphasis", 0, 3);
 * const child = makeInlineNode("text", 1, 2, "a");
 * appendChild(parent, child);
 * unlink(child);
 * void [parent.firstChild, child.parent]
 * ```
 *
 * @category programs
 */
export const unlink = (node: InlineNode): void => {
  if (node.prev !== undefined) {
    node.prev.next = node.next
  } else if (node.parent !== undefined) {
    node.parent.firstChild = node.next
  }

  if (node.next !== undefined) {
    node.next.prev = node.prev
  } else if (node.parent !== undefined) {
    node.parent.lastChild = node.prev
  }

  node.prev = undefined
  node.next = undefined
  node.parent = undefined
}

/**
 * Every child of `node`, in order.
 *
 * **Example** (Read children in sibling order)
 *
 * ```ts
 * import * as A from "effect/Array";
 * import { appendChild, childrenOf, makeInlineNode } from "./inlineNode.ts";
 *
 * const parent = makeInlineNode("emphasis", 0, 4);
 * appendChild(parent, makeInlineNode("text", 1, 2, "a"));
 * appendChild(parent, makeInlineNode("text", 2, 3, "b"));
 * void [A.join(A.map(childrenOf(parent), (child) => child.value), "")]
 * ```
 *
 * @category getters
 */
export const childrenOf = (node: InlineNode): ReadonlyArray<InlineNode> => {
  const children: InlineNode[] = []
  for (let child = node.firstChild; child !== undefined; child = child.next) {
    children.push(child)
  }
  return children
}
