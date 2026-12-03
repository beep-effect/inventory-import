import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"

import * as Identity from "./Identity.ts"
import { $I } from "./internal/identity.ts"
import {
  Card,
  Cash,
  Category,
  CountOne,
  Counted,
  Guard,
  isSkuShaped,
  isWhole,
  Item,
  PageSize,
  Payment,
  PricedItem,
  ProbeModel,
  Shelf,
  ShelfFull,
  ShelfPair,
  Sku,
  SkuText,
  Supplier,
  SupplierNotFound,
  SupplierPage,
  Suppliers,
  Unit
} from "./scenarios.ts"

const identifierOf = (schema: S.Top): string | undefined => SchemaAST.resolveIdentifier(schema.ast)
const descriptionOf = (schema: S.Top): string | undefined => SchemaAST.resolveDescription(schema.ast)

describe("the composer", () => {
  it("makes `<package>/<Name>` and nothing between", () => {
    expect($I.packageName).toBe("@inventory/probe")
    expect($I.id("Item")).toBe("@inventory/probe/Item")
    expect(Identity.make("csv-reader").id("Row")).toBe("csv-reader/Row")
  })

  it("makes a record with the identifier, data-first and data-last", () => {
    expect($I.named("Unit", { description: "d", examples: ["kg"] })).toStrictEqual({
      description: "d",
      examples: ["kg"],
      identifier: "@inventory/probe/Unit"
    })
    expect($I.named({ description: "d" })("Late")).toStrictEqual({
      description: "d",
      identifier: "@inventory/probe/Late"
    })
  })

  it("reads a name back from an identifier", () => {
    expect(Identity.nameOf("@inventory/kernel/Forbidden")).toBe("Forbidden")
    expect(Identity.nameOf("csv-reader/Row")).toBe("Row")
    expect(Identity.nameOf("Bare")).toBe("Bare")
  })
})

describe("1. S.Opaque over an annotated struct", () => {
  it("is named and described by the struct's annotation", () => {
    expect(identifierOf(Supplier)).toBe("@inventory/probe/Supplier")
    expect(descriptionOf(Supplier)).toBe("A company items are bought from")
    const s = Supplier.make({ name: "Acme", codes: ["A1"] })
    expect(S.is(Supplier)(s)).toBe(true)
    expect(S.is(Supplier)({ name: 1 })).toBe(false)
  })
})

describe("2. S.Class and a subclass", () => {
  it("takes the identifier from its argument and the description from its plain record", () => {
    expect(Item.identifier).toBe("@inventory/probe/Item")
    expect(identifierOf(Item)).toBe("@inventory/probe/Item")
    expect(descriptionOf(Item)).toBe("One inventory item")
    expect(PricedItem.identifier).toBe("@inventory/probe/PricedItem")
    expect(identifierOf(PricedItem)).toBe("@inventory/probe/PricedItem")
    expect(descriptionOf(PricedItem)).toBe("An item with its unit price")
  })

  it("builds instances that S.is tells apart", () => {
    const item = Item.make({ sku: "SHH-1", quantity: 2 })
    const priced = PricedItem.make({ sku: "SHH-1", quantity: 2, cents: 100 })
    expect(item).toBeInstanceOf(Item)
    expect(priced).toBeInstanceOf(Item)
    expect(S.is(PricedItem)(priced)).toBe(true)
    expect(S.is(PricedItem)(item)).toBe(false)
  })
})

describe("3. S.TaggedError", () => {
  it("has the tag as its tag and the path as its identifier", () => {
    const e = SupplierNotFound.make({ wanted: "Acme" })
    expect(e._tag).toBe("SupplierNotFound")
    expect(SupplierNotFound.identifier).toBe("@inventory/probe/SupplierNotFound")
    expect(identifierOf(SupplierNotFound)).toBe("@inventory/probe/SupplierNotFound")
    expect(descriptionOf(SupplierNotFound)).toBe("No supplier has this name")
    expect(S.is(SupplierNotFound)(e)).toBe(true)
  })
})

describe("4. services", () => {
  it("keys a service, a reference and a middleware by the composer", () => {
    expect(Suppliers.key).toBe("@inventory/probe/Suppliers")
    expect(PageSize.key).toBe("@inventory/probe/PageSize")
    expect(Guard.key).toBe("@inventory/probe/Guard")
  })

  it.effect("resolves the service and the reference's default", () =>
    Effect.gen(function* () {
      const suppliers = yield* Suppliers
      const found = yield* suppliers.find("Acme")
      expect(found.name).toBe("Acme")
      const pageSize = yield* PageSize
      expect(pageSize).toBe(50)
    }).pipe(
      Effect.provideService(
        Suppliers,
        Suppliers.of({
          find: Effect.fn("Suppliers.find")(function* (name: string): Effect.fn.Return<Supplier, SupplierNotFound> {
            return Supplier.make({ name, codes: [] })
          })
        })
      )
    )
  )
})

