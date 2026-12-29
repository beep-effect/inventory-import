/**
 * The ready list and its queue: each thing that keeps a pull request from being ready is named, a run a newer one
 * replaced counts for nothing, a fact GitHub did not give is never a pass, and `--queue` submits only what a read made
 * just before finds ready, at the head that read gave, for the role's holder alone.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import { UnknownValue } from "@beep/schema/Wire"

import { RepoError } from "../src/Cli.errors.ts"
import type { RunOptions } from "../src/Repo.service.ts"
import { Repo, toolAnswer } from "../src/Repo.service.ts"
import { frozenFiles } from "../src/commands/Orchestrator/FrozenFiles.data.ts"
import { blockerWords, blockersOf, checksOf, readyLines, thawedOf } from "../src/commands/Orchestrator/Ready.rules.ts"
import {
  FrozenFiles,
  OrchestratorReady,
  ReadyBlocker,
  ReadyCheck,
  ReadyPull,
  ReadySuite
} from "../src/commands/Orchestrator/Ready.schema.ts"
import { orchestratorQueue, orchestratorReady } from "../src/commands/Orchestrator/Ready.task.ts"
import { ReadyGitHub, ReadyGitHubLive } from "../src/commands/Orchestrator/ReadyGitHub.service.ts"
import { RoleHolder, RoleRecord, RoleTip } from "../src/commands/Orchestrator/Role.schema.ts"
import { RoleStore } from "../src/commands/Orchestrator/RoleStore.service.ts"
import { MergeCheck } from "../src/commands/Pr/MergeCheck.service.ts"
import { MergeGitHub } from "../src/commands/Pr/MergeGitHub.service.ts"
import { CiJob, MainRun, MergeTarget, PrRun, QueueStanding } from "../src/commands/Pr/PrMerge.schema.ts"
import { SessionFacts } from "../src/commands/Pr/Provenance.schema.ts"
import { SessionSources } from "../src/commands/Pr/SessionSources.service.ts"
import { at } from "./support/ciGitHub.ts"
import { consoleLines } from "./support/console.ts"
import { inTree } from "./support/tree.ts"

const now = at("2026-12-26T12:00:00Z")

/** `now`, as the test clock is set. */
const NOON = DateTime.toEpochMillis(now)

const sha = (letter: string) => Str.repeat(40)(letter)

const passed = (name: string) => ReadyCheck.make({ name, state: "Passed" })
const red = (name: string) => ReadyCheck.make({ name, state: "Red" })
const cancelled = (name: string) => ReadyCheck.make({ name, state: "Cancelled" })
const running = (name: string) => ReadyCheck.make({ name, state: "Running" })

/** A finished run of a workflow with these checks: `ci.yml`, passed, unless the test says otherwise. */
const runOf = (fields: {
  readonly id: number
  readonly workflow?: string
  readonly conclusion?: "success" | "failure" | "cancelled"
  readonly checks: ReadonlyArray<ReadyCheck>
}): ReadySuite => {
  const workflow = O.getOrElse(O.fromUndefinedOr(fields.workflow), () => "ci")
  return ReadySuite.make({
    run: O.some({ id: fields.id, name: workflow, path: `.github/workflows/${workflow}.yml` }),
    status: "completed",
    conclusion: O.orElseSome(O.fromUndefinedOr(fields.conclusion), () => "success" as const),
    checks: fields.checks
  })
}

const passedCi = runOf({ id: 10, checks: [passed("Types")] })

/** An app's suite that never ends and holds these checks. */
const appSuite = (checks: ReadonlyArray<ReadyCheck>): ReadySuite =>
  ReadySuite.make({ run: O.none(), status: "queued", conclusion: O.none(), checks })

/** A pull request nothing blocks. */
const ready = ReadyPull.make({
  number: 7,
  title: "A change",
  body: "",
  closed: false,
  draft: false,
  fork: false,
  base: "main",
  head: sha("d"),
  labels: ["repo"],
  mergeable: "MERGEABLE",
  queue: O.none(),
  leftQueue: O.none(),
  unresolved: 0,
  suites: [passedCi],
  statuses: [passed("CodeRabbit")],
  files: ["docs/index.md"],
  unread: []
})

