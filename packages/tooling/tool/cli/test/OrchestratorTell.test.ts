/**
 * The orchestrator's tell: the lines that refused are cut from a job's log, a red job is told once and only while it
 * is recent, a pass reads a bounded number of logs, the owner is the one `orchestrator route` finds, and only the
 * holder's machine tells.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Ref from "effect/Ref"
import * as Schedule from "effect/Schedule"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import { RepoError } from "../src/Cli.errors.ts"
import type { RepoShape, RunOptions } from "../src/Repo.service.ts"
import { Repo } from "../src/Repo.service.ts"
import { CoreQuota } from "../src/commands/Ci/CensusQuota.schema.ts"
import { RegisterUnit, RoleHolder, RoleRecord, RoleTip } from "../src/commands/Orchestrator/Role.schema.ts"
import type { RoleStoreShape } from "../src/commands/Orchestrator/RoleStore.service.ts"
import { RoleStore } from "../src/commands/Orchestrator/RoleStore.service.ts"
import {
  TELL_CORE_FLOOR,
  TELL_KEEP_HOURS,
  TELL_LINES,
  TELL_LOG_READS,
  namesNoPlace,
  newJobs,
  readsAllowed,
  recordAfter,
  refusalLines,
  tellLines,
  toldJobOf
} from "../src/commands/Orchestrator/Tell.rules.ts"
import {
  FailedJob,
  JobAnnotation,
  OrchestratorTell,
  TellDelivery,
  TellPull,
  ToldEntry
} from "../src/commands/Orchestrator/Tell.schema.ts"
import { orchestratorTell } from "../src/commands/Orchestrator/Tell.task.ts"
import { TellGitHub } from "../src/commands/Orchestrator/TellGitHub.service.ts"
import { TELL_LOOKUP_LIMIT } from "../src/commands/Orchestrator/TellLookup.task.ts"
import type { ThreadSendShape } from "../src/commands/Orchestrator/ThreadSend.service.ts"
import { ThreadSend } from "../src/commands/Orchestrator/ThreadSend.service.ts"
import { ThreadStart } from "../src/commands/Orchestrator/ThreadStart.service.ts"
import type { ToldRecordShape } from "../src/commands/Orchestrator/ToldRecord.service.ts"
import { ToldRecord } from "../src/commands/Orchestrator/ToldRecord.service.ts"
import { ThreadSendFailed } from "../src/commands/Orchestrator/Wake.errors.ts"
import { ThreadPost } from "../src/commands/Orchestrator/Wake.schema.ts"
import { MergeGitHub } from "../src/commands/Pr/MergeGitHub.service.ts"
import { MergeTarget } from "../src/commands/Pr/PrMerge.schema.ts"
import { renderFooter } from "../src/commands/Pr/Provenance.rules.ts"
import { Footer, Session, SessionFacts, SessionHelper } from "../src/commands/Pr/Provenance.schema.ts"
import buildLog from "./fixtures/TellBuildLog.fixture.json" with { type: "json" }
import fallowLog from "./fixtures/TellFallowLog.fixture.json" with { type: "json" }
import { archivedOnly } from "./support/threads.ts"
import { inTree } from "./support/tree.ts"

const now = DateTime.makeUnsafe("2026-12-10T12:00:00Z")

const currentHead = "62821d867c5720dae16e48f3ee50a5cf16ae6c79"

const ciFile = ".github/workflows/ci.yml"

/** A job of `ci.yml` that ended red on pull request `pull` some minutes before noon. */
const failedJob = (ask: {
  readonly pull: number
  readonly jobId: number
  readonly minutesAgo: number
  readonly file: string
}): FailedJob =>
  FailedJob.make({
    pull: ask.pull,
    head: currentHead,
    workflow: "CI",
    file: ask.file,
    runId: 9000 + ask.jobId,
    jobId: ask.jobId,
    job: "The root laws",
    endedAt: DateTime.subtract(now, { minutes: ask.minutesAgo })
  })

/** A job's log as GitHub serves it: a time stamp on every line, the step's echo in a group, then its output. */
const log = A.join(
  [
    "2026-12-10T11:58:00.0000000Z ##[group]Run actions/checkout@v4",
    "2026-12-10T11:58:00.1000000Z with: x",
    "2026-12-10T11:58:00.2000000Z ##[endgroup]",
    "2026-12-10T11:58:01.0000000Z checked out",
    "2026-12-10T11:58:02.0000000Z ##[group]Run bun run check",
    "2026-12-10T11:58:02.1000000Z \u001b[36;1mbun run check\u001b[0m",
    "2026-12-10T11:58:02.2000000Z ##[endgroup]",
    "2026-12-10T11:58:03.0000000Z laws:check",
    "2026-12-10T11:58:04.0000000Z \u001b[31mempty-checks: src/a.ts:3 an empty check\u001b[0m",
    "2026-12-10T11:58:05.0000000Z ##[error]Process completed with exit code 1.",
    "2026-12-10T11:58:06.0000000Z ##[group]Run post checkout",
    "2026-12-10T11:58:06.1000000Z cleaned"
  ],
  "\n"
)

