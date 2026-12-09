import { assert, describe, it, vi } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { YamlParseError } from "@beep/yaml/Yaml"
import { Yaml } from "@beep/yaml/Yaml"

import { childrenOf } from "../../src/internal/cst.ts"
import { parseCSTAll } from "../../src/internal/cstParser.ts"
import * as Lexer from "../../src/internal/lexer.ts"

describe("CST explicit mapping indentation regressions", () => {
  it.effect(
    "a repeated same-indent scope marker is consumed without nesting",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const source = "a: 1\nb: 2\n"
      const tokens = Lexer.lexAll(source)
      const marker = A.findFirst(tokens, (token) => token.kind === "block-map-start")
      const bIndex = A.findFirstIndex(tokens, (token) => token.value === "b")
      const markerToken = O.getOrThrow(marker)
      const second = O.getOrThrow(bIndex)
      yield* Effect.acquireUseRelease(
        Effect.sync(() =>
          vi
            .spyOn(Lexer, "lexAll")
            .mockReturnValue([
              ...A.take(tokens, second),
              { ...markerToken, offset: 5, line: 1 },
              ...A.drop(tokens, second)
            ])
        ),
        () =>
          Effect.sync(() => {
            const document = A.getUnsafe(parseCSTAll(source), 0)
            const maps = A.filter(childrenOf(document), (node) => node.type === "block-map")
            assert.strictEqual(maps.length, 1)
            assert.deepStrictEqual(
              A.filter(childrenOf(A.getUnsafe(maps, 0)), (node) => node.type === "block-map"),
              []
            )
            assert.include(A.getUnsafe(maps, 0).source, "b: 2")
          }),
        (lexer) => Effect.sync(() => lexer.mockRestore())
      )
    })
  )

  it.effect(
    "a dedented explicit mapping remains a sibling and preserves oracle recovery",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, YamlParseError> {
      const source = " ? a\n : 1\n? b\n: 2\n"
      const document = A.getUnsafe(parseCSTAll(source), 0)
      const maps = A.filter(childrenOf(document), (node) => node.type === "block-map")
      assert.strictEqual(maps.length, 2)
      assert.deepStrictEqual(
        A.map(maps, (node) => node.source),
        ["? a\n : 1\n", "? b\n: 2\n"]
      )
      for (const map of maps) {
        assert.deepStrictEqual(
          A.filter(childrenOf(map), (node) => node.type === "block-map"),
          []
        )
      }
      const parsed = yield* Yaml.parse(source)
      assert.deepStrictEqual(parsed, { b: 2 })
    })
  )

  it.effect(
    "deeper explicit mappings recurse and same-indent entries share their map",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, YamlParseError> {
      const source = "? a\n: \n  ? b\n  : 1\n  ? c\n  : 2\n? d\n: 3\n"
      const parsed1 = yield* Yaml.parse(source)
      assert.deepStrictEqual(parsed1, { a: { b: 1, c: 2 }, d: 3 })
      const document = A.getUnsafe(parseCSTAll(source), 0)
      const maps = A.filter(childrenOf(document), (node) => node.type === "block-map")
      assert.strictEqual(maps.length, 1)
      const nested = A.filter(childrenOf(A.getUnsafe(maps, 0)), (node) => node.type === "block-map")
      assert.strictEqual(nested.length, 1)
    })
  )
})
