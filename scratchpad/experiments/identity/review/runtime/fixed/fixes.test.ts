/**
 * The fixes in `./Identity.ts` (the lane's copy), held by run: the root scenarios run unchanged beside this file
 * (`./scenarios.test.ts`, with the two `nameOf` lines answering an Option).
 *
 * @packageDocumentation
 */
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"

import { kinds } from "../census.ts"
import * as Identity from "./Identity.ts"
import { $I } from "./internal/identity.ts"

describe("fix 1: keepStatics skips what the rebuilt schema has, with no list", () => {
  it("still carries a tagged union's statics and keeps every own key of every kind", () => {
    const union = S.Union([S.TaggedStruct("A", {}), S.TaggedStruct("B", {})]).pipe(S.toTaggedUnion("_tag"))
    const annotated = $I.annotate(union, "AB", { description: "d" })
    expect(R.keys(annotated.cases)).toEqual(["A", "B"])
    const missing = A.flatMap(kinds, (kind) => {
      const source = kind.build()
      const out = $I.annotate(source, "Kind", { description: "d" })
      return A.filter(Reflect.ownKeys(source), (key) => !Reflect.has(out, key))
    })
    expect(missing).toEqual([])
  })

  it("never carries a cached `make`, with no list naming it", () => {
    const struct = S.Struct({ a: S.Finite })
    const make = struct.make
    expect($I.annotate(struct, "New", { description: "d" }).make).not.toBe(make)
  })

  it("never carries an own key that shadows a member of Effect's prototype: the same rule a new member will meet", () => {
    const struct = S.Struct({ a: S.Finite })
    const own = (): string => "shadow"
    Reflect.defineProperty(struct, "pipe", { value: own, configurable: true })
    const annotated = $I.annotate(struct, "Shadowed", { description: "d" })
    expect(Reflect.get(annotated, "pipe")).not.toBe(own)
    expect(SchemaAST.resolveIdentifier(annotated.ast)).toBe("@inventory/probe/Shadowed")
  })
})

describe("fix 3: nameOf answers an Option", () => {
  it("none for an empty text or a trailing /", () => {
    expect(Identity.nameOf("")).toEqual(O.none())
    expect(Identity.nameOf("@inventory/probe/")).toEqual(O.none())
    expect(Identity.nameOf("@inventory/probe/Role")).toEqual(O.some("Role"))
  })
})
