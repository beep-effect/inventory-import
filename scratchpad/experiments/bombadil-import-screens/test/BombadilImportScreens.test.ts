import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"

import { askCanEdit, canEdit } from "../BombadilImportScreens.ts"

describe("bombadil-import-screens", () => {
  it("answers as a plain function", () => {
    expect(canEdit("admin")).toBe(true)
    expect(canEdit("viewer")).toBe(false)
  })

  it.effect(
    "answers as an Effect",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const answer = yield* askCanEdit("editor")
      expect(answer).toBe(true)
    })
  )
})