describe("orchestrator tell's rules", () => {
  it("cuts the failing step's output to the lines that name a refusal, without stamps, colours or the runner's echo", () => {
    expect(refusalLines(log)).toStrictEqual([
      "empty-checks: src/a.ts:3 an empty check",
      "##[error]Process completed with exit code 1."
    ])
  })

  it("keeps the first lines of a long step and counts the rest", () => {
    const long = A.join(
      A.map(A.range(1, 100), (n) => `line ${n}`),
      "\n"
    )
    const told = toldJobOf({
      job: failedJob({ pull: 1, jobId: 1, minutesAgo: 1, file: ciFile }),
      log: long,
      annotations: []
    })
    expect(A.length(told.lines)).toBe(TELL_LINES)
    expect(A.head(told.lines)).toStrictEqual(O.some("line 1"))
    expect(told.more).toBe(100 - TELL_LINES)
  })

  it("leaves out the step's environment and the lines that passed, and reads on to the step's last error", () => {
    const laws = A.join(
      [
        "2026-12-10T18:10:12.0000000Z ##[group]Run bun run beep check laws",
        "2026-12-10T18:10:12.1000000Z env:",
        "2026-12-10T18:10:12.2000000Z   TURBO_TEAM: inventory",
        "2026-12-10T18:10:12.3000000Z ##[endgroup]",
        "2026-12-10T18:10:13.0000000Z ##[error]src/a.ts:1:13: Identifier `Digest` has already been declared",
        "2026-12-10T18:10:14.0000000Z atom-names:check OK  every exported name is named for what it is",
        "2026-12-10T18:10:14.1000000Z atom-names:check passed in 3.1 s",
        "2026-12-10T18:10:15.0000000Z defaults:check FAIL  code that settles absence by itself",
        "2026-12-10T18:10:15.1000000Z   src/b.ts:121  form ?? fallback",
        "2026-12-10T18:10:16.0000000Z ##[error]Process completed with exit code 1.",
        "2026-12-10T18:10:17.0000000Z ##[group]Run actions/upload-artifact@v7",
        "2026-12-10T18:10:17.1000000Z ##[error]not this step's"
      ],
      "\n"
    )
    expect(refusalLines(laws)).toStrictEqual([
      "##[error]src/a.ts:1:13: Identifier `Digest` has already been declared",
      "defaults:check FAIL  code that settles absence by itself",
      "  src/b.ts:121  form ?? fallback",
      "##[error]Process completed with exit code 1."
    ])
  })

  it("tells a similar-code review's FAIL line and every candidate whole, without the warnings before them", () => {
    const told = toldJobOf({
      job: failedJob({ pull: 1, jobId: 1, minutesAgo: 1, file: ciFile }),
      log: A.join(fallowLog, "\n"),
      annotations: []
    })
    expect(A.length(told.lines)).toBe(9)
    expect(told.more).toBe(0)
    expect(A.some(told.lines, Str.includes("similar-code WARN"))).toBe(false)
    expect(A.filter(told.lines, Str.includes("similar-code:candidate:v1:"))).toHaveLength(7)
    expect(
      A.every(
        A.filter(told.lines, Str.includes("similar-code:candidate:v1:")),
        (line) => Str.includes("review_key similar-code:review:v1:")(line) && !Str.endsWith("...")(line)
      )
    ).toBe(true)
  })

  it("leaves out a law's notes on vendored files, which crowded out the line that failed", () => {
    const laws = A.join(
      [
        "2026-12-15T04:36:00.0000000Z ##[group]Run bun run beep check laws",
        "2026-12-15T04:36:00.1000000Z ##[endgroup]",
        "2026-12-15T04:36:01.0000000Z index-key  packages/foundation/modeling/utils  packages/foundation/modeling/utils/package.json:15  . opens ./src/index.ts  (vendored)",
        '2026-12-15T04:36:01.1000000Z self-import  packages/foundation/modeling/utils  packages/foundation/modeling/utils/src/Path.ts:19  "@beep/utils/Defect"  (vendored)',
        "2026-12-15T04:36:02.0000000Z docs:check FAIL  docs/commands.md is not what the CLIs' help makes of it, from line 268. It is generated: run",
        "2026-12-15T04:36:03.0000000Z ##[error]Process completed with exit code 1."
      ],
      "\n"
    )
    expect(refusalLines(laws)).toStrictEqual([
      "docs:check FAIL  docs/commands.md is not what the CLIs' help makes of it, from line 268. It is generated: run",
      "##[error]Process completed with exit code 1."
    ])
  })

  it("tells a Fallow audit's findings with the files its annotations name, as its log names none", () => {
    const audit = A.join(
      [
        '2026-12-13T06:28:08.1994725Z ##[group]Run bash "${GITHUB_ACTION_PATH}/action/scripts/analyze.sh"',
        "2026-12-13T06:28:08.1995000Z env:",
        "2026-12-13T06:28:08.1996000Z   INPUT_FAIL_ON_ISSUES: true",
        "2026-12-13T06:28:08.1997000Z ##[endgroup]",
        "2026-12-13T06:28:14.3704711Z ##[error]Fallow audit failed (gate: new-only, 2 finding(s) at error severity in changed files).",
        "2026-12-13T06:28:14.3707080Z ##[error]Process completed with exit code 1.",
        '2026-12-13T06:28:16.1797907Z ##[group]Run bash "${GITHUB_ACTION_PATH}/action/scripts/annotate.sh"',
        "2026-12-13T06:28:16.3459310Z ##[error]Function 'github' has 8 code paths (threshold: 7)."
      ],
      "\n"
    )
    const annotation = (input: {
      readonly path: string
      readonly line: number
      readonly level: "notice" | "warning" | "failure"
      readonly message: string
    }) =>
      JobAnnotation.make({
        path: input.path,
        start_line: input.line,
        annotation_level: input.level,
        message: input.message
      })
    const lines = refusalLines(audit)
    expect(namesNoPlace(lines)).toBe(true)
    const told = toldJobOf({
      job: failedJob({ pull: 1, jobId: 1, minutesAgo: 1, file: ciFile }),
      log: audit,
      annotations: [
        annotation({ path: ".github", line: 360, level: "notice", message: "Fallow wrote 2 annotations." }),
        annotation({
          path: "packages/infra/src/Inventory.stack.ts",
          line: 327,
          level: "failure",
          message: "Function 'inventory' has 8 code paths (threshold: 7).\n\n- Cyclomatic: 8"
        }),
        annotation({
          path: "packages/infra/src/GitHub.stack.ts",
          line: 179,
          level: "failure",
          message: "Function 'github' has 8 code paths (threshold: 7)."
        }),
        annotation({ path: ".github", line: 262, level: "failure", message: "Process completed with exit code 1." })
      ]
    })
    expect(told.lines).toStrictEqual([
      "##[error]Fallow audit failed (gate: new-only, 2 finding(s) at error severity in changed files).",
      "##[error]Process completed with exit code 1.",
      "packages/infra/src/Inventory.stack.ts:327: Function 'inventory' has 8 code paths (threshold: 7).",
      "packages/infra/src/GitHub.stack.ts:179: Function 'github' has 8 code paths (threshold: 7)."
    ])
    expect(namesNoPlace(told.lines)).toBe(false)
  })

  it("tells a build's type errors and the task that failed, without its lint chatter or its summary", () => {
    const lines = refusalLines(A.join(buildLog, "\n"))
    expect(A.filter(lines, Str.includes("error TS"))).toHaveLength(16)
    expect(A.some(lines, Str.includes("Failed:    @beep/text#check"))).toBe(true)
    expect(A.some(lines, Str.includes("Found 1 warning"))).toBe(false)
    expect(A.some(lines, Str.startsWith("  packages/foundation/modeling/text/test/doc-examples/"))).toBe(false)
    expect(A.length(lines)).toBeLessThanOrEqual(TELL_LINES)
  })

  it("tells a job not told before that ended within the hour, oldest first, and never a hold", () => {
    const pulls = [
      TellPull.make({
        number: 12,
        body: "",
        running: 0,
        failed: [
          failedJob({ pull: 12, jobId: 1, minutesAgo: 5, file: ciFile }),
          failedJob({ pull: 12, jobId: 2, minutesAgo: 30, file: ciFile }),
          failedJob({ pull: 12, jobId: 3, minutesAgo: 90, file: ciFile }),
          failedJob({ pull: 12, jobId: 4, minutesAgo: 10, file: ciFile }),
          failedJob({ pull: 12, jobId: 5, minutesAgo: 3, file: ".github/workflows/hold.yml" })
        ]
      })
    ]
    const told = [
      ToldEntry.make({
        jobId: 4,
        pull: 12,
        job: "The root laws",
        endedAt: now,
        toldAt: now,
        outcome: "Sent"
      })
    ]
    expect(A.map(newJobs({ pulls, told, now }), (job) => job.jobId)).toStrictEqual([2, 1])
  })

  it("reads at most its cap of logs, and none while the core quota is under its floor", () => {
    const quota = (remaining: number) => CoreQuota.make({ limit: 5000, remaining, resetsAt: now })
    expect(readsAllowed({ wanted: 3, quota: quota(4000) })).toBe(3)
    expect(readsAllowed({ wanted: 40, quota: quota(4000) })).toBe(TELL_LOG_READS)
    expect(readsAllowed({ wanted: 40, quota: quota(TELL_CORE_FLOOR) })).toBe(TELL_LOG_READS)
    expect(readsAllowed({ wanted: 40, quota: quota(TELL_CORE_FLOOR - 1) })).toBe(0)
    expect(readsAllowed({ wanted: 40, quota: quota(0) })).toBe(0)
  })

  it("records a job sent or unreachable, leaves a failed send for the next pass, and drops old lines", () => {
    const jobs = [
      failedJob({ pull: 1, jobId: 10, minutesAgo: 1, file: ciFile }),
      failedJob({ pull: 2, jobId: 20, minutesAgo: 1, file: ciFile }),
      failedJob({ pull: 3, jobId: 30, minutesAgo: 1, file: ciFile })
    ]
    const old = ToldEntry.make({
      jobId: 5,
      pull: 9,
      job: "Fallow audit",
      endedAt: DateTime.subtract(now, { hours: TELL_KEEP_HOURS + 2 }),
      toldAt: DateTime.subtract(now, { hours: TELL_KEEP_HOURS + 1 }),
      outcome: "Sent"
    })
    const kept = recordAfter({
      kept: [old],
      jobs,
      deliveries: [
        TellDelivery.cases.Sent.make({ pull: 1, threadId: "thread-one", jobs: [10] }),
        TellDelivery.cases.SendFailed.make({ pull: 2, threadId: "thread-two", jobs: [20], said: "refused" }),
        TellDelivery.cases.Unreachable.make({ pull: 3, jobs: [30], owner: "none found" })
      ],
      now
    })
    expect(A.map(kept, (entry) => [entry.jobId, entry.outcome])).toStrictEqual([
      [10, "Sent"],
      [30, "Unreachable"]
    ])
  })

  it("records a job for the thread that was told it while another owner's send failed, so the job is still to tell", () => {
    const jobs = [
      failedJob({ pull: 1, jobId: 10, minutesAgo: 1, file: ciFile }),
      failedJob({ pull: 2, jobId: 10, minutesAgo: 1, file: ciFile })
    ]
    const kept = recordAfter({
      kept: [],
      jobs,
      deliveries: [
        TellDelivery.cases.Sent.make({ pull: 1, threadId: "thread-one", jobs: [10] }),
        TellDelivery.cases.SendFailed.make({ pull: 1, threadId: "thread-two", jobs: [10], said: "refused" }),
        TellDelivery.cases.Sent.make({ pull: 2, threadId: "thread-three", jobs: [10] })
      ],
      now
    })
    expect(A.map(kept, (entry) => [entry.pull, entry.jobId, entry.threadId])).toStrictEqual([
      [2, 10, O.none()],
      [1, 10, O.some("thread-one")]
    ])
    const pulls = A.map([1, 2], (number) =>
      TellPull.make({
        number,
        body: "",
        running: 0,
        failed: [failedJob({ pull: number, jobId: 10, minutesAgo: 1, file: ciFile })]
      })
    )
    expect(A.map(newJobs({ pulls, told: kept, now }), (job) => job.pull)).toStrictEqual([1])
  })

  it("says a refused send as a skip on standard output, so the pass does not fail", () => {
    const lines = tellLines(
      OrchestratorTell.cases.Ran.make({
        at: now,
        deliveries: [TellDelivery.cases.SendFailed.make({ pull: 2, threadId: "thread-two", jobs: [20], said: "no" })],
        waiting: 0
      })
    )
    expect(A.map(lines, (line) => line.to)).toStrictEqual(["Out", "Out"])
  })
})

