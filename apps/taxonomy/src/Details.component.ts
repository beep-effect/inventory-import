/**
 * The selected term's definition, identifiers and directed relationships. The vocabulary scheme
 * target is distinct from an OWL range.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"
import type * as View from "effect/ui/View"
import type * as Html from "effect/ui/html/Html"

import { RelationKind, Term, TermKind } from "@beep/vocabulary/Taxonomy"

import { TermOrder, kindLabel } from "./Explorer.rules.ts"

const relationLabel = (kind: RelationKind): string =>
  RelationKind.match(kind, {
    Parent: () => "SubClassOf · Parents",
    Domain: () => "Domain",
    Range: () => "OWL range",
    ValueScheme: () => "Value scheme",
    InScheme: () => "In scheme",
    InstanceOf: () => "Instance of",
    SubPropertyOf: () => "Subproperty of",
    Datatype: () => "Datatype"
  })

/** The term’s published fields and links to each related term.
 *
 * @category converting
 */
export const detailsView = <Msg>(options: {
  readonly h: Html.H<Msg>
  readonly term: Term
  readonly terms: ReadonlyArray<Term>
  readonly href: (term: Term) => string
}): View.Content<Msg> => {
  const { h, href, term, terms } = options
  const termLink = (related: Term) =>
    h.a
      .class("relation-link")
      .attr("href", href(related))
      .children(h.span.children(related.label), h.code.class("relation-id").children(related.id))
  const relatedTerms = (kind: RelationKind): ReadonlyArray<Term> =>
    A.sort(
      A.filter(terms, (candidate) =>
        A.some(Term.outgoing(candidate), (relation) => relation.kind === kind && relation.target === term.id)
      ),
      TermOrder.byLabel
    )
  const children = relatedTerms("Parent")
  const members = relatedTerms("InScheme")
  const rows = A.map(RelationKind.literals, (kind) => ({
    label: relationLabel(kind),
    values: A.map(
      A.filter(Term.outgoing(term), (relation) => relation.kind === kind),
      (relation) =>
        O.match(
          A.findFirst(terms, (candidate) => candidate.id === relation.target),
          {
            onNone: () => h.code.children(relation.target),
            onSome: termLink
          }
        )
    )
  }))
  const relationships = A.filter(
    [
      ...rows,
      { label: "Direct subclasses", values: A.map(children, termLink) },
      { label: "Scheme members", values: A.map(members, termLink) }
    ],
    ({ values }) => A.isReadonlyArrayNonEmpty(values)
  )
  return h.div
    .class("details")
    .children(
      h.section
        .class("detail-section")
        .children(
          h.h3.children("Definition"),
          h.p.children(Str.isEmpty(term.definition) ? "No definition in this vocabulary." : term.definition)
        ),
      h.section
        .class("detail-section")
        .children(
          h.h3.children("Identifiers"),
          h.dl
            .class("detail-fields")
            .children(
              h.div.children(h.dt.children("Kind"), h.dd.children(kindLabel(term.kind))),
              h.div.children(h.dt.children("Namespace"), h.dd.children(h.code.children(Term.namespace(term)))),
              h.div.children(
                h.dt.children(TermKind.is.Concept(term.kind) ? "Notation" : "Term key"),
                h.dd.children(h.code.children(term.key))
              ),
              h.div.children(h.dt.children("Identifier"), h.dd.children(h.code.children(term.id))),
              h.div.children(h.dt.children("IRI"), h.dd.children(h.code.class("iri").children(term.iri))),
              A.isReadonlyArrayEmpty(term.aliases)
                ? null
                : h.div.children(h.dt.children("Aliases"), h.dd.children(A.join(term.aliases, ", ")))
            )
        ),
      A.isReadonlyArrayEmpty(relationships)
        ? null
        : h.section
            .class("detail-section")
            .children(
              h.h3.children("Relationships"),
              h.dl
                .class("detail-fields")
                .children(
                  A.map(relationships, ({ label, values }) =>
                    h.div
                      .key(label)
                      .children(
                        h.dt.children(label),
                        h.dd.children(
                          h.ul.class("relation-list").children(A.map(values, (value) => h.li.children(value)))
                        )
                      )
                  )
                )
            )
    )
}
