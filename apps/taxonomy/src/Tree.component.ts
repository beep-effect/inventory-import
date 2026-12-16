/**
 * The local vocabulary tree shows classes below local parents and controlled values below their
 * schemes. Term links and expand controls have separate keyboard stops.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import type * as View from "effect/ui/View"
import * as Html from "effect/ui/html/Html"
import * as Button from "effect/ui/kit/Button"

import { RelationKind, Term, TermKind } from "@beep/vocabulary/Taxonomy"

import { TermOrder } from "./Explorer.rules.ts"

type Branch = {
  readonly term: Term
  readonly children: ReadonlyArray<Branch>
}

type Group = {
  readonly id: string
  readonly label: string
  readonly count: number
  readonly children: ReadonlyArray<Branch>
}

/**
 * The selected tree link, when the selected term lives in the local tree.
 *
 * @category constants
 */
export const selectedTreeLink = Html.ref("SelectedTaxonomyTerm", "a")

const classesId = "classes"
const propertiesId = "properties"
const vocabulariesId = "vocabularies"

const treeGroups = (terms: ReadonlyArray<Term>): ReadonlyArray<Group> => {
  const local = A.sort(A.filter(terms, Term.isLocal), TermOrder.byLabel)
  const classes = A.filter(local, (term) => TermKind.is.Class(term.kind))
  const schemes = A.filter(local, (term) => TermKind.is.Scheme(term.kind))
  const concepts = A.filter(local, (term) => TermKind.is.Concept(term.kind))
  const properties = A.filter(
    local,
    (term) => TermKind.is.ObjectProperty(term.kind) || TermKind.is.DatatypeProperty(term.kind)
  )
  const childrenOf = ({
    parent,
    ancestry
  }: {
    readonly parent: Term
    readonly ancestry: ReadonlyArray<string>
  }): Branch => {
    const visited = A.append(ancestry, parent.id)
    const children = A.filter(
      classes,
      (candidate) =>
        !A.contains(visited, candidate.id) &&
        A.some(Term.outgoing(candidate), ({ kind, target }) => RelationKind.is.Parent(kind) && target === parent.id)
    )
    return { term: parent, children: A.map(children, (child) => childrenOf({ parent: child, ancestry: visited })) }
  }
  const roots = A.filter(
    classes,
    (term) =>
      !A.some(
        Term.outgoing(term),
        ({ kind, target }) => RelationKind.is.Parent(kind) && A.some(classes, ({ id }) => target === id)
      )
  )
  return [
    {
      id: classesId,
      label: "Classes",
      count: classes.length,
      children: A.map(roots, (parent) => childrenOf({ parent, ancestry: [] }))
    },
    {
      id: propertiesId,
      label: "Properties",
      count: properties.length,
      children: A.map(properties, (term) => ({ term, children: [] }))
    },
    {
      id: vocabulariesId,
      label: "Controlled vocabularies",
      count: schemes.length,
      children: A.map(schemes, (scheme) => ({
        term: scheme,
        children: A.map(
          A.filter(concepts, (term) =>
            A.some(Term.outgoing(term), ({ kind, target }) => RelationKind.is.InScheme(kind) && target === scheme.id)
          ),
          (term) => ({ term, children: [] })
        )
      }))
    }
  ]
}

const branchPath = ({
  branches,
  id
}: {
  readonly branches: ReadonlyArray<Branch>
  readonly id: string
}): O.Option<ReadonlyArray<string>> =>
  A.findFirst<Branch, ReadonlyArray<string>>(branches, ({ term, children }) =>
    term.id === id ? O.some([]) : O.map(branchPath({ branches: children, id }), A.prepend(term.id))
  )

/** The groups and branches that reveal a selected term in the tree.
 *
 * @category getters
 */
export const treePath = ({
  terms,
  id
}: {
  readonly terms: ReadonlyArray<Term>
  readonly id: string
}): ReadonlyArray<string> =>
  A.flatMap(treeGroups(terms), (group) =>
    branchPath({ branches: group.children, id }).pipe(O.map(A.prepend(group.id)), O.toArray, A.flatten)
  )

/**
 * The classes start open so readers can browse or search immediately.
 *
 * @category constants
 */
export const initialTreeGroups: ReadonlyArray<string> = [classesId]

/** A nested list with separate expand and follow controls for terms with children.
 *
 * @category converting
 */
export const treeView = <Msg>(options: {
  readonly h: Html.H<Msg>
  readonly terms: ReadonlyArray<Term>
  readonly expanded: ReadonlyArray<string>
  readonly selected: O.Option<string>
  readonly href: (term: Term) => string
  readonly toggle: (id: string) => Msg
}): View.Content<Msg> => {
  const { expanded, h, href, selected, terms, toggle } = options
  const branchNode = ({ term, children }: Branch): View.Content<Msg> => {
    const isExpanded = A.contains(expanded, term.id)
    const active = O.exists(selected, (id) => id === term.id)
    const link = h.a.class("tree-link").attr("href", href(term)).children(term.label)
    return h.li.key(term.id).children(
      h.div.class("tree-branch").children(
        A.isReadonlyArrayEmpty(children)
          ? h.span.class("tree-indent").attr("aria-hidden", "true").children()
          : Button.Button(h, { onPress: toggle(term.id) })
              .class("tree-disclosure")
              .attr("aria-label", `${isExpanded ? "Collapse" : "Expand"} ${term.label}`)
              .attr("aria-expanded", isExpanded ? "true" : "false")
              .children(h.span.class("tree-chevron").attr("aria-hidden", "true").children()),
        active ? link.attr("aria-current", "page").ref(selectedTreeLink) : link
      ),
      isExpanded ? h.ul.class("tree-descendants").children(A.map(children, branchNode)) : null
    )
  }
  return h.ul.class("tree-groups").children(
    A.map(treeGroups(terms), (group) => {
      const isExpanded = A.contains(expanded, group.id)
      return h.li
        .key(group.id)
        .class("tree-group")
        .children(
          Button.Button(h, { onPress: toggle(group.id) })
            .class("tree-group-toggle")
            .attr("aria-expanded", isExpanded ? "true" : "false")
            .children(
              h.span.class("tree-chevron").attr("aria-hidden", "true").children(),
              h.span.class("tree-group-label").children(group.label),
              h.span.class("tree-count").attr("aria-hidden", "true").children(`${group.count}`)
            ),
          isExpanded ? h.ul.class("tree-root").children(A.map(group.children, branchNode)) : null
        )
    })
  )
}
