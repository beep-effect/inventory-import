/**
 * Build-time projection of the canonical vocabulary into the public browser index.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SemVer from "effect/SemVer"

import type { ClassTerm, DatatypePropertyTerm, ObjectPropertyTerm } from "@beep/vocabulary/Model"
import { GistProperty, ParentLink, RangeTarget, Vocabulary } from "@beep/vocabulary/Model"
import type { Relation, Term } from "@beep/vocabulary/Taxonomy"
import { Taxonomy } from "@beep/vocabulary/Taxonomy"

import { vocabulary } from "@inventory/kernel/Terms"

const local = (key: string): string => `inv:${key}`
const external = (key: string): string => `gist:${key}`

const project = (source: Vocabulary): ReadonlyArray<Term.Encoded> => {
  const localFields = ({
    key,
    iriKey,
    words
  }: {
    readonly key: string
    readonly iriKey: string
    readonly words: Pick<ClassTerm, "prefLabel" | "altLabels" | "definition">
  }) => ({
    id: local(iriKey),
    key,
    iri: `${source.namespace}${iriKey}`,
    label: words.prefLabel,
    aliases: words.altLabels,
    definition: words.definition
  })
  const externalFields = (key: string) => ({
    id: external(key),
    key,
    iri: `${source.gist.namespace}${key}`,
    label: key,
    aliases: [],
    definition: ""
  })

  const classRelations = (term: ClassTerm): ReadonlyArray<Relation.Encoded<"Parent">> => [
    ...ParentLink.match(term.parent, {
      Gist: ({ name }): ReadonlyArray<Relation.Encoded<"Parent">> => [{ kind: "Parent", target: external(name) }],
      Local: ({ key }): ReadonlyArray<Relation.Encoded<"Parent">> => [{ kind: "Parent", target: local(key) }],
      None: () => []
    }),
    ...A.map(term.categoryParents, (key): Relation.Encoded<"Parent"> => ({ kind: "Parent", target: local(key) }))
  ]

  const propertyRelations = (
    term: ObjectPropertyTerm | DatatypePropertyTerm
  ): ReadonlyArray<Relation.Encoded<"Domain" | "SubPropertyOf">> =>
    A.getSomes([
      O.map(term.domain, (key): Relation.Encoded<"Domain"> => ({ kind: "Domain", target: local(key) })),
      O.map(term.subPropertyOf, ({ name }): Relation.Encoded<"SubPropertyOf"> => ({
        kind: "SubPropertyOf",
        target: external(name)
      }))
    ])

  return [
    ...A.map(R.toEntries(source.classes), ([key, term]): Term.Encoded => ({
      ...localFields({ key, iriKey: key, words: term }),
      kind: "Class",
      relations: classRelations(term)
    })),
    ...A.map(R.toEntries(source.objectProperties), ([key, term]): Term.Encoded => ({
      ...localFields({ key, iriKey: key, words: term }),
      kind: "ObjectProperty",
      relations: [
        ...propertyRelations(term),
        ...RangeTarget.match(term.range, {
          External: ({ key }): ReadonlyArray<Relation.Encoded<"Range">> =>
            key === "Unspecified" ? [] : [{ kind: "Range", target: external(key) }],
          Class: ({ key }): ReadonlyArray<Relation.Encoded<"Range">> => [{ kind: "Range", target: local(key) }],
          Scheme: ({ key }): ReadonlyArray<Relation.Encoded<"ValueScheme">> => [
            { kind: "ValueScheme", target: local(key) }
          ]
        })
      ]
    })),
    ...A.map(R.toEntries(source.datatypeProperties), ([key, term]): Term.Encoded => ({
      ...localFields({ key, iriKey: key, words: term }),
      kind: "DatatypeProperty",
      relations: [...propertyRelations(term), { kind: "Datatype", target: term.datatype }]
    })),
    ...A.flatMap(R.toEntries(source.schemes), ([schemeKey, scheme]): ReadonlyArray<Term.Encoded> => [
      { ...localFields({ key: schemeKey, iriKey: schemeKey, words: scheme }), kind: "Scheme", relations: [] },
      ...A.map(R.toEntries(scheme.concepts), ([notation, concept]): Term.Encoded => {
        const membership: Relation.Encoded<"InScheme"> = { kind: "InScheme", target: local(schemeKey) }
        return {
          ...localFields({ key: notation, iriKey: `${schemeKey}-${notation}`, words: concept }),
          kind: "Concept",
          relations: O.isSome(concept.alsoInstanceOf)
            ? [membership, { kind: "InstanceOf", target: local(concept.alsoInstanceOf.value) }]
            : [membership]
        }
      })
    ]),
    ...A.map(R.toEntries(source.gist.classes), ([key, term]): Term.Encoded => ({
      ...externalFields(key),
      kind: "Class",
      relations: term.parent.pipe(
        O.map((name): Relation.Encoded<"Parent"> => ({ kind: "Parent", target: external(name) })),
        O.toArray
      )
    })),
    ...A.map(R.toEntries(source.gist.properties), ([key, term]): Term.Encoded =>
      GistProperty.match(term, {
        Object: (): Term.Encoded => ({ ...externalFields(key), kind: "ObjectProperty", relations: [] }),
        Datatype: (): Term.Encoded => ({ ...externalFields(key), kind: "DatatypeProperty", relations: [] })
      })
    )
  ]
}

/**
 * Strictly decode the canonical vocabulary and construct the field-allow-listed browser snapshot.
 *
 * @category programs
 */
export const publicIndex = Effect.gen(function* () {
  const parseOptions = { onExcessProperty: "error", errors: "all" } as const
  const source = yield* Vocabulary.decodeEffect(vocabulary, parseOptions)
  return yield* S.decodeEffect(
    Taxonomy,
    parseOptions
  )({
    version: SemVer.format(source.version),
    terms: project(source)
  })
}).pipe(Effect.withSpan("Taxonomy.publicIndex"))
