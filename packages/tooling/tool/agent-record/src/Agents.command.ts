/**
 * `agents capture`: the coding-agent record on the machine, as commands of the repository's CLI. The one thing not to
 * break: capture takes only the threads that the list of owners gives to the person's own store and writes only to the
 * local outbox; nothing it does leaves the machine.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import type * as Digest from "effect/crypto/Digest"
import type * as SecureRandom from "effect/crypto/SecureRandom"
import type * as HttpClient from "effect/http/HttpClient"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { CandidateStoreFailed } from "@beep/agent-record-model/AgentRecord"
import type { CandidateStoreShape } from "@beep/agent-record-model/CandidateStore"
import { CandidateStore } from "@beep/agent-record-model/CandidateStore"
import type { RepositoryName } from "@beep/agent-record-model/Common"
import { Harness } from "@beep/agent-record-model/Common"
import { loopBar } from "@beep/agent-record-model/LoopProposal"
import { Redactor } from "@beep/agent-record-model/Redactor"
import type { ReplayCandidate } from "@beep/agent-record-model/ReplayCandidate"
import { candidateKey } from "@beep/agent-record-model/ReplayCandidate"
import type { SourceReaderShape } from "@beep/agent-record-model/SourceReader"
import { SourceReader } from "@beep/agent-record-model/SourceReader"
import type { WitnessSession } from "@beep/agent-record-model/Witness"
import { helpTreeCommand } from "@beep/cli-help/Mount"
import { machineSecrets, makeRedactor } from "@beep/redaction/Redaction"

import type {
  LedgerUnreadable,
  PrivateModelsUnreadable,
  RefusalsStopped,
  ViewStopped
} from "./AgentRecordTool.errors.ts"
import {
  CaptureStopped,
  EnrollmentUnreadable,
  OutboxUnwritable,
  RebuildStopped,
  TransferStopped
} from "./AgentRecordTool.errors.ts"
import { briefingReadsCommand } from "./BriefingReads.command.ts"
import { briefingsCommand } from "./Briefings.command.ts"
import { buildRepositoryBriefings } from "./BuildBriefings.task.ts"
import { CaptureSummary, capture, leftOutSentences } from "./Capture.task.ts"
import { makeCodexReader } from "./CodexReader.service.ts"
import { door, example, examples } from "./Door.data.ts"
import { eraseCommand } from "./Erase.command.ts"
import { fingerprintCommand } from "./FingerprintOf.command.ts"
import { makeGrokReader } from "./GrokReader.service.ts"
import { keptEvidenceFolder } from "./KeptEvidence.task.ts"
import { holdRun } from "./Learnt.task.ts"
import { LocalEnrollment } from "./LocalEnrollment.schema.ts"
import { LoopAssessment, assessLoop, loopSpanDays, witnessedLoopCases } from "./LoopProposal.task.ts"
import { loopOpenRefusal, publishLoopProposal } from "./LoopPublication.task.ts"
import { SettlementReader, settlementLines, settlementLive } from "./LoopSettlement.service.ts"
import { workerStore } from "./LoopStore.service.ts"
import { folders, readEnrollment, rebuildMachine, rebuildMachineFlags } from "./MachineRecord.command.ts"
import { mergeLinks } from "./MergeLinks.task.ts"
import { messagesFolder } from "./Messages.task.ts"
import { outcomeRates } from "./OutcomeRates.task.ts"
import { sweep } from "./Outcomes.task.ts"
import { countingAll, leftLines, ownCapture } from "./OwnCapture.task.ts"
import { readOwners } from "./OwnThreads.task.ts"
import { ownersCommand } from "./Owners.command.ts"
import { readPrivateModels } from "./PrivateModels.task.ts"
import { rebuild } from "./Rebuild.task.ts"
import { refusedCommand } from "./Refused.command.ts"
import { heldRefusals, refusalsAtHand } from "./RefusedSessions.task.ts"
import { cutLines, replayCandidates, weeklyReplayCandidates } from "./ReplayCut.task.ts"
import { repositorySessions } from "./RepositorySessions.task.ts"
import { restoreCommand } from "./Restore.command.ts"
import { scheduleCommand } from "./Schedule.command.ts"
import { searchCommand } from "./Search.command.ts"
import { publishSharedRebuild, sharedRebuild, unheldStore } from "./SharedRebuild.task.ts"
import { storedKeysCommand } from "./StoredKeys.command.ts"
import { makeT3CodeReader } from "./T3CodeReader.service.ts"
import { enrollCommand, sendCommand, urlOf } from "./Transfer.command.ts"
import { viewCommand } from "./View.command.ts"
import { commitWeeklyChange, prepareWeeklyProposal } from "./WeeklyLoop.task.ts"

/**
 * `agents capture`.
 *
 * @category programs
 */
