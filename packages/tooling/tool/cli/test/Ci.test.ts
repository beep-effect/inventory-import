/**
 * The `ci` steps, each run through the command line as a workflow's step runs it (`Command.runWith`, read through
 * `TestConsole`): what it prints on each stream, what it hands the runner's files and whether it stops the job, for
 * every case its old-against-new proof compared. Git is real, in temporary repositories with a bare `origin`; GitHub is
 * a stand-in, so no test writes to it; fallow is a stand-in answer of `bunx`.
 *
 * @packageDocumentation
 */

import type * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Formatter from "effect/Formatter"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as TestClock from "effect/testing/TestClock"
import * as TestConsole from "effect/testing/TestConsole"

import { CheckFailed, RepoError } from "../src/Cli.errors.ts"
import { Repo, toolAnswer } from "../src/Repo.service.ts"
import { CheckRecorder } from "../src/commands/Check/CheckRecorder.service.ts"
import { HostBudget } from "../src/commands/Check/HostBudget.service.ts"
import { ProcessMeter } from "../src/commands/Check/ProcessMeter.service.ts"
import type { CensusCacheShape } from "../src/commands/Ci/CensusCache.service.ts"
import { CensusCache } from "../src/commands/Ci/CensusCache.service.ts"
import { ciSteps } from "../src/commands/Ci/Ci.command.ts"
import { securityMarker, sharedCache } from "../src/commands/Ci/Ci.rules.ts"
import { IssueAuthor, IssueComment, OpenIssue } from "../src/commands/Ci/Ci.schema.ts"
import type { CiGitHubShape } from "../src/commands/Ci/CiGitHub.service.ts"
import { CiGitHub } from "../src/commands/Ci/CiGitHub.service.ts"
import { PullRequestLabels } from "../src/commands/Ci/Hold.schema.ts"
import { RunnerLive } from "../src/commands/Ci/Runner.service.ts"
import { ciGitHubStandIn, jobOf } from "./support/ciGitHub.ts"
import { inTree, json, repoRunLayer, testHost } from "./support/tree.ts"

const ci = Command.runWith(Command.make("ci").pipe(Command.withSubcommands(ciSteps)), { version: "0.0.0" })

/** A cache that keeps nothing: every attempt is read fresh. */
const emptyCache = () => {
  const kept: CensusCacheShape["kept"] = Effect.fn("CensusCache.kept")(() => Effect.succeedNone)
  const through: CensusCacheShape["through"] = Effect.fn("CensusCache.through")(
    (read: Parameters<CensusCacheShape["through"]>[0]) => read.fresh
  )
  return Layer.succeed(CensusCache, CensusCache.of({ kept, through }))
}

/** What one run of a step did: its lines on each stream, the runner's two files, and how it ended. */
interface Ran {
  readonly out: ReadonlyArray<string>
  readonly err: ReadonlyArray<string>
  readonly output: string
  readonly env: string
  readonly summary: string
  // literal-case: a test's own words for how a run ended, beside a failure's message text
  readonly ended: "ok" | "stopped" | string
  readonly writes: ReadonlyArray<string>
}

/** What a run of a step is given: its arguments, its settings, what GitHub answers and the tools it runs. */
interface StepRun {
  readonly args: ReadonlyArray<string>
  readonly vars?: R.ReadonlyRecord<string, string>
  readonly github?: Partial<CiGitHubShape>
  readonly tools?: Layer.Layer<Repo, never, Repo>
}

/** Runs `ci <args>` in the repository the test is in, with these settings and this GitHub. */
const step = Effect.fn("CiTest.step")(function* (
  run: StepRun
): Effect.fn.Return<Ran, RepoError, Repo | TestConsole.TestConsole | NodeServices.NodeServices | Scope.Scope> {
  const repo = yield* Repo
  const files = {
    output: repo.join(repo.root, ".runner/output"),
    env: repo.join(repo.root, ".runner/env"),
    summary: repo.join(repo.root, ".runner/summary")
  }
  yield* Effect.forEach(A.make(files.output, files.env, files.summary), (file) => repo.write(file, ""), {
    concurrency: 1,
    discard: true
  })
  const writes = yield* Ref.make<ReadonlyArray<string>>(A.empty())
  const logsAtStart = yield* TestConsole.logLines
  const errorsAtStart = yield* TestConsole.errorLines
  const vars = {
    GITHUB_OUTPUT: files.output,
    GITHUB_ENV: files.env,
    GITHUB_STEP_SUMMARY: files.summary,
    ...run.vars
  }
  const given = O.getOrElse(O.fromUndefinedOr(run.github), () => ({}))
  // The host of a run alone, counted by nobody: no test writes under the real home.
  const services = Layer.mergeAll(
    RunnerLive,
    emptyCache(),
    HostBudget.layerOf(testHost),
    CheckRecorder.layerNone,
    ProcessMeter.layerNone
  )
  const context = yield* O.fromUndefinedOr(run.tools).pipe(
    O.match({
      onNone: () => services,
      onSome: (tools) => Layer.merge(services, tools)
    }),
    Layer.build
  )
  // A GitHub that answers only what it is given, and keeps each write it is asked for.
  const github = ciGitHubStandIn({ given, kept: O.some((said: string) => Ref.update(writes, A.append(said))) })
  const result = yield* ci(run.args).pipe(
    Effect.provideContext(context),
    Effect.provideService(CiGitHub, github),
    Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(vars)),
    Effect.result
  )
  const ended = Result.match(result, {
    onSuccess: () => "ok",
    onFailure: (error) => (CheckFailed.is(error) ? "stopped" : RepoError.is(error) ? error.message : `${error}`)
  })
  const logs = yield* TestConsole.logLines
  const errors = yield* TestConsole.errorLines
  const output = yield* repo.text(files.output)
  const env = yield* repo.text(files.env)
  const summary = yield* repo.text(files.summary)
  const written = yield* Ref.get(writes)
  return {
    out: A.map(A.drop(logs, A.length(logsAtStart)), String),
    err: A.map(A.drop(errors, A.length(errorsAtStart)), String),
    output,
    env,
    summary,
    ended,
    writes: written
  }
})

/** git in the repository, by a test's own name and address; what it printed. */
const git = Effect.fn("CiTest.git")(function* (
  ...args: ReadonlyArray<string>
): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", [
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.test",
    "-c",
    "commit.gpgsign=false",
    "-c",
    "tag.gpgsign=false",
    ...args
  ])
  expect(answer.code, answer.stderr).toBe(0)
  return Str.trim(answer.stdout)
})

/** A commit of everything written so far; its hash. */
const commit = Effect.fn("CiTest.commit")(function* (message: string): Effect.fn.Return<string, RepoError, Repo> {
  yield* git("add", "--all")
  yield* git("commit", "-q", "--allow-empty", "-m", message)
  return yield* git("rev-parse", "HEAD")
})

/**
 * A history for the ledgers' base: c0 from before the ledgers, c1 that adds them and the defaults' baseline, s1 on a
 * branch from c1 that HEAD does not hold (a push forced over), and main's c2 and c3, HEAD.
 */
