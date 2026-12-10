import { assert, describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { DependencyField, DependencyKind, DependencySection } from "@beep/npm-spec/DependencySection"

describe("DependencySection", () => {
  it("maps every kind to its field and back (bijective)", () => {
    const kinds = ["Prod", "Dev", "Peer", "Optional"] as const
    for (const kind of kinds) {
      const field = DependencySection.fieldOf(kind)
      assert.strictEqual(DependencySection.kindOf(field), kind, kind)
    }
  })

  it("maps every field to its kind and back (bijective)", () => {
    const fields = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"] as const
    for (const field of fields) {
      const kind = DependencySection.kindOf(field)
      assert.strictEqual(DependencySection.fieldOf(kind), field, field)
    }
  })

  it("uses the concrete manifest field names", () => {
    assert.strictEqual(DependencySection.fieldOf("Prod"), "dependencies")
    assert.strictEqual(DependencySection.fieldOf("Dev"), "devDependencies")
    assert.strictEqual(DependencySection.fieldOf("Peer"), "peerDependencies")
    assert.strictEqual(DependencySection.fieldOf("Optional"), "optionalDependencies")
  })

  it.effect(
    "DependencyKind schema accepts the four kinds and rejects a field name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | DependencyKind> {
      for (const kind of ["Prod", "Dev", "Peer", "Optional"]) {
        const value = yield* DependencyKind.decodeUnknownEffect(kind)
        assert.strictEqual(value, kind)
      }
      const error = yield* Effect.flip(DependencyKind.decodeUnknownEffect("dependencies"))
      assert.instanceOf(error, S.SchemaError)
    })
  )

  it.effect(
    "DependencyField schema accepts the four field names and rejects a kind",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | DependencyField> {
      for (const field of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
        const value = yield* DependencyField.decodeUnknownEffect(field)
        assert.strictEqual(value, field)
      }
      const error = yield* Effect.flip(DependencyField.decodeUnknownEffect("Prod"))
      assert.instanceOf(error, S.SchemaError)
    })
  )
})

describe("DependencySection properties", () => {
  it.effect.prop("fieldOf and kindOf are inverse for every kind", [DependencyKind], ([kind]) =>
    Effect.sync(() => {
      assert.strictEqual(DependencySection.kindOf(DependencySection.fieldOf(kind)), kind)
    })
  )

  it.effect.prop("kindOf and fieldOf are inverse for every field", [DependencyField], ([field]) =>
    Effect.sync(() => {
      assert.strictEqual(DependencySection.fieldOf(DependencySection.kindOf(field)), field)
    })
  )
})
