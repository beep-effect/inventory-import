import * as Verify from "@alchemy.run/domain/Verify"
import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"

import { $I } from "./internal/identity.ts"
import {
  Bin,
  BinCode,
  ContractedSupplier,
  Counted,
  CountOne,
  EvenCount,
  Folder,
  Gate,
  listOf,
  PagedBins,
  PagedUnits,
  Shelf,
  ShelfFull,
  Shelves,
  Sku,
  StorageUnavailable,
  Supplier,
  Unit,
  Verbose,
  Whereabouts
} from "./scenarios.ts"

const identifierOf = (schema: S.Top) => SchemaAST.resolveIdentifier(schema.ast)
const descriptionOf = (schema: S.Top) => SchemaAST.resolveDescription(schema.ast)
const titleOf = (schema: S.Top) => SchemaAST.resolveTitle(schema.ast)

describe("a name", () => {
  it("is the package and the name, nothing between", () => {
    const name = $I("Bin")
    expect($I.package).toBe("@inventory/probe")
    expect(name.id).toBe("@inventory/probe/Bin")
    expect(name.name).toBe("Bin")
  })

  it("makes a record with the identifier, the title and the extras, and keeps a title it is given", () => {
    expect($I("Thing").annotations({ description: "d", examples: [1] })).toEqual({
      identifier: "@inventory/probe/Thing",
      title: "Thing",
      description: "d",
      examples: [1]
    })
    expect($I("Thing").annotations({ description: "d", title: "A thing" }).title).toBe("A thing")
  })
})

describe("1. S.Opaque over a struct", () => {
  it("carries the identifier, the title and the description, and the fields their own", () => {
    expect(identifierOf(Bin)).toBe("@inventory/probe/Bin")
    expect(titleOf(Bin)).toBe("Bin")
    expect(descriptionOf(Bin)).toBe("A place on a shelf where items are kept")
    expect(S.resolveAnnotationsKey(Bin.fields.code)?.description).toBe("The code printed on the bin's label")
  })

  it("makes and recognises a value", () => {
    const bin = Bin.make({ code: "AB-123", capacity: 4 })
    expect(S.is(Bin)(bin)).toBe(true)
    expect(S.is(Bin)({ code: "AB-123" })).toBe(false)
  })
})

describe("2. S.Class and .extend", () => {
  it("takes its identifier from the argument and its description from a bare record", () => {
    expect(Supplier.identifier).toBe("@inventory/probe/Supplier")
    expect(identifierOf(Supplier)).toBe("@inventory/probe/Supplier")
    expect(descriptionOf(Supplier)).toBe("A company items are bought from")
    expect(titleOf(Supplier)).toBeUndefined()
  })

  it("gives the subclass its own name, and a title through annotations", () => {
    expect(ContractedSupplier.identifier).toBe("@inventory/probe/ContractedSupplier")
    expect(identifierOf(ContractedSupplier)).toBe("@inventory/probe/ContractedSupplier")
    expect(titleOf(ContractedSupplier)).toBe("ContractedSupplier")
    expect(descriptionOf(ContractedSupplier)).toBe("A supplier with a signed contract")
  })

  it("makes instances that the guards tell apart", () => {
    const plain = Supplier.make({ name: "Acme" })
    const contracted = ContractedSupplier.make({ name: "Acme", contract: "C-1" })
    expect(contracted).toBeInstanceOf(Supplier)
    expect(S.is(ContractedSupplier)(contracted)).toBe(true)
    expect(S.is(ContractedSupplier)(plain)).toBe(false)
    expect(S.is(Supplier)(plain)).toBe(true)
  })
})

describe("3. S.TaggedError", () => {
  it("keeps the bare tag on the wire and the path as its identifier and name", () => {
    const error = StorageUnavailable.make({ reason: "the store did not answer" })
    expect(error._tag).toBe("StorageUnavailable")
    expect(error.name).toBe("@inventory/probe/StorageUnavailable")
    expect(identifierOf(StorageUnavailable)).toBe("@inventory/probe/StorageUnavailable")
    expect(descriptionOf(StorageUnavailable)).toBe("The store could not be reached")
    expect(S.is(StorageUnavailable)(error)).toBe(true)
  })
})

describe("4. services", () => {
  it("keys each by its identifier", () => {
    expect(Shelves.key).toBe("@inventory/probe/Shelves")
    expect(Verbose.key).toBe("@inventory/probe/Verbose")
    expect(Gate.key).toBe("@inventory/probe/Gate")
  })

  it.effect("resolves the service and the reference's default", () =>
    Effect.gen(function* () {
      const shelves = yield* Shelves
      const counted = yield* shelves.count("A1")
      const verbose = yield* Verbose
      expect(counted).toBe(2)
      expect(verbose).toBe(false)
    }).pipe(Effect.provideService(Shelves, Shelves.of({ count: Effect.fn("Shelves.count")(function* (_code: string) { return 2 }) })))
  )
})

