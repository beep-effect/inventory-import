import { assert, describe, it } from "@effect/vitest"
import * as S from "effect/Schema"
import * as Hex from "effect/encoding/Hex"

import { sha256, sha256Hex } from "../src/internal/digest.ts"

// Up to 256 arbitrary bytes.
const Bytes = S.Uint8Array.check(S.isMaxLength(256))

describe("hex digests before and after effect/encoding/Hex", () => {
  it.prop("sha256Hex equals the Node hex rendering of the same digest", [S.String, Bytes], ([text, bytes]) => {
    assert.strictEqual(sha256Hex(text), Buffer.from(sha256(text)).toString("hex"))
    assert.strictEqual(sha256Hex(bytes), Buffer.from(sha256(bytes)).toString("hex"))
  })

  it.prop("Hex.encode equals the Buffer hex rendering the SigV4 signature used", [Bytes], ([mac]) => {
    assert.strictEqual(Hex.encode(mac), Buffer.from(mac).toString("hex"))
  })
})
