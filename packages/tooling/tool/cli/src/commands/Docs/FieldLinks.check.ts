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
import { fieldIssue } from "./FieldLinks.rules.ts"

/** Where the existing origin fields on non-goal documents lead. */
const nonGoalDestinations = (input: {
  readonly graph: DocumentGraph
  readonly values: ReadonlyArray<Edge.Field>
}): ReadonlyArray<Line> => {
  const paths = A.flatMap(input.values, (edge) =>
    FieldTarget.guards.Resolved(edge.target) &&
    input.graph.documents.pipe(
      HashMap.get(edge.from),
      O.exists((doc) => !O.contains(doc.type, "Goal"))
    )
      ? [edge.target.path]
      : []
  )
  const byPath = A.groupBy(paths, identity)
  return A.map(A.sort(R.keys(byPath), Order.String), (path) =>
    out(`    ${A.length(byPath[path] ?? [])} from non-goal documents to ${path}`)
  )
}

/** Whether another report says this finding: every `decides`, and a `confirms` the confirmations report names. */
const reportedElsewhere = (input: {
  readonly edge: Edge.Field
  readonly confirmationsReported: ReadonlyArray<string>
}): boolean =>
  input.edge.field === "decides" ||
  (input.edge.field === "confirms" && A.contains(input.confirmationsReported, input.edge.from))

/** Whether a finding fails the check: neither a `from` awaiting its inherited migration nor kept legacy prose. */
const failsCheck = (input: { readonly edge: Edge.Field; readonly inherited: HashSet.HashSet<string> }): boolean => {
  const { edge, inherited } = input
  const awaiting =
    edge.field === "from" && HashSet.has(inherited, edge.from) && FieldTarget.guards.WrongKind(edge.target)
  return !awaiting && !FieldTarget.guards.Legacy(edge.target)
}

/**
 * Render the same edge findings in the graph and in the documents check.
 *
 * @category programs
 */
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
      ...A.flatMap(findings, (edge) =>
        reportedElsewhere({ edge, confirmationsReported })
          ? []
          : fieldIssue(edge).pipe(A.fromOption, A.map(check && failsCheck({ edge, inherited }) ? err : out))
      )
    ]
  })
  return yield* emit(identity<Line>)(lines)
})
