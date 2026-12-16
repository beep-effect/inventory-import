/**
 * A hand-written vocabulary literal decodes through `Vocabulary` strictly, and a ratification that names a `rat-`
 * record, or a field the metamodel does not have, is refused. The literal is an example library's, not this
 * repository's: the package names no term of any one vocabulary.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { expectTypeOf } from "vitest"

import { ClassTerm, PropertyKey, Ratification, Vocabulary } from "@beep/vocabulary/Model"
import type { RdfCurie, XsdTerm } from "@beep/vocabulary/Rdf"
import { RdfVocab } from "@beep/vocabulary/Rdf"
import type { Curie } from "@beep/vocabulary/Vocab"

const strict = { onExcessProperty: "error", errors: "all" } as const

const book = {
  prefLabel: "Book",
  definition: "A written work published as one volume, read by a library's members.",
  tag: "Kind",
  parent: { kind: "Gist", name: "Content" },
  identity: { kind: "Stated", criterion: "The edition's ISBN, the same book being the same edition." },
  ratification: { decision: 3 }
} as const

const twoTerms = {
  base: "https://example.org/library",
  namespace: "https://example.org/library/ontology/",
  version: "0.1.0",
  gist: {
    version: "14.1.0",
    namespace: "https://w3id.org/semanticarts/ns/ontology/gist/",
    versionIri: "https://w3id.org/semanticarts/ontology/gistCore14.1.0",
    classes: { Content: {} },
    disjointPairs: []
  },
  classes: { Book: book },
  objectProperties: {},
  datatypeProperties: {
    publishedAt: {
      prefLabel: "published at",
      definition: "The instant at which a book's edition was first offered for sale.",
      domain: "Book",
      datatype: "xsd:dateTime",
      ratification: { decision: 3 }
    }
  },
  schemes: {}
} as const satisfies Vocabulary.Encoded

describe("Vocabulary", () => {
  it.effect(
    "decodes a two-term literal written against its encoded side",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const vocabulary = yield* Vocabulary.decodeUnknownEffect(twoTerms, strict)
      expect(R.keys(vocabulary.classes)).toEqual(["Book"])
      expect(R.keys(vocabulary.datatypeProperties)).toEqual(["publishedAt"])
      const decodedBook = R.get(vocabulary.classes, "Book")
      assertSome(
        O.map(decodedBook, (term) => term.ratification.decision),
        3
      )
      assertSome(
        O.map(decodedBook, (term) => term.altLabels),
        []
      )
      const publishedAt = R.get(vocabulary.datatypeProperties, "publishedAt")
      assertSome(
        O.flatMap(publishedAt, (term) => term.domain),
        "Book"
      )
      publishedAt.pipe(
        O.flatMap((term) => term.evidence),
        assertNone
      )
      publishedAt.pipe(
        O.flatMap((term) => term.subPropertyOf),
        assertNone
      )
      assertSome(
        O.map(decodedBook, (term) => term.categoryParents),
        []
      )
      decodedBook.pipe(
        O.flatMap((term) => term.deprecation),
        assertNone
      )
      assertSome(
        O.map(decodedBook, (term) => O.isSome(term.identity)),
        true
      )
      expect(vocabulary.gist.properties).toEqual({})
    })
  )

  it.effect(
    "decodes an attribute written as xsd:boolean, the datatype the party slice's flags need",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const flag = {
        prefLabel: "is lent",
        definition: "Whether a book may leave the library on a loan.",
        domain: "Book",
        datatype: "xsd:boolean",
        ratification: { decision: 3 }
      } as const
      const vocabulary = yield* Vocabulary.decodeUnknownEffect(
        { ...twoTerms, datatypeProperties: { isLent: flag } },
        strict
      )
      assertSome(
        O.map(R.get(vocabulary.datatypeProperties, "isLent"), (term) => term.datatype),
        "xsd:boolean"
      )
    })
  )

  it.effect(
    "defaults storesId on an omitted key and preserves an explicit false",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const vocabulary = yield* Vocabulary.decodeUnknownEffect(
        {
          ...twoTerms,
          classes: { Book: book, Periodical: { ...book, storesId: false } }
        },
        strict
      )
      assertSome(
        O.map(R.get(vocabulary.classes, "Book"), (term) => term.storesId),
        true
      )
      assertSome(
        O.map(R.get(vocabulary.classes, "Periodical"), (term) => term.storesId),
        false
      )
    })
  )

  it.effect(
    "refuses an RDF keyword as a property table key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | Vocabulary> {
      const { publishedAt } = twoTerms.datatypeProperties
      const vocabulary = yield* Vocabulary.decodeUnknownEffect(twoTerms, strict)
      assertSome(
        O.map(R.get(vocabulary.datatypeProperties, "publishedAt"), (term) => term.datatype),
        "xsd:dateTime"
      )
      const refusal = yield* Effect.flip(
        Vocabulary.decodeUnknownEffect({ ...twoTerms, datatypeProperties: { range: publishedAt } }, strict)
      )
      expect(refusal.message).toContain('["datatypeProperties"]["range"]')
    })
  )

  it.effect(
    "refuses an unregistered XSD datatype",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Vocabulary> {
      const publishedAt = { ...twoTerms.datatypeProperties.publishedAt, datatype: "xsd:duration" }
      const refusal = yield* Effect.flip(
        Vocabulary.decodeUnknownEffect({ ...twoTerms, datatypeProperties: { publishedAt } }, strict)
      )
      expect(refusal.message).toContain('["datatypeProperties"]["publishedAt"]["datatype"]')
    })
  )

  it.effect(
    "keeps the reserved-key diagnostic for all six RDF keywords",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, string | S.SchemaError> {
      const ordinary = yield* PropertyKey.decodeUnknownEffect("publishedAt")
      expect(ordinary).toBe("publishedAt")
      for (const key of ["domain", "range", "label", "type", "comment", "subClassOf"]) {
        const refusal = yield* Effect.flip(PropertyKey.decodeUnknownEffect(key))
        expect(refusal.message).toBe("Expected a key that is not an RDF keyword")
      }
      expect(PropertyKey.ast.checks).toMatchObject([
        {
          checks: [
            {},
            {
              annotations: {
                title: "Local property key",
                description: "Keeps reserved RDF keywords out of local property names"
              }
            }
          ]
        }
      ])
    })
  )

  it.effect(
    "refuses a ratification that names a rat- record",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Vocabulary> {
      const named: unknown = { ...twoTerms, classes: { Book: { ...book, ratification: "rat-x" } } }
      const refusal = yield* Effect.flip(Vocabulary.decodeUnknownEffect(named, strict))
      expect(refusal.message).toContain("ratification")
    })
  )

  it.effect(
    "refuses a field the metamodel does not have",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Vocabulary> {
      const extra: unknown = {
        ...twoTerms,
        classes: { Book: { ...book, scopeNote: "Read in the reading room only." } }
      }
      const refusal = yield* Effect.flip(Vocabulary.decodeUnknownEffect(extra, strict))
      expect(refusal.message).toContain("scopeNote")
    })
  )

  it.effect(
    "refuses a class key in the wrong case instead of dropping it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Vocabulary> {
      const misspelt: unknown = { ...twoTerms, classes: { Book: book, periodical: book } }
      const refusal = yield* Effect.flip(Vocabulary.decodeUnknownEffect(misspelt, strict))
      expect(refusal.message).toContain("periodical")
    })
  )

  it.effect(
    "refuses a relation with no range: decision 145 keeps an object property's range required",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Vocabulary> {
      const unranged: unknown = {
        ...twoTerms,
        objectProperties: {
          lentTo: {
            prefLabel: "lent to",
            definition: "Links a book to whoever it is lent to, with no range written.",
            domain: "Book",
            ratification: { decision: 3 }
          }
        }
      }
      const refusal = yield* Effect.flip(Vocabulary.decodeUnknownEffect(unranged, strict))
      expect(refusal.message).toContain("range")
    })
  )

  it.effect(
    "refuses a ratification that is not a whole number",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Vocabulary> {
      const fraction: unknown = { ...twoTerms, classes: { Book: { ...book, ratification: { decision: 3.5 } } } }
      const refusal = yield* Effect.flip(Vocabulary.decodeUnknownEffect(fraction, strict))
      expect(refusal.message).toContain("decision")
    })
  )

  it.effect(
    "requires a ratification decision of at least one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | Vocabulary> {
      const zero = { ...twoTerms, classes: { Book: { ...book, ratification: { decision: 0 } } } }
      const refusal = yield* Effect.flip(Vocabulary.decodeUnknownEffect(zero, strict))
      expect(refusal.message).toContain('["classes"]["Book"]["ratification"]["decision"]')

      const one = { ...twoTerms, classes: { Book: { ...book, ratification: { decision: 1 } } } }
      const vocabulary = yield* Vocabulary.decodeUnknownEffect(one, strict)
      assertSome(
        O.map(R.get(vocabulary.classes, "Book"), (term) => term.ratification.decision),
        1
      )
    })
  )

  it.effect(
    "refuses a short definition",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Vocabulary> {
      const short = { ...twoTerms, classes: { Book: { ...book, definition: "A book" } } }
      const refusal = yield* Effect.flip(Vocabulary.decodeUnknownEffect(short, strict))
      expect(refusal.message).toContain('["classes"]["Book"]["definition"]')
    })
  )

  it.effect(
    "refuses a padded definition",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Vocabulary> {
      const padded = { ...twoTerms, classes: { Book: { ...book, definition: ` ${book.definition}` } } }
      const refusal = yield* Effect.flip(Vocabulary.decodeUnknownEffect(padded, strict))
      expect(refusal.message).toContain('["classes"]["Book"]["definition"]')
    })
  )

  it.effect(
    "requires a final slash on the namespace IRI",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Vocabulary> {
      const refusal = yield* Effect.flip(
        Vocabulary.decodeUnknownEffect({ ...twoTerms, namespace: "https://example.org/library/ontology" }, strict)
      )
      expect(refusal.message).toContain('["namespace"]')
    })
  )

  it.effect(
    "refuses a namespace, base or gist release IRI whose host does not parse, naming the field",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Vocabulary> {
      const host = "https://999.999.999.999"
      const namespace = yield* Effect.flip(
        Vocabulary.decodeUnknownEffect({ ...twoTerms, namespace: `${host}/library/ontology/` }, strict)
      )
      expect(namespace.message).toContain('["namespace"]')
      expect(namespace.message).toContain("an https IRI that parses as a URL")
      const base = yield* Effect.flip(Vocabulary.decodeUnknownEffect({ ...twoTerms, base: `${host}/library` }, strict))
      expect(base.message).toContain('["base"]')
      const gist = yield* Effect.flip(
        Vocabulary.decodeUnknownEffect(
          { ...twoTerms, gist: { ...twoTerms.gist, versionIri: `${host}/ontology/gistCore14.1.0` } },
          strict
        )
      )
      expect(gist.message).toContain('["gist"]["versionIri"]')
    })
  )

  it.effect(
    "refuses a final slash on the base IRI",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Vocabulary> {
      const refusal = yield* Effect.flip(
        Vocabulary.decodeUnknownEffect({ ...twoTerms, base: `${twoTerms.base}/` }, strict)
      )
      expect(refusal.message).toContain('["base"]')
    })
  )

  it.effect(
    "requires an HTTPS gist release IRI and preserves it after decoding",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | Vocabulary> {
      const vocabulary = yield* Vocabulary.decodeUnknownEffect(twoTerms, strict)
      expect(vocabulary.gist.versionIri).toBe(twoTerms.gist.versionIri)

      const refusal = yield* Effect.flip(
        Vocabulary.decodeUnknownEffect(
          {
            ...twoTerms,
            gist: { ...twoTerms.gist, versionIri: "http://w3id.org/semanticarts/ontology/gistCore14.1.0" }
          },
          strict
        )
      )
      expect(refusal.message).toContain('["gist"]["versionIri"]')
    })
  )
})

describe("the types a vocabulary module leans on", () => {
  it("rejects a rat- string on the encoded side at compile time", () => {
    // @ts-expect-error a ratification is { decision }, never the name of a rat- record
    const wrong: Ratification.Encoded = "rat-x"
    expect(Ratification.is(wrong)).toBe(false)
  })

  it.effect(
    "keeps an Opaque class's fields, so a struct can be built from them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      class copy extends S.Opaque<copy, { readonly brand: unique symbol }>()(S.Struct({ ...ClassTerm.fields })) {}
      const decoded = yield* S.decodeEffect(copy, strict)(book)
      expect(decoded.ratification.decision).toBe(3)
    })
  )

  it("keeps the merged registry's literal terms, rdf:type included", () => {
    expectTypeOf<
      "rdf:type" | "owl:disjointWith" | "owl:versionIRI" | "xsd:dateTime" | "xsd:boolean"
    >().toExtend<RdfCurie>()
    expectTypeOf<"xsd:duration">().not.toExtend<Curie<typeof RdfVocab>>()
    const leaf: XsdTerm = "string"
    expect(RdfVocab.xsd.iri).toBe("http://www.w3.org/2001/XMLSchema#")
    expect(RdfVocab.xsd.terms).toEqual([leaf, "dateTime", "boolean", "decimal", "integer", "date", "double"])
    expect(RdfVocab.owl.terms).toContain("disjointWith")
    expect(RdfVocab.owl.terms).toContain("versionIRI")
    expect(RdfVocab.rdf.terms).toContain("type")
  })
})
