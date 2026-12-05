/**
 * Direct class relationships and their placement in the graph.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import type { Relation } from "@beep/vocabulary/Taxonomy"
import { RelationKind, Term, TermKind } from "@beep/vocabulary/Taxonomy"

type Endpoint = Pick<Term, "id" | "label"> & { readonly kind: Term["kind"] | "Datatype" }

const PropertyTarget = RelationKind.pick(["Range", "ValueScheme", "Datatype"])
type PropertyTarget = typeof PropertyTarget.Type
const isTargetKind = S.is(PropertyTarget)

type Edge = {
  readonly from: Endpoint
  readonly to: Endpoint
} & ({ readonly kind: "Parent" } | { readonly kind: PropertyTarget; readonly property: Term })

const isPropertyTarget = (relation: Relation): relation is Relation & { readonly kind: PropertyTarget } =>
  isTargetKind(relation.kind)

/** Immediate relationships of the selected class, in their asserted direction.
 *
 * @category getters
 */
export const classEdges = ({ term, terms }: { readonly term: Term; readonly terms: ReadonlyArray<Term> }) => {
  const byId = R.fromEntries(A.map(terms, (entry) => [entry.id, entry] as const))
  const parents = A.filterMap(
    Term.outgoing(term),
    Filter.fromPredicateOption((relation): O.Option<Edge> =>
      RelationKind.is.Parent(relation.kind)
        ? O.map(R.get(byId, relation.target), (parent) => ({ kind: "Parent", from: term, to: parent }))
        : O.none()
    )
  )
  const children = A.filterMap(
    terms,
    Filter.fromPredicateOption((entry): O.Option<Edge> =>
      A.some(Term.outgoing(entry), ({ kind, target }) => RelationKind.is.Parent(kind) && target === term.id)
        ? O.some({ kind: "Parent", from: entry, to: term })
        : O.none()
    )
  )
  const properties = A.filterMap(
    terms,
    Filter.fromPredicateOption((property): O.Option<Edge> => {
      if (!TermKind.is.ObjectProperty(property.kind) && !TermKind.is.DatatypeProperty(property.kind)) return O.none()

      const domain = A.findFirst(Term.outgoing(property), (relation) => RelationKind.is.Domain(relation.kind))
      const range = A.findFirst(Term.outgoing(property), isPropertyTarget)

      if (O.isNone(domain) || O.isNone(range)) return O.none()

      const { kind, target } = range.value
      if (term.id !== domain.value.target && term.id !== target) return O.none()

      return O.flatMap(R.get(byId, domain.value.target), (from): O.Option<Edge> =>
        RelationKind.is.Datatype(kind)
          ? O.some({ kind, property, from, to: { id: target, label: target, kind } })
          : O.map(R.get(byId, target), (to) => ({ kind, property, from, to }))
      )
    })
  )

  return { parents, children, properties }
}

/** Subclass statements go from the child to its direct parent.
 *
 * @category predicates
 */
export const isHierarchy = (edge: Edge): edge is Extract<Edge, { readonly kind: "Parent" }> =>
  RelationKind.is.Parent(edge.kind)

/**
 * Pixel dimensions of a node before the diagram is fitted to the viewport.
 *
 * @category constants
 */
export const classNode = { width: 156, height: 54 }

interface Position {
  readonly x: number
  readonly y: number
}

interface Connection {
  readonly edge: Edge
  readonly endpoint: O.Option<{ readonly term: Endpoint; readonly position: Position }>
  readonly line: string
  readonly label: Position
}

/** An SVG coordinate space with hierarchy above and below the selected class.
 *
 * @category converting
 */