export const agentsCaptureCommand = Command.make(
  "capture",
  {
    enrollment: Flag.String("enrollment").pipe(
      Flag.withDescription(
        "The enrollment file, an absolute path: the person and machine, and each repository with its clones (default ~/.config/agent-record/enrollment.json)"
      ),
      Flag.optional
    ),
    data: Flag.String("data").pipe(
      Flag.withDescription(
        "The folder the outbox and the capture ledger are kept in, an absolute path (default ~/.local/share/agent-record)"
      ),
      Flag.optional
    ),
    owners: Flag.String("owners").pipe(
      Flag.withDescription(
        "The list of owners, an absolute path: only threads that it gives to you are captured (default ~/.config/agent-record/owners.json)"
      ),
      Flag.optional
    ),
    projects: Flag.String("projects").pipe(
      Flag.withDescription(
        "A Claude Code projects folder, an absolute path, to read in the place of every one on this machine; give it once for each"
      ),
      Flag.atLeast(0)
    ),
    t3Database: Flag.String("t3-database").pipe(
      Flag.withDescription(
        "Also capture enrolled T3 Code projects from this absolute statev2.sqlite path; it does not leave out the private launcher's threads yet"
      ),
      Flag.optional
    ),
    learnAnew: Flag.Boolean("learn-anew").pipe(
      Flag.withDescription(
        "Go on although threads were captured before and learnt.json, which keeps what was learnt about their owners, is not there. What it said of deleted folders and sessions is then lost"
      ),
      Flag.withDefault(false)
    ),
    codexHome: Flag.String("codex-home").pipe(
      Flag.withDescription("Also capture enrolled Codex threads from this absolute Codex home"),
      Flag.optional
    ),
    grokSessions: Flag.String("grok-sessions").pipe(
      Flag.withDescription("Also capture enrolled Grok Build sessions from this absolute sessions path"),
      Flag.optional
    )
  },
  Effect.fnUntraced(function* (
    args
  ): Effect.fn.Return<
    void,
    | Config.ConfigError
    | ConfigProvider.SourceError
    | CaptureStopped
    | EnrollmentUnreadable
    | PrivateModelsUnreadable
    | LedgerUnreadable
    | OutboxUnwritable
    | RefusalsStopped
    | ViewStopped
    | PlatformError.PlatformError,
    FileSystem.FileSystem | Path.Path | Digest.Digest | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
  > {
    const where = yield* folders({ ...args, projects: O.none() })
    const enrollment = yield* readEnrollment(where.enrollment)
    const models = yield* readPrivateModels(where.enrollment)
    const path = yield* Path.Path
    if (O.exists(args.t3Database, (file) => !path.isAbsolute(file)))
      return yield* CaptureStopped.make({ reason: "Give an absolute --t3-database path." })
    if (O.exists(args.codexHome, (directory) => !path.isAbsolute(directory)))
      return yield* CaptureStopped.make({ reason: "Give an absolute --codex-home path." })
    if (O.exists(args.grokSessions, (directory) => !path.isAbsolute(directory)))
      return yield* CaptureStopped.make({ reason: "Give an absolute --grok-sessions path." })
    const held = yield* pipe(O.fromUndefinedOr(enrollment.worker), O.map(heldRefusals), Effect.transposeOption)
    const refused = held.pipe(O.flatten, O.match({ onNone: () => ({ entries: [] }), onSome: (copy) => copy.list }))
    const home = yield* Config.String("HOME")
    const list = yield* args.owners.pipe(
      O.getOrElse(() => path.join(home, ".config", "agent-record", "owners.json")),
      readOwners
    )
    const { stillHeld } = yield* holdRun(where.data)
    const own = yield* ownCapture({
      home,
      data: where.data,
      enrollment,
      list,
      models,
      refused,
      chosen: args.projects,
      mayLearnAnew: args.learnAnew,
      stillHeld
    }).pipe(Effect.catchTag("SourceUnreadable", (error) => Effect.fail(CaptureStopped.make({ reason: error.message }))))
    const claude = own.reader
    const t3 = O.map(args.t3Database, (database) => makeT3CodeReader({ database, enrollment }))
    const codex = yield* O.match(args.codexHome, {
      onNone: () => Effect.succeedNone,
      onSome: (directory) => makeCodexReader({ directory, enrollment }).pipe(Effect.asSome)
    })
    const grok = yield* O.match(args.grokSessions, {
      onNone: () => Effect.succeedNone,
      onSome: (sessions) => makeGrokReader({ sessions, enrollment }).pipe(Effect.asSome)
    })
    const readers = [claude, ...O.toArray(t3), ...O.toArray(codex), ...O.toArray(grok)]
    const readerFor = Harness.matchOrElse(
      {
        T3Code: () => O.getOrElse(t3, () => claude),
        Codex: () => O.getOrElse(codex, () => claude),
        Grok: () => O.getOrElse(grok, () => claude)
      },
      () => claude
    )
    const sources: SourceReaderShape["sources"] = (current) =>
      Effect.forEach(readers, (reader) => reader.sources(current), { concurrency: 1 }).pipe(Effect.map(A.flatten))
    const files: SourceReaderShape["files"] = (source) => readerFor(source.harness).files(source)
    const read: SourceReaderShape["read"] = (request) => readerFor(request.source.harness).read(request)
    const reader = SourceReader.of({ sources, files, read })
    const secrets = yield* machineSecrets
    const left = leftLines(own)
    const isIdle = A.isReadonlyArrayEmpty(own.plan.sources) && readers.length === 1
    if (isIdle) {
      yield* own.note
      yield* Console.log(
        A.join(["No thread of yours is due, so nothing was captured.", ...leftOutSentences(own.read)], " ")
      )
      return yield* Effect.forEach(left, (line) => Console.log(line), { discard: true, concurrency: 1 })
    }
    // It also clears what a run that was cut short left, which must not be another run's work.
    yield* stillHeld
    const mayKeep = Effect.mapError(stillHeld, ({ reason }) => OutboxUnwritable.make({ file: where.data, reason }))
    const summary = yield* capture({ enrollment, data: where.data, refused, mayKeep }).pipe(
      Effect.provideService(SourceReader, reader),
      Effect.provideService(Redactor, makeRedactor({ machineSecrets: secrets })),
      Effect.catchTag("SourceUnreadable", (error) => Effect.fail(CaptureStopped.make({ reason: error.message })))
    )
    yield* own.note
    yield* Console.log(CaptureSummary.sentence(countingAll(own)(summary)))
    yield* Effect.forEach([...left, ...summary.unread], (line) => Console.log(line), { discard: true, concurrency: 1 })
  }, Effect.scoped)
).pipe(
  Command.withDescription(
    "Capture your own Claude Code threads that are due, by the list of owners, and optional T3 Code, Codex and Grok Build records into the local outbox with every secret replaced and counted, and a receipt for each source. Nothing leaves the machine"
  ),
  examples([
    { does: "Captures what is new since the last run into ~/.local/share/agent-record/outbox" },
    {
      words: "--enrollment /home/me/enrollment.json --data /home/me/record",
      does: "Captures with an enrollment file and a data folder of your own"
    }
  ])
)