const ledgerHistory = Effect.fn("CiTest.ledgerHistory")(function* (): Effect.fn.Return<
  { readonly c0: string; readonly c1: string; readonly s1: string; readonly c2: string },
  RepoError,
  Repo
> {
  const repo = yield* Repo
  yield* git("init", "-q", "-b", "main")
  const c0 = yield* commit("c0")
  yield* repo.write(repo.join(repo.root, "packages/tooling/tool/cli/package.json"), "{}\n")
  yield* repo.write(repo.join(repo.root, "packages/review/package.json"), "{}\n")
  yield* repo.write(repo.join(repo.root, "packages/tooling/tool/cli/ledgers/waits.json"), "{}\n")
  yield* repo.write(repo.join(repo.root, "packages/tooling/tool/cli/ledgers/promises.json"), "{}\n")
  yield* repo.write(repo.join(repo.root, "defaults-baseline.json"), "{}\n")
  const c1 = yield* commit("c1")
  yield* git("checkout", "-q", "-b", "side")
  const s1 = yield* commit("s1")
  yield* git("checkout", "-q", "main")
  const c2 = yield* commit("c2")
  yield* repo.write(repo.join(repo.root, "packages/review/ledgers/waits.json"), "{}\n")
  yield* repo.write(repo.join(repo.root, "ledgers/promises.json"), "{}\n")
  yield* repo.write(repo.join(repo.root, "packages/review/test/fixtures/ledgers/example.json"), "{}\n")
  yield* git("rm", "packages/tooling/tool/cli/ledgers/waits.json", "packages/tooling/tool/cli/ledgers/promises.json")
  yield* commit("c3")
  return { c0, c1, s1, c2 }
})

/** A GitHub whose last passing push of the branch is this commit, or none. */
const passing = (sha: O.Option<string>): Partial<CiGitHubShape> => ({
  passingPushHeads: () => sha.pipe(O.toArray, Effect.succeed)
})

const noRunner =
  "No candidate holds the ledgers: the law takes its own base (the merge base with main; on main, HEAD^1)"

layer(TestConsole.layer)("ci ledger-base", (it) => {
  it.effect(
    "takes the passing run's commit when HEAD holds it and it holds every ledger",
    () =>
      inTree(
        {},
        Effect.gen(function* () {
          const { c1, c2 } = yield* ledgerHistory()
          const ran = yield* step({
            args: ["ledger-base"],
            vars: { GITHUB_REF_NAME: "main", BEFORE: c2 },
            github: passing(O.some(c1))
          })
          expect(ran).toMatchObject({
            out: [`The bans' ledgers are compared with ${c1}`],
            err: [],
            output: `ledger_base=${c1}\n`,
            ended: "ok"
          })
        })
      ),
    60_000
  )

  it.effect(
    "uses an earlier green push when the checked commit and a newer push already passed",
    () =>
      inTree(
        {},
        Effect.gen(function* () {
          const { c1, c2 } = yield* ledgerHistory()
          const newer = yield* git("rev-parse", "HEAD")
          yield* git("checkout", "--detach", c2)
          const ran = yield* step({
            args: ["ledger-base"],
            vars: { GITHUB_REF_NAME: "main", BEFORE: "" },
            github: { passingPushHeads: () => Effect.succeed([newer, c2, c1]) }
          })
          expect(ran).toMatchObject({
            out: [`The bans' ledgers are compared with ${c1}`],
            output: `ledger_base=${c1}\n`,
            ended: "ok"
          })
          const noEarlierRun = yield* step({
            args: ["ledger-base"],
            vars: { GITHUB_REF_NAME: "main", BEFORE: "" },
            github: { passingPushHeads: () => Effect.succeed([newer, c2]) }
          })
          expect(noEarlierRun).toMatchObject({ out: [noRunner], output: "", ended: "ok" })
        })
      ),
    60_000
  )

  it.effect(
    "takes where a candidate HEAD does not hold meets HEAD, when that holds the ledgers",
    () =>
      inTree(
        {},
        Effect.gen(function* () {
          const { c1, s1 } = yield* ledgerHistory()
          const ran = yield* step({
            args: ["ledger-base"],
            vars: { GITHUB_REF_NAME: "main", BEFORE: "" },
            github: passing(O.some(s1))
          })
          expect(ran).toMatchObject({
            out: [`The bans' ledgers are compared with ${c1}, where ${s1} and this push meet`],
            output: `ledger_base=${c1}\n`,
            ended: "ok"
          })
        })
      ),
    60_000
  )

  it.effect(
    "names no base when no candidate holds the ledgers, nor one that is not fetched",
    () =>
      inTree(
        {},
        Effect.gen(function* () {
          const { c0 } = yield* ledgerHistory()
          const old = yield* step({
            args: ["ledger-base"],
            vars: { GITHUB_REF_NAME: "main", BEFORE: c0 },
            github: passing(O.some(c0))
          })
          const absent = yield* step({
            args: ["ledger-base"],
            vars: { GITHUB_REF_NAME: "main", BEFORE: "0000000000000000000000000000000000000000" },
            github: passing(O.some("deadbeef"))
          })
          for (const ran of [old, absent]) expect(ran).toMatchObject({ out: [noRunner], output: "", ended: "ok" })
        })
      ),
    60_000
  )

  it.effect(
    "on main tries the push's before after the passing run, and on a release branch does not",
    () =>
      inTree(
        {},
        Effect.gen(function* () {
          const { c0, c2 } = yield* ledgerHistory()
          const onMain = yield* step({
            args: ["ledger-base"],
            vars: { GITHUB_REF_NAME: "main", BEFORE: c2 },
            github: passing(O.some(c0))
          })
          const onRelease = yield* step({
            args: ["ledger-base"],
            vars: { GITHUB_REF_NAME: "release/1.0", BEFORE: c2 },
            github: passing(O.some(c0))
          })
          expect(onMain).toMatchObject({
            out: [`The bans' ledgers are compared with ${c2}`],
            output: `ledger_base=${c2}\n`
          })
          expect(onRelease).toMatchObject({ out: [noRunner], output: "" })
        })
      ),
    60_000
  )

  it.effect(
    "reads a law's marker (ledgers/<law>.reads.json) as no ledger, so a base from before it still holds the ledgers",
    () =>
      inTree(
        {},
        Effect.gen(function* () {
          const repo = yield* Repo
          const { c2 } = yield* ledgerHistory()
          yield* repo.write(repo.join(repo.root, "ledgers/promises.reads.json"), '{ "reads": ["one", "two"] }\n')
          yield* commit("c4")
          const ran = yield* step({
            args: ["ledger-base"],
            vars: { GITHUB_REF_NAME: "main", BEFORE: "" },
            github: passing(O.some(c2))
          })
          expect(ran).toMatchObject({
            out: [`The bans' ledgers are compared with ${c2}`],
            output: `ledger_base=${c2}\n`,
            ended: "ok"
          })
        })
      ),
    60_000
  )

  it.effect(
    "warns when gh cannot list the runs, and goes on with the push's before",
    () =>
      inTree(
        {},
        Effect.gen(function* () {
          const { c2 } = yield* ledgerHistory()
          const ran = yield* step({
            args: ["ledger-base"],
            vars: { GITHUB_REF_NAME: "main", BEFORE: c2 },
            github: {
              passingPushHeads: () => Effect.fail(RepoError.make({ path: "gh", message: "gh exited 1: HTTP 503" }))
            }
          })
          expect(ran).toMatchObject({
            out: [
              "::warning::gh could not list this branch's passing runs, so the bans' ledgers fall back to the push's before or the law's own base",
              `The bans' ledgers are compared with ${c2}`
            ],
            err: ["gh exited 1: HTTP 503"],
            output: `ledger_base=${c2}\n`,
            ended: "ok"
          })
        })
      ),
    60_000
  )
})

