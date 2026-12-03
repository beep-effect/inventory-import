import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Hex from "effect/encoding/Hex"

import sheets from "../fixtures/spreadsheet/sheets.xlsx?url&inline"
import { readBytes } from "../support/fixture.ts"
import type { DigestFailed } from "../support/promised.ts"
import { sha256 } from "../support/promised.ts"

it.effect(
  "loads the tracked workbook's exact bytes through Vite",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, DigestFailed> {
    const bytes = readBytes(new URL("../fixtures/spreadsheet/sheets.xlsx", import.meta.url))
    expect(sheets).toContain(";base64,")
    expect(bytes.byteLength).toBe(8220)
    const digest = yield* sha256(new Uint8Array(bytes))
    expect(Hex.encode(new Uint8Array(digest))).toBe("8f52dfe03e4f479f0b20ee96acde2204e8275f4859625de095318ba1f40e7c1b")
  })
)
