import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"

import { $I } from "./internal/identity.ts"
import {
  AisleCode,
  Bin,
  Box,
  Count,
  CountOne,
  Counted,
  Counter,
  Crate,
  EvenCount,
  FullShelfGuard,
  Placement,
  Shelf,
  ShelfCode,
  ShelfFull,
  ShelfLabel,
  ShelfRefused,
  ShelfTally,
  SignedCount,
  Side,
  Verbose
} from "./scenarios.ts"

const identifierOf = (schema: S.Top) => SchemaAST.resolveIdentifier(schema.ast)
const descriptionOf = (schema: S.Top) => SchemaAST.resolveDescription(schema.ast)
const titleOf = (schema: S.Top) => SchemaAST.resolveTitle(schema.ast)

describe("the composer", () => {
  it("names a thing <package>/<Name>", () => {
    expect($I.package).toBe("@inventory/probe")
    expect($I.id("Shelf")).toBe("@inventory/probe/Shelf")
  })

  it("writes an annotation record with the identifier, the title and the caller's keys", () => {
    expect($I.annotation("Thing", { description: "d", expected: "e" })).toEqual({
      identifier: "@inventory/probe/Thing",
      title: "Thing",
      description: "d",
      expected: "e"
    })
    expect($I.annotation("Thing", { description: "d", title: "Its title" }).title).toBe("Its title")
  })
})

describe("1. S.Opaque over a struct", () => {
  it("the maker form names the schema and keeps the key descriptions", () => {
    expect(identifierOf(Shelf)).toBe("@inventory/probe/Shelf")
    expect(titleOf(Shelf)).toBe("Shelf")
    expect(descriptionOf(Shelf)).toBe("A shelf of the store room")
    expect(S.resolveAnnotationsKey(Shelf.fields.code)?.description).toBe("The code painted on the shelf")
    expect(S.is(Shelf)({ code: "A1", capacity: 4 })).toBe(true)
    expect(S.is(Shelf)({ code: "A1" })).toBe(false)
  })

  it("the pipe form names it the same way", () => {
    expect(identifierOf(Bin)).toBe("@inventory/probe/Bin")
    expect(descriptionOf(Bin)).toBe("A bin on a shelf")
  })
})

describe("2. S.Class and .extend", () => {
  it("keeps the identifier its own when a caller's record names another", () => {
    // The type cannot refuse the key (Effect's declaration annotations are an open record); the maker writes its
    // identifier last, so the caller's is dropped.
    class Other extends $I.Class<Other, { readonly brand: unique symbol }>("Other")(
      { a: S.String },
      { description: "d", identifier: "elsewhere" }
    ) {}
    expect(identifierOf(Other)).toBe("@inventory/probe/Other")
  })

  it("names the class, sets its title and keeps its other annotations", () => {
    expect(Count.identifier).toBe("@inventory/probe/Count")
    expect(identifierOf(Count)).toBe("@inventory/probe/Count")
    expect(titleOf(Count)).toBe("Count")
    expect(descriptionOf(Count)).toBe("One count of a shelf")
    const count = Count.make({ shelf: "A1", counted: 3 })
    expect(count).toBeInstanceOf(Count)
    expect(S.is(Count)(count)).toBe(true)
    expect(S.is(Count)({ shelf: "A1", counted: 3 })).toBe(false)
  })

  it("a subclass takes its identifier from $I.id", () => {
    expect(SignedCount.identifier).toBe("@inventory/probe/SignedCount")
    expect(descriptionOf(SignedCount)).toBe("A count with the name of who counted")
    const signed = SignedCount.make({ shelf: "A1", counted: 3, by: "Ana" })
    expect(signed).toBeInstanceOf(Count)
    expect(S.is(Count)(signed)).toBe(true)
  })
})

describe("3. S.TaggedError", () => {
  it("takes the tag and the identifier from one name", () => {
    const error = ShelfFull.make({ shelf: "A1" })
    expect(error._tag).toBe("ShelfFull")
    expect(ShelfFull.identifier).toBe("@inventory/probe/ShelfFull")
    expect(identifierOf(ShelfFull)).toBe("@inventory/probe/ShelfFull")
    expect(titleOf(ShelfFull)).toBe("ShelfFull")
    expect(descriptionOf(ShelfFull)).toBe("The shelf already holds as many boxes as it may")
    expect(S.is(ShelfFull)(error)).toBe(true)
  })

  it.effect("is caught by its tag", () =>
    Effect.gen(function* () {
      const caught = yield* Effect.fail(ShelfFull.make({ shelf: "B2" })).pipe(
        Effect.catchTag("ShelfFull", (error) => Effect.succeed(error.shelf))
      )
      expect(caught).toBe("B2")
    })
  )
})