layer(TestConsole.layer)("ci shared-cache and ci robot-pin", (it) => {
  it.effect("hands turbo the shared cache when every setting is given, and says none when one is not", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const all = { API: "https://cache.example", TEAM: "inventory", TOKEN: "t0ken", MODE: "local:rw,remote:r" }
        const settings = sharedCache({
          api: O.some(all.API),
          team: O.some(all.TEAM),
          token: O.some(Redacted.make(all.TOKEN)),
          mode: all.MODE
        })
        expect(Formatter.format(settings)).toContain("<redacted>")
        expect(Formatter.format(settings)).not.toContain(all.TOKEN)
        const shared = yield* step({ args: ["shared-cache"], vars: all })
        expect(shared).toMatchObject({
          out: ["The shared cache, team inventory: local:rw,remote:r"],
          env: "TURBO_API=https://cache.example\nTURBO_TEAM=inventory\nTURBO_TOKEN=t0ken\nTURBO_CACHE=local:rw,remote:r\n",
          ended: "ok"
        })
        for (const missing of ["API", "TEAM", "TOKEN"]) {
          const local = yield* step({ args: ["shared-cache"], vars: R.set(all, missing, "") })
          expect(local, missing).toMatchObject({
            out: ["No shared cache for this run: turbo keeps its local cache"],
            env: "",
            ended: "ok"
          })
        }
      })
    )
  )

  it.effect("prints a secret's line without its value where the runner has no file", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const ran = yield* step({
          args: ["shared-cache"],
          vars: { GITHUB_ENV: "", API: "a", TEAM: "t", TOKEN: "t0ken", MODE: "m" }
        })
        expect(ran.out).toEqual([
          "TURBO_API=a",
          "TURBO_TEAM=t",
          "TURBO_TOKEN=<redacted>",
          "TURBO_CACHE=m",
          "The shared cache, team t: m"
        ])
      })
    )
  )

  const pin = (value: unknown) => ({ "packages/ontology/robot.lock.json": json(value) })

  it.effect("reads the pin into the job's cache folder and the step's outputs", () =>
    inTree(
      pin({ tool: "ROBOT", release: "v1.9.11", sha256: "53cd", javaMajor: 17 }),
      Effect.gen(function* () {
        const ran = yield* step({ args: ["robot-pin"], vars: { RUNNER_TEMP: "/runner/tmp" } })
        expect(ran).toMatchObject({
          out: [],
          err: [],
          env: "XDG_CACHE_HOME=/runner/tmp/cache\n",
          output: "java=17\nsha256=53cd\nfolder=/runner/tmp/cache/inventory-import/robot/v1.9.11\n",
          ended: "ok"
        })
      })
    )
  )

  it.effect.each([
    { case: "a hash with a space", value: { release: "v1", sha256: "ab cd", javaMajor: 17 }, key: "sha256" },
    { case: "a release that climbs out", value: { release: "../x", sha256: "ab", javaMajor: 17 }, key: "release" },
    { case: "no hash", value: { release: "v1", javaMajor: 17 }, key: "sha256" }
  ])("stops on $case and names the key", ({ key, value }) =>
    inTree(
      pin(value),
      Effect.gen(function* () {
        const ran = yield* step({ args: ["robot-pin"], vars: { RUNNER_TEMP: "/runner/tmp" } })
        expect(ran).toMatchObject({
          err: [`robot.lock.json has no plain ${key}`],
          output: "",
          ended: "stopped"
        })
      })
    )
  )
})

/** A repository whose `origin` is a bare repository beside it, holding what was pushed. */
const withOrigin = Effect.fn("CiTest.withOrigin")(function* (): Effect.fn.Return<void, RepoError, Repo> {
  yield* git("init", "-q", "--bare", ".git/origin.git")
  yield* git("remote", "add", "origin", ".git/origin.git")
})

