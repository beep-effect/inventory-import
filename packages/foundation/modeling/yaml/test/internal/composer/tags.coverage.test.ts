import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as P from "effect/Predicate"
import * as Struct from "effect/Struct"

import { composeFlowMap, composeFlowSeq } from "../../../src/internal/composer/flow.ts"
import { createState } from "../../../src/internal/composer/state.ts"
import { parseDirective, resolveTagHandle, validateTagHandlesInDocument } from "../../../src/internal/composer/tags.ts"
import type { CstNodeType } from "../../../src/internal/cst.ts"
import { CstNode } from "../../../src/internal/cst.ts"
import { RawDiagnostic } from "../../../src/internal/diagnostics.ts"
import { ParseOptionsInput } from "../../../src/internal/options.ts"
import { RawDirective } from "../../../src/internal/rawDocument.ts"

const stateFor = (text: string) => createState(text, { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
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

describe("tag composer coverage", () => {
  it.effect("tag handles resolve defaults, custom prefixes, empty prefixes and verbatim URIs", () =>
    Effect.sync(() => {
      const state = stateFor("")
      for (const [tag, expected] of [
        ["!", "!"],
        ["plain", "plain"],
        ["!<uri%20x>", "uri%20x"],
        ["!<open", "!<open"],
        ["!!str", "tag:yaml.org,2002:str"],
        ["!app!x", "!app!x"]
      ]) {
        if (P.isNotUndefined(tag)) assert.strictEqual(resolveTagHandle(tag, state), expected)
      }
      for (const handle of ["!", "!!", "!app!"]) MutableHashMap.set(state.tagMap, handle, "")
      assert.strictEqual(resolveTagHandle("!!x", state), "tag:yaml.org,2002:x")
      assert.strictEqual(resolveTagHandle("!app!x", state), "!app!x")
      assert.strictEqual(resolveTagHandle("!local", state), "!local")
      for (const handle of ["!", "!!", "!app!"]) MutableHashMap.set(state.tagMap, handle, "urn:")
      assert.strictEqual(resolveTagHandle("!!a%20b", state), "urn:a b")
      assert.strictEqual(resolveTagHandle("!app!a%20b", state), "urn:a b")
      assert.strictEqual(resolveTagHandle("!local", state), "urn:local")
      assert.strictEqual(resolveTagHandle("!app!", state), "urn:")
    })
  )
  it.effect("malformed tag diagnostics find distinct lexical occurrences and ignore prior unrelated errors", () =>
    Effect.sync(() => {
      const state = stateFor("[!other x, !bad%ZZ x, !bad%ZZ x]")
      state.errors.push(RawDiagnostic.make({ code: "UnexpectedToken", message: "prior", offset: 11, length: 7 }))
      assert.strictEqual(resolveTagHandle("!bad%ZZ", state), "!bad%ZZ")
      assert.strictEqual(resolveTagHandle("!bad%ZZ", state), "!bad%ZZ")
      assert.strictEqual(resolveTagHandle("!bad%ZZ", state), "!bad%ZZ")
      assert.deepStrictEqual(
        A.map(state.errors.items(), (error) => [error.code, error.offset]),
        [
          ["UnexpectedToken", 11],
          ["UnresolvedTag", 11],
          ["UnresolvedTag", 22]
        ]
      )
      assert.strictEqual(resolveTagHandle("!missing%ZZ", state), "!missing%ZZ")
      assert.strictEqual(state.errors.items().length, 3)
    })
  )
  it.effect("directives trim whitespace, stop at comments and reject absent names", () =>
    Effect.sync(() => {
      for (const source of ["", "plain", "%", " % "]) assertNone(parseDirective(source))
      assertSome(
        parseDirective(" \t%TAG !a! urn:a # ignored\n"),
        RawDirective.make({
          name: "TAG",
          parameters: ["!a!", "urn:a"]
        })
      )
      assertSome(parseDirective("%UNKNOWN"), RawDirective.make({ name: "UNKNOWN", parameters: [] }))
    })
  )
  it.effect("document validation handles empty CSTs, local directives and nested malformed tags", () =>
    Effect.sync(() => {
      const state = stateFor("")
      validateTagHandlesInDocument(token("document", "", 0), state, "all")
      const children = [
        token("directive", "plain", 0),
        token("directive", "%YAML 1.2", 0),
        token("directive", "%TAG !short!", 0),
        token("directive", "%TAG !app! urn:app", 0),
        ...A.map(
          ["!<uri>", "!!str", "!", "!local", "!app!x", "!missing!x", "!!bad%ZZ", "!app!bad%ZZ"],
          (source, index) => token("tag", source, index * 20)
        )
      ]
      validateTagHandlesInDocument(CstNode.make(Struct.assign(token("document", "", 0), { children })), state, "all")
      assert.deepStrictEqual(
        A.map(state.errors.items(), (error) => [error.code, error.offset]),
        [
          ["UnresolvedTag", 140],
          ["UnresolvedTag", 120],
          ["UnresolvedTag", 100]
        ]
      )
      const second = stateFor("")
      validateTagHandlesInDocument(
        CstNode.make(Struct.assign(token("document", "", 0), { children: [token("tag", "!app!x", 0)] })),
        second,
        "all"
      )
      assert.strictEqual(second.errors.items()[0]?.message, "Tag handle !app! is not declared in this document")
      validateTagHandlesInDocument(
        CstNode.make(
          Struct.assign(token("document", "", 0), {
            children: [CstNode.make(Struct.assign(token("flow-seq", "", 0), { children: [] }))]
          })
        ),
        second,
        "all"
      )
      assert.strictEqual(second.errors.items().length, 1)
    })
  )
})
