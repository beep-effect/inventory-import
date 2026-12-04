/**
 * Read the existing agreement judgment for each decision on enrolled main.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Agreement, DecisionOutcome } from "@beep/agent-record-model/Outcome"

import type { RepoError } from "../../Cli.errors.ts"
import type { Repo } from "../../Repo.service.ts"
import { choiceOf } from "../Decisions/Choice.rules.ts"
import { isDecisionFile } from "../Decisions/Decisions.rules.ts"
import { DecisionState, agreementOf } from "../Decisions/Decisions.schema.ts"
import { stateOf } from "../Decisions/Supersession.rules.ts"
import { frontmatterOf } from "./Corpus.rules.ts"
import { Frontmatter } from "./Corpus.schema.ts"
import type { EnrolledHistory } from "./Units.task.ts"
import { enrolledHistory } from "./Units.task.ts"

/**
 * Read decision agreement and the corresponding declared document fields at the pinned commit.
 *
 * @category programs
 */
export const decisionRecords = Effect.fn("docs.decisionRecords")(function* ({
  git,
  merge: through,
  repository
}: EnrolledHistory): Effect.fn.Return<
  ReadonlyArray<{
    readonly outcome: DecisionOutcome
    readonly frontmatter: ReturnType<typeof frontmatterOf>
  }>,
  RepoError
> {
  const tree = yield* git(
    "ls-tree",
    "-rz",
    "--format=%(objectmode)%x09%(path)",
    through,
    "--",
    "decisions",
    "explorations",
    "goals"
  )
  const decisions = A.flatMap(Str.split(tree, "\0"), (entry) => {
    const decision = /^100(?:644|755)\t([\s\S]+)$/.exec(entry)?.[1]
    return decision !== undefined && isDecisionFile(decision) ? [decision] : []
  })
  return yield* Effect.forEach(
    decisions,
    Effect.fnUntraced(function* (decision: string): Effect.fn.Return<
      {
        readonly outcome: DecisionOutcome
        readonly frontmatter: ReturnType<typeof frontmatterOf>
      },
      RepoError
    > {
      const text = yield* git("show", through + ":" + decision)
      const frontmatter = frontmatterOf(text)
      let agreement: Agreement = Agreement.Enum.Unknown
      if (Frontmatter.guards.Mapping(frontmatter)) {
        const fields = frontmatter.fields
        const answered = O.exists(
          stateOf(fields),
          (state) => DecisionState.is.answered(state) || DecisionState.is.superseded(state)
        )
        if (answered) agreement = agreementOf(choiceOf(fields).choice)
      }
      return {
        outcome: DecisionOutcome.make({ kind: "Decision", repository, through, decision, agreement }),
        frontmatter
      }
    }),
    { concurrency: 8 }
  )
})

/**
 * Emit one decision outcome row per regular decision file in the enrolled main tree.
 *
 * @category programs
 */
export const decisionOutcomes = Effect.fn("docs.decisionOutcomes")(function* (input: {
  readonly repository: string
  readonly enrollment: string
}): Effect.fn.Return<ReadonlyArray<string>, RepoError | S.SchemaError, Repo> {
  const history = yield* enrolledHistory({ ...input, merge: O.none() })
  const records = yield* decisionRecords(history)
  return yield* Effect.forEach(records, ({ outcome }) => S.encodeEffect(S.fromJsonString(DecisionOutcome))(outcome), {
    concurrency: 1
  })
})