layer(TestConsole.layer)("ci staging-turn and ci release-head", (it) => {
  it.effect(
    "staging deploys a commit unless a newer commit of main passed CI already, and stops when GitHub or git cannot say",
    () =>
      inTree(
        {},
        Effect.gen(function* () {
          yield* git("init", "-q", "-b", "main")
          const older = yield* commit("chore: the older commit")
          const middle = yield* commit("chore: the commit CI checked")
          const head = yield* commit("chore: main's head")
          yield* git("checkout", "-q", "-b", "aside", older)
          const aside = yield* commit("chore: a commit main never held")
          yield* git("checkout", "-q", "main")
          yield* withOrigin()
          yield* git("push", "-q", "origin", "main")
          const asked = (input: { readonly checked: string; readonly passed: O.Option<string> }) =>
            step({ args: ["staging-turn", input.checked], github: passing(input.passed) })
          // The commit's own run is the last that passed: main has moved on to `head`, whose run has not passed.
          const itself = yield* asked({ checked: middle, passed: O.some(middle) })
          // GitHub has not listed the commit's own run yet, so the last it lists is an older commit's.
          const lagging = yield* asked({ checked: middle, passed: O.some(older) })
          // A newer commit passed first, or the commit's run was run again later: staging does not go back.
          const overtaken = yield* asked({ checked: middle, passed: O.some(head) })
          const apart = yield* asked({ checked: middle, passed: O.some(aside) })
          const none = yield* asked({ checked: middle, passed: O.none() })
          const refused = yield* step({
            args: ["staging-turn", middle],
            github: {
              passingPushHeads: () => Effect.fail(RepoError.make({ path: "gh", message: "gh exited 1: HTTP 503" }))
            }
          })
          yield* git("remote", "set-url", "origin", ".git/nowhere.git")
          const unreachable = yield* asked({ checked: middle, passed: O.some(head) })
          expect(itself).toMatchObject({ out: [], err: [], output: "deploy=true\n", ended: "ok" })
          expect(lagging).toMatchObject({ out: [], err: [], output: "deploy=true\n", ended: "ok" })
          expect(overtaken).toMatchObject({
            out: [
              `Not deploying ${middle}: ${head}, a newer commit of main, passed CI already, and its own run deploys staging.`
            ],
            output: "deploy=false\n",
            ended: "ok"
          })
          expect(apart).toMatchObject({
            err: [
              `git could not say which of ${middle} and ${aside}, the last commit of main that passed CI, is newer, so nothing is deployed.`
            ],
            output: "",
            ended: "stopped"
          })
          expect(none).toMatchObject({
            err: ["GitHub listed no passing push run of main, so nothing is deployed."],
            output: "",
            ended: "stopped"
          })
          expect(refused.output).toBe("")
          expect(refused.ended).not.toBe("ok")
          expect(unreachable.output).toBe("")
          expect(unreachable.ended).not.toBe("ok")
        })
      ),
    60_000
  )

  it.effect(
    "production deploys only a commit that is still its release branch's head and still carries the tag",
    () =>
      inTree(
        {},
        Effect.gen(function* () {
          yield* git("init", "-q", "-b", "release/1.0")
          const first = yield* commit("chore: release v1.0.0")
          yield* git("tag", "-a", "v1.0.0", "-m", "v1.0.0")
          yield* withOrigin()
          yield* git("push", "-q", "origin", "release/1.0", "v1.0.0")
          const asked: {
            (
              tag: string,
              options: { readonly branch?: string }
            ): (
              checked: string
            ) => Effect.Effect<Ran, RepoError, Repo | TestConsole.TestConsole | NodeServices.NodeServices | Scope.Scope>
            (
              checked: string,
              tag: string,
              options: { readonly branch?: string }
            ): Effect.Effect<Ran, RepoError, Repo | TestConsole.TestConsole | NodeServices.NodeServices | Scope.Scope>
          } = dual(3, (checked: string, tag: string, { branch = "release/1.0" }: { readonly branch?: string }) =>
            step({ args: ["release-head", branch, tag, checked] })
          )
          const ended = (ran: Ran) => ran.ended
          const whileHead = yield* asked(first, "v1.0.0", {})
          const noSuchTag = yield* asked(first, "v1.0.9", {})
          const noSuchBranch = yield* asked(first, "v1.0.0", { branch: "release/9.9" })
          // A later release of the line is pushed while the first waits for its approval.
          const second = yield* commit("chore: release v1.0.1")
          yield* git("tag", "-a", "v1.0.1", "-m", "v1.0.1")
          yield* git("push", "-q", "origin", "release/1.0", "v1.0.1")
          const replaced = yield* asked(first, "v1.0.0", {})
          const later = yield* asked(second, "v1.0.1", {})
          const movedTag = yield* asked(second, "v1.0.0", {})
          // Refs whose names only end as the real ones do, listed first by `git ls-remote`, answer for nothing.
          yield* git("push", "-q", "origin", `${first}:refs/heads/a/refs/heads/release/1.0`)
          yield* git("push", "-q", "origin", "v1.0.0:refs/tags/a/refs/tags/v1.0.1")
          const decoys = yield* Effect.all(
            [asked(first, "v1.0.0", {}), asked(first, "v1.0.1", {}), asked(second, "v1.0.1", {})],
            {
              concurrency: 1
            }
          )
          yield* git("push", "-q", "origin", "v1.0.1:refs/tags/a/refs/tags/v1.0.0")
          const decoyTagAtHead = yield* asked(second, "v1.0.0", {})
          expect(
            A.map([whileHead, noSuchTag, noSuchBranch, replaced, later, movedTag, ...decoys, decoyTagAtHead], ended)
          ).toEqual(["ok", "stopped", "stopped", "stopped", "ok", "stopped", "stopped", "stopped", "ok", "stopped"])
          expect(whileHead).toMatchObject({ out: [], err: [] })
          expect(noSuchTag.err).toEqual(["git could not say where release/1.0 and v1.0.9 are, so nothing is deployed."])
          expect(replaced.err).toEqual([
            `Not deploying v1.0.0 at ${first}: release/1.0 is at ${second} and v1.0.0 at ${first} now. A later release of this line took its place.`
          ])
        })
      ),
    60_000
  )
})

layer(TestConsole.layer)("ci reference", (it) => {
  it.effect(
    "the reference point starts at a passing commit of main, moves only forward, and refuses one off main",
    () =>
      inTree(
        {},
        Effect.gen(function* () {
          yield* git("init", "-q", "-b", "main")
          const first = yield* commit("chore: the first commit")
          const second = yield* commit("chore: the second commit")
          yield* withOrigin()
          yield* git("push", "-q", "origin", "main")
          const asked = (checked: string) => step({ args: ["reference", checked] })
          const at = Effect.fn("CiTest.referenceAt")(function* (): Effect.fn.Return<string, RepoError, Repo> {
            return yield* git("ls-remote", "origin", "refs/heads/reference")
          })
          const started = yield* asked(first)
          const startedAt = yield* at()
          const forward = yield* asked(second)
          const forwardAt = yield* at()
          // The first commit's run, run again, passes after the second's: the point stays.
          const older = yield* asked(first)
          const again = yield* asked(second)
          const keptAt = yield* at()
          // A commit on a branch that main does not hold, made without a checkout.
          const side = yield* git("commit-tree", "HEAD^{tree}", "-p", first, "-m", "chore: not on main")
          yield* git("push", "-q", "origin", `${side}:refs/heads/side`)
          const offMain = yield* asked(side)
          const offMainAt = yield* at()
          // The point moved off main's history by hand, as the ruleset refuses: the next run does not follow it.
          yield* git("push", "-q", "--force", "origin", `${side}:refs/heads/reference`)
          const third = yield* commit("chore: the third commit")
          yield* git("push", "-q", "origin", "main")
          const apart = yield* asked(third)
          const apartAt = yield* at()
          yield* git("push", "-q", "origin", "--delete", "main")
          const noMain = yield* asked(third)
          expect(started).toMatchObject({
            out: [`The reference point starts at ${first}, the first commit whose push run of main passed.`],
            err: [],
            ended: "ok"
          })
          expect(started.summary).toBe(
            `The reference point starts at ${first}, the first commit whose push run of main passed.\n`
          )
          expect(startedAt).toBe(`${first}\trefs/heads/reference`)
          expect(forward).toMatchObject({
            out: [`The reference point moves from ${first} to ${second}, whose push run of main passed.`],
            ended: "ok"
          })
          expect(forwardAt).toBe(`${second}\trefs/heads/reference`)
          expect(older).toMatchObject({
            out: [`The reference point stays at ${second}: it holds ${first} already, so a later run moved it first.`],
            ended: "ok"
          })
          expect(again).toMatchObject({ out: [`The reference point is at ${second} already.`], ended: "ok" })
          expect(keptAt).toBe(`${second}\trefs/heads/reference`)
          expect(offMain).toMatchObject({
            out: [],
            err: [`Not moving the reference point to ${side}: main's history (at ${second}) does not hold it.`],
            ended: "stopped"
          })
          expect(offMainAt).toBe(`${second}\trefs/heads/reference`)
          expect(apart).toMatchObject({
            err: [
              `Not moving the reference point to ${third}: it is at ${side}, and neither history holds the other: it was moved off main's history, which the branch's ruleset refuses.`
            ],
            ended: "stopped"
          })
          expect(apartAt).toBe(`${side}\trefs/heads/reference`)
          expect(noMain).toMatchObject({
            err: [`git could not say where main is, so the reference point stays where it is (asked for ${third}).`],
            ended: "stopped"
          })
        })
      ),
    60_000
  )
})

/** `bunx fallow security` answering this report, and exiting 1, which the step does not read. */
const fallowSays = (report: unknown) =>
  repoRunLayer((command, args) =>
    Effect.sync(() => {
      expect([command, ...args]).toEqual([
        "bunx",
        "fallow",
        "security",
        "--candidates",
        "--changed-since",
        "HEAD^1",
        "--format",
        "json",
        "--quiet"
      ])
      const stdout = json(report)
      return toolAnswer({ bytes: new TextEncoder().encode(stdout), stdout, stderr: "", code: 1 })
    })
  )