const freeze = FrozenFiles.make({
  paths: ["a/frozen.ts"],
  until: at("2027-01-01T00:00:00Z"),
  reason: "a week is measured",
  goal: "goals/measured"
})

const mainOf = (state: "Passed" | "Red"): MainRun =>
  MainRun.cases.Found.make({ runId: 900, head: sha("a"), jobs: [CiJob.make({ name: "Types", state })] })

const noNight = MainRun.cases.None.make({})

/** The blockers' words for one pull request, with a green `main` and one freeze unless the test says otherwise. */
const wordsFor = (ask: {
  readonly pull: ReadyPull
  readonly at?: DateTime.Utc
  readonly push?: MainRun
  readonly night?: MainRun
}): ReadonlyArray<string> =>
  A.map(
    blockersOf({
      pull: ask.pull,
      frozen: [freeze],
      now: O.getOrElse(O.fromUndefinedOr(ask.at), () => now),
      main: Result.succeed({
        push: O.getOrElse(O.fromUndefinedOr(ask.push), () => mainOf("Passed")),
        night: O.getOrElse(O.fromUndefinedOr(ask.night), () => noNight)
      })
    }),
    blockerWords
  )

/** The facts of a pull request that differ from the ready one's. */
const but = <Changed extends Partial<Omit<ReadyPull, "brand">>>(changed: Changed) => Struct.assign(ready, changed)