describe("5. non-class schemas", () => {
  it("annotates a brand", () => {
    expect(identifierOf(Sku)).toBe("@inventory/probe/Sku")
    expect(descriptionOf(Sku)).toBe("A stock-keeping code, as printed on the item")
    expect(S.is(Sku)("SKU-1")).toBe(true)
    expect(S.is(Sku)("")).toBe(false)
  })

  it("keeps a LiteralKit's statics", () => {
    expect(identifierOf(Unit)).toBe("@inventory/probe/Unit")
    expect(Unit.Enum.box).toBe("box")
    expect(Unit.is.pallet("pallet")).toBe(true)
    expect(S.is(Unit)("crate")).toBe(false)
  })

  it("keeps a tagged union's statics", () => {
    expect(identifierOf(Whereabouts)).toBe("@inventory/probe/Whereabouts")
    const onShelf = Whereabouts.cases.OnShelf.make({ bin: "AB-123" })
    expect(Whereabouts.guards.OnShelf(onShelf)).toBe(true)
    expect(
      Whereabouts.match(onShelf, {
        OnShelf: (place) => place.bin,
        InTransit: (place) => place.carrier
      })
    ).toBe("AB-123")
  })

  it.effect("names a recursive class and decodes a nested value", () =>
    Effect.gen(function* () {
      expect(identifierOf(Folder)).toBe("@inventory/probe/Folder")
      expect(descriptionOf(Folder)).toBe("A folder of bins, holding folders of its own")
      const decoded = yield* S.decodeEffect(Folder)({ label: "top", folders: [{ label: "inner", folders: [] }] })
      expect(decoded.folders[0]?.label).toBe("inner")
      expect(decoded).toBeInstanceOf(Folder)
    })
  )
})

describe("6. checks", () => {
  it("names a pattern and a filter", () => {
    expect(S.is(BinCode)("AB-123")).toBe(true)
    expect(S.is(BinCode)("ab-1")).toBe(false)
    expect(identifierOf(BinCode)).toBe("@inventory/probe/BinCode")
    expect(descriptionOf(BinCode)).toBe("Two capitals, a dash, three digits")
    expect(identifierOf(EvenCount)).toBe("@inventory/probe/EvenCount")
    expect(S.is(EvenCount)(4)).toBe(true)
    expect(S.is(EvenCount)(3)).toBe(false)
  })
})

describe("7. domain blocks", () => {
  it("keeps every name a literal and every annotation the name's", () => {
    expect(Shelf.aggregateName).toBe("Shelf")
    expect(Shelf.annotations.description).toBe("A shelf and how many were counted on it")
    expect(Reflect.get(Shelf.annotations, "identifier")).toBe("@inventory/probe/Shelf")
    expect(Reflect.get(CountOne.annotations, "identifier")).toBe("@inventory/probe/CountOne")
  })

  it("hands an event's and a rejection's record on to their schemas, with the tag unchanged", () => {
    expect(Counted.make({ shelf: "a1" })._tag).toBe("Counted")
    expect(identifierOf(Counted)).toBe("@inventory/probe/Counted")
    expect(identifierOf(ShelfFull)).toBe("@inventory/probe/ShelfFull")
    expect(SchemaAST.resolveAt<number>("httpApiStatus")(ShelfFull.ast)).toBe(409)
  })
})

layer(NodeServices.layer)("7. the prover still finds the aggregate", (it) => {
  it.effect(
    "proves every rule of the shelf",
    () =>
      Effect.gen(function* () {
        const report = yield* Verify.aggregate(Shelf)
        const said = Verify.render(report)
        expect(report.rules, said).not.toEqual([])
        expect(
          A.map(report.rules, (rule) => `${rule.name}: ${rule.standing}`),
          said
        ).toEqual(A.map(report.rules, (rule) => `${rule.name}: proved`))
      }),
    300_000
  )
})

describe("8. factories", () => {
  it("annotates what a factory makes with the name it was handed", () => {
    expect(identifierOf(PagedBins)).toBe("@inventory/probe/PagedBins")
    expect(identifierOf(PagedUnits)).toBe("@inventory/probe/PagedUnits")
    expect(descriptionOf(PagedBins)).toBe("One page of values")
    expect(S.is(PagedUnits)({ items: ["box"], more: false })).toBe(true)
  })

  it("lets a factory that takes the namer choose its own names", () => {
    const { Item, List } = listOf($I)
    expect(identifierOf(Item)).toBe("@inventory/probe/ListItem")
    expect(identifierOf(List)).toBe("@inventory/probe/List")
  })
})
