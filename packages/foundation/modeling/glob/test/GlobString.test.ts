import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { GlobString } from "@beep/glob/GlobString"
import { GlobString as GlobStringLeaf } from "@beep/glob/GlobString"

import { fcRuns } from "./support/fcRuns.ts"

const decodeGlobString = S.decodeUnknownEffect(GlobString)
const isGlobString = S.is(GlobString)
class GlobStringPayload extends S.Opaque<GlobStringPayload, { readonly brand: unique symbol }>()(
  S.Struct({ glob: GlobString })
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}
const decodeGlobStringPayload = GlobStringPayload.decodeUnknownEffect
const decodeGlobStringArray = S.decodeUnknownEffect(S.Array(GlobString))

const failureMessage = Effect.fnUntraced(function* (input: unknown): Effect.fn.Return<string> {
  const exit = yield* Effect.exit(decodeGlobString(input))
  assert.isTrue(Exit.isFailure(exit))
  return Exit.match(exit, { onFailure: (cause) => String(cause), onSuccess: () => assert.fail("expected a failure") })
})

describe("GlobString", () => {
  it.effect(
    "accepts portable patterns, including unterminated classes and braces",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      for (const pattern of [
        "src/**/*.ts",
        "{src,test}/**/*.ts",
        "foo/bar",
        "foo/[bar",
        "foo/{bar",
        "!index.ts",
        "@(a|b)/[[:alpha:]]*",
        "../a",
        "/abs/**"
      ]) {
        const decodedGlobString = yield* decodeGlobString(pattern)
        assert.strictEqual(decodedGlobString, pattern)
      }
    })
  )

  it.effect(
    "rejects empty input",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const failureMessage1 = yield* failureMessage("")
      assert.include(failureMessage1, "Glob pattern must not be empty")
    })
  )

  it.effect(
    "rejects backslash-separated patterns",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const failureMessage2 = yield* failureMessage("src\\**\\*.ts")
      assert.include(failureMessage2, "Glob pattern must use forward slashes instead of backslashes")
      const failureMessage3 = yield* failureMessage("a\\")
      assert.include(failureMessage3, "Glob pattern must use forward slashes instead of backslashes")
    })
  )

  it.effect(
    "rejects patterns longer than 64 KiB and accepts exactly 64 KiB",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const atCap = Str.repeat(65_536)("a")
      const decodedGlobString4 = yield* decodeGlobString(atCap)
      assert.strictEqual(decodedGlobString4, atCap)
      const failureMessage5 = yield* failureMessage(Str.repeat(65_537)("a"))
      assert.include(failureMessage5, "Glob pattern must not exceed 65536 characters")
    })
  )

  it.effect(
    "rejects patterns that trip the expansion or nesting caps at compile time",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const message = "Glob pattern must compile within the expansion and nesting caps"
      const failureMessage6 = yield* failureMessage(Str.repeat(17)("{a,b}"))
      assert.include(failureMessage6, message, "2^17 = 131072 alternatives exceeds the 100000 expansion budget")
      assert.isTrue(isGlobString(Str.repeat(16)("{a,b}")), "2^16 = 65536 alternatives stays within the budget")
      const failureMessage7 = yield* failureMessage("{1..100001}")
      assert.include(failureMessage7, message)
      assert.isTrue(isGlobString("{1..10}"))
      const failureMessage8 = yield* failureMessage(`${Str.repeat(300)("{")}a${Str.repeat(300)(",b}")}`)
      assert.include(failureMessage8, message)
      const failureMessage9 = yield* failureMessage(`${Str.repeat(300)("+(")}a${Str.repeat(300)(")")}`)
      assert.include(failureMessage9, message)
    })
  )

  it("supports guard-style checks", () => {
    assert.isTrue(isGlobString("src/**/*.ts"))
    assert.isFalse(isGlobString("src\\**\\*.ts"))
    assert.isFalse(isGlobString(42))
  })

  it("make validates and throws on an invalid pattern", () => {
    assert.strictEqual(GlobString.make(".changeset/*.md"), ".changeset/*.md")
    assert.throws(() => GlobString.make("src\\*.ts"))
    assert.throws(() => GlobString.make(""))
  })

  it.effect(
    "reports nested field failures at the glob key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const exit = yield* Effect.exit(decodeGlobStringPayload({ glob: "src\\**\\*.ts" }))
      exit.pipe(Exit.isFailure, assertTrue)
      assert.include(
        Exit.match(exit, { onFailure: (cause) => String(cause), onSuccess: () => assert.fail("expected a failure") }),
        `["glob"]`
      )
    })
  )

  it.effect(
    "decodes every element of an array field",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const patterns = ["packages/a/dist/**", "packages/a/.beep/**"]
      const decoded: ReadonlyArray<string> = yield* decodeGlobStringArray(patterns)
      assert.deepStrictEqual(decoded, patterns)
      const exit = yield* Effect.exit(decodeGlobStringArray(A.append(patterns, "")))
      exit.pipe(Exit.isFailure, assertTrue)
    })
  )

  it.effect.prop(
    "derives valid glob strings from the schema arbitrary",
    [Arbitrary.schema(GlobString)],
    Effect.fnUntraced(function* ([pattern]): Effect.fn.Return<void, S.SchemaError> {
      assert.isTrue(isGlobString(pattern))
      const decodedGlobString10 = yield* decodeGlobString(pattern)
      assert.strictEqual(decodedGlobString10, pattern)
    }),
    { arbitrary: fcRuns(25) }
  )

  it("exposes the same schema from the root barrel and the leaf module", () => {
    assert.strictEqual(GlobString, GlobStringLeaf)
  })
})
