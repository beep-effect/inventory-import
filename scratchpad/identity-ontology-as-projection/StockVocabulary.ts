/**
 * The public stock vocabulary. Neither the namespace nor individual IRIs depend on a package or aggregate name.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import { MarkReading, pointerFor } from "@beep/vocabulary/Pointer"
import type { VocabShape } from "@beep/vocabulary/Vocab"

import { Invariant } from "@inventory/kernel/Invariant"

export const namespace = "https://example.org/stock#"
export const emptyShelfName = "EmptyShelf"

const classes = { stock: { iri: namespace, terms: ["Shelf", emptyShelfName] } } as const satisfies VocabShape
const properties = { stock: { iri: namespace, terms: ["unitsOnHand"] } } as const satisfies VocabShape

export const aboutClass = pointerFor<typeof classes>()
export const aboutProperty = pointerFor<typeof properties>()

// The annotation reader returns text. Require a registered term of the right kind before emitting OWL.
const resolve =
  <Name extends string>(names: ReadonlyArray<Name>) =>
  (mark: MarkReading): Name =>
    O.getOrThrowWith(
      A.findFirst(names, (name) => MarkReading.guards.Term(mark) && mark.term === `stock:${name}`),
      () => Invariant.make({ message: `Expected a stock vocabulary pointer to one of ${A.join(names, ", ")}` })
    )

export const className = resolve(classes.stock.terms)
export const propertyName = resolve(properties.stock.terms)

export const shelfIri = (key: string): string => `https://example.org/shelf/${encodeURIComponent(key)}`