const rebuildCommand = Command.make(
  "rebuild",
  {
    data: Flag.String("data").pipe(Flag.withDescription("Rebuild only a local capture directory"), Flag.optional),
    worker: Flag.String("worker").pipe(
      Flag.withDescription("Shared ingest Worker origin (default AGENT_RECORD_WORKER)"),
      Flag.optional
    )
  },
  ({ data, worker }) => {
    if (O.isSome(data) && O.isSome(worker))
      return Effect.fail(RebuildStopped.make({ reason: "Choose either --worker or --data." }))
    const action = O.isSome(data)
      ? rebuild({ data: data.value })
      : O.match(worker, {
          onNone: (): Effect.Effect<string, Config.ConfigError> => Config.String("AGENT_RECORD_WORKER"),
          onSome: Effect.succeed
        }).pipe(Effect.flatMap(urlOf), Effect.flatMap(sharedRebuild))
    return action.pipe(Effect.scoped, Effect.flatMap(Console.log))
  }
).pipe(
  Command.withDescription(
    "Rebuild date-partitioned Witness tables through the Worker using AGENT_RECORD_REBUILD and report unread records; --data rebuilds a local capture directory"
  ),
  example({
    words: "--data /home/me/record",
    does: "Reads both capture queues and replaces the Witness tables in /home/me/record/tables"
  })
)

