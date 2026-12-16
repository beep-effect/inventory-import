import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"

import type { TokenPermissionError } from "@beep/github/TokenPermissions"
import { PermissionLevel, TokenPermissionErrorKind, TokenPermissions } from "@beep/github/TokenPermissions"

const firstMissing = (error: TokenPermissionError): O.Option<string> =>
  A.head(error.result.missing).pipe(O.map((gap) => gap.permission))

const firstExtra = (error: TokenPermissionError): O.Option<string> =>
  A.head(error.result.extra).pipe(O.map((extra) => extra.permission))

describe("TokenPermissions", () => {
  const granted = TokenPermissions.fromGitHub({ contents: "write", metadata: "read", issues: "admin" })
  const prototypeNames = ["__proto__", "constructor", "toString"] as const

  it("derives permission membership from the literal kit", () => {
    assert.deepStrictEqual(PermissionLevel.literals, ["read", "write", "admin"])
    assert.isTrue(PermissionLevel.is.read("read"))
    assert.isTrue(PermissionLevel.is.write("write"))
    assert.isTrue(PermissionLevel.is.admin("admin"))
    assert.isFalse(PermissionLevel.is("superuser"))
  })

  it("preserves prototype names and arbitrary permission names as own keys", () => {
    const permissions = R.fromEntries([
      ["__proto__", "read"],
      ["constructor", "write"],
      ["toString", "admin"],
      ["future_permission", "write"],
      ["unknown_level", "superuser"]
    ])
    const token = TokenPermissions.fromGitHub(permissions)
    assert.deepStrictEqual(R.toEntries(token.granted), [
      ["__proto__", "read"],
      ["constructor", "write"],
      ["toString", "admin"],
      ["future_permission", "write"]
    ])
    for (const name of prototypeNames) assert.isTrue(R.has(token.granted, name))
    assert.isFalse(R.has(token.granted, "unknown_level"))
  })

  it("reports missing prototype-name permissions instead of inherited grants", () => {
    for (const name of prototypeNames) {
      const result = TokenPermissions.fromGitHub({}).compare(R.fromEntries([[name, "read"]] as const))
      assert.deepStrictEqual(
        A.map(result.missing, (gap) => [gap.permission, gap.required, gap.granted]),
        [[name, "read", undefined]]
      )
      assert.deepStrictEqual(result.extra, [])
      assert.isFalse(result.satisfied)
      assert.isFalse(result.exact)
    }
  })

  it("reports extra prototype-name permissions instead of inherited requirements", () => {
    for (const name of prototypeNames) {
      const result = TokenPermissions.fromGitHub(R.singleton<string, "read">(name, "read")).compare({})
      assert.deepStrictEqual(
        A.map(result.extra, (extra) => [extra.permission, extra.granted, extra.required]),
        [[name, "read", undefined]]
      )
      assert.deepStrictEqual(result.missing, [])
      assert.isTrue(result.satisfied)
      assert.isFalse(result.exact)
    }
  })

  it("preserves ranks for prototype-name permissions", () => {
    for (const name of prototypeNames) {
      const token = TokenPermissions.fromGitHub(R.singleton<string, "write">(name, "write"))
      const short = token.compare(R.fromEntries([[name, "admin"]] as const))
      const broad = token.compare(R.fromEntries([[name, "read"]] as const))
      assert.deepStrictEqual(
        A.map(short.missing, (gap) => [gap.permission, gap.required, gap.granted]),
        [[name, "admin", "write"]]
      )
      assert.deepStrictEqual(
        A.map(broad.extra, (extra) => [extra.permission, extra.granted, extra.required]),
        [[name, "write", "read"]]
      )
      assert.isTrue(token.compare(R.fromEntries([[name, "write"]] as const)).exact)
    }
  })

  it.effect(
    "assertions reject missing prototype-name permissions",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
      const token = TokenPermissions.fromGitHub({})
      for (const name of prototypeNames) {
        const required = R.fromEntries([[name, "read"]] as const)
        const insufficient = yield* token.assertSufficient(required).pipe(Effect.flip)
        const inexact = yield* token.assertExact(required).pipe(Effect.flip)
        for (const error of [insufficient, inexact]) {
          assert.strictEqual(error.kind, TokenPermissionErrorKind.Enum.Insufficient)
          assertSome(firstMissing(error), name)
          assert.include(error.message, `${name}:read`)
        }
      }
    })
  )

  it.effect(
    "assertExact rejects extra prototype-name permissions and accepts exact grants",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void | TokenPermissionError> {
      for (const name of prototypeNames) {
        const permissions = R.fromEntries([[name, "read"]] as const)
        const token = TokenPermissions.fromGitHub(permissions)
        const error = yield* token.assertExact({}).pipe(Effect.flip)
        assert.strictEqual(error.kind, TokenPermissionErrorKind.Enum.Excess)
        assertSome(firstExtra(error), name)
        assert.include(error.message, `${name}:read`)
        yield* token.assertSufficient({})
        yield* token.assertExact(permissions)
      }
    })
  )

  it("needs no layer, no client and no double", () => {
    assert.deepStrictEqual(granted.granted, { contents: "write", metadata: "read", issues: "admin" })
  })

  it("ignores permission levels it does not recognize", () => {
    const odd = TokenPermissions.fromGitHub({ contents: "write", future_thing: "superuser" })
    assertNone(R.get(odd.granted, "future_thing"))
    assertSome(R.get(odd.granted, "contents"), "write")
  })

  it("is satisfied by an exact match", () => {
    assert.isTrue(granted.compare({ contents: "write", metadata: "read", issues: "admin" }).satisfied)
  })

  it("is satisfied by more access than asked for", () => {
    const result = granted.compare({ contents: "read" })
    assert.isTrue(result.satisfied)
    assertTrue(A.isReadonlyArrayNonEmpty(result.extra))
  })

  it("reports a permission held too weakly", () => {
    const result = granted.compare({ metadata: "write" })
    assert.deepStrictEqual(
      A.map(result.missing, (gap) => [gap.permission, gap.required, gap.granted]),
      [["metadata", "write", "read"]]
    )
  })

  it("reports a permission not held at all", () => {
    const result = granted.compare({ packages: "read" })
    assert.deepStrictEqual(
      A.map(result.missing, (gap) => [gap.permission, gap.granted]),
      [["packages", undefined]]
    )
  })

  it("reports both over- and under-permission at once", () => {
    const result = granted.compare({ metadata: "write" })
    assert.isFalse(result.satisfied)
    assert.isFalse(result.exact)
    assertTrue(A.isReadonlyArrayNonEmpty(result.extra))
  })

  it("ranks read below write below admin", () => {
    assert.isTrue(TokenPermissions.fromGitHub({ x: "admin" }).compare({ x: "write" }).satisfied)
    assert.isTrue(TokenPermissions.fromGitHub({ x: "write" }).compare({ x: "read" }).satisfied)
    assert.isFalse(TokenPermissions.fromGitHub({ x: "read" }).compare({ x: "write" }).satisfied)
  })

  it.effect("assertSufficient passes when nothing is missing", () => granted.assertSufficient({ contents: "write" }))

  it.effect(
    "assertSufficient fails typed, carrying the comparison",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
      const error = yield* granted.assertSufficient({ packages: "write" }).pipe(Effect.flip)
      assert.strictEqual(error.kind, TokenPermissionErrorKind.Enum.Insufficient)
      assertSome(firstMissing(error), "packages")
      assert.include(error.message, "packages:write")
    })
  )

  it.effect(
    "assertExact refuses a token that is broader than asked",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
      const error = yield* granted.assertExact({ contents: "write" }).pipe(Effect.flip)
      assert.strictEqual(error.kind, TokenPermissionErrorKind.Enum.Excess)
    })
  )

  it.effect(
    "assertExact reports insufficiency before excess",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
      const error = yield* granted.assertExact({ packages: "read" }).pipe(Effect.flip)
      assert.strictEqual(error.kind, TokenPermissionErrorKind.Enum.Insufficient)
    })
  )

  it.effect("assertExact passes on an exact match", () =>
    granted.assertExact({ contents: "write", metadata: "read", issues: "admin" })
  )
})
