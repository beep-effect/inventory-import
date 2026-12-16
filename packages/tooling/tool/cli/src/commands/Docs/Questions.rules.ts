/**
 * Read a goal's packet and the answers to document questions from the decoded corpus.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { isDecisionFile } from "../Decisions/Decisions.rules.ts"
import type { Frozen } from "../Decisions/Decisions.schema.ts"
import type { Document, DocumentGraph } from "./Corpus.schema.ts"
import { Edge, FieldTarget, Frontmatter, LinkTarget } from "./Corpus.schema.ts"
import { isTermFile } from "./DocumentType.schema.ts"
import { fieldIssue } from "./FieldLinks.rules.ts"

const documentsOf = (graph: DocumentGraph): ReadonlyArray<Document> =>
  graph.documents.pipe(HashMap.values, A.fromIterable)

const sorted = (paths: ReadonlyArray<string>) => A.sort(A.dedupe(paths), Order.String)

const isDecision = (doc: Document) => O.contains(doc.type, "Decision") && isDecisionFile(doc.path)

const goalFolder = (path: string): O.Option<string> =>
  O.flatMap(Str.match(/^(goals\/[^/]+)(?:\/|$)/)(path), (match) => A.get(match, 1))

const hasValue = (input: { readonly doc: Document; readonly key: string; readonly value: string }) =>
  Frontmatter.guards.Mapping(input.doc.frontmatter) && input.doc.frontmatter.fields[input.key] === input.value

const principalFile = (path: string) => /^goals\/[^/]+\/(?:PLAN|SPEC)\.md$/.test(path)

const targetGoal = (edge: Edge.Field): O.Option<string> =>
  edge.field === "decides" && FieldTarget.guards.Resolved(edge.target) && principalFile(edge.target.path)
    ? goalFolder(edge.target.path)
    : O.none()

/**
 * Own documents, typed decisions, and frozen logs cited by the goal's specification or plan.
 *
 * @category getters
 */
export const packetPaths = (input: {
  readonly graph: DocumentGraph
  readonly goal: string
  readonly frozen: Frozen
}): ReadonlyArray<string> => {
  const { graph, goal, frozen } = input
  const own = A.filter(documentsOf(graph), (doc) => Str.startsWith(goal + "/")(doc.path))
  const logs = A.flatMap(own, (doc) =>
    !principalFile(doc.path)
      ? []
      : A.flatMap(doc.links, ({ target }) =>
          LinkTarget.isAnyOf(["Document", "File"])(target) && R.has(frozen, target.path) ? [target.path] : []
        )
  )
  const external = A.flatMap(graph.edges, (edge) =>
    Edge.guards.Field(edge) &&
    O.contains(targetGoal(edge), goal) &&
    graph.documents.pipe(HashMap.get(edge.from), O.exists(isDecision))
      ? [edge.from]
      : []
  )
  return sorted([...A.map(own, (doc) => doc.path), ...logs, ...external])
}

/**
 * Sources whose unreadable contents leave the requested packet incomplete.
 *
 * @category getters
 */
export const packetProblems = (input: {
  readonly graph: DocumentGraph
  readonly goal: string
  readonly frozen: Frozen
}): ReadonlyArray<string> => {
  const { graph, goal, frozen } = input
  const relevant = (path: string) => Str.startsWith(goal + "/")(path) || isDecisionFile(path)
  const unread = A.flatMap(graph.unread, (doc) => (relevant(doc.path) ? [`${doc.path}: ${doc.reason}`] : []))
  const malformed = A.flatMap(documentsOf(graph), (doc) =>
    isDecisionFile(doc.path) && !Frontmatter.guards.Mapping(doc.frontmatter)
      ? [`${doc.path}: cannot read decision metadata`]
      : []
  )
  const missingLogs = A.flatMap(documentsOf(graph), (doc) =>
    Str.startsWith(goal + "/")(doc.path) && principalFile(doc.path)
      ? A.flatMap(doc.links, ({ target }) =>
          LinkTarget.guards.Missing(target) && R.has(frozen, target.path)
            ? [`${doc.path}: cited log ${target.path} is missing`]
            : []
        )
      : []
  )
  return sorted([...unread, ...malformed, ...missingLogs])
}