/** The holder on `machine`, with a thread. */
const recordOn = ({
  machine,
  owners
}: {
  readonly machine: string
  readonly owners: ReadonlyArray<{ readonly id: string; readonly owns: string }>
}): RoleRecord =>
  RoleRecord.make({
    version: 1,
    generation: 2,
    holder: RoleHolder.make({
      session: SessionFacts.make({
        threadId: O.some("thread-holder"),
        sessionId: O.none(),
        threadTitle: O.some("Holder"),
        sessionName: O.none(),
        harness: "ClaudeCode",
        entrypoint: O.none(),
        model: O.none()
      }),
      machine
    }),
    taken: "Claimed",
    takenAt: now,
    renewedAt: now,
    released: false,
    sweepMinutes: 30,
    predecessor: O.none(),
    register: A.map(owners, ({ id, owns }) =>
      RegisterUnit.make({
        id,
        kind: "thread",
        address: `thread-${id}`,
        machine,
        owns,
        state: "running",
        waitsOn: O.none(),
        lastContact: now,
        orphanPlan: "restart"
      })
    )
  })

/** A pull request with no footer, routed through the register. */
const redPull = ({
  number,
  ids,
  minutesAgo
}: {
  readonly number: number
  readonly ids: ReadonlyArray<number>
  readonly minutesAgo: number
}): TellPull =>
  TellPull.make({
    number,
    body: "No footer here",
    running: 0,
    failed: A.map(ids, (jobId) => failedJob({ pull: number, jobId, minutesAgo, file: ciFile }))
  })

/** A red pull request whose footer names a root thread and the helper that did the work, with `running` checks left. */
const helpedPull = Effect.fnUntraced(function* (running: number): Effect.fn.Return<TellPull, S.SchemaError> {
  const session = Session.make({
    threadId: O.some("thread-root"),
    sessionId: O.none(),
    threadTitle: O.some("The orchestrator"),
    helper: O.some(SessionHelper.make({ threadId: "thread-child", title: O.some("The lane") })),
    sessionName: O.none(),
    harness: "ClaudeCode",
    entrypoint: O.some("t3-code"),
    model: O.none(),
    role: "Opened",
    stampedAt: now
  })
  const body = yield* renderFooter(
    Footer.make({ pr: O.some(12), branch: O.none(), workspace: O.none(), packets: [], sessions: [session] })
  )
  return TellPull.make(Struct.assign(redPull({ number: 12, ids: [7], minutesAgo: 1 }), { body, running }))
})

