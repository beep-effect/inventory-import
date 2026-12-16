/**
 * The loop's two commands, run in process against a local ingest Worker holding invented replay candidates and the
 * Witness sessions they were cut from. `loop-proposal` counts an assessed pattern and hands a proposal that clears the
 * bar to publication; `loop-weekly` cuts, reads and reviews before it publishes. git, gh, beep-cli and the review
 * session are scripted: no process runs and GitHub is not reached.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { layer } from "@effect/vitest"
import { assertFailure, assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Digest from "effect/crypto/Digest"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestClock from "effect/testing/TestClock"
import * as TestConsole from "effect/testing/TestConsole"

import { Miniflare, convertV4MiniflareOptions } from "miniflare"

import type { CandidateStoreFailed } from "@beep/agent-record-model/AgentRecord"
import { ReplayCandidate, candidateKey } from "@beep/agent-record-model/ReplayCandidate"
import { WitnessSession } from "@beep/agent-record-model/Witness"
import type { RebuildStopped } from "@beep/agent-record/AgentRecordTool"
import { UnknownValue } from "@beep/schema/Wire"

import { agentsCommand } from "../src/Agents.command.ts"
import { workerStore } from "../src/LoopStore.service.ts"
import { openParquet, writePartition } from "../src/Parquet.task.ts"
import { answerOf, effectfulSpawner, printed, saidFailure, scriptedSpawner } from "./support/Processes.fixture.ts"
import { workerScript } from "./support/Worker.fixture.ts"

const repository = "beep-effect/inventory-import"
const loop = "synthetic-loop-credential"
const pattern = "The same validation was missed before each change reached main."
const marker = "PLANTED-MARKER-7c31"
const digits = ["1", "2", "3", "4", "5", "6"]
const unknown = { kind: "Unknown" } as const
const settings = {
  modelAsked: unknown,
  modelAnswered: unknown,
  effort: unknown,
  ultracode: unknown,
  fastMode: unknown,
  harnessVersion: unknown,
  route: unknown
}
const tip = Str.repeat("f", 40)
const head = Str.repeat("a", 40)
const openLoopPull = `[{"headRefName":"agent-loop/proposal-${Str.repeat("9", 40)}","labels":[{"name":"agent-loop"}],"url":"https://github.com/${repository}/pull/7"}]`
const occupied = "Loop pull requests open: 1, allowed: 1. This run opens none."
const unchecked = "Check out the prepared commit on agent-loop/proposal-<full HEAD>."
const at = (day: string) => DateTime.toEpochMillis(DateTime.makeUnsafe(day))

/** The private assessment of every case under one `cases` pattern; the change addresses `pattern`. */
const assessmentText = (input: { readonly keys: ReadonlyArray<string>; readonly cases: string }) =>
  UnknownValue.FromJson.encodeUnknownEffect({
    kind: "Doc",
    path: "docs/example.md",
    expects: "ReworkRate",
    pattern,
    cases: A.map(input.keys, (key) => ({ key, pattern: input.cases }))
  })

/**
 * git, gh, beep-cli and the review session as the loop reads them: one merge on main with no pull request, the open
 * pull requests given, a prepared commit that is not on its proposal branch, and a review that writes nothing.
 */
const loopScript = (openPulls: string) =>
  answerOf({
    exact: {
      "claude auth status --json": '{"loggedIn":true,"apiProvider":"firstParty","authMethod":"claude.ai"}',
      "claude --help":
        "--restricted --safe-mode --setting-sources --no-session-persistence --no-chrome --tools --strict-mcp-config --mcp-config --effort --model --add-dir --permission-mode",
      "git config --get remote.origin.url": `https://github.com/${repository}.git`,
      "git rev-parse --is-shallow-repository": "false",
      "git rev-parse refs/remotes/origin/main": tip,
      "git rev-parse --verify HEAD": head,
      "git symbolic-ref --short HEAD": "main"
    },
    prefixes: [
      ["gh ", openPulls],
      ["beep-cli pr opener-claims ", "[]"],
      ["claude ", ""],
      ["git log -z ", ""],
      ["git log ", `${tip} 2031-01-05T00:00:00Z`],
      ["git ", ""]
    ]
  })

/** Publication's processes, with `openPulls` as GitHub's open pull requests. */
const publication = (openPulls: string) => scriptedSpawner(loopScript(openPulls))

/** Run `effect`, and give what it returned with the lines it printed. */
const withLines = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  TestConsole.logLines.pipe(
    Effect.flatMap((before) =>
      Effect.zipWith(effect, TestConsole.logLines, (value, after) => ({
        value,
        lines: A.filter(A.drop(after, before.length), P.isString)
      }))
    )
  )

