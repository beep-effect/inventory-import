import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { YamlMap, YamlScalar, YamlSeq } from "@beep/yaml/YamlNode"

import {
  composeAllDocuments,
  composeDocument,
  composeFirstDocument,
  validateCrossDocumentDirectives
} from "../../../src/internal/composer/document.ts"
import { composeFlowMap, composeFlowSeq } from "../../../src/internal/composer/flow.ts"
import { createState } from "../../../src/internal/composer/state.ts"
import type { CstNodeType } from "../../../src/internal/cst.ts"
import { CstNode } from "../../../src/internal/cst.ts"
import { ParseOptionsInput } from "../../../src/internal/options.ts"
import type { RawYamlDocument } from "../../../src/internal/rawDocument.ts"

const leaf: {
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
const node: {
  (source: string, offset: number, children: ReadonlyArray<CstNode>): (type: CstNodeType) => CstNode
  (type: CstNodeType, source: string, offset: number, children: ReadonlyArray<CstNode>): CstNode
} = dual(4, (type: CstNodeType, source: string, offset: number, children: ReadonlyArray<CstNode>): CstNode =>
  CstNode.make(Struct.assign(leaf(type, source, offset), { children }))
)
const composeEmpty = (text: string): RawYamlDocument =>
  composeDocument(
    leaf("Document", text, 0),
    createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({})),
    false
  )
const compose: {
  (children: ReadonlyArray<CstNode>): (text: string) => RawYamlDocument
  (text: string, children: ReadonlyArray<CstNode>): RawYamlDocument
} = dual(2, (text: string, children: ReadonlyArray<CstNode>): RawYamlDocument =>
  composeDocument(
    node("Document", text, 0, children),
    createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({})),
    false
  )
)
const composeBefore: {
  (children: ReadonlyArray<CstNode>, subsequent: boolean, next: CstNode): (text: string) => RawYamlDocument
  (text: string, children: ReadonlyArray<CstNode>, subsequent: boolean, next: CstNode): RawYamlDocument
} = dual(4, (text: string, children: ReadonlyArray<CstNode>, subsequent: boolean, next: CstNode): RawYamlDocument =>
  composeDocument(
    node("Document", text, 0, children),
    createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({})),
    subsequent,
    next
  )
)
const messages = (document: ReturnType<typeof compose>) => A.map(document.errors, (error) => error.message)

const isCollection = (value: unknown): value is YamlMap | YamlSeq => S.is(YamlMap)(value) || S.is(YamlSeq)(value)

const expectOuterAnchoredKey = (key: unknown) => {
  expect(isCollection(key)).toBe(true)
  if (isCollection(key)) expect(key.anchor).toBe("outer")
}

const checkFlowCollectionKey: {
  (inner: ReadonlyArray<CstNode>): (type: "FlowMap" | "FlowSeq") => void
  (type: "FlowMap" | "FlowSeq", inner: ReadonlyArray<CstNode>): void
} = dual(2, (type: "FlowMap" | "FlowSeq", inner: ReadonlyArray<CstNode>): void => {
  const source = type === "FlowMap" ? "{}" : "[]"
  const document = compose(`&outer\n &key ${source}: v`, [
    leaf("Anchor", "&outer", 0),
    leaf("Newline", "\n", 6),
    ...inner,
    node(type, source, 13, []),
    leaf("Whitespace", " ", 15),
    node("BlockMap", ": v", 15, [leaf("Whitespace", ":", 15), leaf("FlowScalar", "v", 17)])
  ])
  assertTrue(S.is(YamlMap)(document.contents))
  if (!S.is(YamlMap)(document.contents)) return
  expect(document.contents.items).toHaveLength(1)
  if (A.isReadonlyArrayEmpty(inner)) expectOuterAnchoredKey(document.contents.items[0]?.key)
  else expect(document.contents.anchor).toBe("outer")
})