const outcomesCommand = Command.make(
  "outcomes",
  rebuildMachineFlags,
  Effect.fnUntraced(function* (args): Effect.fn.Return<
    void,
    Config.ConfigError | PlatformError.PlatformError | S.SchemaError | TransferStopped | EnrollmentUnreadable,
    FileSystem.FileSystem | Path.Path | HttpClient.HttpClient | ChildProcessSpawner.ChildProcessSpawner
  > {
    const { enrollment, url } = yield* rebuildMachine(args)
    const summary = yield* sweep({ enrollment, url })
    yield* Console.log(summary)
  })
).pipe(
  Command.withDescription(
    "Record new first-parent main commits, their pull requests and checks for enrolled repositories"
  ),
  example({ does: "Resumes from each repository's saved outcome checkpoint" })
)

const mergeReportArgs = {
  repository: Argument.String("repository").pipe(Argument.withDescription("An enrolled GitHub owner/name")),
  enrollment: Flag.String("enrollment").pipe(Flag.withDescription("The local enrollment file"), Flag.optional),
  data: Flag.String("data").pipe(Flag.withDescription("The local rebuilt record directory"), Flag.optional)
}

const buildBriefingsCommand = Command.make(
  "build-briefings",
  rebuildMachineFlags,
  Effect.fnUntraced(function* (
    args
  ): Effect.fn.Return<
    void,
    | Config.ConfigError
    | EnrollmentUnreadable
    | TransferStopped
    | RebuildStopped
    | RefusalsStopped
    | ViewStopped
    | S.SchemaError
    | PlatformError.PlatformError,
    | FileSystem.FileSystem
    | Path.Path
    | ChildProcessSpawner.ChildProcessSpawner
    | Scope.Scope
    | HttpClient.HttpClient
    | Digest.Digest
    | SecureRandom.SecureRandom
  > {
    const { file, data: directory, enrollment, url } = yield* rebuildMachine(args)
    const kept = yield* keptEvidenceFolder(url)
    const messages = yield* messagesFolder(url)
    const refused = yield* refusalsAtHand(url)
    const unheld = yield* unheldStore(url)
    const publication = yield* publishSharedRebuild({
      url,
      kept,
      messages,
      refused,
      unheld,
      local: { directory, repositories: A.map(enrollment.repositories, (row) => row.repository) },
      build: ({ data, unread, publish }) =>
        Effect.forEach(
          enrollment.repositories,
          ({ repository }) => buildRepositoryBriefings({ file, data, enrollment, repository, unread, publish }),
          { concurrency: 1, discard: true }
        )
    })
    yield* Console.log(`Published Witness generation ${publication.generation} with private briefings.`)
  }, Effect.scoped)
).pipe(
  Command.withDescription("Build private package and skill briefings as part of a new shared Witness generation."),
  example({ does: "Rebuilds from private evidence and publishes briefings for the enrolled repositories" })
)

const mergeReportInput = Effect.fn("agents.mergeReportInput")(function* (args: {
  readonly repository: string
  readonly enrollment: O.Option<string>
  readonly data: O.Option<string>
}): Effect.fn.Return<
  Parameters<typeof mergeLinks>[0],
  Config.ConfigError | EnrollmentUnreadable,
  FileSystem.FileSystem | Path.Path
> {
  const where = yield* folders({ enrollment: args.enrollment, data: args.data, projects: O.none() })
  const enrollment = yield* readEnrollment(where.enrollment)
  return { repository: args.repository, enrollment, file: where.enrollment, data: where.data }
})

const linksCommand = Command.make("links", mergeReportArgs, (args) =>
  mergeReportInput(args).pipe(
    Effect.flatMap(mergeLinks),
    Effect.flatMap((lines) => Effect.forEach(lines, (line) => Console.log(line), { discard: true, concurrency: 1 }))
  )
).pipe(
  Command.withDescription(
    "Print private session-to-merge coverage first, followed by each link with its evidence and confidence."
  ),
  example({
    words: "octocat/example",
    does: "Reads an enrolled repository and local Witness tables to report coverage"
  })
)

