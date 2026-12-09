import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as P from "effect/Predicate"
import * as Struct from "effect/Struct"

import { composeFlowMap, composeFlowSeq } from "../../../src/internal/composer/flow.ts"
import {
  LineColumn,
  MAX_NESTING_DEPTH,
  NodeMeta,
  clearMeta,
  commentProps,
  createState,
  enterNesting,
  exitNesting,
  getLineStarts,
  hasMeta,
  lineCol
} from "../../../src/internal/composer/state.ts"
import { CstNode } from "../../../src/internal/cst.ts"
import { RawDiagnostic } from "../../../src/internal/diagnostics.ts"
import { ParseOptionsInput } from "../../../src/internal/options.ts"

describe("composer state coverage", () => {
  it.effect("metadata preserves empty strings and false while consumed keys become absent", () =>
    Effect.sync(() => {
      for (const meta of [{}, { anchor: "" }, { tag: "" }, { comment: "" }]) {
        const made = NodeMeta.make(meta)
        assert.strictEqual(hasMeta(made), A.isReadonlyArrayNonEmpty(Struct.keys(made)))
        const pending = MutableRef.make(made)
        clearMeta(pending)
        const cleared = MutableRef.get(pending)
        assert.deepStrictEqual(cleared, NodeMeta.make({}))
        assert.strictEqual(hasMeta(cleared), false)
      }
      assert.deepStrictEqual(commentProps({}), {})
      assert.deepStrictEqual(commentProps({ commentBefore: "", comment: "tail", spaceBefore: false }), {
        commentBefore: "",
        comment: "tail",
        spaceBefore: false
      })
    })
  )
  it.effect("line positions clamp offsets and ignore only a line-leading BOM", () =>
    Effect.sync(() => {
      assert.deepStrictEqual(getLineStarts("a\nb\n"), [0, 2, 4])
      assert.strictEqual(getLineStarts("a\nb\n"), getLineStarts("a\nb\n"))
      for (const [offset, line, column] of [
        [-1, 0, 0],
        [0, 0, 0],
        [1, 0, 0],
        [3, 0, 2],
        [4, 1, 0],
        [5, 1, 0],
        [99, 1, 1]
      ]) {
        if (P.isNotUndefined(offset) && P.isNotUndefined(line) && P.isNotUndefined(column))
          assert.deepStrictEqual(lineCol("\uFEFFab\n\uFEFFc", offset), LineColumn.make({ line, column }))
      }
      assert.deepStrictEqual(lineCol("a\nb\nc", 0), LineColumn.make({ line: 0, column: 0 }))
    })
  )
  it.effect("nesting rejection records one fatal diagnostic and successful entries balance", () =>
    Effect.sync(() => {
      const state = createState(
        "[]",
        { composeFlowMap, composeFlowSeq },
        ParseOptionsInput.make({ strict: false, uniqueKeys: false, maxAliasCount: 0 })
      )
      const cst = CstNode.make({ type: "flow-seq", source: "[]", offset: 7, length: 2 })
      assert.deepStrictEqual(state.options, { strict: false, uniqueKeys: false, maxAliasCount: 0 })
      assert.strictEqual(enterNesting(state, cst), true)
      exitNesting(state)
      assert.strictEqual(MutableRef.get(state.depth), 0)
      MutableRef.set(state.depth, MAX_NESTING_DEPTH)
      state.errors.push(RawDiagnostic.make({ code: "UnexpectedToken", message: "prior", offset: 0, length: 1 }))
      assert.strictEqual(enterNesting(state, cst), false)
      assert.strictEqual(enterNesting(state, cst), false)
      assert.strictEqual(state.errors.items().length, 2)
      assert.deepStrictEqual(
        state.errors.items()[1],
        RawDiagnostic.make({
          code: "NestingDepthExceeded",
          message: `Nesting depth exceeded maximum of ${MAX_NESTING_DEPTH}`,
          offset: 7,
          length: 1
        })
      )
      assert.strictEqual(MutableRef.get(state.depth), MAX_NESTING_DEPTH)
    })
  )
})