describe("orchestrator ready's rules", () => {
  it("finds nothing that blocks a green pull request", () => {
    expect(wordsFor({ pull: ready })).toStrictEqual([])
  })

  it.each([
    ["closed", but({ closed: true }), "it is closed or merged"],
    ["a fork's branch", but({ fork: true }), "its branch is in a fork: read it whole and ask Benjamin"],
    ["a draft", but({ draft: true }), "it is a draft"],
    ["held", but({ labels: ["repo", "hold"] }), "it carries the hold label"],
    ["into another branch", but({ base: "topic" }), "it merges into topic, not main"],
    ["in conflict", but({ mergeable: "CONFLICTING" }), "it conflicts with main"],
    [
      "not weighed by GitHub yet",
      but({ mergeable: "UNKNOWN" }),
      "GitHub has not worked out yet whether it conflicts: run this again"
    ],
    [
      "in the merge queue",
      but({ queue: O.some({ position: 2, state: "AWAITING_CHECKS" }) }),
      "it is in the merge queue at place 2, waiting for its checks"
    ],
    [
      "in the merge queue and unmergeable",
      but({ queue: O.some({ position: 1, state: "UNMERGEABLE" }) }),
      "it is in the merge queue at place 1, UNMERGEABLE: the queue cannot merge it, so read why and route it"
    ],
    [
      "out of the merge queue again",
      but({ leftQueue: O.some({ at: at("2026-12-26T00:54:20Z"), reason: "manual" }) }),
      `it left the merge queue unmerged at 2026-12-26T00:54:20.000Z (manual) and has no commit since: read why, and only then send this head again with \`bun run beep pr merge 7 --wait --head ${sha("d")}\``
    ],
    ["with an open review thread", but({ unresolved: 1 }), "1 unresolved review thread"],
    [
      "with a red check",
      but({ suites: [runOf({ id: 10, conclusion: "failure", checks: [red("Types")] })] }),
      "red: Types"
    ],
    ["with a red commit status", but({ statuses: [red("CodeRabbit")] }), "red: CodeRabbit"],
    [
      "with another app's red check",
      but({ suites: [passedCi, appSuite([red("Greptile Review")])] }),
      "red: Greptile Review"
    ],
    [
      "with a cancelled newest run",
      but({ suites: [runOf({ id: 10, conclusion: "cancelled", checks: [cancelled("Types")] })] }),
      "cancelled and not run again: Types"
    ],
    ["with a running commit status", but({ statuses: [running("CodeRabbit")] }), "still running: CodeRabbit"],
    ["with no check at all", but({ suites: [], statuses: [] }), "its head has no checks"],
    ["whose CI has not started", but({ suites: [] }), "CI has not started on its head"],
    [
      "changing a frozen file",
      but({ files: ["docs/index.md", "a/frozen.ts"] }),
      "it changes files frozen until 2027-01-01T00:00:00.000Z for goals/measured (a week is measured): a/frozen.ts"
    ],
    [
      "read only in part",
      but({ unread: ["GitHub gave 100 of its 130 review threads"] }),
      "not known: GitHub gave 100 of its 130 review threads"
    ]
  ])("blocks one that is %s, and says only that", (_, pull, said) => {
    expect(wordsFor({ pull })).toStrictEqual([said])
  })

  it("names everything that blocks one, not only the first", () => {
    const pull = but({ draft: true, unresolved: 3, statuses: [running("CodeRabbit")] })
    expect(wordsFor({ pull })).toStrictEqual([
      "it is a draft",
      "3 unresolved review threads",
      "still running: CodeRabbit"
    ])
  })

  it("counts no check of a run that a newer run of the same workflow on the head replaced", () => {
    const hold = (fields: { readonly id: number; readonly state: "Red" | "Cancelled" | "Passed" }) =>
      runOf({
        id: fields.id,
        workflow: "hold",
        conclusion: fields.state === "Passed" ? "success" : "cancelled",
        checks: [ReadyCheck.make({ name: "Not held", state: fields.state })]
      })
    const replaced = but({
      suites: [
        hold({ id: 22, state: "Passed" }),
        passedCi,
        hold({ id: 21, state: "Cancelled" }),
        hold({ id: 20, state: "Red" })
      ]
    })
    expect(wordsFor({ pull: replaced })).toStrictEqual([])
    const newest = but({ suites: [passedCi, hold({ id: 22, state: "Passed" }), hold({ id: 23, state: "Cancelled" })] })
    expect(wordsFor({ pull: newest })).toStrictEqual(["cancelled and not run again: Not held"])
  })

  it("names a run by its workflow when it ended red with no red check in it", () => {
    const pull = but({ suites: [runOf({ id: 10, conclusion: "failure", checks: [] })] })
    expect(checksOf(pull)).toContainEqual(red("ci"))
  })

  it("does not wait for an app that left a queued suite with no check", () => {
    expect(wordsFor({ pull: but({ suites: [passedCi, appSuite([])] }) })).toStrictEqual([])
  })

  it("blocks everything while main or its night is red, except the one whose body says it mends it", () => {
    const said = ["main is red and it does not say it mends it"]
    expect(wordsFor({ pull: ready, push: mainOf("Red") })).toStrictEqual(said)
    expect(wordsFor({ pull: ready, night: mainOf("Red") })).toStrictEqual(said)
    expect(wordsFor({ pull: but({ body: "Mends main: Types" }), push: mainOf("Red") })).toStrictEqual([])
    expect(wordsFor({ pull: but({ body: "Mends main: Lint" }), push: mainOf("Red") })).toStrictEqual(said)
  })

  it("knows nothing ready when main's runs could not be read", () => {
    const blockers = blockersOf({ pull: ready, frozen: [], now, main: Result.fail("HTTP 502") })
    expect(blockers).toStrictEqual([ReadyBlocker.cases.NotKnown.make({ said: "HTTP 502" })])
  })

  it("blocks nothing and names nothing to remove when no file is frozen", () => {
    const pull = but({ files: ["a/frozen.ts"] })
    const main = Result.succeed({ push: mainOf("Passed"), night: noNight })
    expect(wordsFor({ pull })).toHaveLength(1)
    expect(blockersOf({ pull, frozen: [], now, main })).toStrictEqual([])
    expect(thawedOf({ frozen: [], now })).toStrictEqual([])
  })

  it("a freeze blocks nothing from the moment it ends, and is then named as removable", () => {
    const pull = but({ files: ["a/frozen.ts"] })
    const last = DateTime.subtract(freeze.until, { seconds: 1 })
    expect(wordsFor({ pull, at: last })).toHaveLength(1)
    expect(wordsFor({ pull, at: freeze.until })).toStrictEqual([])
    expect(thawedOf({ frozen: [freeze], now: last })).toStrictEqual([])
    const report = OrchestratorReady.make({
      at: freeze.until,
      rows: [],
      mainPush: mainOf("Passed"),
      night: noNight,
      unavailable: [],
      thawed: thawedOf({ frozen: [freeze], now: freeze.until }),
      listSaid: O.none()
    })
    expect(A.map(readyLines(report), (line) => line.text)).toContain(
      "The freeze for goals/measured ended at 2027-01-01T00:00:00.000Z and blocks nothing: remove its entry from FrozenFiles.data.ts."
    )
  })
})