const ratesCommand = Command.make("rates", mergeReportArgs, (args) =>
  mergeReportInput(args).pipe(Effect.flatMap(outcomeRates))
).pipe(
  Command.withDescription(
    "Print private coverage and separate thirty-day rework and red-main rates by recorded Claude Code model and effort"
  ),
  example({
    words: "octocat/example",
    does: "Reports separate rates with judged and unknown counts from an enrolled repository and local Witness tables"
  })
)

const settlementCommand = Command.make(
  "loop-settle",
  { repository: mergeReportArgs.repository, enrollment: mergeReportArgs.enrollment },
  Effect.fnUntraced(function* (args): Effect.fn.Return<
    void,
    Config.ConfigError | EnrollmentUnreadable | TransferStopped | PlatformError.PlatformError | S.SchemaError,
    SettlementReader | FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
  > {
    const reader = yield* SettlementReader
    const input = yield* mergeReportInput({ ...args, data: O.none() })
    const rows = yield* reader.read(input)
    yield* Effect.forEach(settlementLines(rows), (line) => Console.log(line), { discard: true, concurrency: 1 })
  })
).pipe(
  Command.provide(settlementLive),
  Command.withDescription(
    "Read labelled loop proposals for an enrolled repository. After the stated date and thirty days from merge, report each proposal's own rework, revert and red-main marks with unknown counts."
  ),
  example({ words: "octocat/example", does: "Shows the predictions and outcomes of the repository's loop proposals" })
)

const loopWorkerFlag = Flag.String("worker").pipe(
  Flag.withDescription("The ingest Worker origin (default the enrollment's, then AGENT_RECORD_WORKER)"),
  Flag.optional
)

const openLoopStore = Effect.fn("agents.openLoopStore")(function* (input: {
  readonly enrollment: LocalEnrollment
  readonly worker: O.Option<string>
}): Effect.fn.Return<CandidateStoreShape, Config.ConfigError | TransferStopped, HttpClient.HttpClient> {
  const { enrollment, worker } = input
  const origin = O.getOrUndefined(worker) ?? enrollment.worker ?? (yield* Config.String("AGENT_RECORD_WORKER"))
  const url = yield* urlOf(origin)
  const credential = yield* Config.Redacted("AGENT_LOOP")
  return yield* workerStore({ url, credential })
})

const replayCandidatesCommand = Command.make(
  "replay-candidates",
  {
    ...mergeReportArgs,
    worker: loopWorkerFlag
  },
  Effect.fnUntraced(function* (args): Effect.fn.Return<
    void,
    | Config.ConfigError
    | EnrollmentUnreadable
    | TransferStopped
    | ViewStopped
    | PlatformError.PlatformError
    | S.SchemaError
    | CandidateStoreFailed,
    FileSystem.FileSystem | Path.Path | HttpClient.HttpClient | ChildProcessSpawner.ChildProcessSpawner | Digest.Digest
  > {
    const input = yield* mergeReportInput(args)
    const store = yield* openLoopStore({ enrollment: input.enrollment, worker: args.worker })
    const summary = yield* replayCandidates(input).pipe(Effect.provideService(CandidateStore, store))
    yield* Effect.forEach(cutLines(summary), (line) => Console.log(line), { discard: true, concurrency: 1 })
  })
).pipe(
  Command.withDescription(
    "Cut a replay candidate from each session linked to a merge the outcomes mark reworked or reverted, and keep it on the loop's prefix of the private bucket with AGENT_LOOP. Prints the sessions read, the candidates written, and each merge it could not judge or cut, with the reason"
  ),
  example({
    words: "octocat/example",
    does: "Reads the enrolled repository and the local record, and writes only what is not stored yet"
  })
)

const enrolledLoopRepository = (input: { readonly repository: string; readonly enrollment: LocalEnrollment }) =>
  A.findFirst(input.enrollment.repositories, (row) => row.repository === input.repository).pipe(
    O.map((row) => row.repository),
    Effect.fromOption(() => TransferStopped.make({ reason: "Repository is outside enrollment." }))
  )