layer(TestConsole.layer)("ci fallow-tests", (it) => {
  const measured = {
    path: "case.test.ts",
    line: 42,
    name: "<arrow>",
    introduced: true,
    cyclomatic: 7,
    cognitive: 10
  }
  const callback = { ...measured, gate_exemption: "test-file" }
  const atLimit = { ...callback, crap: 120 }
  const inherited = { ...callback, introduced: false, cyclomatic: 22 }
  const found = (finding: { readonly rule: string; readonly details: unknown }) => ({
    ...finding,
    finding_id: "0",
    severity: "warn",
    actions: []
  })
  const cyclomatic = (details: unknown) => found({ rule: "high-cyclomatic-complexity", details })
  const cognitive = (details: unknown) => found({ rule: "high-cognitive-complexity", details })
  const report = (findings: ReadonlyArray<unknown>) =>
    json({
      kind: "audit",
      health: { findings, summary: { max_cyclomatic_threshold: 7, max_cognitive_threshold: 10 } }
    })
  it.effect("stops on either exceeded limit and prints each introduced test function", () =>
    inTree(
      {
        "audit.json": report([
          found({ rule: "high-crap-score", details: atLimit }),
          cyclomatic(inherited),
          cyclomatic({ ...callback, cyclomatic: 8 }),
          cognitive({ ...callback, cognitive: 11 })
        ])
      },
      Effect.gen(function* () {
        const ran = yield* step({ args: ["fallow-tests", "audit.json"] })
        expect(ran.ended).toBe("stopped")
        expect(ran.err).toEqual([
          "case.test.ts:42 <arrow> (introduced test function): cyclomatic 8/7, cognitive 10/10",
          "case.test.ts:42 <arrow> (introduced test function): cyclomatic 7/7, cognitive 11/10"
        ])
      })
    )
  )
  it.effect("prints a function above both limits once, though Fallow reports it for each", () =>
    inTree(
      {
        "audit.json": report([
          cyclomatic({ ...callback, cyclomatic: 8, cognitive: 11 }),
          cognitive({ ...callback, cyclomatic: 8, cognitive: 11 })
        ])
      },
      Effect.gen(function* () {
        const ran = yield* step({ args: ["fallow-tests", "audit.json"] })
        expect(ran.ended).toBe("stopped")
        expect(ran.err).toEqual(["case.test.ts:42 <arrow> (introduced test function): cyclomatic 8/7, cognitive 11/10"])
      })
    )
  )
  it.effect("passes the inclusive limits, advisory CRAP, inherited tests and native production findings", () =>
    inTree(
      {
        "audit.json": report([
          found({ rule: "high-crap-score", details: atLimit }),
          cyclomatic(inherited),
          cyclomatic({ ...measured, cyclomatic: 9 }),
          found({ rule: "untested-file", details: { path: "case.ts" } })
        ])
      },
      Effect.gen(function* () {
        const ran = yield* step({ args: ["fallow-tests", "audit.json"] })
        expect(ran).toMatchObject({ ended: "ok", err: [] })
      })
    )
  )
  it.effect("refuses a report without a health section, as Fallow 3 wrote it", () =>
    inTree(
      { "audit.json": json({ kind: "audit", complexity: { findings: [] } }) },
      Effect.gen(function* () {
        const ran = yield* step({ args: ["fallow-tests", "audit.json"] })
        expect(ran.ended).toContain("health")
      })
    )
  )
  it.effect("refuses a rule it does not know and a measured finding with no attribution", () =>
    inTree(
      {
        "rule.json": report([found({ rule: "high-branching", details: callback })]),
        "attribution.json": report([cyclomatic({ ...callback, introduced: undefined, cyclomatic: 8 })])
      },
      Effect.gen(function* () {
        const rule = yield* step({ args: ["fallow-tests", "rule.json"] })
        expect(rule.ended).toContain("rule")
        const attribution = yield* step({ args: ["fallow-tests", "attribution.json"] })
        expect(attribution.ended).toContain("introduced")
      })
    )
  )
})

const header = `${securityMarker}\n### fallow: security candidates on changed lines\n\n`

layer(TestConsole.layer)("ci security", (it) => {
  it.effect("writes None. for no candidates, to the summary alone when no pull request is named", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const ran = yield* step({
          args: ["security", "HEAD^1"],
          tools: fallowSays({ kind: "security", findings: [] })
        })
        expect(ran).toMatchObject({ summary: `${header}None.\n`, writes: [], ended: "ok" })
      })
    )
  )

  it.effect("refuses a report without the findings list, as Fallow 3 wrote it, instead of saying None.", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const ran = yield* step({
          args: ["security", "HEAD^1"],
          tools: fallowSays({ kind: "security", security_findings: [] })
        })
        expect(ran.summary).toBe("")
        expect(ran.ended).toContain("fallow's security report could not be read")
      })
    )
  )

  const findings = {
    kind: "security",
    findings: [
      {
        rule: "a|b",
        severity: "warn",
        details: { severity: "high", path: "x/y.ts", line: 3, evidence: "one | two\nthree", trace: [] }
      },
      { rule: "sink", severity: "warn", details: { severity: "low", path: "z.ts", line: 10, evidence: "plain" } }
    ]
  }
  // jq's `gsub("\\|"; "\\\\|")` wrote two backslashes before each `|` of the evidence, and a line break as a space.
  const table = String.raw`Candidates to verify, not vulnerabilities. Advisory; nothing here fails the run.

| Severity | Rule | Where | Evidence |
| --- | --- | --- | --- |
| high | a|b | ${"`x/y.ts:3`"} | one \\| two three |
| low | sink | ${"`z.ts:10`"} | plain |
`

  it.effect("writes the table as jq did, over its own comment when the pull request has one", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const comments = [
          IssueComment.make({ id: 1, body: "a reviewer's word" }),
          IssueComment.make({ id: 5, body: `${securityMarker}\nolder` })
        ]
        const ran = yield* step({
          args: ["security", "HEAD^1", "7"],
          vars: { GITHUB_REPOSITORY: "o/r" },
          github: { comments: () => Effect.succeed(comments) },
          tools: fallowSays(findings)
        })
        expect(ran.summary).toBe(`${header}${table}`)
        expect(ran.writes).toEqual([`edit 5 in o/r: ${header}${table}`])
      })
    )
  )

  it.effect("adds a comment when the pull request has none of its own", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const ran = yield* step({
          args: ["security", "HEAD^1", "7"],
          vars: { GITHUB_REPOSITORY: "o/r" },
          github: { comments: () => Effect.succeed([IssueComment.make({ id: 1, body: "a reviewer's word" })]) },
          tools: fallowSays({ kind: "security", findings: [] })
        })
        expect(ran.writes).toEqual([`comment on #7 in o/r: ${header}None.\n`])
      })
    )
  )

  it.effect("reads the comments again when GitHub does not answer the first time", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const refused = yield* Deferred.make<void>()
        const reads = yield* Ref.make(0)
        const comments = Effect.fnUntraced(function* (): Effect.fn.Return<ReadonlyArray<IssueComment>, RepoError> {
          const read = yield* Ref.updateAndGet(reads, Num.increment)
          if (read > 1) return [IssueComment.make({ id: 5, body: `${securityMarker}\nolder` })]
          yield* Deferred.succeed(refused, undefined)
          return yield* RepoError.make({ path: "gh", message: "No server is currently available (HTTP 503)" })
        })
        const running = yield* step({
          args: ["security", "HEAD^1", "7"],
          vars: { GITHUB_REPOSITORY: "o/r" },
          github: { comments },
          tools: fallowSays({ kind: "security", findings: [] })
        }).pipe(Effect.forkChild)
        yield* Deferred.await(refused)
        yield* TestClock.adjust("1 second")
        const ran = yield* Fiber.join(running)
        expect(ran).toMatchObject({ ended: "ok", writes: [`edit 5 in o/r: ${header}None.\n`] })
        const made = yield* Ref.get(reads)
        expect(made).toBe(2)
      })
    )
  )
})