export const layoutClassGraph = ({
  term,
  parents,
  children,
  properties
}: ReturnType<typeof classEdges> & {
  readonly term: Term
}) => {
  const incoming = A.filter(properties, (edge) => edge.from.id !== term.id)
  const outgoing = A.filter(properties, (edge) => edge.from.id === term.id)
  const moveLeft = Math.max(0, Math.floor((outgoing.length - incoming.length) / 2))
  const moveRight = Math.max(0, Math.floor((incoming.length - outgoing.length) / 2))
  const leftEdges = [...A.drop(incoming, moveRight), ...A.take(outgoing, moveLeft)]
  const rightEdges = [...A.drop(outgoing, moveLeft), ...A.take(incoming, moveRight)]
  const propertyRows = Math.max(leftEdges.length, rightEdges.length)
  const horizontalStep = classNode.width + 28
  const verticalStep = classNode.height + 22
  const width = Math.max(
    A.isReadonlyArrayEmpty(properties) ? 384 : 900,
    Math.max(parents.length, children.length) * horizontalStep + 28
  )
  const sideHeight = Math.max(classNode.height, propertyRows * verticalStep - 22)
  const parentSpace = A.isReadonlyArrayEmpty(parents) ? 30 : 158
  const childSpace = A.isReadonlyArrayEmpty(children) ? 30 : 158
  const center = { x: width / 2, y: parentSpace + sideHeight / 2 }
  const height = parentSpace + sideHeight + childSpace
  const halfWidth = classNode.width / 2
  const halfHeight = classNode.height / 2

  const hierarchy = ({ edges, parent }: { readonly edges: ReadonlyArray<Edge>; readonly parent: boolean }) =>
    A.map(edges, (edge, index): Connection => {
      const sign = parent ? -1 : 1
      const y = parent ? 42 : height - 42
      const x = center.x + (index - (edges.length - 1) / 2) * horizontalStep
      const centerEnd = center.y + sign * halfHeight
      const neighborEnd = y - sign * halfHeight
      const middle = (centerEnd + neighborEnd) / 2
      const centerX = center.x + ((index + 1) / (edges.length + 1) - 0.5) * classNode.width * 0.65
      const start = parent ? { x: centerX, y: centerEnd } : { x, y: neighborEnd }
      const end = parent ? { x, y: neighborEnd } : { x: centerX, y: centerEnd }

      return {
        edge,
        endpoint: O.some({ term: parent ? edge.to : edge.from, position: { x, y } }),
        line: `M ${start.x} ${start.y} C ${start.x} ${middle}, ${end.x} ${middle}, ${end.x} ${end.y}`,
        label: { x: (start.x + end.x) / 2, y: middle }
      }
    })

  const side = ({ edges, left }: { readonly edges: ReadonlyArray<Edge>; readonly left: boolean }) =>
    A.map(edges, (edge, index): Connection => {
      const sign = left ? -1 : 1
      const x = left ? 16 + halfWidth : width - 16 - halfWidth
      const y = center.y + (index - (edges.length - 1) / 2) * verticalStep
      const nodeEnd = x - sign * halfWidth
      const centerEnd = center.x + sign * halfWidth
      const turn = nodeEnd + (centerEnd - nodeEnd) * 0.73
      const focusY = center.y + ((index + 1) / (edges.length + 1) - 0.5) * classNode.height
      const elbow = `${turn} ${y}`
      const intoSelected = edge.to.id === term.id

      if (edge.from.id === edge.to.id) {
        const loopEnd = nodeEnd + sign * 22
        const departure = focusY - 4
        const arrival = focusY + 4
        return {
          edge,
          endpoint: O.none(),
          line: `M ${centerEnd} ${departure} L ${turn} ${y - 8} Q ${loopEnd} ${y - 20}, ${loopEnd} ${y} Q ${loopEnd} ${y + 20}, ${turn} ${y + 8} L ${centerEnd} ${arrival}`,
          label: { x: (turn + loopEnd) / 2, y: y - 19 }
        }
      }

      return {
        edge,
        endpoint: O.some({ term: intoSelected ? edge.from : edge.to, position: { x, y } }),
        line: intoSelected
          ? `M ${nodeEnd} ${y} L ${elbow} L ${centerEnd} ${focusY}`
          : `M ${centerEnd} ${focusY} L ${elbow} L ${nodeEnd} ${y}`,
        label: { x: (nodeEnd + turn) / 2, y: y - 8 }
      }
    })

  return {
    center,
    width,
    height,
    connections: [
      ...hierarchy({ edges: parents, parent: true }),
      ...hierarchy({ edges: children, parent: false }),
      ...side({ edges: leftEdges, left: true }),
      ...side({ edges: rightEdges, left: false })
    ]
  }
}