/** A footer line naming one thread, with no helper. */
const lineNaming = (threadId: string): Session =>
  Session.make({
    threadId: O.some(threadId),
    sessionId: O.none(),
    threadTitle: O.none(),
    sessionName: O.none(),
    harness: "ClaudeCode",
    entrypoint: O.none(),
    model: O.none(),
    role: "Opened",
    stampedAt: now
  })

/** A red pull request whose footer has one line for each thread, and jobs `ids` ended red. */
const footerPull = Effect.fnUntraced(function* (
  ...threadIds: ReadonlyArray<string>
): Effect.fn.Return<TellPull, S.SchemaError> {
  const body = yield* renderFooter(
    Footer.make({
      pr: O.some(12),
      branch: O.none(),
      workspace: O.none(),
      packets: [],
      sessions: A.map(threadIds, lineNaming)
    })
  )
  return TellPull.make(Struct.assign(redPull({ number: 12, ids: [7], minutesAgo: 1 }), { body }))
})

/** What each post says, in one text. */
const saidIn = (posts: ReadonlyArray<ThreadPost>): string =>
  A.join(
    A.map(posts, (post) => post.message),
    "\n"
  )

/** A pass at noon on `dankstation`, with the calls and the record it wrote. */
const passOn = Effect.fnUntraced(function* ({
  holder,
  owner,
  scenario,
  readiness
}: {
  readonly readiness?: Partial<Pick<ThreadSendShape, "checkReady" | "find">>
  readonly scenario?: {
    readonly beforeTarget?: (pull: number) => Effect.Effect<void>
    readonly beforeLog?: (jobId: number) => Effect.Effect<void>
    readonly beforeAnnotations?: (jobId: number) => Effect.Effect<void>
    readonly text?: string
    readonly refusedSends?: ReadonlyArray<string>
    readonly writes?: Ref.Ref<ReadonlyArray<ToldEntry>>
    readonly owners: ReadonlyArray<{ readonly id: string; readonly owns: string }>
    readonly pulls: ReadonlyArray<TellPull>
    readonly blocked: ReadonlyArray<string>
    readonly kept: ReadonlyArray<ToldEntry>
  }
  readonly holder: string
  readonly owner?: {
    readonly open: boolean
    readonly head: string
    readonly failLookup?: boolean
    readonly failSend?: boolean
  }
}): Effect.fn.Return<
  readonly [
    OrchestratorTell,
    ReadonlyArray<ThreadPost>,
    ReadonlyArray<ToldEntry>,
    ReadonlyArray<number>,
    ReadonlyArray<string>
  ],
  never,
  Scope.Scope
> {
  yield* now.pipe(DateTime.toEpochMillis, TestClock.setTime)
  const posts = yield* Ref.make(A.empty<ThreadPost>())
  const written = yield* O.match(O.fromUndefinedOr(scenario?.writes), {
    onNone: () => Ref.make<ReadonlyArray<ToldEntry>>(A.empty()),
    onSome: Effect.succeed
  })
  const logs = yield* Ref.make(A.empty<number>())
  const { owners, pulls, blocked, kept, beforeTarget, beforeLog, beforeAnnotations, refusedSends, text } = {
    beforeLog: (_jobId: number): Effect.Effect<void> => Effect.void,
    beforeAnnotations: (_jobId: number): Effect.Effect<void> => Effect.void,
    refusedSends: A.empty<string>(),
    text: log,
    beforeTarget: (_pull: number): Effect.Effect<void> => Effect.void,
    owners: O.isSome(O.fromUndefinedOr(owner)) ? [{ id: "owner", owns: "#12" }] : [],
    pulls: [redPull({ number: 12, ids: [7], minutesAgo: 1 })],
    blocked: A.empty<string>(),
    kept: A.empty<ToldEntry>(),
    ...scenario
  }
  const calls = yield* Ref.make(A.empty<string>())
  const tip = RoleTip.make({
    commit: O.some("62821d867c5720dae16e48f3ee50a5cf16ae6c79"),
    record: O.some(recordOn({ machine: holder, owners }))
  })
  const subject = { open: true, head: currentHead, failLookup: false, failSend: false, ...owner }
  const built = yield* Layer.build(
    Layer.mergeAll(
      Layer.mock(TellGitHub)({
        failedJobs: Effect.succeed(pulls),
        jobLog: (jobId) => Ref.update(logs, A.append(jobId)).pipe(Effect.andThen(beforeLog(jobId)), Effect.as(text)),
        jobAnnotations: (jobId) => beforeAnnotations(jobId).pipe(Effect.as([])),
        coreQuota: Effect.succeed(CoreQuota.make({ limit: 5000, remaining: 4000, resetsAt: now }))
      }),
      Layer.sync(RoleStore, () => {
        const read: RoleStoreShape["read"] = Effect.succeed(tip)
        const write: RoleStoreShape["write"] = () => Effect.void
        return RoleStore.of({ read, write })
      }),
      Layer.mock(MergeGitHub)({
        target: (number) =>
          Ref.update(calls, A.append("target")).pipe(
            Effect.andThen(beforeTarget(number)),
            Effect.andThen(
              subject.failLookup
                ? Effect.fail(RepoError.make({ path: "gh", message: "GitHub unavailable" }))
                : Effect.succeed(
                    MergeTarget.make({
                      number,
                      id: "node",
                      head: subject.head,
                      open: subject.open,
                      body: "",
                      draft: false,
                      base: "main"
                    })
                  )
            )
          )
      }),
      Layer.mock(ThreadSend)({
        find: () => Effect.void,
        checkReady: (threadId) =>
          Ref.update(calls, A.append(threadId)).pipe(
            Effect.andThen(
              A.contains(blocked, threadId)
                ? Effect.fail(ThreadSendFailed.make({ said: "waiting for the operator" }))
                : Effect.void
            )
          ),
        ...readiness,
        steer: (post) =>
          Ref.update(calls, A.append("steer")).pipe(
            Effect.andThen(
              subject.failSend || A.contains(refusedSends, post.threadId)
                ? Effect.fail(ThreadSendFailed.make({ said: "T3 unavailable" }))
                : Ref.update(posts, A.append(post))
            )
          )
      }),
      Layer.mock(ThreadStart)({ machine: Effect.succeed("dankstation") }),
      Layer.sync(ToldRecord, () => {
        const read: ToldRecordShape["read"] = Effect.succeed(kept)
        const write: ToldRecordShape["write"] = (entries) => Ref.set(written, entries)
        return ToldRecord.of({ read, write })
      })
    )
  )
  const pass = yield* orchestratorTell({ dryRun: false }).pipe(Effect.provideContext(built), Effect.orDie)
  return [pass, yield* Ref.get(posts), yield* Ref.get(written), yield* Ref.get(logs), yield* Ref.get(calls)] as const
})