/** Run `bun run beep agents …` in process, as the person in `home` with the loop credential given. */
const runAgents = (input: {
  readonly args: ReadonlyArray<string>
  readonly home: string
  readonly credential: string
  readonly spawner: ChildProcessSpawner.ChildProcessSpawner["Service"]
}) =>
  Command.runWith(agentsCommand, { version: "0.0.0" })(input.args).pipe(
    Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, input.spawner),
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromUnknown({ HOME: input.home, AGENT_LOOP: input.credential })
    ),
    Effect.result,
    withLines
  )

/** Whether one of `lines` contains `fragment`. */
const heard = (lines: ReadonlyArray<string>) => (fragment: string) => A.some(lines, Str.includes(fragment))

/**
 * A local Worker holding six invented replay candidates of one repository, five reverted and one reworked, the Witness
 * sessions they were cut from (the first on 1 January 2031, the rest on the 15th), an enrollment naming the Worker,
 * and the private assessment of all six under the change's own pattern.
 */
const world = Effect.fnUntraced(function* (): Effect.fn.Return<
  {
    readonly home: string
    readonly data: string
    readonly enrollment: string
    readonly assessment: string
    readonly keys: ReadonlyArray<string>
  },
  S.SchemaError | PlatformError.PlatformError | RebuildStopped | CandidateStoreFailed,
  FileSystem.FileSystem | Path.Path | Scope.Scope | HttpClient.HttpClient
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const script = yield* workerScript
  const worker = yield* Effect.acquireRelease(
    Effect.sync(
      () =>
        new Miniflare(
          convertV4MiniflareOptions({
            modules: true,
            script,
            compatibilityDate: "2026-11-01",
            compatibilityFlags: ["nodejs_compat"],
            r2Buckets: ["EVIDENCE"],
            bindings: { AGENT_RECORD_ADMIN: "invented", AGENT_RECORD_REBUILD: "invented-rebuild", AGENT_LOOP: loop }
          })
        )
    ),
    (mf) => Effect.promise(() => mf.dispose())
  )
  const url = (yield* Effect.promise(() => worker.ready)).origin
  const home = yield* fs.makeTempDirectoryScoped()
  const data = path.join(home, "data")
  const candidates = yield* Effect.forEach(
    digits,
    (digit) =>
      ReplayCandidate.decodeEffect({
        repository,
        session: { harness: "ClaudeCode", sessionId: `loop-session-${digit}` },
        merge: Str.repeat(digit, 40),
        failure:
          digit === "1"
            ? { kind: "Reworked", by: [Str.repeat("a", 40)], lines: 2 }
            : { kind: "Reverted", by: Str.repeat("b", 40) },
        segments: [Str.repeat(digit, 64)],
        transcript: `{"text":"${marker}"}`,
        cutBy: "replay-cut@1"
      }),
    { concurrency: 1 }
  )
  const store = yield* workerStore({ url, credential: Redacted.make(loop) })
  yield* Effect.forEach(candidates, (candidate) => store.put(candidate), { concurrency: 1, discard: true })
  const sessions = yield* Effect.forEach(
    digits,
    (digit, index) =>
      S.decodeEffect(WitnessSession)({
        kind: "session",
        session: { harness: "ClaudeCode", sessionId: `loop-session-${digit}` },
        writer: { person: "octocat", machine: "invented", account: unknown },
        repository,
        root: "/invented",
        file: `loop-session-${digit}.jsonl`,
        worktree: unknown,
        branch: unknown,
        settings,
        startedAt: index === 0 ? "2031-01-01T00:00:00.000Z" : "2031-01-15T00:00:00.000Z",
        parsedBy: "claude-code@1",
        evidence: [Str.repeat(digit, 64)]
      }),
    { concurrency: 1 }
  )
  const partition = path.join(data, "tables", "session", "date=2031-01-01")
  yield* fs.makeDirectory(partition, { recursive: true })
  const json = yield* WitnessSession.Collection.FromJson.encodeEffect(sessions)
  const connection = yield* openParquet()
  yield* writePartition({ connection, table: "session", file: path.join(partition, "part-1.parquet"), json })
  const enrollment = path.join(home, "enrollment.json")
  const enrolled = yield* UnknownValue.FromJson.encodeUnknownEffect({
    worker: url,
    person: "octocat",
    machine: "invented",
    repositories: [{ repository, clones: [path.join(home, "clone")] }]
  })
  yield* fs.writeFileString(enrollment, enrolled)
  const keys = A.map(candidates, candidateKey)
  const assessment = path.join(home, "assessment.json")
  const assessed = yield* assessmentText({ keys, cases: pattern })
  yield* fs.writeFileString(assessment, assessed)
  return { home, data, enrollment, assessment, keys }
})

type Fails = S.SchemaError | PlatformError.PlatformError | RebuildStopped | CandidateStoreFailed
type Needs =
  | FileSystem.FileSystem
  | Path.Path
  | Scope.Scope
  | HttpClient.HttpClient
  | Command.Environment
  | Digest.Digest
  | SecureRandom.SecureRandom

