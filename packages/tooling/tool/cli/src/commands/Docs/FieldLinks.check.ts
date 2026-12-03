/**
 * Count the targets of each link field and print the reason for every unresolved value.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"

import type { CheckFailed, RepoError } from "../../Cli.errors.ts"
import type { Line } from "../../Report.schema.ts"
import { emit, err, out } from "../../Report.schema.ts"
import type { DocumentGraph } from "./Corpus.schema.ts"
import { Edge, FieldTarget } from "./Corpus.schema.ts"
import { Corpus } from "./Corpus.service.ts"
import { linkFields } from "./DocumentType.schema.ts"

/** Where the existing origin fields on non-goal documents lead. */
const nonGoalDestinations = (input: {
  readonly graph: DocumentGraph
  readonly values: ReadonlyArray<Edge.Field>
}): ReadonlyArray<Line> => {
  const paths = A.flatMap(input.values, (edge) =>
    FieldTarget.guards.Resolved(edge.target) &&
    O.exists(HashMap.get(input.graph.documents, edge.from), (doc) => !O.contains(doc.type, "Goal"))
      ? [edge.target.path]
      : []
  )
  const byPath = A.groupBy(paths, identity)
  return A.map(A.sort(R.keys(byPath), Order.String), (path) =>
    out(`    ${A.length(byPath[path] ?? [])} from non-goal documents to ${path}`)
  )
}

/** Render the same edge findings in the graph and in the documents check. */
export const fieldReport = Effect.fn("Docs.fieldReport")(function* ({
  check,
  inherited = HashSet.empty<string>(),
  confirmationsReported = []
}: {
  readonly check: boolean
  readonly inherited?: HashSet.HashSet<string>
  readonly confirmationsReported?: ReadonlyArray<string>
}): Effect.fn.Return<number, CheckFailed | RepoError, Corpus> {
  const corpus = yield* Corpus
  const graph = yield* corpus.graph
  const edges = A.filter(graph.edges, Edge.guards.Field)
  const lines = A.flatMap(linkFields, (field) => {
    const values = A.filter(edges, (edge) => edge.field === field.name)
    const findings = A.filter(values, (edge) => !FieldTarget.guards.Resolved(edge.target))
    return [
      out(
        `field links  ${field.name}: ${A.length(values)} ${values.length === 1 ? "value" : "values"}, ${A.length(values) - A.length(findings)} resolved`
      ),
      ...(!check && field.name === "from" ? nonGoalDestinations({ graph, values }) : []),
      ...A.flatMap(findings, ({ from, line, written, target }) => {
        if (
          FieldTarget.guards.Resolved(target) ||
          (field.name === "confirms" && A.contains(confirmationsReported, from))
        )
          return []
        const awaiting = field.name === "from" && HashSet.has(inherited, from) && FieldTarget.guards.WrongKind(target)
        const say = check && !awaiting && !FieldTarget.guards.Legacy(target) ? err : out
        return [
          say(`${from}:${line}  ${field.name}: ${written} — ${target.reason}; takes ${A.join(field.targets, " or ")}`)
        ]
      })
    ]
  })
  return yield* emit(identity<Line>)(lines)
})