describe("orchestrator tell", () => {
  it.effect(
    "reports a timed-out pull request lookup and records the next owner's delivery",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const started = yield* Deferred.make<void>()
      const fiber = yield* passOn({
        holder: "dankstation",
        scenario: {
          owners: [
            { id: "first", owns: "#12" },
            { id: "second", owns: "#13" }
          ],
          pulls: [redPull({ number: 12, ids: [7], minutesAgo: 20 }), redPull({ number: 13, ids: [8], minutesAgo: 1 })],
          blocked: [],
          kept: [],
          beforeTarget: (pull) =>
            pull === 12 ? Deferred.succeed(started, undefined).pipe(Effect.andThen(Effect.never)) : Effect.void
        }
      }).pipe(Effect.forkChild)
      yield* Deferred.await(started)
      yield* TestClock.adjust(TELL_LOOKUP_LIMIT)
      const [pass, posts, written] = yield* Fiber.join(fiber)
      expect(A.map(posts, (post) => post.threadId)).toStrictEqual(["thread-second"])
      expect(A.map(written, (entry) => [entry.pull, entry.jobId, entry.outcome])).toStrictEqual([[13, 8, "Sent"]])
      const deliveries = OrchestratorTell.guards.Ran(pass) ? pass.deliveries : []
      expect(A.filter(deliveries, TellDelivery.guards.SendFailed)).toStrictEqual([
        TellDelivery.cases.SendFailed.make({
          pull: 12,
          threadId: "thread-first",
          jobs: [7],
          said: "pull request lookup timed out after 10 seconds"
        })
      ])
    }, Effect.scoped)
  )

  it.effect(
    "tells the helper that did the work, and says how many checks still run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
      const pull = yield* helpedPull(3)
      const [, posts, written] = yield* passOn({
        holder: "dankstation",
        scenario: { owners: [], pulls: [pull], blocked: [], kept: [] }
      })
      expect(A.map(posts, (post) => post.threadId)).toStrictEqual(["thread-child"])
      expect(A.map(written, (entry) => entry.outcome)).toStrictEqual(["Sent"])
      const said = A.join(
        A.map(posts, (post) => post.message),
        ""
      )
      expect(said).toContain(
        "3 of its checks are still running. This is a head start on reading, not a reason to push now: once the run has ended, fix everything that is red in one push."
      )
      expect(said).not.toContain("could not be found")
    }, Effect.scoped)
  )

  it.effect(
    "tells the root thread when the helper cannot be found, and says why it got the message",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
      const pull = yield* helpedPull(0)
      const [, posts] = yield* passOn({
        holder: "dankstation",
        readiness: { find: archivedOnly(["thread-child"]) },
        scenario: { owners: [], pulls: [pull], blocked: [], kept: [] }
      })
      expect(A.map(posts, (post) => post.threadId)).toStrictEqual(["thread-root"])
      const said = A.join(
        A.map(posts, (post) => post.message),
        ""
      )
      expect(said).toContain("The helper's thread thread-child did this work and could not be found")
      expect(said).toContain("None of its checks is still running: fix everything that is red in one push.")
    }, Effect.scoped)
  )

  it.effect(
    "tells the live owner of a two-line footer once when the other owner is archived, and does not repeat it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
      const pull = yield* footerPull("thread-live", "thread-gone")
      const readiness = { find: archivedOnly(["thread-gone"]) }
      const [pass, posts, written] = yield* passOn({
        holder: "dankstation",
        readiness,
        scenario: { owners: [], pulls: [pull], blocked: ["thread-gone"], kept: [] }
      })
      expect(A.map(posts, (post) => post.threadId)).toStrictEqual(["thread-live"])
      expect(saidIn(posts)).toContain("The thread thread-gone could not be found (the thread is archived)")
      expect(A.map(written, (entry) => [entry.jobId, entry.outcome, entry.threadId])).toStrictEqual([
        [7, "Sent", O.none()]
      ])
      expect(OrchestratorTell.guards.Ran(pass) && pass.waiting).toBe(0)
      const [, repeats, , rereads] = yield* passOn({
        holder: "dankstation",
        readiness,
        scenario: { owners: [], pulls: [pull], blocked: ["thread-gone"], kept: written }
      })
      expect(repeats).toStrictEqual([])
      expect(rereads).toStrictEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "says so when every owner of a pull request is gone, reads no log for it and records nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
      const pull = yield* footerPull("thread-one", "thread-two")
      const [pass, posts, written, logs, calls] = yield* passOn({
        holder: "dankstation",
        readiness: { find: archivedOnly(["thread-one", "thread-two"]) },
        scenario: { owners: [], pulls: [pull], blocked: [], kept: [] }
      })
      expect([posts, written, logs, calls]).toStrictEqual([[], [], [], []])
      const said = A.join(
        A.map(tellLines(pass), (line) => line.text),
        "\n"
      )
      expect(said).toContain("#12: nobody can be reached to tell of jobs 7")
      expect(said).toContain("The thread thread-one could not be found (the thread is archived)")
      expect(said).toContain("The thread thread-two could not be found (the thread is archived)")
      expect(OrchestratorTell.guards.Ran(pass) && pass.waiting).toBe(1)
    }, Effect.scoped)
  )

  it.effect(
    "retries only the owner whose send failed, and then settles the job for the pull request",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
      const pull = yield* footerPull("thread-one", "thread-two")
      const scenario = { owners: [], pulls: [pull], blocked: [] }
      const [, first, kept] = yield* passOn({
        holder: "dankstation",
        scenario: { ...scenario, kept: [], refusedSends: ["thread-two"] }
      })
      expect(A.map(first, (post) => post.threadId)).toStrictEqual(["thread-one"])
      expect(A.map(kept, (entry) => [entry.jobId, entry.threadId])).toStrictEqual([[7, O.some("thread-one")]])
      const [, second, settled] = yield* passOn({ holder: "dankstation", scenario: { ...scenario, kept } })
      expect(A.map(second, (post) => post.threadId)).toStrictEqual(["thread-two"])
      const [, third, , rereads] = yield* passOn({ holder: "dankstation", scenario: { ...scenario, kept: settled } })
      expect(third).toStrictEqual([])
      expect(rereads).toStrictEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "keeps the record of the pull request it told when the pass is stopped at the next one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const reached = yield* Deferred.make<void>()
      const writes = yield* Ref.make<ReadonlyArray<ToldEntry>>(A.empty())
      const fiber = yield* passOn({
        holder: "dankstation",
        scenario: {
          owners: [
            { id: "first", owns: "#12" },
            { id: "second", owns: "#13" }
          ],
          pulls: [redPull({ number: 12, ids: [7], minutesAgo: 20 }), redPull({ number: 13, ids: [8], minutesAgo: 1 })],
          blocked: [],
          kept: [],
          writes,
          beforeTarget: (pull) =>
            pull === 13 ? Deferred.succeed(reached, undefined).pipe(Effect.andThen(Effect.never)) : Effect.void
        }
      }).pipe(Effect.forkChild)
      yield* Deferred.await(reached)
      yield* Fiber.interrupt(fiber)
      const written = yield* Ref.get(writes)
      expect(A.map(written, (entry) => [entry.pull, entry.jobId, entry.outcome])).toStrictEqual([[12, 7, "Sent"]])
    }, Effect.scoped)
  )

  it.effect(
    "gives up a job log that never comes, tells the other job and says that one is left out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const stalled = yield* Deferred.make<void>()
      const fiber = yield* passOn({
        holder: "dankstation",
        scenario: {
          owners: [{ id: "owner", owns: "#12" }],
          pulls: [redPull({ number: 12, ids: [7, 8], minutesAgo: 1 })],
          blocked: [],
          kept: [],
          beforeLog: (jobId) =>
            jobId === 7 ? Deferred.succeed(stalled, undefined).pipe(Effect.andThen(Effect.never)) : Effect.void
        }
      }).pipe(Effect.forkChild)
      yield* Deferred.await(stalled)
      yield* TestClock.adjust(TELL_LOOKUP_LIMIT)
      const [pass, posts, written] = yield* Fiber.join(fiber)
      expect(posts).toHaveLength(1)
      expect(saidIn(posts)).toContain(
        "None of its checks is still running: fix everything that is red in one push. That includes 1 more red job that is not in this message"
      )
      expect(A.map(written, (entry) => entry.jobId)).toStrictEqual([8])
      expect(OrchestratorTell.guards.Ran(pass) && pass.waiting).toBe(1)
    }, Effect.scoped)
  )

  it.effect(
    "gives up annotations that never come and still tells the job",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const stalled = yield* Deferred.make<void>()
      const fiber = yield* passOn({
        holder: "dankstation",
        scenario: {
          owners: [{ id: "owner", owns: "#12" }],
          pulls: [redPull({ number: 12, ids: [7], minutesAgo: 1 })],
          blocked: [],
          kept: [],
          text: "##[error]Process completed with exit code 1.",
          beforeAnnotations: () => Deferred.succeed(stalled, undefined).pipe(Effect.andThen(Effect.never))
        }
      }).pipe(Effect.forkChild)
      yield* Deferred.await(stalled)
      yield* TestClock.adjust(TELL_LOOKUP_LIMIT)
      const [, posts] = yield* Fiber.join(fiber)
      expect(A.map(posts, (post) => post.threadId)).toStrictEqual(["thread-owner"])
    }, Effect.scoped)
  )

  it.effect(
    "says how many red jobs the limit of a pass left out, and nothing of it when the message names them all",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const jobs = (count: number) => ({
        owners: [{ id: "owner", owns: "#12" }],
        pulls: [redPull({ number: 12, ids: A.range(1, count), minutesAgo: 1 })],
        blocked: [],
        kept: []
      })
      const [, over] = yield* passOn({ holder: "dankstation", scenario: jobs(TELL_LOG_READS + 2) })
      expect(saidIn(over)).toContain("That includes 2 more red jobs that are not in this message")
      const [, whole] = yield* passOn({ holder: "dankstation", scenario: jobs(TELL_LOG_READS) })
      expect(whole).toHaveLength(1)
      expect(saidIn(whole)).not.toContain("not in this message")
    }, Effect.scoped)
  )

  it.effect(
    "waits while the helper has an open question, and does not turn to its root",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
      const pull = yield* helpedPull(1)
      const [, posts, written] = yield* passOn({
        holder: "dankstation",
        scenario: { owners: [], pulls: [pull], blocked: ["thread-child"], kept: [] }
      })
      expect(posts).toStrictEqual([])
      expect(written).toStrictEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "spends no reads on ten older jobs whose owner is waiting, even across two pull requests",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const [pass, posts, written, logs, calls] = yield* passOn({
        holder: "dankstation",
        scenario: {
          owners: [
            { id: "busy", owns: "#12 #13" },
            { id: "ready", owns: "#14" }
          ],
          pulls: [
            redPull({ number: 12, ids: A.range(1, 9), minutesAgo: 30 }),
            redPull({ number: 13, ids: [10], minutesAgo: 20 }),
            redPull({ number: 14, ids: [11], minutesAgo: 1 })
          ],
          blocked: ["thread-busy"],
          kept: []
        }
      })
      expect(calls).toStrictEqual(["thread-busy", "thread-ready", "target", "steer"])
      expect(logs).toStrictEqual([11])
      expect(A.map(posts, (post) => post.threadId)).toStrictEqual(["thread-ready"])
      expect(A.map(written, (entry) => entry.jobId)).toStrictEqual([11])
      expect(OrchestratorTell.guards.Ran(pass) && pass.waiting).toBe(10)
    }, Effect.scoped)
  )

  it.effect(
    "defers both owners until the request clears, then tells each once and records the job",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const shared = {
        owners: [
          { id: "ready", owns: "#12" },
          { id: "busy", owns: "#12" }
        ],
        pulls: [redPull({ number: 12, ids: [7], minutesAgo: 1 })]
      }
      const [pass, posts, kept, logs, calls] = yield* passOn({
        holder: "dankstation",
        scenario: { ...shared, blocked: ["thread-busy"], kept: [] }
      })
      expect(calls).toStrictEqual(["thread-ready", "thread-busy"])
      expect(posts).toStrictEqual([])
      expect(logs).toStrictEqual([])
      expect(kept).toStrictEqual([])
      expect(A.some(tellLines(pass), (line) => Str.includes("waiting for the operator")(line.text))).toBe(true)
      const [, sent, written, reads] = yield* passOn({
        holder: "dankstation",
        scenario: { ...shared, blocked: [], kept }
      })
      expect(reads).toStrictEqual([7])
      expect(A.map(sent, (post) => post.threadId)).toStrictEqual(["thread-ready", "thread-busy"])
      expect(A.map(written, (entry) => [entry.jobId, entry.outcome])).toStrictEqual([[7, "Sent"]])
      const [, repeats, , rereads, rechecks] = yield* passOn({
        holder: "dankstation",
        scenario: { ...shared, blocked: [], kept: written }
      })
      expect(repeats).toStrictEqual([])
      expect(rereads).toStrictEqual([])
      expect(rechecks).toStrictEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "checks the current head immediately before steering the owner",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const [, posts, written, , calls] = yield* passOn({
        holder: "dankstation",
        owner: { open: true, head: currentHead }
      })
      expect(calls).toStrictEqual(["thread-owner", "target", "steer"])
      expect(A.map(posts, (post) => post.threadId)).toStrictEqual(["thread-owner"])
      expect(A.map(written, (entry) => entry.outcome)).toStrictEqual(["Sent"])
    }, Effect.scoped)
  )

  it.effect(
    "reports a changed head or closed pull request without sending or recording",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      for (const target of [
        { open: false, head: currentHead, reason: "closed or merged" },
        { open: true, head: "12821d867c5720dae16e48f3ee50a5cf16ae6c79", reason: "head changed" }
      ]) {
        const [pass, posts, written, , calls] = yield* passOn({ holder: "dankstation", owner: target })
        expect(calls).toStrictEqual(["thread-owner", "target"])
        expect(posts).toStrictEqual([])
        expect(written).toStrictEqual([])
        expect(A.some(tellLines(pass), (line) => Str.includes(target.reason)(line.text))).toBe(true)
      }
    }, Effect.scoped)
  )

  it.effect(
    "preserves lookup and send failures and leaves the job for another pass",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      for (const failLookup of [true, false]) {
        const [pass, posts, written, , calls] = yield* passOn({
          holder: "dankstation",
          owner: { open: true, head: currentHead, failLookup, failSend: !failLookup }
        })
        expect(calls).toStrictEqual(failLookup ? ["thread-owner", "target"] : ["thread-owner", "target", "steer"])
        expect(posts).toStrictEqual([])
        expect(written).toStrictEqual([])
        const deliveries = OrchestratorTell.guards.Ran(pass) ? pass.deliveries : []
        expect(deliveries).toHaveLength(1)
        const failures = A.filter(deliveries, TellDelivery.guards.SendFailed)
        expect(A.map(failures, (failure) => failure.said)).toStrictEqual([
          expect.stringContaining(failLookup ? "GitHub unavailable" : "T3 unavailable")
        ])
      }
    }, Effect.scoped)
  )

  it.effect(
    "reads nothing on a machine the holder does not run on",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
      const [pass, posts, , logs] = yield* passOn({ holder: "beep-worker" })
      expect(OrchestratorTell.guards.Elsewhere(pass)).toBe(true)
      expect(A.isReadonlyArrayEmpty(posts)).toBe(true)
      expect(logs).toStrictEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "records a red job whose pull request names no owner as unreachable, and sends nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
      const [pass, posts, written, logs] = yield* passOn({ holder: "dankstation" })
      expect(OrchestratorTell.guards.Ran(pass)).toBe(true)
      expect(A.isReadonlyArrayEmpty(posts)).toBe(true)
      expect(logs).toStrictEqual([7])
      expect(A.map(written, (entry) => [entry.jobId, entry.outcome])).toStrictEqual([[7, "Unreachable"]])
      expect(A.some(tellLines(pass), (line) => Str.includes("no T3 thread to tell")(line.text))).toBe(true)
    }, Effect.scoped)
  )
})

