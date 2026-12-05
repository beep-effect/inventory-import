/**
 * Project graph-resolved packet and numbered step identifiers into repository-owned outcome units.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { UnitOfWork } from "@beep/agent-record-model/Outcome"

import { documentOf, graphOf, knownOf } from "./Corpus.rules.ts"
import type { Document, DocumentGraph } from "./Corpus.schema.ts"
import { Edge, FieldTarget, Frontmatter } from "./Corpus.schema.ts"
import { resolveIdentifier } from "./FieldLinks.rules.ts"
import { holds, statusCells } from "./PlanStatus.check.ts"
import type { UnitKinds } from "./Units.schema.ts"

type Entry = { readonly unit: UnitOfWork; readonly row: O.Option<string> }

interface Address {
  readonly id: string
  readonly kind: keyof UnitKinds.Encoded
  readonly parent: O.Option<string>
  readonly state: O.Option<string>
  readonly row: O.Option<string>
}

const addresses = (input: {
  readonly graph: DocumentGraph
  readonly doc: Document
  readonly source: string
}): ReadonlyArray<Address> => {
  const { graph, doc, source } = input
  const path = doc.path
  const packet = /^(?:goals|explorations)\/[^/]+(?=\/)/.exec(path)?.[0]
  if (packet === undefined) return []
  if (O.contains(doc.type, "Plan")) {
    const lines = Str.split(source, "\n")
    const cells = HashMap.fromIterable(A.map(statusCells(source), (one) => [one.line, one.cell] as const))
    return A.map(R.toEntries(doc.steps), ([number, [line]]) => ({
      id: packet + "#" + number,
      kind: "Step",
      parent: O.some(packet),
      row: O.fromUndefinedOr(lines[line - 1]),
      state: O.map(O.filter(HashMap.get(cells, line), holds), (value) => Str.split(value, " ")[0])
    }))
  }
  const origin = A.findFirst(
    graph.edges,
    (edge) =>
      Edge.guards.Field(edge) && edge.from === path && edge.field === "from" && FieldTarget.guards.Resolved(edge.target)
  )
  const state = Frontmatter.guards.Mapping(doc.frontmatter) ? doc.frontmatter.fields.status : undefined
  return [
    {
      id: packet,
      kind: O.contains(doc.type, "Exploration") ? "Exploration" : "Goal",
      parent: O.flatMap(origin, (edge) =>
        Edge.guards.Field(edge) && /^(?:goals|explorations)\//.test(edge.written) ? O.some(edge.written) : O.none()
      ),
      state: typeof state === "string" && Str.isNonEmpty(state) ? O.some(state) : O.none(),
      row: O.none()
    }
  ]
}

/**
 * Read the addresses and lifecycle states at one immutable git tree.
 *
 * @category getters
 */
export const unitIndex = (input: {
  readonly repository: UnitOfWork["repository"]
  readonly kinds: UnitKinds
  readonly sources: Readonly<Record<string, string>>
}) => {
  const { repository, kinds, sources } = input
  const paths = R.keys(sources)
  const known = knownOf(paths)
  const graph = graphOf({
    documents: A.filterMap(
      R.toEntries(sources),
      Filter.fromPredicateOption(([path, text]) => documentOf({ path, text, known }))
    ),
    unread: []
  })
  const units: Record<string, Entry> = {}
  for (const [path, doc] of graph.documents) {
    for (const address of addresses({ graph, doc, source: sources[path] ?? "" })) {
      const resolved = resolveIdentifier({ value: address.id, targets: [address.kind], byPath: graph.documents })
      if (!FieldTarget.guards.Resolved(resolved) || resolved.path !== path) continue
      units[address.id] = {
        unit: UnitOfWork.make({
          repository,
          unitKind: kinds[address.kind],
          id: address.id,
          parent: address.parent,
          state: address.state
        }),
        row: address.row
      }
    }
  }
  return units
}

/**
 * Attribute packet paths and changed numbered rows on either side of a first-parent diff.
 *
 * @category getters
 */
export const touchedUnits = (input: {
  readonly before: Readonly<Record<string, Entry>>
  readonly after: Readonly<Record<string, Entry>>
  readonly paths: ReadonlyArray<string>
}) => {
  const touched: Array<string> = []
  for (const path of input.paths) {
    const packet = /^(?:explorations|goals)\/[^/]+(?=\/)/.exec(path)?.[0]
    if (packet !== undefined && (R.has(input.before, packet) || R.has(input.after, packet))) touched.push(packet)
  }
  for (const id of A.dedupe([...R.keys(input.before), ...R.keys(input.after)])) {
    const previous = input.before[id]?.row ?? O.none()
    const next = input.after[id]?.row ?? O.none()
    if (!O.makeEquivalence<string>((left, right) => left === right)(previous, next)) touched.push(id)
  }
  return A.sort(A.dedupe(touched), Order.String)
}