const readLoopRecord = Effect.fn("agents.readLoopRecord")(function* (input: {
  readonly data: string
  readonly repository: RepositoryName
  readonly store: CandidateStoreShape
}): Effect.fn.Return<
  {
    readonly sessions: ReadonlyArray<WitnessSession>
    readonly candidates: ReadonlyArray<ReplayCandidate>
  },
  PlatformError.PlatformError | TransferStopped | ViewStopped,
  FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { data, repository, store } = input
  const refused = (reason: string) => () => TransferStopped.make({ reason })
  const pointer = path.resolve(data, "tables")
  const tables = yield* fs.realPath(pointer)
  const sessions = yield* Effect.scoped(repositorySessions({ tables, repository }))
  const keys = yield* store.keys(repository).pipe(Effect.mapError(refused("Could not list private replay candidates.")))
  const candidates = yield* Effect.forEach(
    A.dedupe(keys),
    (key) =>
      store.get(key).pipe(
        Effect.mapBoth({
          onSuccess: O.filter((candidate) => candidateKey(candidate) === key),
          onFailure: refused("Could not read a private replay candidate.")
        })
      ),
    { concurrency: 4 }
  ).pipe(Effect.map(A.getSomes))
  if ((yield* fs.realPath(pointer)) !== tables)
    return yield* TransferStopped.make({ reason: "Witness generation changed during the read. Retry the command." })
  return { sessions, candidates }
})

const readLoopAssessment = Effect.fn("agents.readLoopAssessment")(function* (
  file: string
): Effect.fn.Return<LoopAssessment, TransferStopped, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  return yield* fs.readFileString(file).pipe(
    Effect.flatMap(LoopAssessment.FromJson.decodeEffect),
    Effect.mapError(() => TransferStopped.make({ reason: "Could not read the private loop assessment." }))
  )
})

const reportLoopCounts = (result: ReturnType<typeof assessLoop>) =>
  Console.log(
    `Read ${result.sessionsRead} sessions and ${result.candidatesRead} replay candidates. Pattern: ${result.reworked} reworked, ${result.reverted} reverted, ${result.spanDays} days. Sessions not judged: ${result.notJudged}.`
  )

const loopProposalCommand = Command.make(
  "loop-proposal",
  {
    ...mergeReportArgs,
    assessment: Flag.String("assessment").pipe(
      Flag.withDescription("Private JSON file of assessed replay cases and the prepared change")
    ),
    worker: loopWorkerFlag,
    publish: Flag.Boolean("publish").pipe(
      Flag.withDescription("Push the verified proposal commit and open its labelled pull request"),
      Flag.withDefault(false)
    )
  },
  Effect.fnUntraced(function* (args): Effect.fn.Return<
    void,
    Config.ConfigError | EnrollmentUnreadable | PlatformError.PlatformError | TransferStopped | ViewStopped,
    FileSystem.FileSystem | Path.Path | HttpClient.HttpClient | ChildProcessSpawner.ChildProcessSpawner
  > {
    const path = yield* Path.Path
    const cwd = path.resolve(".")
    const input = yield* mergeReportInput(args)
    const repository = yield* enrolledLoopRepository(input)
    const occupied = yield* args.publish ? loopOpenRefusal({ cwd, target: repository }) : Effect.succeedNone
    if (O.isSome(occupied)) return yield* Console.log(occupied.value)
    const store = yield* openLoopStore({ enrollment: input.enrollment, worker: args.worker })
    const assessment = yield* readLoopAssessment(args.assessment)
    const { sessions, candidates } = yield* readLoopRecord({ data: input.data, repository, store })
    const now = yield* DateTime.now
    const result = assessLoop({ repository, sessions, candidates, assessment, now })
    yield* reportLoopCounts(result)
    if (O.isNone(result.proposal))
      return yield* Console.log("No valid proposal meets the evidence bar. This run opens none.")
    if (!args.publish) return yield* Console.log("The proposal clears the evidence bar. This run opens none.")
    yield* publishLoopProposal({ cwd, proposal: result.proposal.value, candidates }).pipe(Effect.flatMap(Console.log))
  })
).pipe(
  Command.withDescription(
    "Count private replay cases of one assessed pattern against current Witness records and optionally publish the one checked change."
  ),
  example({
    words: "octocat/example --assessment /private/assessment.json",
    does: "Prints the pattern's counts and the days it spans"
  })
)

