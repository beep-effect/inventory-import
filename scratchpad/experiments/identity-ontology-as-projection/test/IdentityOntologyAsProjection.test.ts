/**
 * The export is reproducible and a recount replaces the old fact.
 *
 * @packageDocumentation
 */

import { expect, expectTypeOf, it, layer } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as TestSchema from "effect/testing/TestSchema"

import { readKeyMark, readSchemaMark } from "@beep/vocabulary/Pointer"

import { Invariant } from "@inventory/kernel/Invariant"

import {
  Host,
  Shelf,
  ShelfFacts,
  Stock,
  StockApi,
  UnitsOnHand,
  functional,
  turtle,
  zeroCount
} from "../../../identity-ontology-as-projection/Stock.ts"
import {
  aboutClass,
  aboutProperty,
  className,
  propertyName,
  shelfIri
} from "../../../identity-ontology-as-projection/StockVocabulary.ts"
import { ShelfCounted, StorageBin, Units } from "../../../identity-ontology-as-projection/StorageBin.ts"
import * as Facts from "../../ontology/Facts.ts"
import * as Ontology from "../../ontology/index.ts"

it("keeps the public shelf contract when the implementation is called StorageBin", () => {
  expectTypeOf<Parameters<typeof aboutClass>[0]>().toEqualTypeOf<"stock:Shelf" | "stock:EmptyShelf">()
  expectTypeOf<Parameters<typeof aboutProperty>[0]>().toEqualTypeOf<"stock:unitsOnHand">()
  expect(StorageBin.aggregateName).toBe("StorageBin")
  expect(StorageBin.annotations).toMatchObject({ identifier: "@inventory/scratchpad/StorageBin" })
  expect(S.resolveAnnotations(StorageBin.definition.id)?.identifier).toBe("@inventory/scratchpad/StorageBinId")
  expect(ShelfFacts.definition.from).toEqual([StorageBin])
  expect(Shelf.name).toBe("Shelf")
  expect(Stock.classes).not.toHaveProperty(StorageBin.aggregateName)
  expect(shelfIri("A1")).toBe("https://example.org/shelf/A1")
  expect(shelfIri("A/1")).toBe("https://example.org/shelf/A%2F1")
})

it("refuses missing or misplaced semantic pointers instead of guessing a public name", () => {
  expect(() => className(readSchemaMark(Units.ast))).toThrow(Invariant)
  expect(() => className(readKeyMark(ShelfCounted.fields.units.ast))).toThrow(Invariant)
  expect(() => propertyName(readSchemaMark(StorageBin.definition.id.ast))).toThrow(Invariant)
})

it("projects the event field's range without dropping a check", () => {
  expect(Stock.name).toBe("@inventory/scratchpad/Stock")
  expect(ShelfFacts.projectionName).toBe("@inventory/scratchpad/ShelfFacts")
  expect(ShelfCounted.annotations).toMatchObject({ identifier: "@inventory/scratchpad/ShelfCounted" })
  new TestSchema.Asserts(Units).arbitrary().verifyGeneration()
  expect(S.resolveAnnotations(ShelfCounted.fields.units)?.identifier).toBe("@inventory/scratchpad/Units")
  assertNone(Units.makeOption(-1))
  assertNone(Units.makeOption(1.5))
  expect(Ontology.unstated(Stock)).toEqual([])
  expect(functional).toContain('DatatypeRestriction(xsd:integer xsd:minInclusive "0"^^xsd:integer)')
})

it("checks an entry against its event schema before reading its units", () => {
  const read = Facts.statedBy(ShelfFacts.sources())
  const event = ShelfCounted.make({ shelf: "A1", units: 6 })
  expect(read({ key: "A1", event, state: undefined })).toHaveLength(1)
  expect(read({ key: "A1", event: { shelf: "A1", units: -1 }, state: undefined })).toEqual([])
})

it.effect("writes Turtle", () =>
  Effect.promise(() => expect(turtle).toMatchFileSnapshot("../../../identity-ontology-as-projection/Stock.ttl"))
)
it.effect("writes Functional Syntax", () =>
  Effect.promise(() => expect(functional).toMatchFileSnapshot("../../../identity-ontology-as-projection/Stock.ofn"))
)

type Client = Effect.Success<typeof StockApi.clientInProcess>
type Failure =
  | Effect.Error<ReturnType<Client["CountShelf"]> | ReturnType<typeof ShelfFacts.caughtUp>>
  | Ontology.StoreError
  | Ontology.NotListable

layer(Host)("shelf facts", (it) => {
  it.effect(
    "distinguishes a missing count from zero and replaces the old count",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Layer.Success<typeof Host> | Scope.Scope> {
      const client = yield* StockApi.clientInProcess
      const store = yield* Stock.Store
      const read = store.values(UnitsOnHand, "A1")
      const before = yield* read
      expect(before).toEqual([])
      const first = yield* client.CountShelf({ shelf: "A1", units: 6 })
      yield* ShelfFacts.caughtUp(first)
      const counted = yield* read
      expect(counted).toEqual([6])
      const second = yield* client.CountShelf({ shelf: "A1", units: 0 })
      yield* ShelfFacts.caughtUp(second)
      const recounted = yield* read
      expect(recounted).toEqual([0])
      const empty = yield* store.members(zeroCount)
      expect(empty).toEqual(["A1"])
    })
  )
})

// A separate host keeps this observation independent of the recount above.
layer(Host)("exporting current observations", (it) => {
  it.effect(
    "writes a single client-independent snapshot from the projected counts",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Failure | S.SchemaError,
      Layer.Success<typeof Host> | Scope.Scope
    > {
      const client = yield* StockApi.clientInProcess
      const store = yield* Stock.Store
      const rows = yield* Effect.forEach(
        [
          { shelf: "A1", units: 6 },
          { shelf: "B2", units: 11 }
        ],
        Effect.fnUntraced(function* ({
          shelf,
          units
        }): Effect.fn.Return<string, Failure | S.SchemaError, Layer.Success<typeof Host>> {
          const receipt = yield* client.CountShelf({ shelf, units })
          yield* ShelfFacts.caughtUp(receipt)
          const values = yield* store.values(UnitsOnHand, shelf)
          const [observed] = yield* S.decodeUnknownEffect(S.Tuple([Units]))(values)
          return `<${shelfIri(shelf)}> a owl:NamedIndividual, stock:${Shelf.name} ; stock:${UnitsOnHand.name} ${observed} .`
        }),
        { concurrency: 1 }
      )
      const facts = A.join(
        [
          "@prefix owl: <http://www.w3.org/2002/07/owl#> .",
          `@prefix stock: <${Stock.namespace}> .`,
          "",
          `stock:${UnitsOnHand.name} a owl:DatatypeProperty .`,
          ...rows,
          ""
        ],
        "\n"
      )
      yield* Effect.promise(() =>
        expect(facts).toMatchFileSnapshot("../../../identity-ontology-as-projection/Counts.ttl")
      )
    })
  )
})
