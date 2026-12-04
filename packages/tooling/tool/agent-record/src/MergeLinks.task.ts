/**
 * Produce a local session-to-merge coverage report against one pinned first-parent history and Witness generation.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { Link } from "@beep/agent-record-model/Link"
import type { LocalEnrollment } from "@beep/agent-record-model/LocalEnrollment"
import { Merge } from "@beep/agent-record-model/Outcome"
import { PullEvidence } from "@beep/agent-record-model/PullEvidence"

import type { ViewStopped } from "./AgentRecordTool.errors.ts"
import { TransferStopped } from "./AgentRecordTool.errors.ts"
import { sessionMergeLinks } from "./MergeLinks.rules.ts"
import { mainTip, runOutcomeReader } from "./Outcomes.task.ts"
import { repositorySessions } from "./RepositorySessions.task.ts"

/**
 * Read the enrolled history, canonical PR evidence and private sessions; report coverage before emitting any link.
 *
 * @category programs
 */
export const mergeLinks = Effect.fn("agents.links")(function* (input: {
  readonly repository: string
  readonly enrollment: LocalEnrollment
  readonly file: string
  readonly data: string
}): Effect.fn.Return<
  ReadonlyArray<string>,
  TransferStopped | ViewStopped | PlatformError.PlatformError | S.SchemaError,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const enrolled = A.findFirst(input.enrollment.repositories, (row) => row.repository === input.repository)
  if (O.isNone(enrolled)) return yield* TransferStopped.make({ reason: "Repository is outside enrollment." })
  const tip = yield* mainTip(enrolled.value)
  const log = yield* runOutcomeReader({
    cwd: enrolled.value.clones[0],
    program: "git",
    args: ["log", "--first-parent", "--format=%H %cI", tip]
  })
  const raw = yield* runOutcomeReader({
    cwd: path.resolve("."),
    program: "beep-cli",
    args: ["pr", "opener-claims", input.repository, "--enrollment", input.file]
  })
  const pulls = yield* S.decodeEffect(PullEvidence.pipe(S.Array, S.fromJsonString))(raw)
  const bySha = A.groupBy(pulls, (pull): string => pull.merge)
  const observations = yield* Effect.forEach(
    Str.split(log, "\n"),
    (line) => {
      const [sha, mergedAt] = Str.split(line, " ")
      const pull = R.get(bySha, sha).pipe(
        O.filter((rows) => rows.length === 1),
        O.map(A.headNonEmpty)
      )
      return S.decodeUnknownEffect(Merge)({
        kind: "Merge",
        repository: input.repository,
        merge: sha,
        mergedAt,
        checks: []
      }).pipe(
        Effect.map((merge) => ({
          merge,
          headRepository: O.flatMap(pull, (item) => item.headRepository),
          headBranch: O.flatMap(pull, (item) => item.headBranch),
          claims: O.match(pull, { onNone: () => [], onSome: (item) => item.claims })
        }))
      )
    },
    { concurrency: 1 }
  )
  const pointer = path.resolve(input.data, "tables")
  const tables = yield* fs.realPath(pointer)
  const sessions = yield* Effect.scoped(repositorySessions({ tables, repository: input.repository }))
  const current = yield* fs.realPath(pointer)
  if (current !== tables)
    return yield* TransferStopped.make({ reason: "Witness generation changed during the read. Retry the command." })
  const report = sessionMergeLinks({ observations, sessions })
  const links = yield* Effect.forEach(report.links, (link) => S.encodeEffect(S.fromJsonString(Link))(link), {
    concurrency: 1
  })
  return [
    `Coverage: ${report.witnessed}/${report.total} first-parent commits have session Git evidence; ${report.claimedOnly} additional commits have only an opener claim.`,
    ...links
  ]
})
