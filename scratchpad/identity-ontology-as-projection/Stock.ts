/**
 * Two readings of the same declarations. The OWL writers read the vocabulary, while the Domain
 * projection consumes events and keeps the latest facts about individual shelves.
 *
 * @packageDocumentation
 */

import * as Layer from "effect/Layer"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import * as O from "@beep/utils/Option"

import * as Facts from "../experiments/ontology/Facts.ts"
import * as Ontology from "../experiments/ontology/index.ts"
import { Shelf, ShelfCounted } from "./Shelf.ts"
import { $I } from "./internal/identity.ts"

// An aggregate supplies the domain class. Its event field supplies both the XSD range and the comment.
const units = ShelfCounted.fields.units
const description = O.fromUndefinedOr(S.resolveAnnotationsKey(units)?.description)
export const UnitsOnHand = Ontology.Property("unitsOnHand", Shelf, units, O.getSomesStruct({ description })).pipe(
  Ontology.functional,
  Ontology.on(ShelfCounted, (event) => event.units)
)

// Use the same restriction for a store query and for an OWL axiom.
export const zeroCount = Ontology.value(UnitsOnHand, 0)
const EmptyShelf = Ontology.Class("EmptyShelf").pipe(Ontology.subClassOf(Shelf), Ontology.subClassOf(zeroCount))

// Code identifiers name the graph and projection. Public terms use the vocabulary’s namespace.
export const Stock = Ontology.Graph($I.id("Stock"), {
  namespace: "https://example.org/stock#",
  classes: [Ontology.Class(Shelf.aggregateName, Shelf.annotations), EmptyShelf],
  properties: [UnitsOnHand]
})

export const turtle = Ontology.toTurtle(Stock)
export const functional = Ontology.toFunctional(Stock)

export const ShelfFacts = Facts.Projection($I.id("ShelfFacts"), {
  from: Shelf,
  properties: [UnitsOnHand]
})

export class StockModel extends Domain.Model(
  "StockModel",
  { aggregates: [Shelf], projections: [ShelfFacts] },
  $I.named("StockModel", { description: "Shelf counts and the facts they establish" })
) {}

export class StockApi extends Domain.Api(
  "StockApi",
  { model: StockModel },
  $I.named("StockApi", { description: "Record a shelf count in process" })
) {}

export const Host = StockModel.layer(Facts.toLayer(ShelfFacts, Stock)).pipe(
  Layer.provide(Domain.InMemory),
  Layer.provideMerge(Ontology.MemoryStore(Stock))
)
