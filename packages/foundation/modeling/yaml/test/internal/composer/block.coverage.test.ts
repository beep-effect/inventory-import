import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { YamlAlias, YamlMap, YamlNode, YamlPair, YamlScalar, YamlSeq } from "@beep/yaml/YamlNode"

import type { SemanticItem } from "../../../src/internal/composer/block.ts"
import {
  SemanticComment,
  SemanticKey,
  SemanticNode,
  SemanticValueSep,
  buildPairs,
  checkDuplicateKeys,
  checkMultilineImplicitKeys,
  checkTrailingContentOnSameLine,
  composeBlockMap,
  composeBlockSeq,
  composeFlatBlockMap,
  flattenBlockMapChildren,
  keyIdentity
} from "../../../src/internal/composer/block.ts"
import { EscapedComment } from "../../../src/internal/composer/comments.ts"
import { composeFlowMap, composeFlowSeq } from "../../../src/internal/composer/flow.ts"
import { MAX_NESTING_DEPTH, NodeMeta, createState } from "../../../src/internal/composer/state.ts"
import type { CstNodeType } from "../../../src/internal/cst.ts"
import { CstNode } from "../../../src/internal/cst.ts"
import { ParseOptionsInput } from "../../../src/internal/options.ts"

const flow = { composeFlowMap, composeFlowSeq }
const scalar: {
  (offset: number, length: number): (value: unknown) => YamlScalar
  (value: unknown, offset: number, length: number): YamlScalar
} = dual(3, (value: unknown, offset: number, length: number): YamlScalar =>
  YamlScalar.make({ value, style: "plain", offset, length })
)
const tokens = (parts: ReadonlyArray<readonly [CstNodeType, string]>) => {
  let offset = 0
  const children: CstNode[] = []
  for (const [type, source] of parts) {
    children.push(CstNode.make({ type, source, offset, length: source.length }))
    offset += source.length
  }
  return {
    text: A.join(
      A.map(parts, (part) => part[1]),
      ""
    ),
    children
  }
}
const leaf: {
  (text: string): (type: CstNodeType) => CstNode
  (type: CstNodeType, text: string): CstNode
} = dual(2, (type: CstNodeType, text: string): CstNode =>
  CstNode.make({ type, source: text, offset: 0, length: text.length })
)
const wrapper: {
  (text: string, children: ReadonlyArray<CstNode>): (type: CstNodeType) => CstNode
  (type: CstNodeType, text: string, children: ReadonlyArray<CstNode>): CstNode
} = dual(3, (type: CstNodeType, text: string, children: ReadonlyArray<CstNode>): CstNode =>
  CstNode.make({
    type,
    source: text,
    offset: 0,
    length: text.length,
    children
  })
)

// literal-case: the property names of a YAML node, as the composer's metadata spells them
const PropertyType = LiteralKit(["Tag", "Anchor"])
type PropertyType = typeof PropertyType.Type

const nestedEmptyKeyChildren: {
  (prefix: string): (type: PropertyType) => { readonly source: string; readonly children: ReadonlyArray<CstNode> }
  (type: PropertyType, prefix: string): { readonly source: string; readonly children: ReadonlyArray<CstNode> }
} = dual(
  2,
  (type: PropertyType, prefix: string): { readonly source: string; readonly children: ReadonlyArray<CstNode> } => {
    const isTag = type === "Tag"
    const offset = prefix.length + (isTag ? 6 : 7)
    const nested: CstNode = CstNode.make({
      type: "BlockMap",
      source: ": value",
      offset,
      length: 7,
      children: [
        CstNode.make({ type: "Whitespace", source: ":", offset, length: 1 }),
        CstNode.make({ type: "FlowScalar", source: "value", offset: offset + 2, length: 5 })
      ]
    })
    const children: CstNode[] = Str.isEmpty(prefix)
      ? []
      : [
          CstNode.make({ type: "Anchor", source: "&outer", offset: 0, length: 6 }),
          CstNode.make({ type: "Newline", source: "\n", offset: 6, length: 1 })
        ]
    children.push(
      CstNode.make({
        type,
        source: isTag ? "!!str" : "&inner",
        offset: prefix.length,
        length: isTag ? 5 : 6
      }),
      CstNode.make({ type: "Whitespace", source: " ", offset: offset - 1, length: 1 }),
      nested
    )
    return { source: `${prefix}${isTag ? "!!str" : "&inner"} : value`, children }
  }
)

const assertNestedKeyProperties: {
  (type: PropertyType): (key: YamlMap["items"][number]["key"] | undefined) => void
  (key: YamlMap["items"][number]["key"] | undefined, type: PropertyType): void
} = dual(2, (key: YamlMap["items"][number]["key"] | undefined, type: PropertyType): void => {
  if (!YamlNode.guards.YamlScalar(key)) return assert.fail("expected a scalar key")
  assert.strictEqual(key.tag, type === "Tag" ? "!!str" : undefined)
  assert.strictEqual(key.anchor, type === "Anchor" ? "inner" : undefined)
})

const assertNestedEmptyKeyItem: {
  (type: PropertyType, prefix: string): (item: SemanticItem | undefined) => void
  (item: SemanticItem | undefined, type: PropertyType, prefix: string): void
} = dual(3, (item: SemanticItem | undefined, type: PropertyType, prefix: string): void => {
  assert.strictEqual(item?.kind, "Node")
  if (item?.kind !== "Node" || !YamlNode.guards.YamlMap(item.node)) return
  assertNestedKeyProperties(item.node.items[0]?.key, type)
  assert.strictEqual(item.node.anchor, Str.isEmpty(prefix) ? undefined : "outer")
})