const services = Layer.mergeAll(
  NodeServices.layer,
  FetchHttpClient.layer,
  Digest.layerWebCrypto,
  SecureRandom.layerWebCrypto
)

layer(services)("the loop's commands", (it) => {
  it.effect(
    "loop-proposal counts the assessed pattern, says whether it clears the bar, and hands a clearing proposal to publication",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { home, data, enrollment, assessment, keys } = yield* world()
      yield* TestClock.setTime(at("2031-01-20T00:00:00Z"))
      const proposal = (input: {
        readonly assessment: string
        readonly publish: boolean
        readonly openPulls: string
      }) =>
        runAgents({
          args: [
            "loop-proposal",
            repository,
            "--enrollment",
            enrollment,
            "--data",
            data,
            "--assessment",
            input.assessment,
            ...(input.publish ? ["--publish"] : [])
          ],
          home,
          credential: loop,
          spawner: publication(input.openPulls)
        })

      const counted = yield* proposal({ assessment, publish: false, openPulls: "[]" })
      assertSuccess(counted.value, undefined)
      const countedSaid = heard(counted.lines)
      assertTrue(countedSaid("Pattern: 1 reworked, 5 reverted, 14 days. Sessions not judged: 0."))
      assertTrue(countedSaid("The proposal clears the evidence bar. This run opens none."))

      const unmatched = path.join(home, "unmatched.json")
      const elsewhere = yield* assessmentText({ keys, cases: "Another failure." })
      yield* fs.writeFileString(unmatched, elsewhere)
      const short = yield* proposal({ assessment: unmatched, publish: false, openPulls: "[]" })
      assertSuccess(short.value, undefined)
      assertTrue(heard(short.lines)("No valid proposal meets the evidence bar. This run opens none."))

      const blocked = yield* proposal({ assessment, publish: true, openPulls: openLoopPull })
      assertSuccess(blocked.value, undefined)
      assertTrue(heard(blocked.lines)(occupied))
      assertTrue(!heard(blocked.lines)("The proposal clears the evidence bar."))

      const handed = yield* proposal({ assessment, publish: true, openPulls: "[]" })
      assertFailure(saidFailure(handed.value), { tag: "TransferStopped", reason: unchecked })
    }),
    60_000
  )

  it.effect(
    "loop-weekly checks the open pull requests and the credential, cuts, and reviews only cases that clear the bar",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Fails, Needs> {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const { home, data, enrollment, keys } = yield* world()
      /** The weekly run's processes; with `writes`, the review session leaves its assessment where it was told to. */
      const weekly = (input: { readonly openPulls: string; readonly writes: boolean }) =>
        effectfulSpawner((command) =>
          command.program === "claude" && A.contains(command.args, "--print") && input.writes
            ? assessmentText({ keys, cases: pattern }).pipe(
                Effect.flatMap((text) =>
                  fs.writeFileString(
                    path.join(
                      O.getOrElse(A.last(command.args), () => home),
                      "assessment.json"
                    ),
                    text
                  )
                ),
                Effect.orDie,
                Effect.as(printed(""))
              )
            : Effect.succeed(loopScript(input.openPulls)(command))
        )
      const run = (input: { readonly credential: string; readonly openPulls: string; readonly writes: boolean }) =>
        runAgents({
          args: ["loop-weekly", repository, "--enrollment", enrollment, "--data", data],
          home,
          credential: input.credential,
          spawner: weekly({ openPulls: input.openPulls, writes: input.writes })
        })

      yield* TestClock.setTime(at("2031-01-10T00:00:00Z"))
      const early = yield* run({ credential: loop, openPulls: "[]", writes: false })
      assertSuccess(early.value, undefined)
      const earlySaid = heard(early.lines)
      assertTrue(earlySaid("Read 6 sessions. Linked merges: 0 judged, 0 could not be judged; 0 reworked or reverted."))
      assertTrue(earlySaid("Usable replay cases: 1 over 0 days. This run opens none."))

      yield* TestClock.setTime(at("2031-01-20T00:00:00Z"))
      const blocked = yield* run({ credential: loop, openPulls: openLoopPull, writes: false })
      assertSuccess(blocked.value, undefined)
      assertTrue(heard(blocked.lines)(occupied))
      assertTrue(!heard(blocked.lines)("Read 6 sessions."))

      const refused = yield* run({ credential: "not-the-loop-credential", openPulls: "[]", writes: false })
      assertFailure(saidFailure(refused.value), {
        tag: "TransferStopped",
        reason: "The Worker did not verify the loop credential."
      })

      const reviewed = yield* run({ credential: loop, openPulls: "[]", writes: false })
      assertSuccess(reviewed.value, undefined)
      assertTrue(heard(reviewed.lines)("The private review prepared no proposal."))

      const prepared = yield* run({ credential: loop, openPulls: "[]", writes: true })
      assertFailure(saidFailure(prepared.value), { tag: "TransferStopped", reason: unchecked })
    }),
    60_000
  )
})
