/**
 * Print a goal packet and evaluate the saved questions over the same corpus as the other document commands.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import type { CheckFailed, RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { emit, err, out } from "../../Report.schema.ts"
import { frozenLogs } from "../Decisions/Decisions.check.ts"
import { FieldTarget, Frontmatter } from "./Corpus.schema.ts"
import { Corpus } from "./Corpus.service.ts"
import { DocumentIdentifier } from "./DocumentType.schema.ts"
import { resolveIdentifier } from "./FieldLinks.rules.ts"
import {
  invalidDecides,
  packetPaths,
  packetProblems,
  productCitations,
  supersededDependencies,
  termUsers,
  unusedTerms
} from "./Questions.rules.ts"
import { KnowledgeQuestion } from "./Questions.schema.ts"

const questions = [
  {
    definition: KnowledgeQuestion.make({
      id: "decides-targets",
      wording: "Every decides target exists and has an allowed kind",
      expectEmpty: true
    }),
    answer: invalidDecides
  },
  {
    definition: KnowledgeQuestion.make({
      id: "active-goal-superseded",
      wording: "No active goal rests on a superseded decision",
      expectEmpty: true
    }),
    answer: supersededDependencies
  },
  {
    definition: KnowledgeQuestion.make({
      id: "product-goal-citations",
      wording: "Which product decisions cite a goal?",
      expectEmpty: false
    }),
    answer: productCitations
  },
  {
    definition: KnowledgeQuestion.make({
      id: "unused-terms",
      wording: "Which terms have no incoming typed relation?",
      expectEmpty: false
    }),
    answer: unusedTerms
  }
]

/**
 * Print growing answers on request; refuse a nonempty invariant during a check.
 *
 * @category programs
 */
export const graphQuestions = Effect.fn("Docs.graphQuestions")(function* (
  check: boolean
): Effect.fn.Return<number, RepoError | CheckFailed, Corpus> {
  const graph = yield* (yield* Corpus).graph
  const lines = A.flatMap(questions, ({ definition, answer }) => {
    if (check && !definition.expectEmpty) return []
    const rows = answer(graph)
    const say = check && definition.expectEmpty && A.isReadonlyArrayNonEmpty(rows) ? err : out
    return [
      say(`question  ${definition.id}: ${definition.wording} (${rows.length} ${rows.length === 1 ? "row" : "rows"})`),
      ...A.map(rows, (row) => say("    " + row))
    ]
  })
  return yield* emit(identity<Line>)(lines)
})

/**
 * Resolve a goal identifier and print the files that belong to its packet.
 *
 * @category programs
 */
export const docsPacket = Effect.fn("Docs.packet")(function* (
  goal: string
): Effect.fn.Return<number, RepoError | CheckFailed, Repo | Corpus> {
  const graph = yield* (yield* Corpus).graph
  const id = S.decodeOption(DocumentIdentifier)(goal)
  const print = emit(identity<Line>)
  if (!O.exists(id, DocumentIdentifier.guards.Goal))
    return yield* print([err(`docs packet: ${goal} is not an existing goal identifier; use goals/<slug>`)])
  const frozen = yield* frozenLogs()
  const problems = packetProblems({ graph, goal, frozen })
  if (A.isReadonlyArrayNonEmpty(problems))
    return yield* print(A.map(problems, (reason) => err("docs packet incomplete: " + reason)))
  if (
    !graph.documents.pipe(
      HashMap.get(goal + "/SPEC.md"),
      O.exists((doc) => O.contains(doc.type, "Goal"))
    )
  )
    return yield* print([err(`docs packet: ${goal} is not an existing goal identifier; use goals/<slug>`)])
  const paths = packetPaths({ graph, goal, frozen })
  const repo = yield* Repo
  // A frozen log outside the corpus has a resolved path but its bytes have not been read.
  const checked = yield* Effect.forEach(
    A.filter(paths, (path) => R.has(frozen, path) && !HashMap.has(graph.documents, path)),
    (path) =>
      repo
        .text(repo.join(repo.root, path))
        .pipe(
          Effect.asVoid,
          Effect.result,
          Effect.map(Result.mapError((cause) => err(`docs packet incomplete: ${path}: ${cause.message}`)))
        ),
    { concurrency: 1 }
  )
  const failures = A.getFailures(checked)
  if (A.isReadonlyArrayNonEmpty(failures)) return yield* print(failures)
  return yield* print(A.map(paths, out))
})

/**
 * Print the documents using a term and its narrower terms.
 *
 * @category programs
 */
export const docsTermLinks = Effect.fn("Docs.termLinks")(function* (
  identifier: string
): Effect.fn.Return<number, RepoError | CheckFailed, Corpus> {
  const graph = yield* (yield* Corpus).graph
  const print = emit(identity<Line>)
  if (!O.exists(S.decodeOption(DocumentIdentifier)(identifier), DocumentIdentifier.guards.Term))
    return yield* print([err(`docs links: ${identifier} is not a term identifier; use terms/<slug>`)])
  const unread = A.map(graph.unread, ({ path, reason }) => `${path}: ${reason}`)
  const unparsed = A.flatMap(graph.documents.pipe(HashMap.values, A.fromIterable), ({ path, frontmatter }) =>
    Frontmatter.guards.Unparsed(frontmatter) ? [`${path}:${frontmatter.line}: ${frontmatter.reason}`] : []
  )
  const incomplete = A.appendAll(unread, unparsed)
  if (A.isReadonlyArrayNonEmpty(incomplete))
    return yield* print(A.map(incomplete, (problem) => err("docs links incomplete: " + problem)))
  const target = resolveIdentifier({ value: identifier, byPath: graph.documents, targets: ["Term"] })
  if (!FieldTarget.guards.Resolved(target))
    return yield* print([err(`docs links: ${identifier} — ${target.reason}; use terms/<slug>`)])
  const users = O.getOrElse(R.get(termUsers(graph), target.path), () => A.empty<string>())
  return yield* print(A.isReadonlyArrayEmpty(users) ? [out(`No document points at ${identifier}.`)] : A.map(users, out))
})