const run = {
  GITHUB_REF: "refs/heads/main",
  GITHUB_EVENT_NAME: "workflow_dispatch",
  GITHUB_SERVER_URL: "https://github.com",
  GITHUB_REPOSITORY: "o/r",
  GITHUB_RUN_ID: "42"
}
const sentence = "The nightly run of the model's mutants failed"

layer(TestConsole.layer)("ci nightly-failed", (it) => {
  it.effect("comments on the open issue, passing over a pull request the list holds", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const ran = yield* step({
          args: ["nightly-failed", sentence],
          vars: run,
          github: {
            openWithLabel: (query) =>
              Effect.succeed(
                query.label === "proofs-nightly" && query.repository === "o/r"
                  ? [
                      OpenIssue.make({ number: 3, pullRequest: true }),
                      OpenIssue.make({ number: 9, pullRequest: false })
                    ]
                  : []
              )
          }
        })
        expect(ran).toMatchObject({
          out: [],
          err: [],
          ended: "ok",
          writes: [`comment on #9 in o/r: ${sentence}: https://github.com/o/r/actions/runs/42`]
        })
      })
    )
  )

  it.effect("opens the issue when only a pull request is open with the label", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const ran = yield* step({
          args: ["nightly-failed", sentence],
          vars: run,
          github: { openWithLabel: () => Effect.succeed([OpenIssue.make({ number: 3, pullRequest: true })]) }
        })
        expect(ran.writes).toEqual([
          `open "The nightly proofs failed" labelled proofs-nightly in o/r: ${sentence}: https://github.com/o/r/actions/runs/42`
        ])
      })
    )
  )

  it.effect("a turn of the rotation has an issue of its own", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const ran = yield* step({
          args: ["nightly-failed", "--rotation", sentence],
          vars: run,
          github: {
            openWithLabel: (query) => Effect.succeed(query.label === "proofs-nightly" ? [reportedIssue(39)] : [])
          }
        })
        expect(ran.writes).toEqual([
          `open "A turn of the nightly mutants with every file failed" labelled proofs-rotation in o/r: ${sentence}: https://github.com/o/r/actions/runs/42`
        ])
      })
    )
  )

  it.effect("says which setting is missing off GitHub's runner, and writes nothing", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const ran = yield* step({
          args: ["nightly-failed", sentence],
          vars: { GITHUB_SERVER_URL: "https://github.com" }
        })
        expect(ran).toMatchObject({
          ended: "GITHUB_REPOSITORY is not set: this step reads it from GitHub Actions' runner",
          writes: []
        })
      })
    )
  )
})

const proofResults = "success,success,success,success,success,success,success"
const proofNight = { ...run, GITHUB_WORKFLOW: "Proofs, every night", NIGHT_RESULTS: proofResults }
const ciNight = {
  ...run,
  GITHUB_EVENT_NAME: "schedule",
  GITHUB_WORKFLOW: "CI",
  NIGHT_RESULTS: `${proofResults},success,success`
}
const actionsAuthor = O.some(IssueAuthor.make({ login: "github-actions[bot]" }))
const reportAt = (id: number) => `${sentence}: https://github.com/o/r/actions/runs/${id}`
const reportedIssue = (id: number) =>
  OpenIssue.make({ number: 9, pullRequest: false, user: actionsAuthor, body: O.some(reportAt(id)) })
const labelledPull = OpenIssue.make({ number: 3, pullRequest: true })

layer(TestConsole.layer)("ci night-green", (it) => {
  it.effect("comments before closing only the matching issue for each passing workflow", () =>
    inTree(
      {},
      Effect.gen(function* () {
        for (const [vars, label] of [
          [proofNight, "proofs-nightly"],
          [ciNight, "main-nightly"]
        ] as const) {
          const ran = yield* step({
            args: ["night-green"],
            vars,
            github: {
              openWithLabel: (query) => Effect.succeed(query.label === label ? [labelledPull, reportedIssue(39)] : []),
              comments: () => Effect.succeed([IssueComment.make({ id: 1, user: actionsAuthor, body: reportAt(41) })])
            }
          })
          expect(ran).toMatchObject({
            ended: "ok",
            writes: [
              "comment on #9 in o/r: All required jobs passed on main. https://github.com/o/r/actions/runs/42",
              "close #9 in o/r"
            ]
          })
        }
      })
    )
  )

  it.effect("a green night leaves the rotation's issue open, since it ran another turn", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const ran = yield* step({
          args: ["night-green"],
          vars: proofNight,
          github: {
            openWithLabel: (query) => Effect.succeed(query.label === "proofs-rotation" ? [reportedIssue(39)] : [])
          }
        })
        expect(ran).toMatchObject({ ended: "ok", writes: [] })
      })
    )
  )

  it.effect("clears duplicate reports, ignoring links in discussion but preserving a newer bot failure", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const person = O.some(IssueAuthor.make({ login: "reviewer" }))
        const ran = yield* step({
          args: ["night-green"],
          vars: proofNight,
          github: {
            openWithLabel: () =>
              Effect.succeed([
                reportedIssue(39),
                OpenIssue.make({ number: 10, pullRequest: false, user: actionsAuthor, body: O.some(reportAt(100)) }),
                OpenIssue.make({ number: 11, pullRequest: false, user: actionsAuthor, body: O.some(reportAt(40)) })
              ]),
            comments: () =>
              Effect.succeed([
                IssueComment.make({ id: 1, user: person, body: reportAt(100) }),
                IssueComment.make({ id: 2, user: actionsAuthor, body: "See https://github.com/o/r/actions/runs/101" })
              ])
          }
        })
        expect(ran.writes).toEqual([
          "comment on #9 in o/r: All required jobs passed on main. https://github.com/o/r/actions/runs/42",
          "close #9 in o/r",
          "comment on #11 in o/r: All required jobs passed on main. https://github.com/o/r/actions/runs/42",
          "close #11 in o/r"
        ])
      })
    )
  )

  it.effect("a single success, a failed job, a skip or a cancellation cannot clear the issue", () =>
    inTree(
      {},
      Effect.gen(function* () {
        for (const results of [
          "success",
          // One job short: the night's results as they were before a job joined it.
          "success,success,success,success,success,success",
          "success,success,success,success,success,success,failure",
          "success,success,success,success,success,success,skipped",
          "success,success,success,success,success,success,cancelled"
        ]) {
          const ran = yield* step({ args: ["night-green"], vars: { ...proofNight, NIGHT_RESULTS: results } })
          expect(ran).toMatchObject({ ended: "ok", writes: [] })
        }
      })
    )
  )

  it.effect("a branch dispatch or ordinary push never looks up or writes either issue", () =>
    inTree(
      {},
      Effect.gen(function* () {
        for (const vars of [
          { ...proofNight, GITHUB_REF: "refs/heads/topic" },
          { ...ciNight, GITHUB_EVENT_NAME: "push" }
        ]) {
          for (const args of [["night-green"], ["night-red"], ["nightly-failed", sentence]]) {
            const ran = yield* step({ args, vars })
            expect(ran).toMatchObject({ ended: "ok", writes: [] })
          }
        }
      })
    )
  )

  it.effect("does nothing when no labelled issue is open, even with a labelled pull request", () =>
    inTree(
      {},
      Effect.gen(function* () {
        for (const open of [[], [labelledPull]]) {
          const ran = yield* step({
            args: ["night-green"],
            vars: ciNight,
            github: { openWithLabel: () => Effect.succeed(open) }
          })
          expect(ran).toMatchObject({ ended: "ok", writes: [] })
        }
      })
    )
  )

  it.effect("recognizes a newer red CI report by its first line", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const ran = yield* step({
          args: ["night-green"],
          vars: ciNight,
          github: {
            openWithLabel: () => Effect.succeed([reportedIssue(39)]),
            comments: () =>
              Effect.succeed([
                IssueComment.make({
                  id: 1,
                  user: actionsAuthor,
                  body: "The nightly run of everything on main, every task forced, is red: https://github.com/o/r/actions/runs/100\n\nRed: laws."
                })
              ])
          }
        })
        expect(ran).toMatchObject({ ended: "ok", writes: [] })
      })
    )
  )

  it.effect("an older green run leaves a newer report in the issue or a comment alone", () =>
    inTree(
      {},
      Effect.gen(function* () {
        for (const [first, latest] of [
          [100, 41],
          [39, 100]
        ] as const) {
          const ran = yield* step({
            args: ["night-green"],
            vars: proofNight,
            github: {
              openWithLabel: () => Effect.succeed([reportedIssue(first)]),
              comments: () =>
                Effect.succeed([IssueComment.make({ id: 1, user: actionsAuthor, body: reportAt(latest) })])
            }
          })
          expect(ran).toMatchObject({ ended: "ok", writes: [] })
        }
      })
    )
  )
})

