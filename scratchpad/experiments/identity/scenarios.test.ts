import { describe, expect, it } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"

import { $I } from "./internal/identity.ts"
import {
  CheckedCount,
  Count,
  Counted,
  CountOne,
  makeLimit,
  notNegative,
  OneCounted,
  Place,
  Shelf,
  ShelfCode,
  shelfCodeForm,
  ShelfFull,
  ShelfLimit,
  ShelfMissing,
  Shelves,
  Stock,
  StoreOnly,
  Tally,
  Thread,
  Verbose,
  Zone
} from "./scenarios.ts"

const idOf = (schema: S.Top): string | undefined => SchemaAST.resolveIdentifier(schema.ast)
const descriptionOf = (schema: S.Top): string | undefined => SchemaAST.resolveDescription(schema.ast)

describe("identity: the composer", () => {
  it("mints <package>/<name> and nothing between", () => {
    expect($I.id("Role")).toBe("@inventory/probe/Role")
  })

  it("says which package it names for", () => {
    expect($I.packageName).toBe("@inventory/probe")
  })

  it("adds the identifier and nothing else: no title, no key of its own", () => {
    expect(R.keys($I.named("Role", { description: "d" }))).toEqual(["description", "identifier"])
    expect(SchemaAST.resolveTitle(pipe(S.String, $I.annotate("Word", { description: "A word" })).ast)).toBeUndefined()
  })

  it("makes a record with the caller's keys and the identifier", () => {
    expect($I.named("Role", { description: "d", httpApiStatus: 409 })).toEqual({
      description: "d",
      httpApiStatus: 409,
      identifier: "@inventory/probe/Role"
    })
    expect($I.named({ description: "d" })("Role")).toEqual({ description: "d", identifier: "@inventory/probe/Role" })
  })

  it("carries a schema's own statics over, and never one Effect's rebuilt schema has", () => {
    const source = S.Union([S.TaggedStruct("A", {}), S.TaggedStruct("B", {})]).pipe(S.toTaggedUnion("_tag"))
    // Effect caches `make` on a schema at first read: without care the annotated schema would get the source's.
    const sourceMake = source.make
    const annotated = source.pipe($I.annotate("AOrB", { description: "One of two" }))
    expect(R.keys(annotated.cases)).toEqual(["A", "B"])
    expect(annotated.match).toBe(source.match)
    expect(annotated.make).not.toBe(sourceMake)
    expect(annotated.ast).not.toBe(source.ast)
    expect(idOf(annotated)).toBe("@inventory/probe/AOrB")
  })

  it("carries a getter static over as a getter, never reading it", () => {
    const source = S.String.annotate({})
    let reads = 0
    Reflect.defineProperty(source, "live", {
      get: () => {
        reads += 1
        return reads
      },
      enumerable: true,
      configurable: true
    })
    const annotated = source.pipe($I.annotate("Live", { description: "A getter static" }))
    expect(reads).toBe(0)
    expect(Reflect.getOwnPropertyDescriptor(annotated, "live")?.get).toBeTypeOf("function")
    expect(Reflect.get(annotated, "live")).toBe(1)
    expect(Reflect.get(annotated, "live")).toBe(2)
    expect(idOf(annotated)).toBe("@inventory/probe/Live")
  })

  it("annotates a frozen source and carries its statics to the new schema, which is not frozen", () => {
    const source = S.String.annotate({})
    Reflect.defineProperty(source, "extra", { value: 7, enumerable: true })
    Object.freeze(source)
    const annotated = source.pipe($I.annotate("Frozen", { description: "A frozen source" }))
    expect(Object.isFrozen(annotated)).toBe(false)
    expect(Reflect.get(annotated, "extra")).toBe(7)
    expect(Reflect.getOwnPropertyDescriptor(annotated, "extra")?.writable).toBe(false)
    expect(idOf(annotated)).toBe("@inventory/probe/Frozen")
    expect(idOf(source)).toBeUndefined()
  })

  it("annotates data-first and in a pipe alike", () => {
    const first = $I.annotate(S.String, "Word", { description: "A word" })
    const last = pipe(S.String, $I.annotate("Word", { description: "A word" }))
    expect([idOf(first), descriptionOf(first)]).toEqual(["@inventory/probe/Word", "A word"])
    expect([idOf(last), descriptionOf(last)]).toEqual(["@inventory/probe/Word", "A word"])
  })
})