const checkNestedEmptyKey: {
  (prefix: string): (type: PropertyType) => void
  (type: PropertyType, prefix: string): void
} = dual(2, (type: PropertyType, prefix: string): void => {
  const { source, children } = nestedEmptyKeyChildren(type, prefix)
  const items = flattenBlockMapChildren(children, createState(source, flow, ParseOptionsInput.make({})))
  assertNestedEmptyKeyItem(items[0], type, prefix)
  const seq = composeBlockSeq(
    wrapper("BlockSeq", source, children),
    createState(source, flow, ParseOptionsInput.make({}))
  )
  assert.isTrue(YamlNode.guards.YamlMap(A.getUnsafe(seq.items, 0)))
})

const composeSeqFrom = (parts: ReadonlyArray<readonly [CstNodeType, string]>) => {
  const { text, children } = tokens(parts)
  return composeBlockSeq(wrapper("BlockSeq", text, children), createState(text, flow, ParseOptionsInput.make({})))
}

const assertScalarAnchor: {
  (anchor: string): (node: YamlSeq["items"][number] | undefined) => void
  (node: YamlSeq["items"][number] | undefined, anchor: string): void
} = dual(2, (node: YamlSeq["items"][number] | undefined, anchor: string): void => {
  if (!YamlNode.guards.YamlScalar(node)) return assert.fail("expected a scalar")
  assert.strictEqual(node.anchor, anchor)
})

const assertAnchoredSeqValue = () => {
  const seq = composeSeqFrom([
    ["Anchor", "&a "],
    ["FlowScalar", "x"],
    ["Newline", "\n"],
    ["FlowScalar", "y"]
  ])
  assertScalarAnchor(seq.items[0], "a")
  assert.deepStrictEqual(seq.toValue(), ["x y"])
}

const assertTrailingEmptyAnchor = () => {
  const empty = composeSeqFrom([
    ["Anchor", "& "],
    ["Newline", "\n"]
  ])
  assertScalarAnchor(empty.items[0], "")
}

const assertLeadingSeqComment = () => {
  const leading = composeSeqFrom([
    ["Comment", "#lead"],
    ["Newline", "\n"],
    ["FlowScalar", "a"]
  ])
  const first = leading.items[0]
  assert.strictEqual(first?.commentBefore, "lead")
  assert.strictEqual(first?.spaceBefore, undefined)
}

const assertPropertyOnlyEntry = (suffix: readonly [CstNodeType, string]): void => {
  const { text, children } = tokens([
    ["Anchor", "&one "],
    ["Newline", "\n"],
    ["Tag", "!!str"],
    ["Newline", "\n"],
    ["Anchor", "&two "],
    suffix
  ])
  const state = createState(text, flow, ParseOptionsInput.make({}))
  const items = flattenBlockMapChildren(children, state)
  assert.strictEqual(items[0]?.kind, "Node")
  if (items[0]?.kind === "Node" && !YamlNode.guards.YamlAlias(items[0].node))
    assert.strictEqual(items[0].node.anchor, "two")
}

const assertEmptyFlowEntry = (suffix: "FlowMap" | "FlowSeq"): void => {
  const { text, children } = tokens([[suffix, suffix === "FlowMap" ? "{}" : "[]"]])
  const state = createState(text, flow, ParseOptionsInput.make({}))
  assert.strictEqual(flattenBlockMapChildren(children, state)[0]?.kind, "Node")
  assert.deepStrictEqual(state.errors.items(), [])
}

const checkAnchoredMultilineKey = (): void => {
  const { text, children } = tokens([
    ["Anchor", "&a "],
    ["Whitespace", "?"],
    ["Whitespace", " "],
    ["FlowScalar", "x"],
    ["Newline", "\n"],
    ["Whitespace", "       "],
    ["FlowScalar", "y"],
    ["Newline", "\n"],
    ["Whitespace", ":"]
  ])
  const items = flattenBlockMapChildren(children, createState(text, flow, ParseOptionsInput.make({})))
  const key = items[0]
  assert.strictEqual(key?.kind, "Node")
  if (key?.kind === "Node" && YamlNode.guards.YamlScalar(key.node)) {
    assert.strictEqual(key.node.value, "x y")
    assert.strictEqual(key.node.anchor, "a")
  }
}

const checkNestedValueSepKey = (): void => {
  const nested: CstNode = CstNode.make({
    type: "BlockMap",
    source: ":v",
    offset: 3,
    length: 2,
    children: [
      CstNode.make({ type: "Whitespace", source: ":", offset: 3, length: 1 }),
      CstNode.make({ type: "FlowScalar", source: "v", offset: 4, length: 1 })
    ]
  })
  const state = createState("? x:v", flow, ParseOptionsInput.make({}))
  flattenBlockMapChildren(
    [
      CstNode.make({ type: "Whitespace", source: "?", offset: 0, length: 1 }),
      CstNode.make({ type: "FlowScalar", source: "x", offset: 2, length: 1 }),
      nested
    ],
    state,
    0,
    0
  )
  assert.deepStrictEqual(state.errors.items(), [])
}

const checkAnchoredPlainValue = (): void => {
  const anchored = tokens([
    ["Whitespace", ":"],
    ["Anchor", "&a "],
    ["FlowScalar", "plain"]
  ])
  const anchoredItems = flattenBlockMapChildren(
    anchored.children,
    createState(anchored.text, flow, ParseOptionsInput.make({}))
  )
  const value = anchoredItems[1]
  assert.strictEqual(value?.kind, "Node")
  if (value?.kind === "Node" && YamlNode.guards.YamlScalar(value.node)) assert.strictEqual(value.node.anchor, "a")
}

