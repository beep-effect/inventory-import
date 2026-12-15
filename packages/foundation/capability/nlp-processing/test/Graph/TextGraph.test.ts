import { describe, expect, it } from "@effect/vitest"
import { strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Graph from "effect/Graph"

import { bfs, dfs, singleton, toArray } from "@beep/nlp-processing/Graph/TextGraph"

describe("TextGraph traversal", () => {
  it.effect(
    "treats an explicit undefined start as the curried default form",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const graph = yield* singleton("Hello.", "Document")

      strictEqual(toArray(graph).length, 1)
      expect(dfs(undefined)).toBeTypeOf("function")
      expect(bfs(undefined)).toBeTypeOf("function")
      expect(A.fromIterable(Graph.values(dfs(undefined)(graph)))).toStrictEqual(
        A.fromIterable(Graph.values(dfs(graph)))
      )
      expect(A.fromIterable(Graph.values(bfs(undefined)(graph)))).toStrictEqual(
        A.fromIterable(Graph.values(bfs(graph)))
      )
    })
  )
})
