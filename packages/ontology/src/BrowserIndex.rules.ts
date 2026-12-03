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
  const localTerm = ({
    key,
    kind,
    words,
    relations,
    iriKey
  }: Pick<Term.Encoded, "key" | "kind" | "relations"> & {
    readonly words: Pick<ClassTerm, "prefLabel" | "altLabels" | "definition">
    readonly iriKey: string
  }): Term.Encoded => ({
    id: local(iriKey),
    key,
    iri: `${source.namespace}${iriKey}`,
    kind,
    label: words.prefLabel,
    aliases: words.altLabels,
    definition: words.definition,
    relations
  })

  const externalTerm = ({ key, kind, relations }: Pick<Term.Encoded, "key" | "kind" | "relations">): Term.Encoded => ({
    id: external(key),
    key,
    iri: `${source.gist.namespace}${key}`,
    kind,
    label: key,
    aliases: [],
    definition: "",
    relations
  })

  const classRelations = (term: ClassTerm): ReadonlyArray<Relation.Encoded> => [
    ...ParentLink.match(term.parent, {
      Gist: ({ name }): ReadonlyArray<Relation.Encoded> => [{ kind: "Parent", target: external(name) }],
      Local: ({ key }): ReadonlyArray<Relation.Encoded> => [{ kind: "Parent", target: local(key) }],
      None: () => []
    }),
    ...A.map(term.categoryParents, (key): Relation.Encoded => ({ kind: "Parent", target: local(key) }))
  ]

  const propertyRelations = (term: ObjectPropertyTerm | DatatypePropertyTerm): ReadonlyArray<Relation.Encoded> =>
    A.getSomes([
      O.map(term.domain, (key): Relation.Encoded => ({ kind: "Domain", target: local(key) })),
      O.map(term.subPropertyOf, ({ name }): Relation.Encoded => ({ kind: "SubPropertyOf", target: external(name) }))
    ])

  return [
    ...A.map(R.toEntries(source.classes), ([key, term]) =>
      localTerm({ key, iriKey: key, kind: "Class", words: term, relations: classRelations(term) })
    ),
    ...A.map(R.toEntries(source.objectProperties), ([key, term]) =>
      localTerm({
        key,
        iriKey: key,
        kind: "ObjectProperty",
        words: term,
        relations: [
          ...propertyRelations(term),
          RangeTarget.match(term.range, {
            Class: ({ key }): Relation.Encoded => ({ kind: "Range", target: local(key) }),
            Scheme: ({ key }): Relation.Encoded => ({ kind: "ValueScheme", target: local(key) })
          })
        ]
      })
    ),
    ...A.map(R.toEntries(source.datatypeProperties), ([key, term]) =>
      localTerm({
        key,
        iriKey: key,
        kind: "DatatypeProperty",
        words: term,
        relations: [...propertyRelations(term), { kind: "Datatype", target: term.datatype }]
      })
    ),
    ...A.flatMap(R.toEntries(source.schemes), ([schemeKey, scheme]) => [
      localTerm({ key: schemeKey, iriKey: schemeKey, kind: "Scheme", words: scheme, relations: [] }),
      ...A.map(R.toEntries(scheme.concepts), ([notation, concept]) =>
        localTerm({
          key: notation,
          iriKey: `${schemeKey}-${notation}`,
          kind: "Concept",
          words: concept,
          relations: [
            { kind: "InScheme", target: local(schemeKey) },
            ...O.toArray(
              O.map(concept.alsoInstanceOf, (key): Relation.Encoded => ({ kind: "InstanceOf", target: local(key) }))
            )
          ]
        })
      )
    ]),
    ...A.map(R.toEntries(source.gist.classes), ([key, term]) =>
      externalTerm({
        key,
        kind: "Class",
        relations: O.toArray(
          O.map(term.parent, (name): Relation.Encoded => ({ kind: "Parent", target: external(name) }))
        )
      })
    ),
    ...A.map(R.toEntries(source.gist.properties), ([key, term]) =>
      GistProperty.match(term, {
        Object: () => externalTerm({ key, kind: "ObjectProperty", relations: [] }),
        Datatype: () => externalTerm({ key, kind: "DatatypeProperty", relations: [] })
      })
    )
  ]
}

/** Strictly decode the canonical vocabulary and construct the field-allow-listed browser snapshot. */
export const publicIndex = Effect.gen(function* () {
  const parseOptions = { onExcessProperty: "error", errors: "all" } as const
  const source = yield* S.decodeEffect(Vocabulary, parseOptions)(vocabulary)
  return yield* S.decodeEffect(
    Taxonomy,
    parseOptions
  )({
    version: SemVer.format(source.version),
    terms: project(source)
  })
}).pipe(Effect.withSpan("Taxonomy.publicIndex"))