/** A check run as GraphQL writes it. */
const wireCheck = (name: string) => ({ name, status: "COMPLETED", conclusion: "SUCCESS" })

/** The newest turn of a pull request, read from the text GraphQL writes: a commit, or an entry in or out of the queue. */
const newestTurn = (written: string) => ({
  timelineItems: { nodes: [O.getOrNull(UnknownValue.FromJson.decodeOption(written))] }
})
const COMMITTED = newestTurn(`{"_tag":"PullRequestCommit"}`)
const QUEUED_AGAIN = newestTurn(`{"_tag":"AddedToMergeQueueEvent"}`)
const removed = (reason: string) =>
  newestTurn(`{"_tag":"RemovedFromMergeQueueEvent","createdAt":"2026-12-26T00:54:20Z","reason":${reason}}`)

/** A pull request as GraphQL writes it, ready, with the parts a test changes. */
const wirePull = (changed: Readonly<Record<string, unknown>>) => ({
  number: 7,
  title: "A change",
  body: "",
  closed: false,
  isDraft: false,
  isCrossRepository: false,
  baseRefName: "main",
  headRefOid: sha("d"),
  mergeable: "MERGEABLE",
  changedFiles: 1,
  labels: { totalCount: 1, nodes: [{ name: "repo" }] },
  mergeQueueEntry: null,
  ...COMMITTED,
  reviewThreads: { totalCount: 2, nodes: [{ isResolved: true }, { isResolved: true }] },
  files: { totalCount: 1, nodes: [{ path: "docs/index.md", changeType: "MODIFIED" }] },
  commits: {
    nodes: [
      {
        commit: {
          oid: sha("d"),
          status: { contexts: [{ context: "CodeRabbit", state: "SUCCESS" }] },
          checkSuites: {
            totalCount: 2,
            nodes: [
              {
                status: "COMPLETED",
                conclusion: "SUCCESS",
                workflowRun: { databaseId: 10, file: { path: ".github/workflows/ci.yml" }, workflow: { name: "ci" } },
                checkRuns: { totalCount: 1, nodes: [wireCheck("Types")] }
              },
              { status: "QUEUED", conclusion: null, workflowRun: null, checkRuns: { totalCount: 0, nodes: [] } }
            ]
          }
        }
      }
    ]
  },
  ...changed
})

/** What `ReadyGitHubLive` reads of one pull request when `gh` answers with `node`, and with `rest` for its files. */
const readOver = Effect.fn("readOver")(function* (ask: {
  readonly node: unknown
  readonly rest: { readonly code: number; readonly stdout: string }
}): Effect.fn.Return<ReadyPull, RepoError | S.SchemaError, Scope.Scope> {
  const text = yield* UnknownValue.FromJson.encodeEffect({ data: { repository: { pullRequest: ask.node } } })
  return yield* inTree(
    {},
    Effect.gen(function* () {
      const repo = yield* Repo
      const run: Repo["Service"]["run"] = dual(
        (args) => P.isString(args[0]),
        (command: string, args: ReadonlyArray<string>, options?: RunOptions) => {
          if (command !== "gh") return repo.run(command, args, options)
          const answer = A.contains(args, "graphql") ? { code: 0, stdout: text } : ask.rest
          return Effect.succeed(toolAnswer({ ...answer, stderr: "HTTP 403", bytes: new Uint8Array() }))
        }
      )
      const built = yield* Layer.build(ReadyGitHubLive).pipe(Effect.provideService(Repo, Repo.of({ ...repo, run })))
      return yield* ReadyGitHub.pipe(
        Effect.flatMap((github) => github.pull(7)),
        Effect.provideContext(built)
      )
    })
  )
})

