/**
 * Gate 8 catalog questions and their counterexamples on a named fixture, independent of the stored read.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Str from "effect/String"

import { vocabulary } from "@inventory/kernel/Terms"

import days from "../fixtures/cq/catalog-days.fixture.ttl?raw"
import catalog from "../fixtures/cq/catalog.fixture.ttl?raw"
import owl from "../generated/inventory.owl.ttl?raw"
import type { TurtleRefused } from "../src/Turtle.rules.ts"
import { readTurtle } from "../src/Turtle.rules.ts"
import type { NotAsked } from "./support/ask.ts"
import { ask } from "./support/ask.ts"

// OWL 2 DL permits the declared date range but excludes literals of this non-built-in datatype.
const fixture = catalog + "\n" + days
const inv = vocabulary.namespace
const f = vocabulary.base + "/fixture/catalog/"
const prefix = `PREFIX inv: <${inv}> PREFIX f: <${f}> PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#> PREFIX xsd: <http://www.w3.org/2001/XMLSchema#> `
const query: {
  (
    variables: string[],
    graphText: string
  ): (select: string) => Effect.Effect<ReadonlyArray<ReadonlyArray<string>>, TurtleRefused | NotAsked>
  (
    select: string,
    variables: string[],
    graphText: string
  ): Effect.Effect<ReadonlyArray<ReadonlyArray<string>>, TurtleRefused | NotAsked>
} = dual(
  3,
  Effect.fn("query")(function* (
    select: string,
    variables: string[],
    graphText: string
  ): Effect.fn.Return<ReadonlyArray<ReadonlyArray<string>>, TurtleRefused | NotAsked> {
    const graph = yield* readTurtle(vocabulary.base, owl + "\n" + graphText)
    return yield* ask(graph, prefix + select, variables)
  })
)
const items = "?item a/rdfs:subClassOf* inv:ItemSpecification . "
const prices = `?cost a/rdfs:subClassOf* inv:CostObservation ; inv:costOf ?item ; inv:costAmount ?money ; inv:costPerUnit ?unit .
 ?money inv:minorUnits ?digits ; inv:minorUnitScale 4 ; inv:currency ?currency .
 FILTER(datatype(?digits)=xsd:integer) BIND(?digits / 10000 AS ?amount)`

it.effect(
  "CQ-C01 returns tenant-scoped ids and optional SKUs, detecting a same-count substitution",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, TurtleRefused | NotAsked> {
    const select = `SELECT ?item ?name ?sku WHERE { ${items} ?item inv:inTenant f:prairie ; inv:name ?name .
 OPTIONAL { ?item inv:identifiedBy ?id . ?id inv:identifierKind inv:IdentifierKindScheme-sku ; inv:identifierText ?sku } } ORDER BY ?item`
    const rows = yield* query(select, ["item", "name", "sku"], fixture)
    expect(rows).toEqual([
      [f + "bolt", "Steel Hex Bolt M8", ""],
      [f + "crate", "Fiberglass Crate", "XRR-0266"]
    ])
    const switched = Str.replace(
      Str.replace(
        fixture,
        "f:crate a inv:InventoryItemSpecification ; inv:inTenant f:prairie",
        "f:crate a inv:InventoryItemSpecification ; inv:inTenant f:elsewhere"
      ),
      "f:other a inv:InventoryItemSpecification ; inv:inTenant f:elsewhere",
      "f:other a inv:InventoryItemSpecification ; inv:inTenant f:prairie"
    )
    const result1 = yield* query(select, ["item", "sku"], switched)
    expect(result1).toEqual([
      [f + "bolt", ""],
      [f + "other", "XRR-0266"]
    ])
  })
)
it.effect(
  "CQ-C04 finds a name-only offer and keeps lead time and price together",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, TurtleRefused | NotAsked> {
    const select = `SELECT * WHERE { ?offer a/rdfs:subClassOf* inv:VendorItem ; inv:offeredItem f:crate ; inv:vendorName ?name ; inv:isPreferred ?preferred ; inv:unitPrice ?price .
 ?price inv:minorUnits ?n ; inv:minorUnitScale 4 ; inv:currency ?currency . BIND(?n / 10000 AS ?amount)
 OPTIONAL { ?offer inv:leadTime ?lead . ?lead inv:numericValue ?days ; inv:unit inv:day }
 OPTIONAL { ?offer inv:identifiedBy/inv:identifierText ?code } }`
    const vars = ["name", "code", "amount", "currency", "days", "preferred"]
    const result2 = yield* query(select, vars, fixture)
    expect(result2).toEqual([["Tidewater Fasteners", "", "3.87", inv + "USD", "43", "false"]])
    const result3 = yield* query(
      select,
      vars,
      Str.replace(fixture, "inv:offeredItem f:crate", "inv:offeredItem f:bolt")
    )
    expect(result3).toEqual([])
  })
)
it.effect(
  "CQ-C05 flags two preferred offers per item and allows one each",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, TurtleRefused | NotAsked> {
    const select =
      "SELECT ?item WHERE { ?o a/rdfs:subClassOf* inv:VendorItem ; inv:offeredItem ?item ; inv:isPreferred true } GROUP BY ?item HAVING(COUNT(DISTINCT ?o)>1)"
    const one = Str.replace(fixture, "inv:isPreferred false", "inv:isPreferred true")
    const second = "\nf:second a inv:VendorItem ; inv:isPreferred true ; inv:offeredItem "
    const result4 = yield* query(select, ["item"], one + second + "f:bolt .")
    expect(result4).toEqual([])
    const result5 = yield* query(select, ["item"], one + second + "f:crate .")
    expect(result5).toEqual([[f + "crate"]])
  })
)
it.effect(
  "CQ-C06 reads a calendar day and identifies conflicting active status",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, TurtleRefused | NotAsked> {
    const select = `SELECT ?item ?day ?active WHERE { ${items} ?item inv:lifecycleState inv:ItemLifecycleScheme-discontinued ; inv:discontinuedOn ?day . FILTER(datatype(?day)=xsd:date) BIND(EXISTS { ?item inv:lifecycleState inv:ItemLifecycleScheme-active } AS ?active) }`
    const vars = ["item", "day", "active"]
    const result6 = yield* query(select, vars, fixture)
    expect(result6).toEqual([[f + "crate", "2025-02-26", "false"]])
    const result7 = yield* query(
      select,
      vars,
      fixture + "\nf:crate inv:lifecycleState inv:ItemLifecycleScheme-active ."
    )
    expect(result7).toEqual([[f + "crate", "2025-02-26", "true"]])
  })
)
it.effect(
  "CQ-V01 reads whole scaled digits exactly and refuses floating approximations",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, TurtleRefused | NotAsked> {
    const select = `SELECT * WHERE { ${prices} }`
    const vars = ["item", "amount", "currency"]
    const result8 = yield* query(select, vars, fixture)
    expect(result8).toEqual([[f + "bolt", "35.82", inv + "USD"]])
    const result9 = yield* query(select, vars, Str.replace(fixture, "358200", "3.582E5"))
    expect(result9).toEqual([])
  })
)
it.effect(
  "CQ-V02 groups exact stock value by currency and matches the denominator unit",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, TurtleRefused | NotAsked> {
    const select = `SELECT ?currency (SUM(?amount * ?n) AS ?total) WHERE { ${prices}
 ?position a/rdfs:subClassOf* inv:StockPosition ; inv:forItem ?item ; inv:hasMeasure ?m .
 ?m inv:measureKind inv:InventoryMeasureKindScheme-onHand ; inv:hasQuantity ?qty .
 ?qty inv:numericValue ?n ; inv:unit ?unit } GROUP BY ?currency ORDER BY ?currency`
    const extra = `
 f:otherCost a inv:CostObservation ; inv:costOf f:crate ; inv:costAmount f:eur ; inv:costPerUnit inv:UnitOfMeasureCodeScheme-BX .
 f:eur inv:minorUnits 45800 ; inv:minorUnitScale 4 ; inv:currency inv:EUR .
 f:stock a inv:StockPosition ; inv:forItem f:crate ; inv:hasMeasure f:boxes .
 f:boxes inv:measureKind inv:InventoryMeasureKindScheme-onHand ; inv:hasQuantity f:count .
 f:count inv:numericValue "3911"^^xsd:decimal ; inv:unit inv:UnitOfMeasureCodeScheme-BX .`
    const vars = ["currency", "total"]
    const result10 = yield* query(select, vars, fixture + extra)
    expect(result10).toEqual([
      [inv + "EUR", "17912.38"],
      [inv + "USD", "138444.3"]
    ])
    const result11 = yield* query(
      Str.replace(
        Str.replace(Str.replace(select, "GROUP BY ?currency", ""), "SELECT ?currency", "SELECT"),
        "ORDER BY ?currency",
        ""
      ),
      ["total"],
      fixture + extra
    )
    expect(result11).toEqual([["156356.68"]])
  })
)
it.effect(
  "CQ-V03 distinguishes absent dimensions, partial groups, mixed units and missing units",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, TurtleRefused | NotAsked> {
    const select = `SELECT DISTINCT ?bad WHERE {
 { ?bad a/rdfs:subClassOf* inv:QuantityValue . FILTER NOT EXISTS { ?bad inv:unit ?u } }
 UNION { ?bad a/rdfs:subClassOf* inv:ItemSpecification ; (inv:length|inv:width|inv:height) ?any .
 FILTER NOT EXISTS { ?bad inv:length/inv:unit ?u ; inv:width/inv:unit ?u ; inv:height/inv:unit ?u } } } ORDER BY ?bad`
    const result12 = yield* query(select, ["bad"], fixture)
    expect(result12).toEqual([])
    const result13 = yield* query(select, ["bad"], Str.replace(fixture, " ; inv:height f:h", ""))
    expect(result13).toEqual([[f + "crate"]])
    const result14 = yield* query(select, ["bad"], Str.replace(fixture, "Scheme-cm", "Scheme-in"))
    expect(result14).toEqual([[f + "crate"]])
    const result15 = yield* query(select, ["bad"], Str.replace(fixture, " ; inv:unit inv:day", ""))
    expect(result15).toEqual([[f + "lead"]])
  })
)
it.effect(
  "CQ-V04 flags fractional eaches and allows the same magnitude in kilograms",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, TurtleRefused | NotAsked> {
    const select = `SELECT ?qty WHERE { ?qty a/rdfs:subClassOf* inv:QuantityValue ; inv:unit inv:UnitOfMeasureCodeScheme-EA ; inv:numericValue ?n . FILTER(?n != FLOOR(?n)) }`
    const result16 = yield* query(select, ["qty"], fixture)
    expect(result16).toEqual([])
    const sample =
      fixture +
      '\nf:each a inv:QuantityValue ; inv:numericValue "12.5"^^xsd:decimal ; inv:unit inv:UnitOfMeasureCodeScheme-EA . f:mass a inv:QuantityValue ; inv:numericValue "12.5"^^xsd:decimal ; inv:unit inv:UnitOfMeasureCodeScheme-KG .'
    const result17 = yield* query(select, ["qty"], sample)
    expect(result17).toEqual([[f + "each"]])
  })
)