describe("identity: the eight scenarios", () => {
  it("1. an S.Opaque class over a struct", () => {
    expect(idOf(Shelf)).toBe("@inventory/probe/Shelf")
    expect(descriptionOf(Shelf)).toBe("A shelf of the store and what is on it")
    expect(S.resolveAnnotationsKey(Shelf.fields.code)?.description).toBe("The code painted on the shelf")
    const shelf = Shelf.make({ code: "ABC-1", holds: 4 })
    expect(S.is(Shelf)(shelf)).toBe(true)
    expect(S.is(Shelf)({ code: "", holds: 4 })).toBe(false)
  })

  it("2. an S.Class and its subclass", () => {
    expect(Count.identifier).toBe("@inventory/probe/Count")
    expect(idOf(Count)).toBe("@inventory/probe/Count")
    expect(descriptionOf(Count)).toBe("A count someone made of one shelf")
    expect(CheckedCount.identifier).toBe("@inventory/probe/CheckedCount")
    expect(descriptionOf(CheckedCount)).toBe("A count a second person checked")
    const checked = CheckedCount.make({ shelf: "ABC-1", counted: 3, checkedBy: "Ana" })
    expect(checked).toBeInstanceOf(Count)
    expect(S.is(Count)(checked)).toBe(true)
    expect(S.is(CheckedCount)(Count.make({ shelf: "ABC-1", counted: 3 }))).toBe(false)
  })

  it.effect("3. an S.TaggedError", () =>
    Effect.gen(function* () {
      expect(ShelfMissing.identifier).toBe("@inventory/probe/ShelfMissing")
      expect(descriptionOf(ShelfMissing)).toBe("The shelf named in a count is not in the store")
      const error = ShelfMissing.make({ shelf: "XYZ-9" })
      expect(error._tag).toBe("ShelfMissing")
      expect(S.is(ShelfMissing)(error)).toBe(true)
      const caught = yield* Effect.fail(error).pipe(Effect.catchTag("ShelfMissing", (e) => Effect.succeed(e.shelf)))
      expect(caught).toBe("XYZ-9")
    })
  )

  it.effect("4. a service, a reference and a middleware", () =>
    Effect.gen(function* () {
      expect(Shelves.key).toBe("@inventory/probe/Shelves")
      expect(Verbose.key).toBe("@inventory/probe/Verbose")
      expect(StoreOnly.key).toBe("@inventory/probe/StoreOnly")
      const find = Effect.fn("Shelves.find")(function* (code: string): Effect.fn.Return<Shelf, ShelfMissing> {
        if (code !== "ABC-1") return yield* ShelfMissing.make({ shelf: code })
        return Shelf.make({ code, holds: 4 })
      })
      const shelves = Shelves.of({ find })
      const found = yield* Effect.gen(function* () {
        const service = yield* Shelves
        return yield* service.find("ABC-1")
      }).pipe(Effect.provideService(Shelves, shelves))
      expect(found.holds).toBe(4)
      const verbose = yield* Verbose
      expect(verbose).toBe(false)
      expect(Context.get(Context.make(Shelves, shelves), Shelves)).toBe(shelves)
    })
  )

  it("5. non-class schemas keep their statics", () => {
    expect(idOf(ShelfCode)).toBe("@inventory/probe/ShelfCode")
    expect(S.is(ShelfCode)("ABC-1")).toBe(true)

    expect(idOf(Zone)).toBe("@inventory/probe/Zone")
    expect(descriptionOf(Zone)).toBe("Where a shelf stands in the store")
    expect(Zone.literals).toEqual(["front", "back", "cold"])
    expect(Zone.Enum.cold).toBe("cold")
    expect(Zone.is.front("front")).toBe(true)

    expect(idOf(Stock)).toBe("@inventory/probe/Stock")
    expect(R.keys(Stock.cases)).toEqual(["Empty", "Stocked"])
    expect(Stock.guards.Stocked({ _tag: "Stocked", items: 2 })).toBe(true)
    expect(Stock.match(Stock.cases.Empty.make({}), { Empty: () => 0, Stocked: (stocked) => stocked.items })).toBe(0)

    expect(idOf(Thread)).toBe("@inventory/probe/Thread")
    expect(S.is(Thread)({ text: "a", replies: [{ text: "b", replies: [] }] })).toBe(true)
  })

  it.effect("5. a recursive class decodes to instances all the way down", () =>
    Effect.gen(function* () {
      expect(Place.identifier).toBe("@inventory/probe/Place")
      const place = yield* S.decodeEffect(Place)({ name: "Store", inside: [{ name: "Aisle 1", inside: [] }] })
      expect(place.inside[0]).toBeInstanceOf(Place)
    })
  )

  it("6. a check takes a plain record and gives no name", () => {
    expect(notNegative.annotations?.description).toBe("A count is never below zero")
    expect(notNegative.annotations?.identifier).toBeUndefined()
    expect(shelfCodeForm.annotations?.description).toBe("Three capitals, a hyphen and digits")
    expect(shelfCodeForm.annotations?.identifier).toBeUndefined()
    // A schema that ends with a check has no name until it is given one: the check gives it none.
    expect(idOf(S.String.check(shelfCodeForm))).toBeUndefined()
    expect(idOf(S.String.check(shelfCodeForm).pipe($I.annotate("Code", { description: "A code" })))).toBe(
      "@inventory/probe/Code"
    )
    expect(S.is(Counted)(3)).toBe(true)
    expect(S.is(Counted)(-1)).toBe(false)
    expect(S.is(S.String.check(shelfCodeForm))("abc")).toBe(false)
  })

  it("7. @alchemy.run/domain blocks keep their literal names and take the record", () => {
    expect(OneCounted.tag).toBe("OneCounted")
    expect(OneCounted.make({ shelf: "a" })._tag).toBe("OneCounted")
    expect(idOf(OneCounted)).toBe("@inventory/probe/OneCounted")
    expect(OneCounted.annotations.description).toBe("One more was counted on a shelf")
    expect(idOf(ShelfFull)).toBe("@inventory/probe/ShelfFull")
    expect(CountOne.annotations).toEqual({ description: "Count one more on a shelf", identifier: "@inventory/probe/CountOne" })
    expect(Tally.aggregateName).toBe("Tally")
    expect(Tally.annotations).toEqual({
      description: "A shelf and how many were counted on it",
      identifier: "@inventory/probe/Tally"
    })
  })

  it("8. a factory handed the composer", () => {
    expect(idOf(ShelfLimit)).toBe("@inventory/probe/ShelfLimit")
    expect(descriptionOf(ShelfLimit)).toBe("A whole number from 0 to 12")
    expect(S.is(ShelfLimit)(13)).toBe(false)
    const piped = pipe($I, makeLimit("BinLimit", 2))
    expect(idOf(piped)).toBe("@inventory/probe/BinLimit")
  })
})