const noRest = { code: 1, stdout: "" }

describe("what orchestrator ready reads of GitHub", () => {
  it.effect(
    "reads a whole answer as a pull request nothing blocks, with no REST call for its files",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Scope.Scope> {
      const pull = yield* readOver({ node: wirePull({}), rest: noRest })
      expect(pull.unread).toStrictEqual([])
      expect(checksOf(pull)).toStrictEqual([passed("Types"), passed("CodeRabbit")])
      expect(wordsFor({ pull })).toStrictEqual([])
    })
  )

  it.effect(
    "reads a renamed file under its old name too, so a frozen file cannot be moved away unseen",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Scope.Scope> {
      const files = { totalCount: 1, nodes: [{ path: "a/moved.ts", changeType: "RENAMED" }] }
      const rest = { code: 0, stdout: '["a/moved.ts","a/frozen.ts"]\n' }
      const pull = yield* readOver({ node: wirePull({ files }), rest })
      expect(pull.files).toStrictEqual(["a/moved.ts", "a/frozen.ts"])
      expect(
        A.map(
          blockersOf({ pull, frozen: [freeze], now, main: Result.succeed({ push: noNight, night: noNight }) }),
          ReadyBlocker.guards.Frozen
        )
      ).toStrictEqual([true])
    })
  )

  it.effect(
    "calls a pull request not known when a page came short or its files could not be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Scope.Scope> {
      const threads = yield* readOver({
        node: wirePull({ reviewThreads: { totalCount: 130, nodes: [{ isResolved: true }] } }),
        rest: noRest
      })
      expect(wordsFor({ pull: threads })).toStrictEqual(["not known: GitHub gave 1 of its 130 review threads"])
      const files = yield* readOver({ node: wirePull({ changedFiles: 130 }), rest: noRest })
      expect(wordsFor({ pull: files })).toStrictEqual([
        "not known: Listing the files #7 changes failed (gh exited 1): HTTP 403"
      ])
      const short = yield* readOver({ node: wirePull({ changedFiles: 3 }), rest: { code: 0, stdout: '["a"]\n' } })
      expect(wordsFor({ pull: short })).toStrictEqual(["not known: GitHub gave 1 of its 3 changed files"])
    })
  )

  it.effect.each([
    { name: "taken out by hand", turn: removed(`"manual"`), reasons: ["manual"] },
    { name: "dropped for failed checks", turn: removed(`"failed_checks"`), reasons: ["failed_checks"] },
    { name: "out for a reason GitHub does not say", turn: removed("null"), reasons: ["no reason given"] },
    { name: "taken out and then given a newer commit", turn: COMMITTED, reasons: [] },
    { name: "taken out and queued again", turn: QUEUED_AGAIN, reasons: [] },
    { name: "out because it merged", turn: removed(`"merged"`), reasons: [] }
  ] as const)(
    "reads whether its head left the merge queue unmerged: $name",
    Effect.fnUntraced(function* ({ turn, reasons }): Effect.fn.Return<void, RepoError | S.SchemaError, Scope.Scope> {
      const pull = yield* readOver({ node: wirePull(turn), rest: noRest })
      const blockers = blockersOf({ pull, frozen: [], now, main: Result.succeed({ push: noNight, night: noNight }) })
      expect(blockers).toStrictEqual(
        A.map(reasons, (reason) =>
          ReadyBlocker.cases.LeftQueue.make({ number: 7, head: sha("d"), at: at("2026-12-26T00:54:20Z"), reason })
        )
      )
    })
  )

  it.effect.each([
    { name: "no timeline", turn: { timelineItems: null } },
    { name: "an empty one", turn: { timelineItems: { nodes: [] } } },
    { name: "one it could not read", turn: newestTurn("null") }
  ] as const)(
    "calls a pull request not known when GitHub gives $name",
    Effect.fnUntraced(function* ({ turn }): Effect.fn.Return<void, RepoError | S.SchemaError, Scope.Scope> {
      const pull = yield* readOver({ node: wirePull(turn), rest: noRest })
      expect(wordsFor({ pull })).toStrictEqual(["not known: GitHub did not say whether its head left the merge queue"])
    })
  )

  it.effect(
    "calls a pull request not known when the checks are not of its head",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Scope.Scope> {
      const pull = yield* readOver({ node: wirePull({ headRefOid: sha("e") }), rest: noRest })
      expect(wordsFor({ pull })).toStrictEqual([
        "not known: GitHub did not give the checks of its head",
        "its head has no checks"
      ])
    })
  )
})