describe("document composition coverage", () => {
  it.effect("recovers an absent child list and malformed directive tokens", () =>
    Effect.sync(() => {
      expect(composeEmpty("").contents).toBeNull()
      expect(compose("?", [leaf("Error", "?", 0)]).contents).toBeNull()
      expect(compose("%", [leaf("Directive", "%", 0)]).directives).toEqual([])
      expect(messages(compose("%YAML", [leaf("Directive", "%YAML", 0)]))).toContain(
        "%YAML directive requires a version parameter"
      )
    })
  )

  it.effect("rejects content after an end marker in the same and following CST document", () =>
    Effect.sync(() => {
      const marker = leaf("Whitespace", "...", 0)
      for (const offset of [4, 5]) {
        const text = offset === 4 ? "... x" : "...\n x"
        const document = compose(text, [marker, leaf("Whitespace", " ", 3), leaf("FlowScalar", "x", offset)])
        expect(A.contains(messages(document), "Content on same line as document-end marker")).toBe(offset === 4)
      }
      for (const children of [[leaf("Newline", "\n", 3)], [leaf("Whitespace", " ", 3), leaf("FlowScalar", "x", 4)]]) {
        const document = composeBefore("... x", [marker], false, node("Document", " x", 3, children))
        expect(A.contains(messages(document), "Content on same line as document-end marker")).toBe(
          children.length === 2
        )
      }
    })
  )

  it.effect("preserves blank lines within leading and trailing comment blocks", () =>
    Effect.sync(() => {
      const document = composeFirstDocument(
        "---\n# first\n\n# second\nvalue\n# tail\n\n# end\n",
        ParseOptionsInput.make({})
      )
      expect(document.contents?.commentBefore).toBe(" first\n\n second")
      expect(document.comment).toBe(" tail\n\n end")
    })
  )

  it.effect("assigns outer and inner metadata on flat mapping keys", () =>
    Effect.sync(() => {
      for (const keyMeta of [[], [leaf("Anchor", "&key", 10)]]) {
        const document = compose("&outer\n   &key k: v", [
          leaf("Anchor", "&outer", 0),
          leaf("Newline", "\n", 6),
          ...keyMeta,
          leaf("Tag", "!!str", 15),
          leaf("FlowScalar", "k", 15),
          leaf("Whitespace", ":", 16),
          leaf("FlowScalar", "v", 18)
        ])
        assertTrue(S.is(YamlMap)(document.contents))
        if (S.is(YamlMap)(document.contents)) expect(document.contents.anchor).toBe("outer")
      }
      for (const prefix of [[leaf("Anchor", "&key", 0)], [leaf("Whitespace", "---", 0), leaf("Anchor", "&map", 4)]]) {
        const document = compose("--- &map k: v", [
          ...prefix,
          leaf("FlowScalar", "k", 9),
          leaf("Whitespace", ":", 10),
          leaf("FlowScalar", "v", 12)
        ])
        assertTrue(S.is(YamlMap)(document.contents))
      }
    })
  )

  it.effect("composes flow collection keys with outer metadata and optional inner metadata", () =>
    Effect.sync(() => {
      for (const type of ["FlowMap", "FlowSeq"] as const) {
        for (const inner of [[], [leaf("Anchor", "&key", 8)]]) {
          checkFlowCollectionKey(type, inner)
        }
      }
      const tagged = composeFirstDocument("!!map &root {}\n", ParseOptionsInput.make({}))
      assertTrue(S.is(YamlMap)(tagged.contents))
      if (S.is(YamlMap)(tagged.contents)) expect(tagged.contents.anchor).toBe("root")
      const taggedSequence = compose("!!seq []", [leaf("Tag", "!!seq", 0), node("FlowSeq", "[]", 6, [])])
      assertTrue(S.is(YamlSeq)(taggedSequence.contents))
      if (S.is(YamlSeq)(taggedSequence.contents)) expect(taggedSequence.contents.tag).toBe("!!seq")
    })
  )

  it.effect("handles block sequence siblings, mapping-like trailing nodes and aliases", () =>
    Effect.sync(() => {
      const sequence = compose("x\n- y", [
        leaf("FlowScalar", '"x"', 0),
        node("BlockSeq", "- y", 2, [leaf("FlowScalar", "y", 4)])
      ])
      assertTrue(S.is(YamlSeq)(sequence.contents))
      for (const next of [leaf("Whitespace", ":", 3), leaf("FlowScalar", "k", 3)]) {
        const rest =
          next.type === "FlowScalar" ? [next, leaf("Whitespace", ":", 4), leaf("FlowScalar", "v", 6)] : [next]
        expect(messages(compose("[] k: v", [node("FlowSeq", "[]", 0, []), ...rest]))).not.toContain(
          "Trailing content after document value"
        )
      }
      expect(
        messages(
          compose("[] k: v", [node("FlowSeq", "[]", 0, []), leaf("FlowScalar", "k", 3), node("BlockMap", ": v", 4, [])])
        )
      ).not.toContain("Trailing content after document value")
      expect(composeFirstDocument("&a *missing", ParseOptionsInput.make({})).errors.length).toBeGreaterThan(0)
    })
  )

  it.effect("reports directives after an unterminated preceding document", () =>
    Effect.sync(() => {
      for (const previous of [
        leaf("Document", "x", 0),
        node("Document", "x # c", 0, [leaf("FlowScalar", "x", 0), leaf("Comment", "# c", 2)])
      ]) {
        const state = createState("x\n%YAML 1.2", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
        validateCrossDocumentDirectives(state)([
          previous,
          node("Document", "%YAML 1.2", 2, [leaf("Comment", "# c", 0), leaf("Directive", "%YAML 1.2", 2)])
        ])
        expect(A.map(state.errors.items(), (error) => error.message)).toContain(
          "Directive between documents requires a document-end marker (...) after the previous document"
        )
      }
      const state = createState("", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
      validateCrossDocumentDirectives([leaf("Document", "", 0), leaf("Document", "", 0)], state)
      expect(state.errors.items()).toEqual([])
      expect(composeAllDocuments(ParseOptionsInput.make({}))("---\n1\n---\n2").documents).toHaveLength(2)
    })
  )

  it.effect("keeps a multiline scalar followed by a non-mapping collection recoverable", () =>
    Effect.sync(() => {
      const document = compose("a\nb\n[]", [
        leaf("FlowScalar", "a", 0),
        leaf("Newline", "\n", 1),
        leaf("FlowScalar", "b", 2),
        leaf("Newline", "\n", 3),
        node("FlowSeq", "[]", 4, [])
      ])
      expect(messages(document)).not.toContain("Trailing content after document value")
      assertTrue(S.is(YamlSeq)(document.contents))
      assertTrue(S.is(YamlScalar)(composeFirstDocument(ParseOptionsInput.make({}))("hello").contents))
    })
  )
})
