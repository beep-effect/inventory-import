/**
 * A review stored before the PascalCase cutover still reads and encodes with the current vocabulary.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { GroupPatches } from "@inventory/catalog-domain/Review/values/GroupPatches.value"
import { ActStanding } from "@inventory/catalog-domain/values/ActStanding.value"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"

it.effect(
  "reads the original group patch and its standing without rewriting the text a person typed",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const legacy = '[{"kind":"stored","choice":"replace"},{"kind":"edit","column":"name","value":"replace"}]'
    const patches = yield* S.decodeEffect(GroupPatches)(legacy)
    expect(patches).toEqual([
      { kind: "Stored", choice: "Replace" },
      { kind: "Edit", column: "name", value: "replace" }
    ])
    const stored = yield* S.encodeEffect(GroupPatches)(patches)
    expect(stored).toBe('[{"kind":"Stored","choice":"Replace"},{"kind":"Edit","column":"name","value":"replace"}]')

    const standing = yield* S.decodeEffect(ActStanding)({ kind: "undone", at: 4 })
    expect(standing).toEqual({ kind: "Undone", at: 4 })
    const standingOnDisk = yield* S.encodeEffect(ActStanding)(standing)
    expect(standingOnDisk).toEqual({ kind: "Undone", at: 4 })
  })
)

it.effect(
  "reads historical decision flags with the same keep and typed value",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const decoded = yield* S.decodeEffect(FlagsText)('{"edits":{"name":"keep"},"stored":"keep"}')
    const canonical = yield* S.encodeEffect(FlagsText)(decoded)
    expect(canonical).toBe('{"edits":{"name":"keep"},"stored":"Keep"}')
  })
)