describe("4. services", () => {
  it("keys each with the package and the name", () => {
    expect(Counter.key).toBe("@inventory/probe/Counter")
    expect(Verbose.key).toBe("@inventory/probe/Verbose")
    expect(FullShelfGuard.key).toBe("@inventory/probe/FullShelfGuard")
  })

  it.effect("resolves the service and the reference's default", () =>
    Effect.gen(function* () {
      const counter = yield* Counter
      const counted = yield* counter.count("A1")
      const verbose = yield* Verbose
      expect(counted).toBe(2)
      expect(verbose).toBe(false)
    }).pipe(Effect.provideService(Counter, Counter.of({ count: Effect.fn("Counter.count")(function* (shelf: string) { return shelf.length }) })))
  )
})

describe("5. non-class schemas", () => {
  it("annotates a branded string", () => {
    expect(identifierOf(ShelfCode)).toBe("@inventory/probe/ShelfCode")
    expect(descriptionOf(ShelfCode)).toBe("A shelf's code, as painted on it")
    expect(S.is(ShelfCode)("A1")).toBe(true)
  })

  it("keeps a LiteralKit's statics", () => {
    expect(identifierOf(Side)).toBe("@inventory/probe/Side")
    expect(Side.Enum.left).toBe("left")
    expect(Side.is.right("right")).toBe(true)
    expect(Side.match("left", { left: () => 1, right: () => 2 })).toBe(1)
  })

  it("keeps a tagged union's statics", () => {
    expect(identifierOf(Placement)).toBe("@inventory/probe/Placement")
    expect(descriptionOf(Placement)).toBe("Where a box is put")
    expect(Placement.discriminants).toEqual(["floor", "rack"])
    const rack = Placement.cases.rack.make({ kind: "rack", level: 2 })
    expect(Placement.guards.rack(rack)).toBe(true)
    expect(Placement.match(rack, { floor: () => 0, rack: (onRack) => onRack.level })).toBe(2)
  })

  it.effect("decodes a recursive class and a recursive schema", () =>
    Effect.gen(function* () {
      const box = yield* S.decodeEffect(Box)({ label: "outer", inside: [{ label: "inner", inside: [] }] })
      const crate = yield* S.decodeEffect(Crate)({ label: "c", crates: [{ label: "d", crates: [] }] })
      expect(box.inside[0]).toBeInstanceOf(Box)
      expect(Box.identifier).toBe("@inventory/probe/Box")
      expect(crate.crates[0]?.label).toBe("d")
      expect(identifierOf(Crate)).toBe("@inventory/probe/Crate")
    })
  )
})

describe("6. checks", () => {
  it("a check's record names the schema", () => {
    expect(identifierOf(ShelfLabel)).toBe("@inventory/probe/ShelfLabel")
    expect(descriptionOf(ShelfLabel)).toBe("A capital letter, then digits")
    expect(S.is(ShelfLabel)("A12")).toBe(true)
    expect(S.is(ShelfLabel)("a12")).toBe(false)
    expect(identifierOf(EvenCount)).toBe("@inventory/probe/EvenCount")
    expect(S.is(EvenCount)(4)).toBe(true)
    expect(S.is(EvenCount)(3)).toBe(false)
  })
})

describe("7. domain blocks", () => {
  it("keeps the inline names and carries the composer's record", () => {
    expect(Counted.make({ shelf: "A1" })._tag).toBe("Counted")
    expect(Counted.annotations.identifier).toBe("@inventory/probe/Counted")
    expect(Counted.annotations.description).toBe("One more box was counted on a shelf")
    expect(identifierOf(Counted)).toBe("@inventory/probe/Counted")
    expect(identifierOf(ShelfRefused)).toBe("@inventory/probe/ShelfRefused")
    expect(ShelfRefused.annotations.description).toBe("The shelf takes no more boxes")
    expect(CountOne.annotations.identifier).toBe("@inventory/probe/CountOne")
    expect(ShelfTally.aggregateName).toBe("ShelfTally")
    expect(ShelfTally.annotations.description).toBe("A shelf and how many boxes were counted on it")
  })
})

describe("8. a factory given a Namer", () => {
  it("names what it builds with the package it is given", () => {
    expect(identifierOf(AisleCode)).toBe("@inventory/probe/AisleCode")
    expect(S.is(AisleCode)("AB-12")).toBe(true)
    expect(S.is(AisleCode)("ab")).toBe(false)
  })
})