describe("5. non-class schemas", () => {
  it("names and describes a branded string", () => {
    expect(identifierOf(Sku)).toBe("@inventory/probe/Sku")
    expect(descriptionOf(Sku)).toBe("An item's code, as the catalogue writes it")
    expect(S.is(Sku)("SHH-1")).toBe(true)
    expect(S.is(Sku)("")).toBe(false)
  })

  it("keeps a LiteralKit's statics through Effect's own `.annotate`", () => {
    expect(identifierOf(Unit)).toBe("@inventory/probe/Unit")
    expect(descriptionOf(Unit)).toBe("How an item is counted")
    expect(Unit.Enum.kg).toBe("kg")
    expect(Unit.is.each("each")).toBe(true)
    expect(S.is(Unit)("kg")).toBe(true)
    expect(S.is(Unit)("lb")).toBe(false)
  })

  it("keeps a tagged union's statics by annotating before S.toTaggedUnion", () => {
    expect(identifierOf(Payment)).toBe("@inventory/probe/Payment")
    expect(descriptionOf(Payment)).toBe("How an order was paid")
    expect(Payment.cases.Cash).toBe(Cash)
    const cash = Cash.make({ cents: 100 })
    expect(Payment.guards.Cash(cash)).toBe(true)
    expect(Payment.match(cash, { Cash: () => "cash", Card: () => "card" })).toBe("cash")
    expect(S.is(Payment)(Card.make({ last4: "4242" }))).toBe(true)
  })

  it.effect("names a recursive class and decodes a tree", () =>
    Effect.gen(function* () {
      expect(identifierOf(Category)).toBe("@inventory/probe/Category")
      const tree = yield* S.decodeEffect(Category)({ name: "Tools", children: [{ name: "Saws", children: [] }] })
      expect(tree.children[0]).toBeInstanceOf(Category)
    })
  )

  it("loses the identifier when a check comes after the annotation (the law's order rule)", () => {
    const late = S.String.annotate($I.named("Late", { description: "d" })).check(S.isNonEmpty())
    expect(identifierOf(late)).toBeUndefined()
    const right = S.String.check(S.isNonEmpty()).annotate($I.named("Right", { description: "d" }))
    expect(identifierOf(right)).toBe("@inventory/probe/Right")
  })
})

describe("6. checks", () => {
  it("carries the record on the check", () => {
    expect(isSkuShaped.annotations?.identifier).toBe("@inventory/probe/SkuShaped")
    expect(isSkuShaped.annotations?.description).toBe("Three capitals, a hyphen and digits")
    expect(isWhole.annotations?.identifier).toBe("@inventory/probe/Whole")
    expect(identifierOf(SkuText)).toBe("@inventory/probe/SkuText")
    expect(S.is(SkuText)("SHH-9574")).toBe(true)
    expect(S.is(SkuText)("shh")).toBe(false)
    expect(S.is(S.Finite.check(isWhole))(1.5)).toBe(false)
  })
})

describe("7. domain blocks", () => {
  it("keeps every stored name a literal and every annotation the composer's", () => {
    expect(Shelf.aggregateName).toBe("Shelf")
    expect(Shelf.annotations.description).toBe("A shelf and how many were counted on it")
    expect(ProbeModel.annotations.description).toBe("The shelves and their counts")
    expect(CountOne.annotations.description).toBe("Count one more on a shelf")
  })

  it("passes an event's and a rejection's record into their schema", () => {
    expect(Counted.make({ shelf: "A" })._tag).toBe("Counted")
    expect(identifierOf(Counted)).toBe("@inventory/probe/Counted")
    expect(descriptionOf(Counted)).toBe("One more was counted on a shelf")
    expect(identifierOf(ShelfFull)).toBe("@inventory/probe/ShelfFull")
    expect(O.fromUndefinedOr(ShelfFull.ast.annotations?.["httpApiStatus"])).toStrictEqual(O.some(409))
  })
})

describe("8. factories", () => {
  it("names what a factory makes from the record given at the call", () => {
    expect(identifierOf(SupplierPage)).toBe("@inventory/probe/SupplierPage")
    expect(descriptionOf(SupplierPage)).toBe("One page of suppliers")
  })

  it("names what a factory makes from the composer and a literal", () => {
    expect(ShelfPair.key).toBe("@inventory/probe/ShelfPair")
    expect(ShelfPair.annotation.identifier).toBe("@inventory/probe/ShelfPair")
  })
})
