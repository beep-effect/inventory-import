/**
 * Project graph-resolved packet and numbered step identifiers into repository-owned outcome units.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as HashMap from "effect/HashMap"
import * as Iterable from "effect/Iterable"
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

// A document of a packet, named by the packet's path.
interface PacketDocument {
  readonly packet: string
  readonly doc: Document
}

// The numbered steps of a goal's PLAN.md, each with its row and the state its status cell holds.
const stepAddresses = (input: PacketDocument & { readonly source: string }): ReadonlyArray<Address> => {
  const { packet, doc, source } = input
  const lines = Str.split(source, "\n")
  const cells = HashMap.fromIterable(A.map(statusCells(source), (one) => [one.line, one.cell] as const))
  return A.map(R.toEntries(doc.steps), ([number, [line]]) => ({
    id: packet + "#" + number,
    kind: "Step",
    parent: O.some(packet),
    row: O.fromUndefinedOr(lines[line - 1]),
    state: cells.pipe(
      HashMap.get(line),
      O.filter(holds),
      O.map((value) => Str.split(value, " ")[0])
    )
  }))
}

// A goal or an exploration itself, with the packet its `from` names and the status its frontmatter writes.
const packetAddress = ({ graph, doc, packet }: PacketDocument & { readonly graph: DocumentGraph }): Address => {
  const path = doc.path
  const origin = A.findFirst(
    graph.edges,
    (edge) =>
      Edge.guards.Field(edge) && edge.from === path && edge.field === "from" && FieldTarget.guards.Resolved(edge.target)
  )
  const state = Frontmatter.guards.Mapping(doc.frontmatter) ? doc.frontmatter.fields.status : undefined
  return {
    id: packet,
    kind: O.contains(doc.type, "Exploration") ? "Exploration" : "Goal",
    parent: O.flatMap(origin, (edge) =>
      Edge.guards.Field(edge) && /^(?:goals|explorations)\//.test(edge.written) ? O.some(edge.written) : O.none()
    ),
    state: typeof state === "string" && Str.isNonEmpty(state) ? O.some(state) : O.none(),
    row: O.none()
  }
}

const addresses = (input: {
  readonly graph: DocumentGraph
  readonly doc: Document
  readonly source: string
}): ReadonlyArray<Address> => {
  const { graph, doc, source } = input
  const packet = /^(?:goals|explorations)\/[^/]+(?=\/)/.exec(doc.path)?.[0]
  if (packet === undefined) return []
  if (O.contains(doc.type, "Plan")) return stepAddresses({ packet, doc, source })
  return [packetAddress({ graph, doc, packet })]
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
  return graph.documents.pipe(
    Iterable.flatMap(([path, doc]) =>
      A.filterMap(
        addresses({ graph, doc, source: sources[path] ?? "" }),
        Filter.fromPredicateOption((address): O.Option<readonly [string, Entry]> => {
          const resolved = resolveIdentifier({ value: address.id, targets: [address.kind], byPath: graph.documents })
          if (!FieldTarget.guards.Resolved(resolved) || resolved.path !== path) return O.none()
          return O.some([
            address.id,
            {
              unit: UnitOfWork.make({
                repository,
                unitKind: kinds[address.kind],
                id: address.id,
                parent: address.parent,
                state: address.state
              }),
              row: address.row
            }
          ])
        })
      )
    ),
    R.fromEntries
  )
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
  const packets = A.filterMap(
    input.paths,
    Filter.fromPredicateOption((path) =>
      O.filter(
        O.fromNullishOr(/^(?:explorations|goals)\/[^/]+(?=\/)/.exec(path)?.[0]),
        (packet) => R.has(input.before, packet) || R.has(input.after, packet)
      )
    )
  )
  const sameRow = O.makeEquivalence<string>((left, right) => left === right)
  const changed = A.filter(
    A.dedupe([...R.keys(input.before), ...R.keys(input.after)]),
    (id) => !sameRow(input.before[id]?.row ?? O.none(), input.after[id]?.row ?? O.none())
  )
  return A.sort(A.dedupe(A.appendAll(packets, changed)), Order.String)
}