const sessionOf = (threadId: string): SessionFacts =>
  SessionFacts.make({
    threadId: O.some(threadId),
    sessionId: O.none(),
    threadTitle: O.some("Orchestrator"),
    sessionName: O.none(),
    harness: "ClaudeCode",
    entrypoint: O.none(),
    model: O.none()
  })

const held = RoleRecord.make({
  version: 1,
  generation: 3,
  holder: RoleHolder.make({ session: sessionOf("thread-holder"), machine: "DankStation" }),
  taken: "Claimed",
  takenAt: now,
  renewedAt: now,
  released: false,
  sweepMinutes: 30,
  predecessor: O.none(),
  register: []
})

/** What the queue ran against: each pull request as listed, and as it is read again, and what the gate turns down. */
type QueueWorld = {
  readonly thread: string
  readonly listed: ReadonlyArray<ReadyPull>
  readonly again: (number: number) => Effect.Effect<ReadyPull, RepoError>
  readonly turnedDown: ReadonlyArray<number>
  /** The head the gate finds when someone pushed after the queue read the pull request again. */
  readonly pushed?: string
}

const unreadable = RepoError.make({ path: "gh", message: "HTTP 502" })

const numbered = (fields: { readonly number: number; readonly head: string }): ReadyPull => but(fields)

/** What a run of `--queue` did: what it failed with, if it did, each read and submission in order, and its lines. */
type Seen = {
  readonly failed: string
  readonly calls: ReadonlyArray<string>
  readonly printed: string
  readonly refused: string
}

/** Runs `--queue` in a world, with every read and every submission kept in order. */
const queued = Effect.fn("queued")(function* (world: QueueWorld): Effect.fn.Return<Seen, never, Scope.Scope> {
  const calls = yield* Ref.make(A.empty<string>())
  const kept = (what: string) => Ref.update(calls, A.append(what))
  const headOf = (number: number) =>
    world.again(number).pipe(
      Effect.map((pull) => O.getOrElse(O.fromUndefinedOr(world.pushed), () => pull.head)),
      Effect.orDie
    )
  const fakes = Layer.mergeAll(
    Layer.mock(ReadyGitHub)({
      openPulls: Effect.as(kept("list"), world.listed),
      pull: (number) => Effect.andThen(kept(`read #${number}`), world.again(number))
    }),
    Layer.mock(MergeGitHub)({
      target: (number) =>
        Effect.map(headOf(number), (head) =>
          MergeTarget.make({ number, id: `node-${number}`, head, body: "", open: true, draft: false, base: "main" })
        ),
      mainRun: Effect.succeed(mainOf("Passed")),
      nightRun: Effect.succeed(noNight),
      prRun: () =>
        Effect.succeed(
          PrRun.cases.Found.make({
            runId: 10,
            jobs: [CiJob.make({ name: "Types", state: "Passed" })],
            testedMain: O.some(sha("a"))
          })
        ),
      landing: () => Effect.succeed("Queue"),
      required: () => Effect.succeed([]),
      standing: (number) => Effect.map(headOf(number), (head) => QueueStanding.make({ head, position: O.none() })),
      disableAutoMerge: () => Effect.void,
      dequeue: () => Effect.void,
      enqueue: ({ number, head }) =>
        Effect.andThen(
          kept(`submit #${number} at ${Str.slice(0, 1)(head)}`),
          A.contains(world.turnedDown, number)
            ? Effect.fail(RepoError.make({ path: "gh", message: "the merge queue is paused" }))
            : Effect.succeed(1)
        )
    }),
    Layer.mock(MergeCheck)({ mainNow: Effect.succeed(sha("a")) }),
    Layer.mock(RoleStore)({ read: Effect.succeed(RoleTip.make({ commit: O.none(), record: O.some(held) })) }),
    Layer.mock(SessionSources)({ titlesSetting: Effect.succeedNone }),
    ConfigProvider.layer(ConfigProvider.fromUnknown({ T3CODE_THREAD_ID: world.thread }))
  )
  yield* TestClock.setTime(NOON)
  const built = yield* Layer.build(fakes)
  const failed = yield* orchestratorQueue().pipe(
    Effect.provideContext(built),
    Effect.match({ onFailure: (failure) => `${failure._tag}: ${failure.message}`, onSuccess: () => "" })
  )
  const [logs, errors] = yield* consoleLines
  return {
    failed,
    calls: yield* Ref.get(calls),
    printed: A.join(A.map(logs, String), "\n"),
    refused: A.join(A.map(errors, String), "\n")
  }
})

