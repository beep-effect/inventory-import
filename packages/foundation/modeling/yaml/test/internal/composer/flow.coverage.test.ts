import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { YamlSeq } from "@beep/yaml/YamlNode"

import { composeFlowMap, composeFlowSeq, flattenFlowChildren } from "../../../src/internal/composer/flow.ts"
import { MAX_NESTING_DEPTH, NodeMeta, createState } from "../../../src/internal/composer/state.ts"
import type { CstNodeType } from "../../../src/internal/cst.ts"
import { CstNode } from "../../../src/internal/cst.ts"
import { childrenOf } from "../../../src/internal/cst.ts"
import { parseCSTAll } from "../../../src/internal/cstParser.ts"
import { ParseOptionsInput } from "../../../src/internal/options.ts"

const token: {
  (source: string, offset: number): (type: CstNodeType) => CstNode
  (type: CstNodeType, source: string, offset: number): CstNode
} = dual(3, (type: CstNodeType, source: string, offset: number): CstNode =>
  CstNode.make({
    type,
    source,
    offset,
    length: source.length
  })
)
const stateFor = (text: string) => createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
const collection: {
  (children: ReadonlyArray<CstNode>, source: string): (type: "flow-map" | "flow-seq") => CstNode
  (type: "flow-map" | "flow-seq", children: ReadonlyArray<CstNode>, source: string): CstNode
} = dual(3, (type: "flow-map" | "flow-seq", children: ReadonlyArray<CstNode>, source: string): CstNode =>
  CstNode.make(Struct.assign(token(type, source, 0), { children }))
)
const findFlow = (text: string): CstNode =>
  O.getOrThrowWith(
    A.findFirst(
      A.flatMap(A.take(parseCSTAll(text), 1), childrenOf),
      (child) => child.type === "flow-map" || child.type === "flow-seq"
    ),
    () => Error(`Missing flow CST: ${text}`)
  )

type FlowItem = ReturnType<typeof flattenFlowChildren>[number]

const assertEmptyTaggedNode = (first: FlowItem | undefined) => {
  assert.strictEqual(first?.kind, "node")
  if (first?.kind !== "node") return
  assert.strictEqual(first.node?.toValue(), "")
  if (P.isNotUndefined(first.node) && "tag" in first.node) assert.strictEqual(first.node.tag, "!!str")
}

const assertPendingMetadataBoundary: {
  (anchor: string): (separator: string) => void
  (separator: string, anchor: string): void
} = dual(2, (separator: string, anchor: string): void => {
  const state = stateFor("")
  const children = [
    token("tag", "!!str", 0),
    token("anchor", anchor, 0),
    ...(Str.isEmpty(separator) ? [] : [token("whitespace", separator, 0)])
  ]
  const items = flattenFlowChildren(state)(children)
  assertEmptyTaggedNode(items[0])
  assert.strictEqual(items.length, separator === ":" ? 2 : 1)
})

const assertEmptyExplicitKey = (item: FlowItem | undefined) => {
  assert.strictEqual(item?.kind, "key")
  if (item?.kind === "key") assert.strictEqual(item.node?.toValue(), null)
}

const assertSingleRegisteredEntry = (text: string) => {
  const cst = findFlow(text)
  const state = stateFor(text)
  const node = cst.type === "flow-map" ? composeFlowMap(cst, state) : composeFlowSeq(cst, state)
  assert.strictEqual(node.items.length, 1)
  assert.deepStrictEqual(state.errors.items(), [])
  if (text !== "[&value value]") return
  const first = node.items[0]
  if (P.isNotUndefined(first) && "anchor" in first) assert.strictEqual(first.anchor, "value")
}

const assertTaggedEmptyValue = (item: FlowItem | undefined) => {
  if (item?.kind === "node") assert.strictEqual(item.node.toValue(), "")
}