/** A job of the red night as GitHub lists it, ended as given. */
const nightJob = (job: { readonly name: string; readonly end: "success" | "failure" }) =>
  jobOf({
    name: job.name,
    made: "2026-12-09T03:00:00Z",
    started: "2026-12-09T03:01:00Z",
    completed: "2026-12-09T03:20:00Z",
    conclusion: job.end
  })

const nightJobs = [
  nightJob({ name: "The plan of this run", end: "success" }),
  nightJob({ name: "The root laws", end: "failure" })
]

layer(TestConsole.layer)("ci night-red", (it) => {
  it.effect("opens the issue with the red jobs and the pull requests merged since the last green night", () =>
    inTree(
      {},
      Effect.gen(function* () {
        yield* git("init", "-q", "-b", "main")
        const green = yield* commit("chore: the last green night")
        yield* commit("Merge pull request #7 from o/first")
        yield* commit("docs: a note pushed straight to main")
        yield* commit("Merge pull request #9 from o/second")
        const ran = yield* step({
          args: ["night-red"],
          vars: run,
          github: {
            jobsOf: (asked) => Effect.succeed(asked.id === 42 && asked.repository === "o/r" ? nightJobs : []),
            greenNightHead: (branch) => Effect.succeed(branch === "main" ? O.some(green) : O.none()),
            openWithLabel: (query) =>
              Effect.succeed(query.label === "main-nightly" ? [OpenIssue.make({ number: 3, pullRequest: true })] : [])
          }
        })
        expect(ran.ended).toBe("ok")
        expect(ran.writes).toHaveLength(1)
        const [written] = ran.writes
        expect(written).toContain(
          'open "The nightly run of everything on main is red" labelled main-nightly in o/r: The nightly run of everything on main, every task forced, is red: https://github.com/o/r/actions/runs/42'
        )
        expect(written).toContain('Red: "The root laws".')
        expect(written).toContain(`Merged since the last green night (${Str.slice(0, 8)(green)}): #9, #7.`)
      })
    )
  )

  it.effect("comments on the open issue, and says when no green night is known yet", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const ran = yield* step({
          args: ["night-red"],
          vars: run,
          github: {
            jobsOf: () => Effect.succeed(nightJobs),
            greenNightHead: () => Effect.succeedNone,
            openWithLabel: () => Effect.succeed([OpenIssue.make({ number: 11, pullRequest: false })])
          }
        })
        expect(ran.ended).toBe("ok")
        expect(ran.writes).toHaveLength(1)
        const [written] = ran.writes
        expect(written).toContain("comment on #11 in o/r: ")
        expect(written).toContain("No green night of everything on main is known yet")
      })
    )
  )
})