/**
 * Explicit citations in an active goal’s specification or plan to a superseded decision.
 *
 * @category getters
 */
export const supersededDependencies = (graph: DocumentGraph): ReadonlyArray<string> => {
  const superseded = (path: string) =>
    graph.documents.pipe(
      HashMap.get(path),
      O.exists((doc) => isDecision(doc) && hasValue({ doc, key: "state", value: "superseded" }))
    )
  const active = (goal: string) =>
    graph.documents.pipe(
      HashMap.get(goal + "/SPEC.md"),
      O.exists((doc) => O.contains(doc.type, "Goal") && hasValue({ doc, key: "status", value: "active" }))
    )
  return sorted(
    A.flatMap(graph.edges, (edge) =>
      Edge.guards.Body(edge) &&
      principalFile(edge.from) &&
      superseded(edge.to) &&
      O.exists(goalFolder(edge.from), active)
        ? [`${edge.from}:${edge.line} cites superseded decision ${edge.to}`]
        : []
    )
  )
}

/**
 * Root product decisions whose body cites an existing goal or a file in it.
 *
 * @category getters
 */
export const productCitations = (graph: DocumentGraph): ReadonlyArray<string> =>
  sorted(
    A.flatMap(documentsOf(graph), (doc) => {
      if (!/^decisions\/[^/]+\.md$/.test(doc.path) || !isDecision(doc)) return []
      const goals = sorted(
        A.flatMap(doc.links, ({ target }) => {
          if (!LinkTarget.isAnyOf(["Document", "File"])(target)) return []
          return goalFolder(target.path).pipe(
            O.filter((goal) =>
              graph.documents.pipe(
                HashMap.get(goal + "/SPEC.md"),
                O.exists((spec) => O.contains(spec.type, "Goal"))
              )
            ),
            A.fromOption
          )
        })
      )
      return A.isReadonlyArrayEmpty(goals) ? [] : [`${doc.path} cites ${A.join(goals, ", ")}`]
    })
  )

/**
 * The same refusal wording as the other checked link fields.
 *
 * @category getters
 */
export const invalidDecides = (graph: DocumentGraph): ReadonlyArray<string> =>
  sorted(
    A.flatMap(graph.edges, (edge) => {
      if (!Edge.guards.Field(edge) || edge.field !== "decides") return []
      if (FieldTarget.guards.Resolved(edge.target) && Str.startsWith(edge.written + "/")(edge.from))
        return [
          `${edge.from}:${edge.line}  decides: ${edge.written} — its folder already places this decision in that packet`
        ]
      return A.fromOption(fieldIssue(edge))
    })
  )

/**
 * Distinct source paths of each term's resolved document uses and narrower terms.
 *
 * @category getters
 */
export const termUsers = (
  graph: DocumentGraph
): Readonly<R.ReadonlyRecord.GroupByResult<string, A.NonEmptyReadonlyArray<string>>> => {
  const uses = A.flatMap(graph.edges, (edge) =>
    Edge.guards.Field(edge) &&
    (edge.field === "terms" || (edge.field === "broader" && isTermFile(edge.from))) &&
    FieldTarget.guards.Resolved(edge.target)
      ? [{ term: edge.target.path, source: edge.from }]
      : []
  )
  return R.map(
    A.groupBy(uses, (use) => use.term),
    (group) => A.sort(A.dedupe(A.map(group, (use) => use.source)), Order.String)
  )
}

/**
 * Terms without an incoming typed relation, in path order.
 *
 * @category getters
 */
export const unusedTerms = (graph: DocumentGraph): ReadonlyArray<string> => {
  const users = termUsers(graph)
  return sorted(
    A.flatMap(documentsOf(graph), (doc) =>
      O.contains(doc.type, "Term") && isTermFile(doc.path) && !R.has(users, doc.path) ? [doc.path] : []
    )
  )
}