const publishAssessedLoop = Effect.fn("agents.publishAssessedLoop")(function* (input: {
  readonly checkout: string
  readonly file: string
  readonly data: string
  readonly repository: RepositoryName
  readonly store: CandidateStoreShape
}): Effect.fn.Return<
  void,
  Config.ConfigError | PlatformError.PlatformError | TransferStopped | ViewStopped,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const assessment = yield* readLoopAssessment(input.file)
  const { sessions, candidates } = yield* readLoopRecord(input)
  const now = yield* DateTime.now
  const result = assessLoop({ repository: input.repository, sessions, candidates, assessment, now })
  yield* reportLoopCounts(result)
  if (O.isNone(result.proposal))
    return yield* Console.log("No valid proposal meets the evidence bar. This run opens none.")
  yield* commitWeeklyChange({ checkout: input.checkout, file: result.proposal.value.path })
  yield* publishLoopProposal({ cwd: input.checkout, proposal: result.proposal.value, candidates }).pipe(
    Effect.flatMap(Console.log)
  )
})

const weeklyLoopCommand = Command.make(
  "loop-weekly",
  { ...mergeReportArgs, worker: loopWorkerFlag },
  Effect.fnUntraced(function* (
    args
  ): Effect.fn.Return<
    void,
    | Config.ConfigError
    | EnrollmentUnreadable
    | PlatformError.PlatformError
    | S.SchemaError
    | CandidateStoreFailed
    | TransferStopped
    | ViewStopped,
    | FileSystem.FileSystem
    | Path.Path
    | HttpClient.HttpClient
    | ChildProcessSpawner.ChildProcessSpawner
    | Scope.Scope
    | Digest.Digest
  > {
    const path = yield* Path.Path
    const input = yield* mergeReportInput(args)
    const repository = yield* enrolledLoopRepository(input)
    const occupied = yield* loopOpenRefusal({ cwd: path.resolve("."), target: repository })
    if (O.isSome(occupied)) return yield* Console.log(occupied.value)
    const store = yield* openLoopStore({ enrollment: input.enrollment, worker: args.worker })
    const stored = yield* store
      .keys(repository)
      .pipe(Effect.mapError(() => TransferStopped.make({ reason: "The Worker did not verify the loop credential." })))
    const cut = yield* weeklyReplayCandidates({ ...input, stored }).pipe(Effect.provideService(CandidateStore, store))
    if (P.isString(cut)) return yield* Console.log(cut)
    yield* Effect.forEach(cutLines(cut), Console.log, { discard: true, concurrency: 1 })
    const record = { data: input.data, repository, store }
    const { sessions, candidates } = yield* readLoopRecord(record)
    const now = yield* DateTime.now
    const { witnessed } = witnessedLoopCases({ repository, sessions, candidates, now })
    const spanDays = pipe(
      witnessed,
      A.map((row) => row.startedAt),
      loopSpanDays
    )
    if (witnessed.length < loopBar.cases || spanDays < loopBar.spanDays)
      return yield* Console.log(`Usable replay cases: ${witnessed.length} over ${spanDays} days. This run opens none.`)
    const prepared = yield* prepareWeeklyProposal(witnessed)
    if (O.isNone(prepared)) return yield* Console.log("The private review prepared no proposal.")
    yield* publishAssessedLoop({ ...record, ...prepared.value })
  }, Effect.scoped)
).pipe(
  Command.withDescription(
    "Run the weekly private review for an enrolled repository and publish a qualifying proposal."
  ),
  example({
    words: "beep-effect/inventory-import",
    does: "Runs one private review with the loop credential and opens at most one proposal"
  })
)

/**
 * The agent record's CLI, `bun run beep agents`.
 *
 * @category programs
 */
export const agentsCommand = Command.make("agents").pipe(
  Command.withDescription("Enroll a machine, schedule capture and delivery, and rebuild the coding-agent record"),
  example({ words: "--help", does: "Lists the agents commands" }),
  Command.withSubcommands(
    A.make(
      agentsCaptureCommand,
      ownersCommand,
      enrollCommand,
      sendCommand,
      rebuildCommand,
      eraseCommand,
      fingerprintCommand,
      refusedCommand,
      restoreCommand,
      searchCommand,
      storedKeysCommand,
      viewCommand,
      briefingsCommand,
      briefingReadsCommand,
      buildBriefingsCommand,
      scheduleCommand,
      outcomesCommand,
      linksCommand,
      ratesCommand,
      replayCandidatesCommand,
      loopProposalCommand,
      settlementCommand,
      weeklyLoopCommand,
      helpTreeCommand({ root: (): Command.Command.Any => agentsCommand, door })
    )
  )
)
