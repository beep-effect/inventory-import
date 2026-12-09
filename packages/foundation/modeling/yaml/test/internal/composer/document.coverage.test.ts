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
    leaf("document", text, 0),
    createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({})),
    false
  )
const compose: {
  (children: ReadonlyArray<CstNode>): (text: string) => RawYamlDocument
  (text: string, children: ReadonlyArray<CstNode>): RawYamlDocument
} = dual(2, (text: string, children: ReadonlyArray<CstNode>): RawYamlDocument =>
  composeDocument(
    node("document", text, 0, children),
    createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({})),
    false
  )
)
const composeBefore: {
  (children: ReadonlyArray<CstNode>, subsequent: boolean, next: CstNode): (text: string) => RawYamlDocument
  (text: string, children: ReadonlyArray<CstNode>, subsequent: boolean, next: CstNode): RawYamlDocument
} = dual(4, (text: string, children: ReadonlyArray<CstNode>, subsequent: boolean, next: CstNode): RawYamlDocument =>
  composeDocument(
    node("document", text, 0, children),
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
  (inner: ReadonlyArray<CstNode>): (type: "flow-map" | "flow-seq") => void
  (type: "flow-map" | "flow-seq", inner: ReadonlyArray<CstNode>): void
} = dual(2, (type: "flow-map" | "flow-seq", inner: ReadonlyArray<CstNode>): void => {
  const source = type === "flow-map" ? "{}" : "[]"
  const document = compose(`&outer\n &key ${source}: v`, [
    leaf("anchor", "&outer", 0),
    leaf("newline", "\n", 6),
    ...inner,
    node(type, source, 13, []),
    leaf("whitespace", " ", 15),
    node("block-map", ": v", 15, [leaf("whitespace", ":", 15), leaf("flow-scalar", "v", 17)])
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
      expect(compose("?", [leaf("error", "?", 0)]).contents).toBeNull()
      expect(compose("%", [leaf("directive", "%", 0)]).directives).toEqual([])
      expect(messages(compose("%YAML", [leaf("directive", "%YAML", 0)]))).toContain(
        "%YAML directive requires a version parameter"
      )
    })
  )

  it.effect("rejects content after an end marker in the same and following CST document", () =>
    Effect.sync(() => {
      const marker = leaf("whitespace", "...", 0)
      for (const offset of [4, 5]) {
        const text = offset === 4 ? "... x" : "...\n x"
        const document = compose(text, [marker, leaf("whitespace", " ", 3), leaf("flow-scalar", "x", offset)])
        expect(A.contains(messages(document), "Content on same line as document-end marker")).toBe(offset === 4)
      }
      for (const children of [[leaf("newline", "\n", 3)], [leaf("whitespace", " ", 3), leaf("flow-scalar", "x", 4)]]) {
        const document = composeBefore("... x", [marker], false, node("document", " x", 3, children))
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
      for (const keyMeta of [[], [leaf("anchor", "&key", 10)]]) {
        const document = compose("&outer\n   &key k: v", [
          leaf("anchor", "&outer", 0),
          leaf("newline", "\n", 6),
          ...keyMeta,
          leaf("tag", "!!str", 15),
          leaf("flow-scalar", "k", 15),
          leaf("whitespace", ":", 16),
          leaf("flow-scalar", "v", 18)
        ])
        assertTrue(S.is(YamlMap)(document.contents))
        if (S.is(YamlMap)(document.contents)) expect(document.contents.anchor).toBe("outer")
      }
      for (const prefix of [[leaf("anchor", "&key", 0)], [leaf("whitespace", "---", 0), leaf("anchor", "&map", 4)]]) {
        const document = compose("--- &map k: v", [
          ...prefix,
          leaf("flow-scalar", "k", 9),
          leaf("whitespace", ":", 10),
          leaf("flow-scalar", "v", 12)
        ])
        assertTrue(S.is(YamlMap)(document.contents))
      }
    })
  )

  it.effect("composes flow collection keys with outer metadata and optional inner metadata", () =>
    Effect.sync(() => {
      for (const type of ["flow-map", "flow-seq"] as const) {
        for (const inner of [[], [leaf("anchor", "&key", 8)]]) {
          checkFlowCollectionKey(type, inner)
        }
      }
      const tagged = composeFirstDocument("!!map &root {}\n", ParseOptionsInput.make({}))
      assertTrue(S.is(YamlMap)(tagged.contents))
      if (S.is(YamlMap)(tagged.contents)) expect(tagged.contents.anchor).toBe("root")
      const taggedSequence = compose("!!seq []", [leaf("tag", "!!seq", 0), node("flow-seq", "[]", 6, [])])
      assertTrue(S.is(YamlSeq)(taggedSequence.contents))
      if (S.is(YamlSeq)(taggedSequence.contents)) expect(taggedSequence.contents.tag).toBe("!!seq")
    })
  )

  it.effect("handles block sequence siblings, mapping-like trailing nodes and aliases", () =>
    Effect.sync(() => {
      const sequence = compose("x\n- y", [
        leaf("flow-scalar", '"x"', 0),
        node("block-seq", "- y", 2, [leaf("flow-scalar", "y", 4)])
      ])
      assertTrue(S.is(YamlSeq)(sequence.contents))
      for (const next of [leaf("whitespace", ":", 3), leaf("flow-scalar", "k", 3)]) {
        const rest =
          next.type === "flow-scalar" ? [next, leaf("whitespace", ":", 4), leaf("flow-scalar", "v", 6)] : [next]
        expect(messages(compose("[] k: v", [node("flow-seq", "[]", 0, []), ...rest]))).not.toContain(
          "Trailing content after document value"
        )
      }
      expect(
        messages(
          compose("[] k: v", [
            node("flow-seq", "[]", 0, []),
            leaf("flow-scalar", "k", 3),
            node("block-map", ": v", 4, [])
          ])
        )
      ).not.toContain("Trailing content after document value")
      expect(composeFirstDocument("&a *missing", ParseOptionsInput.make({})).errors.length).toBeGreaterThan(0)
    })
  )

  it.effect("reports directives after an unterminated preceding document", () =>
    Effect.sync(() => {
      for (const previous of [
        leaf("document", "x", 0),
        node("document", "x # c", 0, [leaf("flow-scalar", "x", 0), leaf("comment", "# c", 2)])
      ]) {
        const state = createState("x\n%YAML 1.2", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
        validateCrossDocumentDirectives(state)([
          previous,
          node("document", "%YAML 1.2", 2, [leaf("comment", "# c", 0), leaf("directive", "%YAML 1.2", 2)])
        ])
        expect(A.map(state.errors.items(), (error) => error.message)).toContain(
          "Directive between documents requires a document-end marker (...) after the previous document"
        )
      }
      const state = createState("", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
      validateCrossDocumentDirectives([leaf("document", "", 0), leaf("document", "", 0)], state)
      expect(state.errors.items()).toEqual([])
      expect(composeAllDocuments(ParseOptionsInput.make({}))("---\n1\n---\n2").documents).toHaveLength(2)
    })
  )

  it.effect("keeps a multiline scalar followed by a non-mapping collection recoverable", () =>
    Effect.sync(() => {
      const document = compose("a\nb\n[]", [
        leaf("flow-scalar", "a", 0),
        leaf("newline", "\n", 1),
        leaf("flow-scalar", "b", 2),
        leaf("newline", "\n", 3),
        node("flow-seq", "[]", 4, [])
      ])
      expect(messages(document)).not.toContain("Trailing content after document value")
      assertTrue(S.is(YamlSeq)(document.contents))
      assertTrue(S.is(YamlScalar)(composeFirstDocument(ParseOptionsInput.make({}))("hello").contents))
    })
  )
})