describe("flow composer recovery and metadata", () => {
  it.effect("empty and depth-limited collections preserve spans and balance depth", () =>
    Effect.sync(() => {
      for (const compose of [composeFlowMap, composeFlowSeq]) {
        const state = stateFor("")
        const cst = token("flow-seq", "[]", 0)
        assert.strictEqual(compose(state)(cst).items.length, 0)
        assert.strictEqual(MutableRef.get(state.depth), 0)
        MutableRef.set(state.depth, MAX_NESTING_DEPTH)
        assert.strictEqual(compose(cst, state).length, 2)
        assert.strictEqual(state.errors.items()[0]?.code, "NestingDepthExceeded")
        assert.strictEqual(MutableRef.get(state.depth), MAX_NESTING_DEPTH)
      }
    })
  )

  it.effect("pending metadata stays at comma, colon, and end boundaries", () =>
    Effect.sync(() => {
      for (const separator of [",", ":", ""]) {
        for (const anchor of ["&a", "&"]) {
          assertPendingMetadataBoundary(separator, anchor)
        }
      }
      assertEmptyExplicitKey(
        flattenFlowChildren(
          [token("whitespace", "?", 0), token("comment", "# c", 0), token("whitespace", ",", 0)],
          stateFor("")
        )[0]
      )
    })
  )

  it.effect("error tokens and illegal indicator scalars produce observable diagnostics", () =>
    Effect.sync(() => {
      const state = stateFor("x#bad")
      flattenFlowChildren([token("error", " ", 0), token("error", "bad", 0)], state)
      for (const source of ["#bad", "-", "?"]) {
        const items = flattenFlowChildren([token("flow-scalar", source, 1)], state)
        assert.strictEqual(items.length, 1)
      }
      assert.deepStrictEqual(
        A.map(state.errors.items(), (error) => error.code),
        Array(5).fill("UnexpectedToken")
      )
      assert.strictEqual(state.errors.items()[0]?.message, "Unexpected content: (empty)")
    })
  )

  it.effect("collection comments merge with supplied metadata and anchors", () =>
    Effect.sync(() => {
      for (const text of ["{\n# tail\n}", "[\n# tail\n]"]) {
        const cst = findFlow(text)
        const state = stateFor(text)
        const compose = cst.type === "flow-map" ? composeFlowMap : composeFlowSeq
        const node = compose(cst, state, NodeMeta.make({ comment: "outer", anchor: "root", tag: "!custom" }))
        assert.strictEqual(node.comment, "outer\n tail")
        assert.strictEqual(node.anchor, "root")
        assert.strictEqual(node.tag, "!custom")
        assert.strictEqual(
          compose(cst, stateFor(text), NodeMeta.make({ comment: "outer", anchor: "" })).comment,
          "outer\n tail"
        )
        assert.strictEqual(
          compose(
            collection(cst.type === "flow-map" ? "flow-map" : "flow-seq", [], ""),
            stateFor(""),
            NodeMeta.make({ comment: "outer" })
          ).comment,
          "outer"
        )
      }
    })
  )
  it.effect("direct CST recovery handles absent brackets, sparse entries, and ignored node types", () =>
    Effect.sync(() => {
      const state = stateFor("")
      assert.strictEqual(
        composeFlowMap(collection("flow-map", [token("whitespace", "{", 0)], ""), state).items.length,
        0
      )
      assert.strictEqual(state.errors.items()[0]?.message, "Unclosed flow mapping (missing `}`)")
      assert.deepStrictEqual(flattenFlowChildren(Array<CstNode>(1), stateFor("")), [])
      assert.deepStrictEqual(flattenFlowChildren([token("directive", "%YAML 1.2", 0)], stateFor("")), [])
      const tagged = flattenFlowChildren([token("tag", "!!str", 0), token("flow-map", "{}", 1)], stateFor(""))
      assert.strictEqual(tagged[0]?.kind, "node")
      const emptyAnchor = flattenFlowChildren([token("anchor", "&", 0)], stateFor(""))
      if (emptyAnchor[0]?.kind === "node" && "anchor" in emptyAnchor[0].node)
        assert.strictEqual(emptyAnchor[0].node.anchor, "&")
      for (const prefix of [" ", "\t", "\n", "\r"]) {
        const local = stateFor(`${prefix}#x`)
        flattenFlowChildren([token("flow-scalar", "#x", 1)], local)
        assert.deepStrictEqual(local.errors.items(), [])
      }
      const commas = stateFor("[,,]")
      assert.strictEqual(
        composeFlowSeq(
          collection(
            "flow-seq",
            [
              token("whitespace", "[", 0),
              token("whitespace", ",", 0),
              token("whitespace", ",", 0),
              token("whitespace", "]", 0)
            ],
            ""
          ),
          commas
        ).items.length,
        0
      )
      assert.strictEqual(commas.errors.items().length, 2)
    })
  )

  it.effect("flow continuation indentation distinguishes closers from content", () =>
    Effect.sync(() => {
      for (const text of ["[\n]\n]", "[\n], \t\r", "[\n\t0]", "[\n \n]"]) {
        const local = stateFor(text)
        const cst = collection("flow-seq", [], text)
        composeFlowSeq(cst, local, undefined, 0)
        assert.strictEqual(MutableRef.get(local.depth), 0)
        assert.strictEqual(local.errors.items().length, 0)
      }
      const text = "[\n]x"
      const local = stateFor(text)
      composeFlowSeq(collection("flow-seq", [], text), local, undefined, 0)
      assert.strictEqual(local.errors.items()[0]?.code, "InvalidIndentation")
    })
  )

  it.effect("blank lines and consecutive comments retain sequence attribution", () =>
    Effect.sync(() => {
      const cases: ReadonlyArray<readonly [string, number, ((node: YamlSeq) => void) | undefined]> = [
        ["[1,\n\n2]", 2, (node) => assert.strictEqual(node.items[1]?.spaceBefore, true)],
        ["[1,\n# a\n\n2]", 2, (node) => assert.strictEqual(node.items[1]?.commentBefore, " a\n")],
        ["[1,\n# a\n# b\n2]", 2, (node) => assert.strictEqual(node.items[1]?.commentBefore, " a\n b")],
        ["[1,\n\n# a\n2]", 2, undefined],
        ["[? , !!str]", 1, undefined]
      ]
      for (const [text, length, check] of cases) {
        const local = stateFor(text)
        const node = composeFlowSeq(findFlow(text), local)
        assert.strictEqual(node.items.length, length)
        check?.(node)
      }
    })
  )

  it.effect("terminal comment runs join adjacent and separated lines without losing blanks", () =>
    Effect.sync(() => {
      for (const text of ["[1,\n# a\n# b\n]", "[1,\n# a\n\n# b\n]", "[\n# a\n# b\n]"]) {
        const node = composeFlowSeq(findFlow(text), stateFor(text))
        assert.strictEqual(node.comment, Str.includes("# a\n\n")(text) ? " a\n\n b" : " a\n b")
      }
      const node = composeFlowSeq(collection("flow-seq", [token("comment", "#x", -1)], ""), stateFor(""))
      assert.strictEqual(node.comment, "x")
      const state = stateFor("&")
      const items = flattenFlowChildren([token("anchor", "&", 0)], state)
      if (items[0]?.kind === "node" && "anchor" in items[0].node) assert.strictEqual(items[0].node.anchor, "")
    })
  )

  it.effect("anchors register scalar keys and values and metadata reaches quoted scalars", () =>
    Effect.sync(() => {
      for (const text of ["{&key name: value}", "[&value value]", "[!!str 'value']", "[? key: value]"]) {
        assertSingleRegisteredEntry(text)
      }
      for (const separator of [",", ":"]) {
        assertTaggedEmptyValue(
          flattenFlowChildren([token("tag", "!!str", 0), token("whitespace", separator, 0)], stateFor(""))[0]
        )
      }
      const state = createState(
        "{a: 1, a: 2}",
        { composeFlowMap, composeFlowSeq },
        ParseOptionsInput.make({ uniqueKeys: false })
      )
      assert.strictEqual(composeFlowMap(findFlow(state.text), state).items.length, 2)
      assert.deepStrictEqual(state.errors.items(), [])
      const unclosed = stateFor("[")
      composeFlowSeq(collection("flow-seq", [token("whitespace", "[", 0)], ""), unclosed)
      assert.strictEqual(unclosed.errors.items()[0]?.message, "Unclosed flow sequence (missing `]`)")
      const text = "[1,\n\n# a\n\n2]"
      const node = composeFlowSeq(findFlow(text), stateFor(text))
      assert.strictEqual(node.items[1]?.spaceBefore, true)
      assert.strictEqual(node.items[1]?.commentBefore, " a\n")
    })
  )

  it.effect("a blank before the first entry is not a between-items blank", () =>
    Effect.sync(() => {
      const text = "[\n\n1]"
      const node = composeFlowSeq(findFlow(text), stateFor(text))
      assert.strictEqual(node.items[0]?.spaceBefore, undefined)
      assert.deepStrictEqual(node.toValue(), [1])
    })
  )
})