describe("orchestrator ready", () => {
  it.effect(
    "lists what is ready, what blocks the rest with its owner, and the queue, and fails no list for them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const waiting = Struct.assign(numbered({ number: 8, head: sha("e") }), {
        queue: O.some({ position: 1, state: "UNMERGEABLE" as const })
      })
      const built = yield* Layer.build(
        Layer.mergeAll(
          Layer.mock(ReadyGitHub)({ openPulls: Effect.succeed([ready, waiting]) }),
          Layer.mock(MergeGitHub)({
            mainRun: Effect.succeed(mainOf("Passed")),
            nightRun: Effect.succeed(noNight)
          }),
          Layer.mock(RoleStore)({ read: Effect.succeed(RoleTip.make({ commit: O.none(), record: O.none() })) })
        )
      )
      yield* TestClock.setTime(NOON)
      const report = yield* orchestratorReady().pipe(Effect.provideContext(built))
      const lines = readyLines(report)
      expect(A.every(lines, (line) => line.to === "Out")).toBe(true)
      const text = A.join(
        A.map(lines, (line) => line.text),
        "\n"
      )
      expect(text).toContain("Ready at 2026-12-26T12:00:00.000Z: 1 of 2 open pull requests.")
      expect(text).toContain("#7 ready at ddddddd: A change.")
      expect(text).toMatch(/#8 blocked: it is in the merge queue at place 1, UNMERGEABLE.*Owner: /)
      expect(text).toContain("  1. #8, UNMERGEABLE")
    })
  )

  it.effect(
    "says main could not be read and calls nothing ready when GitHub does not answer for its runs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const built = yield* Layer.build(
        Layer.mergeAll(
          Layer.mock(ReadyGitHub)({ openPulls: Effect.succeed([ready]) }),
          Layer.mock(MergeGitHub)({ mainRun: Effect.fail(unreadable), nightRun: Effect.succeed(noNight) }),
          Layer.mock(RoleStore)({ read: Effect.succeed(RoleTip.make({ commit: O.none(), record: O.none() })) })
        )
      )
      const report = yield* orchestratorReady().pipe(Effect.provideContext(built))
      expect(A.flatMap(report.rows, (row) => A.map(row.blockers, blockerWords))).toStrictEqual([
        "not known: main's runs could not be read: HTTP 502"
      ])
      expect(A.map(readyLines(report), (line) => line.text)).toContain(
        "main's last push run could not be read, so nothing is ready."
      )
    })
  )

  it("has every frozen path once", () => {
    const paths = A.flatMap(frozenFiles, (entry) => entry.paths)
    expect(A.dedupe(paths)).toStrictEqual(paths)
  })
})

