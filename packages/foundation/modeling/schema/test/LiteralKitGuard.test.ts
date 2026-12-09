import { LiteralKit } from "@beep/schema/LiteralKit"
import { withLiteralKitStatics } from "@beep/schema/SchemaUtils"
import { describe, expect, expectTypeOf, it } from "@effect/vitest"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

describe("LiteralKit whole-schema guard", () => {
  it("keeps callable and keyed guards on a mixed kit", () => {
    const Kit = LiteralKit(["Ready", 12, 17n, true])
    const value: unknown = Kit.Enum.Ready

    if (Kit.is(value)) {
      expectTypeOf(value).toEqualTypeOf<"Ready" | 12 | 17n | true>()
      expect(value).toBe("Ready")
    }
    expect(Kit.is(12)).toBe(true)
    expect(Kit.is(17n)).toBe(true)
    expect(Kit.is(true)).toBe(true)
    expect(Kit.is("12")).toBe(false)
    expect(Kit.is.Ready(value)).toBe(true)
    expect(Kit.is.number12(value)).toBe(false)
    expect(Reflect.ownKeys(Kit.is)).toEqual(Reflect.ownKeys(Kit.Enum))
  })

  it("supports literal keys that normally name function properties", () => {
    // literal-case: the membership guard supports keys written by external callers
    const Kit = LiteralKit(["name", "length", "prototype", "__proto__", "constructor", "caller", "arguments", "call"])

    expect(Kit.is("name")).toBe(true)
    expect(Kit.is("bind")).toBe(false)
    expect(Kit.is.name("name")).toBe(true)
    expect(Kit.is.length("length")).toBe(true)
    expect(Kit.is.prototype("prototype")).toBe(true)
    expect(Kit.is.__proto__("__proto__")).toBe(true)
    expect(Kit.is.constructor("constructor")).toBe(true)
    expect(Kit.is.caller("caller")).toBe(true)
    expect(Kit.is.arguments("arguments")).toBe(true)
    expect(Kit.is.call("call")).toBe(true)
    expect(Reflect.ownKeys(Kit.is)).toEqual(Reflect.ownKeys(Kit.Enum))
    expect(Reflect.ownKeys(Struct.assign(Kit.is, {}))).toEqual(Reflect.ownKeys(Kit.Enum))
  })

  it("uses the rebuilt schema for the whole guard and retains literal guards", () => {
    const Base = LiteralKit(["Ready", "Blocked"])
    const Checked = Base.check(S.makeFilter((value) => value !== "Blocked" || "This action is blocked"))
    const Annotated = Checked.annotate({ title: "Allowed action" })
    const Wrapped = Base.pipe(
      S.brand("Action"),
      S.check(S.makeFilter((value) => value !== "Blocked" || "This action is blocked")),
      withLiteralKitStatics(Base)
    )
    type Wrapped = typeof Wrapped.Type
    const value: unknown = "Ready"

    expect(Base.is("Blocked")).toBe(true)
    expect(Checked.is("Blocked")).toBe(false)
    expect(Annotated.is("Blocked")).toBe(false)
    expect(Wrapped.is("Blocked")).toBe(false)
    expect(Annotated.is.Blocked("Blocked")).toBe(true)
    expect(Wrapped.is.Blocked("Blocked")).toBe(true)
    if (Wrapped.is(value)) {
      expectTypeOf(value).toEqualTypeOf<Wrapped>()
      expect(value).toBe("Ready")
    }
  })
})