describe("the tell's T3 CLI", () => {
  it.effect("times out a stalled lookup without spending a log read or blocking a ready owner", () =>
    inTree(
      {
        t3: `#!/bin/sh
case "$*" in
  "thread show thread-stuck --messages 0 --json")
    trap '' TERM
    : > started
    exec sleep 60 ;;
  "thread show thread-ready --messages 0 --json") echo '{"thread":{"pendingRequestCount":0}}' ;;
  *) exit 2 ;;
esac
`
      },
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.run("chmod", ["+x", "t3"])
        const services = yield* Layer.build(ThreadSend.layer)
        const threads = Context.get(services, ThreadSend)
        const ready = yield* Deferred.make<void>()
        const checkReady: ThreadSendShape["checkReady"] = (threadId) =>
          threads.checkReady(threadId).pipe(Effect.tap(() => Deferred.succeed(ready, undefined)))
        const fiber = yield* passOn({
          holder: "dankstation",
          readiness: { checkReady },
          scenario: {
            owners: [
              { id: "stuck", owns: "#12" },
              { id: "ready", owns: "#13" }
            ],
            pulls: [
              redPull({ number: 12, ids: [7], minutesAgo: 20 }),
              redPull({ number: 13, ids: [8], minutesAgo: 1 })
            ],
            blocked: [],
            kept: []
          }
        }).pipe(
          Effect.provideService(
            ConfigProvider.ConfigProvider,
            ConfigProvider.fromUnknown({ T3CODE_CLI_PATH: repo.join(repo.root, "t3") })
          ),
          Effect.forkChild
        )
        yield* Deferred.await(ready)
        yield* repo
          .exists(repo.join(repo.root, "started"))
          .pipe(
            Effect.repeat({ until: (started) => started, schedule: Schedule.spaced("10 millis") }),
            TestClock.withLive
          )
        yield* TestClock.adjust(TELL_LOOKUP_LIMIT)
        const [pass, posts, written, logs] = yield* Fiber.join(fiber)
        expect(logs).toStrictEqual([8])
        expect(A.map(posts, (post) => post.threadId)).toStrictEqual(["thread-ready"])
        expect(A.map(written, (entry) => [entry.jobId, entry.outcome])).toStrictEqual([[8, "Sent"]])
        expect(OrchestratorTell.guards.Ran(pass) && pass.waiting).toBe(1)
        expect(
          A.some(tellLines(pass), (line) => Str.includes("pending request count within 10 seconds")(line.text))
        ).toBe(true)
      })
    )
  )

  it.effect("finds a live thread, and takes one for gone only when it is archived or the CLI says it is missing", () =>
    inTree(
      {
        t3: `#!/bin/sh
case "$3" in
  live) echo '{"thread":{"pendingRequestCount":1,"archived":false}}' ;;
  shelved) echo '{"thread":{"pendingRequestCount":0,"archived":true}}' ;;
  garbled) echo 'not json' ;;
  gone) echo "Thread $3 is no longer available. Thread ids belong to one environment: for a linked one" >&2; exit 1 ;;
  *) echo "The server is restarting" >&2; exit 1 ;;
esac
`
      },
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.run("chmod", ["+x", "t3"])
        const built = yield* Layer.build(ThreadSend.layer)
        const { find } = Context.get(built, ThreadSend)
        const found = yield* Effect.forEach(
          ["live", "shelved", "garbled", "busy", "gone"],
          (threadId) =>
            find(threadId).pipe(
              Effect.match({ onSuccess: () => "found", onFailure: (failed) => `${failed._tag}: ${failed.said}` })
            ),
          { concurrency: 1 }
        ).pipe(
          Effect.provideService(
            ConfigProvider.ConfigProvider,
            ConfigProvider.fromUnknown({ T3CODE_CLI_PATH: repo.join(repo.root, "t3") })
          )
        )
        expect(A.take(found, 4)).toStrictEqual([
          "found",
          "ThreadGone: the thread is archived",
          "ThreadSendFailed: t3 thread show returned no valid pending request count",
          "ThreadSendFailed: t3 thread show exited 1: The server is restarting"
        ])
        expect(O.exists(A.last(found), Str.startsWith("ThreadGone: "))).toBe(true)
        expect(O.exists(A.last(found), Str.includes("Thread gone is no longer available."))).toBe(true)
      })
    )
  )

  it.effect("the running server's own CLI is held to the same words for a missing thread", () =>
    inTree(
      {
        t3: `#!/bin/sh
echo "ServerOwnsDatabaseError: a running server owns it" >&2; exit 1
`,
        ".mount_T3-Test/t3code": `#!/bin/sh
case "$4" in
  gone) echo "Thread $4 is no longer available. Thread ids belong to one environment: for a linked one" >&2; exit 1 ;;
  *) echo "The server is restarting" >&2; exit 1 ;;
esac
`
      },
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.run("chmod", ["+x", "t3", ".mount_T3-Test/t3code"])
        yield* repo.write(
          repo.join(repo.root, "processes"),
          `${repo.root}/.mount_T3-Test/t3code ${repo.root}/apps/desktop/main.cjs\n`
        )
        const run: RepoShape["run"] = dual(
          (args) => P.isString(args[0]),
          (tool: string, args: ReadonlyArray<string>, options?: RunOptions) =>
            tool === "ps" ? repo.run("cat", ["processes"]) : repo.run(tool, args, options)
        )
        const built = yield* Layer.build(ThreadSend.layer).pipe(Effect.provideService(Repo, Repo.of({ ...repo, run })))
        const { find } = Context.get(built, ThreadSend)
        const failures = yield* Effect.forEach(["gone", "busy"], (threadId) => Effect.flip(find(threadId)), {
          concurrency: 1
        }).pipe(
          Effect.provideService(
            ConfigProvider.ConfigProvider,
            ConfigProvider.fromUnknown({ T3CODE_CLI_PATH: repo.join(repo.root, "t3") })
          )
        )
        expect(A.map(failures, (failed) => failed._tag)).toStrictEqual(["ThreadGone", "ThreadSendFailed"])
      })
    )
  )

  it.effect(
    "still owes an owner whose thread could not be read for a passing reason, and tells it on a later pass",
    () =>
      inTree(
        {
          restarting: "",
          t3: `#!/bin/sh
if [ "$3" = thread-unread ] && [ -e restarting ]; then echo "The server is restarting" >&2; exit 1; fi
echo '{"thread":{"pendingRequestCount":0,"archived":false}}'
`
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* repo.run("chmod", ["+x", "t3"])
          const built = yield* Layer.build(ThreadSend.layer)
          const { find, checkReady } = Context.get(built, ThreadSend)
          const pull = yield* footerPull("thread-unread", "thread-live")
          const passWith = (kept: ReadonlyArray<ToldEntry>) =>
            passOn({
              holder: "dankstation",
              readiness: { find, checkReady },
              scenario: { owners: [], pulls: [pull], blocked: [], kept }
            }).pipe(
              Effect.provideService(
                ConfigProvider.ConfigProvider,
                ConfigProvider.fromUnknown({ T3CODE_CLI_PATH: repo.join(repo.root, "t3") })
              )
            )
          const [first, early, kept] = yield* passWith([])
          expect([early, kept]).toStrictEqual([[], []])
          expect(OrchestratorTell.guards.Ran(first) && first.waiting).toBe(1)
          yield* repo.remove(repo.join(repo.root, "restarting"))
          const [, told, settled] = yield* passWith(kept)
          expect(A.map(told, (post) => post.threadId)).toStrictEqual(["thread-unread", "thread-live"])
          expect(A.map(settled, (entry) => [entry.jobId, entry.outcome, entry.threadId])).toStrictEqual([
            [7, "Sent", O.none()]
          ])
        })
      )
  )

  it.effect("sends without --steer when the CLI's help never answers", () =>
    inTree(
      {
        t3: `#!/bin/sh
case "$*" in
  "thread send --help")
    trap '' TERM
    : > started
    exec sleep 60 ;;
  "thread show owner --messages 0 --json") echo '{"thread":{"pendingRequestCount":0}}' ;;
  "thread send owner -") cat > sent ;;
  *) exit 2 ;;
esac
`
      },
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.run("chmod", ["+x", "t3"])
        const built = yield* Layer.build(ThreadSend.layer)
        const fiber = yield* Context.get(built, ThreadSend)
          .steer(ThreadPost.make({ threadId: "owner", message: "red job" }))
          .pipe(
            Effect.provideService(
              ConfigProvider.ConfigProvider,
              ConfigProvider.fromUnknown({ T3CODE_CLI_PATH: repo.join(repo.root, "t3") })
            ),
            Effect.forkChild
          )
        yield* repo
          .exists(repo.join(repo.root, "started"))
          .pipe(
            Effect.repeat({ until: (started) => started, schedule: Schedule.spaced("10 millis") }),
            TestClock.withLive
          )
        yield* TestClock.adjust(TELL_LOOKUP_LIMIT)
        yield* Fiber.join(fiber)
        const message = yield* repo.text(repo.join(repo.root, "sent"))
        expect(message).toBe("red job")
      })
    )
  )

  it.effect("only sends after it reads zero pending requests from the owner", () =>
    inTree(
      {
        t3: `#!/bin/sh
case "$*" in
  "thread send --help") echo "--steer" ;;
  "thread show owner --messages 0 --json") cat state ;;
  "thread send owner - --steer") cat > sent ;;
  *) exit 2 ;;
esac
`
      },
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* repo.run("chmod", ["+x", "t3"])
        const built = yield* Layer.build(ThreadSend.layer)
        const steer = Effect.gen(function* () {
          const service = yield* ThreadSend
          yield* service.steer(ThreadPost.make({ threadId: "owner", message: "red job" }))
        }).pipe(
          Effect.provideContext(built),
          Effect.provideService(
            ConfigProvider.ConfigProvider,
            ConfigProvider.fromUnknown({ T3CODE_CLI_PATH: repo.join(repo.root, "t3") })
          )
        )
        const state = repo.join(repo.root, "state")
        const sent = repo.join(repo.root, "sent")
        yield* repo.write(state, '{"thread":{"pendingRequestCount":1}}')
        const pending = yield* Effect.flip(steer)
        expect(pending.said).toContain("waiting for the operator")
        const answered = yield* repo.exists(sent)
        expect(answered).toBe(false)
        for (const response of [
          '{"thread":{}}',
          '{"thread":{"pendingRequestCount":-1}}',
          '{"thread":{"pendingRequestCount":0.5}}',
          "invalid"
        ]) {
          yield* repo.write(state, response)
          const invalid = yield* Effect.flip(steer)
          expect(invalid.said).toContain("no valid pending request count")
          const delivered = yield* repo.exists(sent)
          expect(delivered).toBe(false)
        }
        yield* repo.write(state, '{"thread":{"pendingRequestCount":0}}')
        yield* steer
        const message = yield* repo.text(sent)
        expect(message).toBe("red job")
      })
    )
  )
})