layer(TestConsole.layer)("ci mirror-source", (it) => {
  const target = "https://inventory-git-staging.inventory-import-staging.workers.dev/beep-effect/inventory-import.git"
  const token = "synthetic-source-mirror-credential-for-tests"
  const start = Str.repeat("a", 40)
  const middle = Str.repeat("b", 40)
  const end = Str.repeat("c", 40)
  const args = ["mirror-source"]

  const source = "https://github.com/beep-effect/inventory-import.git"
  const main = "refs/heads/main"
  const bootstrap = "refs/beep/mirror-bootstrap"
  const measure = ["rev-list", "--disk-usage", "--objects"]
  const snapshot = { argv: ["ls-remote", "--refs", "--heads", "--tags", target], stdout: `${start}\t${main}\n` }
  const clone = { argv: ["clone", "--bare", "--tags", source, "."], stdout: "" }
  const inspect = { argv: ["cat-file", "--batch-check=%(objecttype)"], stdout: "commit\n" }
  const probe = [snapshot, clone, inspect]
  const beforeFirstPush = [
    ...probe,
    { argv: ["rev-list", "--first-parent", "--reverse", main, `^${start}`], stdout: `${middle}\n${end}\n` },
    { argv: [...measure, end, `^${start}`], stdout: "70000000" },
    { argv: [...measure, middle, `^${start}`], stdout: "35000000" },
    { argv: ["push", target, `+${middle}:${bootstrap}`], stdout: "" }
  ]
  const seeded = [
    ...beforeFirstPush,
    { argv: [...measure, end, `^${middle}`], stdout: "35000000" },
    { argv: ["push", target, `+${end}:${bootstrap}`], stdout: "" }
  ]
  for (const { name, commands, interrupted, ended } of [
    {
      name: "seeds a large delta before the atomic mirror",
      commands: [...seeded, snapshot, { argv: ["push", "--mirror", "--atomic", target], stdout: "" }],
      interrupted: false,
      ended: "ok"
    },
    {
      name: "keeps main unchanged on an interrupted seed",
      commands: beforeFirstPush,
      interrupted: true,
      ended: "git push failed with exit code 1."
    },
    {
      name: "stops when Git cannot inspect the old tip",
      commands: probe,
      interrupted: true,
      ended: "git cat-file failed with exit code 1."
    },
    {
      name: "refuses a remote main tip that names a tree in the clone",
      commands: [snapshot, clone, { ...inspect, stdout: "tree\n" }],
      interrupted: false,
      ended: "The mirror's main tip is not a commit in the source clone."
    },
    {
      name: "stops before overwriting a tag added during the seed",
      commands: [...seeded, { ...snapshot, stdout: `${snapshot.stdout}${middle}\trefs/tags/new\n` }],
      interrupted: false,
      ended: "The mirror changed during the refresh. Start again with a fresh clone."
    }
  ]) {
    it.effect(name, () =>
      inTree(
        {},
        Effect.gen(function* () {
          const calls = yield* Ref.make(0)
          const tools = repoRunLayer(
            Effect.fnUntraced(function* (
              ...[command, argv, options]: Parameters<Repo["Service"]["run"]>
            ): Effect.fn.Return<ReturnType<typeof toolAnswer>> {
              const index = yield* Ref.getAndUpdate(calls, Num.increment)
              const expected = commands[index]
              assertDefined(expected)
              expect(command).toBe("git")
              expect(argv).toEqual(expected.argv)
              const env = options?.env
              expect(env).toHaveProperty("GIT_MIRROR_TOKEN", "")
              expect(options?.stdin).toBe(argv[0] === "cat-file" ? `${start}\n` : undefined)
              if (!A.contains(argv, target)) {
                expect(env).not.toHaveProperty("GIT_CONFIG_VALUE_0")
              } else {
                expect(env).toMatchObject({
                  GIT_CONFIG_KEY_0: `http.${target}.extraHeader`,
                  GIT_CONFIG_VALUE_0: `Authorization: Bearer ${token}`,
                  GIT_CONFIG_KEY_1: "http.followRedirects",
                  GIT_CONFIG_VALUE_1: "false"
                })
              }
              const fail = interrupted && index === commands.length - 1
              return toolAnswer({
                bytes: new TextEncoder().encode(expected.stdout),
                stdout: expected.stdout,
                ...(fail ? { stderr: token, code: 1 } : { stderr: "", code: 0 })
              })
            })
          )
          const run = yield* step({ args, vars: { GIT_MIRROR_TOKEN: token }, tools })
          const count = yield* Ref.get(calls)
          expect(run.ended).toBe(ended)
          expect(count).toBe(commands.length)
        })
      )
    )
  }

  it.effect("recovers after a rewrite and mirrors a real branch named mirror-bootstrap", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        const mirror = repo.join(repo.root, ".git/mirror.git")
        yield* git("init", "-q", "-b", "main")
        const old = yield* commit("old main")
        yield* git("init", "-q", "--bare", "-b", "main", mirror)
        yield* git("push", mirror, main, `${old}:${bootstrap}`)
        yield* git("checkout", "-q", "--orphan", "rewritten")
        const first = yield* commit("rewritten root")
        yield* git("branch", "-M", "main")
        yield* git("branch", "mirror-bootstrap", first)
        const tip = yield* commit("new main")

        // Use Git's transport even for the local clone so unreachable objects stay behind.
        const tools = repoRunLayer((command, argv, options) => {
          const local = A.map(argv, (arg) => {
            if (arg === source) return `file://${repo.root}`
            if (arg === target) return mirror
            return arg
          })
          return repo.run(command, local, { ...options, env: { ...options?.env, GIT_ALLOW_PROTOCOL: "file" } })
        })
        const run = yield* step({ args, vars: { GIT_MIRROR_TOKEN: token }, tools })
        expect(run.ended).toBe("ok")
        const refs = yield* git("ls-remote", "--refs", mirror)
        expect(refs).toBe(`${tip}\t${main}\n${first}\trefs/heads/mirror-bootstrap`)
      })
    )
  )
})

layer(TestConsole.layer)("ci mask-deploy-emails", (it) => {
  it.effect("registers each address before output, and stays silent off the Actions runner", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const vars = {
          PREVIEW_ACCESS: "one@example.test, two@example.test",
          SIGN_UP: "two@example.test, three@example.test"
        }
        const args = ["mask-deploy-emails"]
        const runner = yield* step({ args, vars: R.set(vars, "GITHUB_ACTIONS", "true") })
        const workstation = yield* step({ args, vars })
        expect(runner).toMatchObject({
          out: ["::add-mask::one@example.test", "::add-mask::two@example.test", "::add-mask::three@example.test"],
          err: [],
          ended: "ok"
        })
        expect(workstation).toMatchObject({ out: [], err: [], ended: "ok" })
      })
    )
  )
})

layer(TestConsole.layer)("ci not-held", (it) => {
  const repository = "beep-effect/inventory-import"
  const pullRef = "refs/pull/42/merge"
  const queueRef = `refs/heads/gh-readonly-queue/main/pr-42-${Str.repeat("a", 40)}`

  const checkHold = (ref: string) => (labels: CiGitHubShape["pullRequestLabels"]) =>
    inTree(
      {},
      step({
        args: ["not-held"],
        vars: { GITHUB_REPOSITORY: repository, GITHUB_REF: ref },
        github: {
          pullRequestLabels: (pull) => {
            expect(pull).toMatchObject({ repository, number: 42 })
            return labels(pull)
          }
        }
      })
    )

  const held: CiGitHubShape["pullRequestLabels"] = () =>
    Effect.succeed(PullRequestLabels.make({ labels: [{ name: "hold" }] }))

  it.effect("fails a pull request with the hold label", () =>
    checkHold(pullRef)(held).pipe(
      Effect.map((ran) =>
        expect(ran.ended).toBe("Pull request #42 is held. Remove its hold label to allow it to merge.")
      )
    )
  )

  it.effect("passes when the pull request has no hold label", () =>
    checkHold(pullRef)(() => Effect.succeed(PullRequestLabels.make({ labels: [{ name: "bug" }] }))).pipe(
      Effect.map((ran) => expect(ran).toMatchObject({ ended: "ok", out: ["Pull request #42 is not held."] }))
    )
  )

  it.effect("fails a merge group for a held pull request", () =>
    checkHold(queueRef)(held).pipe(
      Effect.map((ran) =>
        expect(ran.ended).toBe("Pull request #42 is held. Remove its hold label to allow it to merge.")
      )
    )
  )

  it.effect("fails a merge group whose pull request GitHub cannot find", () =>
    checkHold(queueRef)(() => RepoError.make({ path: "gh", message: "HTTP 404: pull request not found" })).pipe(
      Effect.map((ran) => expect(ran.ended).toBe("HTTP 404: pull request not found"))
    )
  )

  it.effect("fails a merge group ref that does not identify a pull request", () =>
    checkHold("refs/heads/gh-readonly-queue/main/unknown")(held).pipe(
      Effect.map((ran) => expect(ran.ended).toContain("GITHUB_REF"))
    )
  )
})
