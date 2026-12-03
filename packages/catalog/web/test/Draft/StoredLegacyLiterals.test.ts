/**
 * The previous browser's held choices survive decoding and only current words are written back.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { OlderHold } from "@inventory/catalog-web/Draft/values/OlderHold.value"

it.effect(
  "reads an older tab's hold and replacement with its typed text intact",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const held = yield* S.decodeEffect(OlderHold)({
      kind: "othertab",
      thisTab: { stored: "replace", edits: { name: "keep" } }
    })
    const written = yield* S.encodeEffect(OlderHold)(held)
    expect(written).toEqual({ kind: "OtherTab", thisTab: { stored: "Replace", edits: { name: "keep" } } })
  })
)