describe("orchestrator ready --queue", () => {
  it.effect(
    "submits each ready one at the head it has just read, and never a blocked one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const moved = numbered({ number: 1, head: sha("f") })
      const seen = yield* queued({
        thread: "thread-holder",
        listed: [
          numbered({ number: 1, head: sha("d") }),
          Struct.assign(numbered({ number: 2, head: sha("e") }), { unresolved: 1 })
        ],
        again: () => Effect.succeed(moved),
        turnedDown: []
      })
      expect(seen.calls).toStrictEqual(["list", "read #1", "submit #1 at f"])
      expect(seen.failed).toBe("")
      expect(seen.printed).toContain("#2 blocked: 1 unresolved review thread.")
      expect(seen.printed).toContain("#1 is in the merge queue at place 1, at head ffffffff")
    })
  )

  it.effect(
    "names the head it checked to the gate, which refuses a head pushed after that",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const checked = numbered({ number: 1, head: sha("d") })
      const seen = yield* queued({
        thread: "thread-holder",
        listed: [checked],
        again: () => Effect.succeed(checked),
        turnedDown: [],
        pushed: sha("f")
      })
      expect(seen.calls).toStrictEqual(["list", "read #1"])
      expect(seen.refused).toContain("#1's head is ffffffff, not dddddddd: it was pushed since.")
      expect(seen.failed).toContain("CheckFailed")
    })
  )

  it.effect(
    "submits nothing that is blocked, or cannot be read, when it is read again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const seen = yield* queued({
        thread: "thread-holder",
        listed: [numbered({ number: 1, head: sha("d") }), numbered({ number: 2, head: sha("e") })],
        again: (number) =>
          number === 1
            ? Effect.succeed(Struct.assign(numbered({ number, head: sha("d") }), { labels: ["hold"] }))
            : Effect.fail(unreadable),
        turnedDown: []
      })
      expect(seen.calls).toStrictEqual(["list", "read #1", "read #2"])
      expect(seen.printed).toContain(
        "#1 was not submitted, since it changed after the list was read: it carries the hold label."
      )
      expect(seen.printed).toContain("not known: HTTP 502")
    })
  )

  it.effect(
    "does not send a head again that left the merge queue, before the list or after it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const left = O.some({ at: now, reason: "failed_checks" })
      const seen = yield* queued({
        thread: "thread-holder",
        listed: [
          Struct.assign(numbered({ number: 1, head: sha("d") }), { leftQueue: left }),
          numbered({ number: 2, head: sha("e") })
        ],
        again: (number) => Effect.succeed(Struct.assign(numbered({ number, head: sha("e") }), { leftQueue: left })),
        turnedDown: []
      })
      expect(seen.calls).toStrictEqual(["list", "read #2"])
      expect(seen.printed).toContain("#1 blocked: it left the merge queue unmerged")
      expect(seen.printed).toContain("#2 was not submitted, since it changed after the list was read: it left")
    })
  )

  it.effect(
    "goes on after a refusal, says it in the gate's words and then fails",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const seen = yield* queued({
        thread: "thread-holder",
        listed: [numbered({ number: 1, head: sha("d") }), numbered({ number: 2, head: sha("d") })],
        again: (number) => Effect.succeed(numbered({ number, head: sha("d") })),
        turnedDown: [1]
      })
      expect(seen.calls).toStrictEqual(["list", "read #1", "submit #1 at d", "read #2", "submit #2 at d"])
      expect(seen.refused).toContain("#1 was refused: ")
      expect(seen.refused).toContain("the merge queue is paused")
      expect(seen.failed).toContain("CheckFailed")
    })
  )

  it.effect(
    "refuses a session that does not hold the role before it reads or submits anything",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const seen = yield* queued({
        thread: "thread-other",
        listed: [ready],
        again: () => Effect.succeed(ready),
        turnedDown: []
      })
      expect(seen.calls).toStrictEqual([])
      expect(seen.failed).toContain("only the holder of the orchestrator role may use --queue")
    })
  )
})