describe("block composer edge coverage", () => {
  it.effect("key identities distinguish scalar types and explicit numeric tags", () =>
    Effect.sync(() => {
      const samples: ReadonlyArray<readonly [unknown, string, string, string | undefined]> = [
        [null, "", "null", undefined],
        [true, "true", "b:true", undefined],
        ["x", "x", "s:x", undefined],
        [1n, "1", "i:1", undefined],
        [{}, "", "o:{}", undefined],
        [{ a: 1 }, "", 'o:{"a":1}', undefined],
        [[1, 2], "", "o:[1,2]", undefined],
        [1, "1", "f:1", "!!float"],
        [1, "1.0", "i:1", "!!int"],
        [1, "1", "i:1", "!number"]
      ]
      for (const [value, raw, expected, tag] of samples) {
        const key = YamlScalar.make({
          value,
          style: "plain",
          offset: 0,
          length: raw.length,
          ...(P.isUndefined(tag) ? {} : { tag })
        })
        assert.strictEqual(keyIdentity(raw)(key), expected)
      }
      const state = createState("x", flow, ParseOptionsInput.make({}))
      checkDuplicateKeys(state)([
        YamlPair.make({ key: scalar("x", 0, 1), value: null }),
        YamlPair.make({ key: scalar("x", 0, 1), value: null })
      ])
      assert.strictEqual(state.warnings.items()[0]?.code, "DuplicateKey")
      const structured = createState("", flow, ParseOptionsInput.make({}))
      checkDuplicateKeys(structured)(
        A.map([{ a: 1 }, { a: 2 }, { a: 1 }], (value) => YamlPair.make({ key: scalar(value, 0, 0), value: null }))
      )
      assert.deepStrictEqual(
        A.map(structured.warnings.items(), (warning) => warning.message),
        ['Duplicate key: {"a":1}']
      )
    })
  )

  it.effect("empty collections, metadata, curried calls, and nesting guards", () =>
    Effect.sync(() => {
      for (const meta of [
        NodeMeta.make({}),
        NodeMeta.make({ anchor: "" }),
        NodeMeta.make({ anchor: "root", tag: "!map", comment: "head" })
      ]) {
        const state = createState("# tail", flow, ParseOptionsInput.make({ uniqueKeys: false }))
        const children: CstNode[] = [CstNode.make({ type: "Comment", source: "# tail", offset: 0, length: 6 })]
        const map = composeBlockMap(state, undefined, meta)(wrapper("BlockMap", "# tail", children))
        const seq = composeBlockSeq(state, meta)(wrapper("BlockSeq", "# tail", children))
        assert.strictEqual(map.comment, "comment" in meta ? "head\n tail" : " tail")
        assert.strictEqual(seq.comment, map.comment)
        assert.deepStrictEqual(map.toValue(), {})
        assert.deepStrictEqual(seq.toValue(), [])
        if (meta.anchor === "root") assert.strictEqual(state.anchors.pipe(MutableHashMap.get("root"), O.isSome), true)
        const flat = composeFlatBlockMap(0, leaf("Document", "# tail"), state, scalar("key", 0, 1), meta)(children)
        assert.strictEqual(flat.items[0]?.key.comment, " tail")
        assert.strictEqual(flat.comment, "comment" in meta ? "head" : undefined)
      }
      {
        const state = createState("", flow, ParseOptionsInput.make({}))
        MutableRef.set(state.depth, MAX_NESTING_DEPTH)
        assert.deepStrictEqual(composeBlockMap(leaf("BlockMap", ""), state).items, [])
        assert.strictEqual(state.errors.items()[0]?.code, "NestingDepthExceeded")
        assert.deepStrictEqual(composeBlockSeq(leaf("BlockSeq", ""), state).items, [])
      }
      assert.deepStrictEqual(
        composeBlockMap(leaf("BlockMap", ""), createState("", flow, ParseOptionsInput.make({}))).items,
        []
      )
      assert.deepStrictEqual(
        composeBlockSeq(leaf("BlockSeq", ""), createState("", flow, ParseOptionsInput.make({}))).items,
        []
      )
    })
  )

  it.effect("empty metadata is flushed without registering empty anchors", () =>
    Effect.sync(() => {
      const cases: ReadonlyArray<ReadonlyArray<readonly [CstNodeType, string]>> = [
        [
          ["Anchor", "& "],
          ["Whitespace", ":"]
        ],
        [
          ["Tag", "!!str"],
          ["Whitespace", ":"]
        ],
        [
          ["Whitespace", ":"],
          ["Anchor", "& "],
          ["FlowScalar", "key"],
          ["Whitespace", ":"]
        ],
        [
          ["Whitespace", ":"],
          ["Tag", "!!str"],
          ["FlowScalar", "key"],
          ["Whitespace", ":"]
        ],
        [
          ["Whitespace", "?"],
          ["Anchor", "&a "],
          ["FlowScalar", "x"],
          ["Newline", "\n"],
          ["Whitespace", "  "],
          ["FlowScalar", "y"],
          ["Whitespace", ":"]
        ],
        [
          ["Whitespace", ":"],
          ["Tag", "!!str"],
          ["FlowScalar", "01"]
        ]
      ]
      for (const parts of cases) {
        const { text, children } = tokens(parts)
        const state = createState(text, flow, ParseOptionsInput.make({}))
        const items = flattenBlockMapChildren(state)(children)
        assert.strictEqual(A.isReadonlyArrayNonEmpty(items), true)
        assert.strictEqual(MutableRef.get(state.depth), 0)
        assert.strictEqual(MutableHashMap.has(state.anchors, ""), false)
      }
    })
  )

  it.effect("sequence pending metadata and blank comment runs survive composition", () =>
    Effect.sync(() => {
      const cases: ReadonlyArray<readonly [ReadonlyArray<readonly [CstNodeType, string]>, ReadonlyArray<unknown>]> = [
        [
          [
            ["Whitespace", "-"],
            ["Anchor", "& "],
            ["Newline", "\n"],
            ["Whitespace", "-"]
          ],
          [null, null]
        ],
        [
          [
            ["Whitespace", "-"],
            ["Tag", "!!str"]
          ],
          [""]
        ],
        [
          [
            ["Anchor", "& "],
            ["FlowScalar", "a"],
            ["Newline", "\n"],
            ["FlowScalar", "b"]
          ],
          ["a b"]
        ],
        [
          [
            ["Tag", "!!str"],
            ["FlowMap", "{}"],
            ["Tag", "!!str"],
            ["FlowSeq", "[]"]
          ],
          [{}, []]
        ],
        [
          [
            ["Tag", "!!str"],
            ["BlockMap", ""],
            ["Tag", "!!str"],
            ["BlockSeq", ""]
          ],
          [{}, []]
        ],
        [
          [
            ["Error", ""],
            ["Error", "bad"]
          ],
          []
        ]
      ]
      for (const [parts, expected] of cases) {
        const { text, children } = tokens(parts)
        const state = createState(text, flow, ParseOptionsInput.make({}))
        const seq = composeBlockSeq(wrapper("BlockSeq", text, children), state)
        assert.deepStrictEqual(seq.toValue(), expected)
      }
      const { text, children } = tokens([
        ["FlowScalar", "a"],
        ["Newline", "\n\n"],
        ["Comment", "# first"],
        ["Newline", "\n\n"],
        ["Comment", "# second"],
        ["Newline", "\n\n"],
        ["FlowScalar", "b"]
      ])
      const seq = composeBlockSeq(
        wrapper("BlockSeq", text, children),
        createState(text, flow, ParseOptionsInput.make({}))
      )
      assert.strictEqual(seq.items[1]?.commentBefore, " first\n\n second\n")
      assert.strictEqual(seq.items[1]?.spaceBefore, true)
    })
  )
  it.effect("semantic pairing handles empty explicit keys, null keys, and orphan comments", () =>
    Effect.sync(() => {
      const cases: ReadonlyArray<readonly [SemanticItem[], string, number]> = [
        [[SemanticKey.make({ kind: "Key" })], "", 1],
        [
          [
            SemanticKey.make({ kind: "Key" }),
            SemanticComment.make({ kind: "Comment", comment: "c", offset: -1 }),
            SemanticNode.make({ kind: "Node", node: scalar("x", 0, 1) })
          ],
          "x",
          1
        ],
        [
          [
            SemanticKey.make({ kind: "Key" }),
            SemanticValueSep.make({ kind: "ValueSep", offset: 0 }),
            SemanticKey.make({ kind: "Key" })
          ],
          ":",
          2
        ],
        [
          [
            SemanticValueSep.make({ kind: "ValueSep", offset: 0 }),
            SemanticComment.make({ kind: "Comment", comment: "inline", offset: 2 }),
            SemanticKey.make({ kind: "Key" })
          ],
          ": #inline",
          2
        ],
        [
          [
            SemanticValueSep.make({ kind: "ValueSep", offset: 0 }),
            SemanticComment.make({ kind: "Comment", comment: "a", offset: 2 }),
            SemanticComment.make({ kind: "Comment", comment: "b", offset: 5 })
          ],
          ":\n#a\n#b",
          1
        ],
        [
          [
            SemanticComment.make({ kind: "Comment", comment: "c", offset: -1 }),
            SemanticNode.make({ kind: "Node", node: scalar("x", -1, 1) })
          ],
          "",
          1
        ],
        [
          [
            SemanticNode.make({ kind: "Node", node: YamlAlias.make({ name: "a", offset: 0, length: 2 }) }),
            SemanticValueSep.make({ kind: "ValueSep", offset: 2 }),
            SemanticComment.make({ kind: "Comment", comment: "tail", offset: 4 })
          ],
          "*a: #tail",
          1
        ],
        [
          [
            SemanticNode.make({ kind: "Node", node: scalar("x", 0, 1) }),
            SemanticComment.make({ kind: "Comment", comment: "a", offset: 2 }),
            SemanticComment.make({ kind: "Comment", comment: "b", offset: 5 })
          ],
          "x #a #b",
          1
        ],
        [
          [
            SemanticNode.make({ kind: "Node", node: scalar("x", 0, 1) }),
            SemanticValueSep.make({ kind: "ValueSep", offset: 1 }),
            SemanticKey.make({ kind: "Key" })
          ],
          "x:",
          2
        ],
        [[SemanticComment.make({ kind: "Comment", comment: "orphan", offset: -1 })], "", 0]
      ]
      for (const [items, text, size] of cases) {
        const pairs: YamlPair[] = []
        const trailing = buildPairs(pairs, text)(items)
        assert.strictEqual(pairs.length, size)
        if (size === 0) assert.strictEqual(trailing, "orphan")
      }
      const pairs: YamlPair[] = [YamlPair.make({ key: scalar("x", 0, 1), value: null })]
      buildPairs([SemanticComment.make({ kind: "Comment", comment: "tail", offset: 2 })], pairs, "x #tail")
      assert.strictEqual(pairs[0]?.key.comment, "tail")
    })
  )

  it.effect("diagnostic helpers accept trivia and distinguish explicit and multiline keys", () =>
    Effect.sync(() => {
      const { text, children } = tokens([
        ["Whitespace", " "],
        ["Whitespace", ":"],
        ["Comment", "#ok"],
        ["Newline", "\n"],
        ["FlowScalar", "later"]
      ])
      for (let start = 0; start < children.length; start++) {
        const state = createState(text, flow, ParseOptionsInput.make({}))
        checkTrailingContentOnSameLine(start, leaf("FlowScalar", "x"), state)(children)
        assert.deepStrictEqual(state.errors.items(), [])
      }
      const state = createState("key\n:\n", flow, ParseOptionsInput.make({}))
      checkMultilineImplicitKeys(state, [
        SemanticNode.make({ kind: "Node", node: scalar("key", 0, 3) }),
        SemanticComment.make({ kind: "Comment", comment: "c", offset: 3 }),
        SemanticValueSep.make({ kind: "ValueSep", offset: 4 })
      ])([])
      assert.strictEqual(
        state.errors.items()[0]?.message,
        "Implicit mapping key and value indicator must be on the same line"
      )
      for (const prefix of ["?", " ?", "\t?", "\n?", "\r?", "x?", "  "]) {
        const source = `${prefix} [\na]`
        const key = YamlSeq.make({ items: [], style: "flow", offset: prefix.length + 1, length: 5 })
        const local = createState(source, flow, ParseOptionsInput.make({}))
        checkMultilineImplicitKeys([YamlPair.make({ key, value: null })], local)
        assert.strictEqual(local.errors.items().length, prefix === "x?" || prefix === "  " ? 1 : 0)
      }
      const block = YamlMap.make({ items: [], style: "block", offset: 0, length: 3 })
      const local = createState("x\ny", flow, ParseOptionsInput.make({}))
      checkMultilineImplicitKeys([YamlPair.make({ key: block, value: null })], local)
      assert.deepStrictEqual(local.errors.items(), [])
    })
  )

  it.effect("sparse CST and semantic arrays skip absent entries", () =>
    Effect.sync(() => {
      const children: CstNode[] = [leaf("FlowScalar", "x"), leaf("Whitespace", ":"), leaf("FlowScalar", "y")]
      delete children[0]
      const state = createState("x:y", flow, ParseOptionsInput.make({}))
      assert.strictEqual(flattenBlockMapChildren(children, state)[0]?.kind, "ValueSep")
      checkTrailingContentOnSameLine(children, 0, leaf("FlowScalar", "x"), state)
      const items: SemanticItem[] = [
        SemanticNode.make({ kind: "Node", node: scalar("x", 0, 1) }),
        SemanticNode.make({ kind: "Node", node: scalar("y", 0, 1) })
      ]
      delete items[0]
      const pairs: YamlPair[] = []
      buildPairs(items, pairs, "xy")
      assert.strictEqual(pairs.length, 1)
      checkMultilineImplicitKeys(pairs, state, items)
      const afterSep: SemanticItem[] = [
        SemanticNode.make({ kind: "Node", node: scalar("x", 0, 1) }),
        SemanticValueSep.make({ kind: "ValueSep", offset: 1 }),
        SemanticNode.make({ kind: "Node", node: scalar("y", 0, 1) })
      ]
      delete afterSep[2]
      const nullPairs: YamlPair[] = []
      buildPairs(afterSep, nullPairs, "x:y")
      assert.strictEqual(nullPairs[0]?.value, null)
      delete afterSep[0]
      buildPairs(afterSep, [], "x:y")
    })
  )

  it.effect("external comments trim only owned spans and are reinjected by sequences", () =>
    Effect.sync(() => {
      const edge = createState("\n", flow, ParseOptionsInput.make({}))
      edge.escapedComments.push(EscapedComment.make({ text: "stale", offset: 0 }))
      assert.strictEqual(composeBlockMap(leaf("BlockMap", "\n"), edge).length, 1)
      const text = "x\n\n  a\n# tail\n"
      const state = createState(text, flow, ParseOptionsInput.make({}))
      state.escapedComments.push(EscapedComment.make({ text: "before", offset: -1 }))
      state.escapedComments.push(EscapedComment.make({ text: "first", offset: 0 }))
      state.escapedComments.push(EscapedComment.make({ text: "after", offset: text.length }))
      const map = composeBlockMap(leaf("BlockMap", text), state)
      assert.strictEqual(map.length, text.length)
      const seqState = createState(text, flow, ParseOptionsInput.make({}))
      seqState.escapedComments.push(EscapedComment.make({ text: " tail", offset: 7 }))
      const seq = composeBlockSeq(
        CstNode.make({
          type: "BlockSeq",
          source: Str.slice(4)(text),
          offset: 4,
          length: text.length - 4,
          children: [CstNode.make({ type: "FlowScalar", source: "a", offset: 5, length: 1 })]
        }),
        seqState
      )
      assert.strictEqual(seq.length, 3)
      assert.strictEqual(seqState.escapedComments.items()[0]?.text, " tail")
    })
  )

  it.effect("nested empty keys retain their properties while metadata belongs to containers across newlines", () =>
    Effect.sync(() => {
      for (const type of ["Tag", "Anchor"] as const) {
        for (const prefix of ["", "&outer\n"]) {
          checkNestedEmptyKey(type, prefix)
        }
      }
    })
  )

  it.effect("property-only entries and containers combine outer and pending metadata", () =>
    Effect.sync(() => {
      for (const suffix of [
        ["Whitespace", ":"],
        ["FlowSeq", "[]"],
        ["FlowMap", "{}"],
        ["Alias", "*missing"]
      ] as const)
        assertPropertyOnlyEntry(suffix)
      for (const suffix of ["FlowMap", "FlowSeq"] as const) assertEmptyFlowEntry(suffix)
    })
  )

  it.effect("explicit key lookahead and stray sequence markers validate their context", () =>
    Effect.sync(() => {
      const cases: ReadonlyArray<readonly [ReadonlyArray<readonly [CstNodeType, string]>, string | undefined]> = [
        [
          [
            ["Whitespace", "?"],
            ["Whitespace", " "],
            ["FlowScalar", "a"],
            ["Whitespace", ":"],
            ["FlowScalar", "b"],
            ["Newline", "\n"],
            ["Whitespace", "?"],
            ["FlowScalar", "c"]
          ],
          undefined
        ],
        [
          [
            ["Whitespace", "?"],
            ["Whitespace", " "],
            ["Whitespace", ":"]
          ],
          undefined
        ],
        [
          [
            ["Whitespace", ":"],
            ["Newline", "\n"],
            ["Comment", "#c"],
            ["Newline", "\n"],
            ["Whitespace", "-"]
          ],
          "Block sequence entry indicator outside any sequence"
        ],
        [
          [
            ["Whitespace", ":"],
            ["Newline", "\n"],
            ["BlockSeq", ""],
            ["Whitespace", "-"]
          ],
          undefined
        ],
        [
          [
            ["Whitespace", ":"],
            ["Newline", "\n"],
            ["BlockMap", "?"],
            ["Whitespace", "-"]
          ],
          undefined
        ],
        [
          [
            ["Whitespace", ":"],
            ["Newline", "\n"],
            ["FlowScalar", "x"],
            ["Newline", "\n"],
            ["Whitespace", "-"]
          ],
          "Block sequence entry indicator outside any sequence"
        ],
        [
          [
            ["Whitespace", ":"],
            ["FlowScalar", "'a'"]
          ],
          undefined
        ],
        [
          [
            ["Whitespace", ":"],
            ["Whitespace", "\t"]
          ],
          undefined
        ],
        [
          [
            ["Whitespace", ":"],
            ["Newline", "\n"],
            ["Tag", "!!str"]
          ],
          undefined
        ],
        [
          [
            ["Anchor", "&one "],
            ["Newline", "\n"],
            ["Anchor", "&two "],
            ["FlowScalar", "a"],
            ["BlockMap", ":b"]
          ],
          undefined
        ]
      ]
      for (const [parts, diagnostic] of cases) {
        const { text, children } = tokens(parts)
        const state = createState(text, flow, ParseOptionsInput.make({}))
        flattenBlockMapChildren(children, state)
        assert.strictEqual(
          A.some(state.errors.items(), (error) => error.message === diagnostic),
          P.isNotUndefined(diagnostic)
        )
        assert.strictEqual(MutableRef.get(state.depth), 0)
      }
    })
  )

  it.effect("metadata on merged explicit keys and sequence values is preserved", () =>
    Effect.sync(() => {
      const { text, children } = tokens([
        ["Whitespace", "?"],
        ["Whitespace", " "],
        ["Anchor", "&a "],
        ["FlowScalar", "x"],
        ["Newline", "\n"],
        ["Whitespace", "   "],
        ["FlowScalar", "y"],
        ["Newline", "\n"],
        ["Whitespace", ":"]
      ])
      const items = flattenBlockMapChildren(children, createState(text, flow, ParseOptionsInput.make({})))
      assert.strictEqual(items[0]?.kind, "Node")
      assertAnchoredSeqValue()
      assertTrailingEmptyAnchor()
      assertLeadingSeqComment()
    })
  )

  it.effect("metadata comments can stand alone and terminal comments join them", () =>
    Effect.sync(() => {
      const meta = NodeMeta.make({ comment: "head", anchor: "named" })
      const map = composeBlockMap(
        leaf("BlockMap", ""),
        createState("", flow, ParseOptionsInput.make({})),
        undefined,
        meta
      )
      const seq = composeBlockSeq(leaf("BlockSeq", ""), createState("", flow, ParseOptionsInput.make({})), meta)
      const flat = composeFlatBlockMap(
        [],
        0,
        leaf("Document", ""),
        createState("", flow, ParseOptionsInput.make({})),
        scalar("key", 0, 1),
        meta
      )
      assert.strictEqual(map.comment, "head")
      assert.strictEqual(seq.comment, "head")
      assert.strictEqual(flat.comment, "head")
      const children: CstNode[] = [
        CstNode.make({ type: "Whitespace", source: ":", offset: 1, length: 1 }),
        CstNode.make({ type: "Comment", source: "#tail", offset: 3, length: 5 })
      ]
      assert.strictEqual(
        composeFlatBlockMap(
          children,
          0,
          leaf("Document", "k:\n#tail"),
          createState("k:\n#tail", flow, ParseOptionsInput.make({})),
          scalar("k", 0, 1),
          meta
        ).comment,
        "head\ntail"
      )
    })
  )

  it.effect("anchored multiline explicit keys use the question-mark column", () =>
    Effect.sync(() => {
      checkAnchoredMultilineKey()
      checkNestedValueSepKey()
      checkAnchoredPlainValue()
    })
  )

  it.effect("holes in lookahead trivia leave explicit keys and indentation diagnostics intact", () =>
    Effect.sync(() => {
      const { text, children } = tokens([
        ["Whitespace", "?"],
        ["Whitespace", " "],
        ["Newline", "\n"],
        ["Whitespace", " "],
        ["FlowScalar", "x"],
        ["Newline", "\n"],
        ["Whitespace", " "],
        ["Whitespace", " "],
        ["FlowScalar", "y"],
        ["Newline", "\n"],
        ["Whitespace", ":"]
      ])
      delete children[3]
      delete children[6]
      const items = flattenBlockMapChildren(children, createState(text, flow, ParseOptionsInput.make({})))
      const key = items[0]
      assert.strictEqual(key?.kind, "Node")
      if (key?.kind === "Node" && YamlNode.guards.YamlScalar(key.node)) assert.strictEqual(key.node.value, "x")
      const trailing = tokens([
        ["Whitespace", "?"],
        ["Whitespace", " "],
        ["Newline", "\n"],
        ["FlowScalar", "z"]
      ])
      delete trailing.children[1]
      const state = createState(trailing.text, flow, ParseOptionsInput.make({}))
      flattenBlockMapChildren(trailing.children, state)
      assert.deepStrictEqual(state.errors.items(), [])
      const tabs = tokens([
        ["Whitespace", ":"],
        ["Whitespace", " "],
        ["Whitespace", "\t"],
        ["FlowScalar", "a"]
      ])
      delete tabs.children[1]
      const tabState = createState(tabs.text, flow, ParseOptionsInput.make({}))
      flattenBlockMapChildren(tabs.children, tabState)
      assert.strictEqual(tabState.errors.items()[0]?.code, "TabIndentation")
      const stray = tokens([
        ["Whitespace", ":"],
        ["Newline", "\n"],
        ["Comment", "#x"],
        ["Newline", "\n"],
        ["Whitespace", "-"]
      ])
      delete stray.children[2]
      const strayState = createState(stray.text, flow, ParseOptionsInput.make({}))
      flattenBlockMapChildren(stray.children, strayState)
      assert.strictEqual(strayState.errors.items()[0]?.code, "InvalidIndentation")
    })
  )

  it.effect("multiline values reject following mappings at their own indentation", () =>
    Effect.sync(() => {
      for (const nested of [false, true]) {
        const { text, children } = tokens([
          ["FlowScalar", "k"],
          ["Whitespace", ":"],
          ["Whitespace", " "],
          ["FlowScalar", "a"],
          ["Newline", "\n"],
          ["Whitespace", "   "],
          ["FlowScalar", "b"],
          ["Newline", "\n"],
          ["Whitespace", "   "],
          ["FlowScalar", "c"],
          ["Whitespace", ":"],
          ["FlowScalar", "d"]
        ])
        if (nested) {
          const tail = children.splice(10)
          children.push(
            CstNode.make({ type: "BlockMap", source: ":d", offset: text.length - 2, length: 2, children: tail })
          )
        }
        const state = createState(text, flow, ParseOptionsInput.make({}))
        flattenBlockMapChildren(children, state)
        assert.strictEqual(
          A.some(state.errors.items(), (error) => error.message === "Mapping key after multiline plain scalar value"),
          true
        )
      }
      const { text, children } = tokens([
        ["FlowScalar", "k"],
        ["Whitespace", ":"],
        ["Newline", "\n"],
        ["FlowScalar", "a"],
        ["Newline", "\n"],
        ["Whitespace", " "],
        ["FlowScalar", "b"],
        ["Newline", "\n"],
        ["BlockMap", ":d"]
      ])
      const state = createState(text, flow, ParseOptionsInput.make({}))
      flattenBlockMapChildren(children, state)
      assert.strictEqual(
        A.some(state.errors.items(), (error) => error.message === "Mapping key after multiline plain scalar value"),
        false
      )
    })
  )

  it.effect("two tags split across lines on a scalar report duplicate declarations", () =>
    Effect.sync(() => {
      const { text, children } = tokens([
        ["Tag", "!!str"],
        ["Newline", "\n"],
        ["Tag", "!!str "],
        ["FlowScalar", "value"]
      ])
      const state = createState(text, flow, ParseOptionsInput.make({}))
      flattenBlockMapChildren(children, state)
      assert.strictEqual(
        A.some(state.errors.items(), (error) => error.message === "Scalar cannot have two tag declarations"),
        true
      )
    })
  )

  it.effect("two anchors on a mapping key are split across its containing map", () =>
    Effect.sync(() => {
      const { text, children } = tokens([
        ["Anchor", "&outer "],
        ["Newline", "\n"],
        ["Anchor", "&inner "],
        ["FlowScalar", "k"],
        ["Whitespace", ":"],
        ["FlowScalar", "v"]
      ])
      const state = createState(text, flow, ParseOptionsInput.make({}))
      const items = flattenBlockMapChildren(children, state)
      assert.strictEqual(items[0]?.kind, "Node")
      assert.strictEqual(
        A.some(state.errors.items(), (error) => error.message === "Scalar cannot have two anchor declarations"),
        false
      )
    })
  )

  it.effect("sequence blank entry separation and terminal anchors are observable", () =>
    Effect.sync(() => {
      const parts = tokens([
        ["Whitespace", "-"],
        ["FlowScalar", "a"],
        ["Newline", "\n\n"],
        ["Whitespace", "-"],
        ["FlowScalar", "b"]
      ])
      const seq = composeBlockSeq(
        wrapper("BlockSeq", parts.text, parts.children),
        createState(parts.text, flow, ParseOptionsInput.make({}))
      )
      assert.deepStrictEqual(seq.toValue(), ["a", "b"])
      assert.strictEqual(seq.items[1]?.spaceBefore, true)
      const anchor = tokens([
        ["Whitespace", "-"],
        ["Anchor", "&a"]
      ])
      const state = createState(anchor.text, flow, ParseOptionsInput.make({}))
      const anchored = composeBlockSeq(wrapper("BlockSeq", anchor.text, anchor.children), state)
      assert.deepStrictEqual(anchored.toValue(), [null])
      assert.strictEqual(state.anchors.pipe(MutableHashMap.get("a"), O.isSome), true)
      const leading = tokens([
        ["FlowScalar", "a"],
        ["Whitespace", "-"],
        ["Comment", "#one"],
        ["Newline", "\n"],
        ["Comment", "#two"],
        ["Newline", "\n"],
        ["FlowScalar", "b"]
      ])
      const comments = composeBlockSeq(
        wrapper("BlockSeq", leading.text, leading.children),
        createState(leading.text, flow, ParseOptionsInput.make({}))
      )
      assert.strictEqual(comments.items[1]?.commentBefore, "two")
    })
  )

  it.effect("remaining sparse scans preserve trivia and ignore non-content nodes", () =>
    Effect.sync(() => {
      const parts = tokens([
        ["Whitespace", "?"],
        ["Whitespace", " "],
        ["Newline", "\n"],
        ["FlowScalar", "z"]
      ])
      delete parts.children[1]
      const state = createState(parts.text, flow, ParseOptionsInput.make({}))
      const result = flattenBlockMapChildren(parts.children, state)
      assert.deepStrictEqual(state.errors.items(), [])
      assert.strictEqual(result[0]?.kind, "Node")
      const tab = tokens([
        ["Whitespace", ":"],
        ["Whitespace", " "],
        ["Whitespace", "\t"],
        ["FlowScalar", "a"]
      ])
      delete tab.children[1]
      const tabState = createState(tab.text, flow, ParseOptionsInput.make({}))
      flattenBlockMapChildren(tab.children, tabState)
      assert.strictEqual(tabState.errors.items()[0]?.code, "TabIndentation")
      const stray = tokens([
        ["Whitespace", ":"],
        ["Newline", "\n"],
        ["Comment", "#x"],
        ["Newline", "\n"],
        ["Whitespace", "-"]
      ])
      delete stray.children[2]
      const strayState = createState(stray.text, flow, ParseOptionsInput.make({}))
      flattenBlockMapChildren(stray.children, strayState)
      assert.strictEqual(strayState.errors.items()[0]?.code, "InvalidIndentation")
      const ignored = [leaf("Directive", "%YAML")]
      assert.deepStrictEqual(
        flattenBlockMapChildren(ignored, createState("%YAML", flow, ParseOptionsInput.make({}))),
        []
      )
      assert.deepStrictEqual(
        composeBlockSeq(wrapper("BlockSeq", "%YAML", ignored), createState("%YAML", flow, ParseOptionsInput.make({})))
          .items,
        []
      )
      const trailing = createState("x #c", flow, ParseOptionsInput.make({}))
      checkTrailingContentOnSameLine([leaf("Comment", "#c")], 0, leaf("FlowScalar", "x"), trailing)
      assert.deepStrictEqual(trailing.errors.items(), [])
      const pairs = [YamlPair.make({ key: scalar("x", 0, 1), value: null })]
      delete pairs[0]
      buildPairs([SemanticComment.make({ kind: "Comment", comment: "c", offset: 2 })], pairs, "x #c")
      assert.strictEqual(pairs.length, 1)
      const leadingPairs: YamlPair[] = []
      buildPairs(
        [
          SemanticNode.make({ kind: "Node", node: scalar("x", 0, 1) }),
          SemanticValueSep.make({ kind: "ValueSep", offset: 1 }),
          SemanticComment.make({ kind: "Comment", comment: "a", offset: 3 }),
          SemanticComment.make({ kind: "Comment", comment: "b", offset: 6 }),
          SemanticNode.make({ kind: "Node", node: scalar("v", 9, 1) })
        ],
        leadingPairs,
        "x:\n#a\n#b\nv"
      )
      assert.strictEqual(leadingPairs[0]?.value?.commentBefore, "a\nb")
    })
  )

  it.effect("direct mapping metadata and differently indented explicit markers retain their nodes", () =>
    Effect.sync(() => {
      const tagged = tokens([
        ["Tag", "!!map"],
        ["BlockMap", ""]
      ])
      const result = flattenBlockMapChildren(
        tagged.children,
        createState(tagged.text, flow, ParseOptionsInput.make({}))
      )
      assert.strictEqual(result[0]?.kind, "Node")
      if (result[0]?.kind === "Node" && YamlNode.guards.YamlMap(result[0].node))
        assert.strictEqual(result[0].node.tag, "!!map")
      const explicit = tokens([
        ["Whitespace", "?"],
        ["Whitespace", " "],
        ["FlowScalar", "a"],
        ["Newline", "\n"],
        ["Whitespace", " "],
        ["Whitespace", "?"],
        ["Whitespace", " "],
        ["FlowScalar", "b"]
      ])
      const items = flattenBlockMapChildren(
        explicit.children,
        createState(explicit.text, flow, ParseOptionsInput.make({}))
      )
      assert.deepStrictEqual(
        A.flatMap(items, (item) => (item.kind === "Node" ? [item.node.toValue()] : [])),
        ["a", "b"]
      )
      const state = createState("'a'-", flow, ParseOptionsInput.make({}))
      checkTrailingContentOnSameLine(
        [CstNode.make({ type: "Whitespace", source: "-", offset: 3, length: 1 })],
        0,
        leaf("FlowScalar", "'a'"),
        state
      )
      assert.strictEqual(state.errors.items()[0]?.message, "Trailing content after value on same line")
      const comments = tokens([
        ["Whitespace", "-"],
        ["FlowScalar", "a"],
        ["Newline", "\n"],
        ["Comment", "#one"],
        ["Newline", "\n"],
        ["Comment", "#two"],
        ["Newline", "\n"],
        ["Whitespace", "-"],
        ["FlowScalar", "b"]
      ])
      const seq = composeBlockSeq(
        wrapper("BlockSeq", comments.text, comments.children),
        createState(comments.text, flow, ParseOptionsInput.make({}))
      )
      assert.strictEqual(seq.items[1]?.commentBefore, "one\ntwo")
    })
  )
})
