/**
 * Stamp briefings with outcomes and coverage from the same scheduled rebuild.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { Briefing } from "@beep/agent-record-model/Briefing"
import { BriefingEvidence, buildBriefing } from "@beep/agent-record-model/Briefing"
import type { RepositoryName } from "@beep/agent-record-model/Common"

import type { RebuildStopped, ViewStopped } from "./AgentRecordTool.errors.ts"
import { TransferStopped } from "./AgentRecordTool.errors.ts"
import { mergeLinkEvidence } from "./MergeLinks.task.ts"
import { runOutcomeReader } from "./Outcomes.task.ts"

/**
 * Build and publish every subject from the history considered by the merge-link coverage report.
 *
 * @category programs
 */
export const buildRepositoryBriefings = Effect.fn("agents.buildRepositoryBriefings")(function* (
  input: Parameters<typeof mergeLinkEvidence>[0] & {
    readonly unread: (repository: RepositoryName) => number
    readonly publish: (briefing: Briefing) => Effect.Effect<void, RebuildStopped>
  }
): Effect.fn.Return<
  void,
  TransferStopped | ViewStopped | RebuildStopped | PlatformError.PlatformError | S.SchemaError,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const { enrolled, tip, report } = yield* mergeLinkEvidence(input)
  const path = yield* Path.Path
  const raw = yield* runOutcomeReader({
    cwd: path.resolve("."),
    program: "beep-cli",
    args: ["docs", "briefing-evidence", enrolled.repository, "--enrollment", input.file, "--through", tip]
  })
  const evidence = yield* S.decodeEffect(S.fromJsonString(BriefingEvidence))(raw).pipe(
    Effect.mapError(() => TransferStopped.make({ reason: "Could not decode the pinned briefing evidence." }))
  )
  if (evidence.through !== tip)
    return yield* TransferStopped.make({ reason: "Briefing evidence and merge coverage came from different commits." })
  const builtAt = yield* DateTime.now
  const coverage = {
    unreadSessions: input.unread(enrolled.repository),
    unlinkedMerges: report.total - report.witnessed
  }
  yield* Effect.forEach(
    evidence.subjects,
    (subject) =>
      input.publish(
        buildBriefing({
          repository: enrolled.repository,
          subject,
          through: tip,
          builtAt,
          candidates: evidence.candidates,
          coverage
        })
      ),
    { concurrency: 4, discard: true }
  )
})
