import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo, toolAnswer } from "../src/Repo.service.ts"
import { GitHub, GitHubLive, bodyUpdate, newPullRequest } from "../src/commands/Pr/GitHub.service.ts"
import type { PrOutcome } from "../src/commands/Pr/Pr.task.ts"
/**
 * `pr open`, `pr body` and `pr footer` on a small repository of their own: a real git history in a temporary folder
 * with a bare repository inside its `.git` as origin, GitHub a stand-in holding pull requests in memory, and the
 * session's sources stand-ins that answer from a table. Nothing reaches GitHub, T3, the network or $HOME.
 *
 * @packageDocumentation
 */
import { prOutcomeIs } from "../src/commands/Pr/Pr.task.ts"
import { openPr, openRequest, outcomeLines, previewFooter, replaceBody } from "../src/commands/Pr/Pr.task.ts"
import { END_MARKER, START_MARKER } from "../src/commands/Pr/Provenance.rules.ts"
import { SessionSources } from "../src/commands/Pr/SessionSources.service.ts"
import type { PullRequest } from "../src/commands/Pr/Sources.schema.ts"
import type { SessionFixture, SourceTable, StandInGitHub } from "./support/pr.ts"
import {
  GitHubFixture,
  githubFixtureLayer,
  pullRequest,
  seedSources,
  sessionFixtureLayer,
  thread,
  withEnv
} from "./support/pr.ts"
import { inTree, repoRunLayer } from "./support/tree.ts"

/** git, in the repository the test made; a step that fails fails the test with what git said. */
const git = Effect.fn("test.git")(function* (
  ...args: ReadonlyArray<string>
): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", args)
  expect(answer.code, `git ${A.join(args, " ")}: ${answer.stderr}`).toBe(0)
  return Str.trim(answer.stdout)
})

/** A commit of one file with this subject. */
const commit = Effect.fn("test.commit")(function* (change: {
  readonly file: string
  readonly subject: string
}): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  yield* repo.write(repo.join(repo.root, change.file), `${change.subject}\n`)
  yield* git("add", change.file)
  yield* git("commit", "-q", "-m", change.subject)
})

/** main pushed to an origin of its own, then a work branch with a change to a goal packet, pushed or not. */
const onBranch = Effect.fn("test.onBranch")(function* (start: {
  readonly branch: string
  readonly pushed: boolean
}): Effect.fn.Return<void, RepoError, Repo> {
  const { branch, pushed } = start
  yield* git("init", "-q", "-b", "main")
  yield* git("config", "user.name", "Test")
  yield* git("config", "user.email", "test@example.test")
  yield* git("config", "commit.gpgsign", "false")
  yield* git("add", "--all")
  yield* git("commit", "-q", "-m", "chore: the start")
  yield* git("init", "-q", "--bare", ".git/origin.git")
  yield* git("remote", "add", "origin", ".git/origin.git")
  yield* git("push", "-q", "origin", "main")
  yield* git("switch", "-q", "-c", branch)
  yield* commit({ file: "goals/demo/PLAN.md", subject: "docs(goals): the demo plan" })
  if (pushed) yield* git("push", "-q", "-u", "origin", branch)
})

/** The session the stand-ins describe: a Claude Code session inside a T3 thread. */
const SESSION = {
  env: { T3CODE_THREAD_ID: "thread-1", T3CODE_CLI_PATH: "/opt/t3", CLAUDE_CODE_SESSION_ID: "claude-1" },
  table: {
    t3: { "thread-1": { ok: thread({ threadId: "thread-1", title: "Session Title in PR Provenance Footer" }) } },
    claudeModel: { ok: O.some("claude-fable-5-2") }
  } satisfies SourceTable
}

/** `effect` with the stand-in GitHub holding `open` and the stand-in session; the GitHub, to read back. */
const standingIn = Effect.fn("test.standingIn")(function* <A, E>(run: {
  readonly open: ReadonlyArray<PullRequest>
  readonly scenario: (github: StandInGitHub) => Effect.Effect<A, E, Repo | GitHub | SessionSources>
  readonly table: SourceTable
}): Effect.fn.Return<
  { readonly result: A; readonly github: StandInGitHub },
  E,
  Repo | GitHub | GitHubFixture | SessionSources | SessionFixture
> {
  const github = yield* GitHubFixture
  yield* Ref.set(github.prs, run.open)
  yield* Ref.set(github.created, [])
  yield* Ref.set(github.writes, [])
  yield* seedSources(run.table)
  const result = yield* run.scenario(github).pipe(withEnv(SESSION.env))
  return { result, github }
})

type PrRun<A> = { readonly result: A; readonly github: StandInGitHub }
type WithStandInsOptions = { readonly table?: SourceTable }

const withStandIns: {
  (
    open: ReadonlyArray<PullRequest>,
    options: WithStandInsOptions
  ): <A, E>(
    effect: Effect.Effect<A, E, Repo | GitHub | SessionSources>
  ) => Effect.Effect<PrRun<A>, E, Repo | GitHub | GitHubFixture | SessionSources | SessionFixture>
  <A, E>(
    effect: Effect.Effect<A, E, Repo | GitHub | SessionSources>,
    open: ReadonlyArray<PullRequest>,
    options: WithStandInsOptions
  ): Effect.Effect<PrRun<A>, E, Repo | GitHub | GitHubFixture | SessionSources | SessionFixture>
} = dual(
  3,
  <A, E>(
    effect: Effect.Effect<A, E, Repo | GitHub | SessionSources>,
    open: ReadonlyArray<PullRequest>,
    { table = SESSION.table }: WithStandInsOptions
  ): Effect.Effect<PrRun<A>, E, Repo | GitHub | GitHubFixture | SessionSources | SessionFixture> =>
    standingIn({ open, scenario: () => effect, table })
)

const request = openRequest({
  title: O.some("feat: the demo"),
  bodyFile: O.some("body.md"),
  base: "main",
  draft: false,
  sweep: false,
  revert: false
})

const BODY = "## What changed\n\nThe demo plan.\n\nGenerated with Claude Code\n"

const prFixtures = layer(Layer.merge(githubFixtureLayer, sessionFixtureLayer), { buildPerTest: true })

prFixtures("pr open", (it) => {
  it.effect(
    "opens the pull request with the file's body, then writes the footer naming the session as its opener",
    () =>
      inTree(
        {},
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onBranch({ branch: "feat/demo", pushed: true })
          yield* repo.write(repo.join(repo.root, "body.md"), BODY)
          const { result, github } = yield* withStandIns(openPr(request), [], {})
          const created = yield* Ref.get(github.created)
          const writes = yield* Ref.get(github.writes)
          const expectedBody = `${Str.trimEnd(BODY)}\n\nChange-Class: packet\n`
          expect(A.map(created, (made) => [made.title, made.body, made.base, made.head, made.draft])).toEqual([
            ["feat: the demo", expectedBody, "main", "feat/demo", false]
          ])
          expect(prOutcomeIs.Opened(result)).toBe(true)
          expect(A.length(writes)).toBe(1)
          const written = O.getOrThrow(A.head(writes)).body
          const expectedHeader = `${Str.trimEnd(expectedBody)}\n\n---\n\n${START_MARKER}\n## Provenance\n`
          expect(Str.startsWith(expectedHeader)(written)).toBe(true)
          expect(Str.includes("- Packets: `goals/demo`")(written)).toBe(true)
          expect(Str.includes("- Branch: `feat/demo`")(written)).toBe(true)
          expect(
            Str.includes(
              "  - **Session Title in PR Provenance Footer**\\\n    T3 thread · `claude-code` (t3) · `claude-fable-5-2` · opened"
            )(written)
          ).toBe(true)
          expect(Str.endsWith(`${END_MARKER}\n`)(written)).toBe(true)
          expect(result.url).toBeInstanceOf(URL)
          expect(outcomeLines(result)).toEqual([
            "Opened #100 with its provenance footer: https://github.com/example/repo/pull/100"
          ])
        })
      )
  )

  it.effect("run again with nothing new, it writes nothing and says so", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* onBranch({ branch: "feat/demo", pushed: true })
        yield* repo.write(repo.join(repo.root, "body.md"), BODY)
        const { result: again, github } = yield* standingIn({
          open: [],
          table: SESSION.table,
          scenario: Effect.fnUntraced(function* (): Effect.fn.Return<
            PrOutcome,
            RepoError,
            Repo | GitHub | SessionSources
          > {
            yield* openPr(request)
            return yield* openPr(openRequest(Struct.assign(request, { title: O.none(), bodyFile: O.none() })))
          })
        })
        const writes = yield* Ref.get(github.writes)
        expect(prOutcomeIs.Current(again)).toBe(true)
        expect(A.length(writes)).toBe(1)
        expect(A.last(outcomeLines(again))).toEqual(
          O.some(
            "The provenance footer of #100 already names this session; nothing written: https://github.com/example/repo/pull/100"
          )
        )
      })
    )
  )

  it.effect("on a pull request already open, it leaves the title and body text alone and stamps the footer", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* onBranch({ branch: "feat/demo", pushed: true })
        yield* repo.write(repo.join(repo.root, "body.md"), BODY)
        const open = pullRequest({ number: 7, body: "Written by hand in the browser.\r\n", head: "feat/demo" })
        const { result, github } = yield* withStandIns(openPr(request), [open], {})
        const created = yield* Ref.get(github.created)
        const writes = yield* Ref.get(github.writes)
        expect(created).toEqual([])
        expect(prOutcomeIs.Stamped(result)).toBe(true)
        expect(result).toMatchObject({ ignored: true })
        expect(A.last(outcomeLines(result))).toEqual(
          O.some("Stamped the provenance footer of #7: https://github.com/example/repo/pull/7")
        )
        const written = O.getOrThrow(A.head(writes)).body
        expect(Str.startsWith(`Written by hand in the browser.\n\n---\n\n${START_MARKER}`)(written)).toBe(true)
        expect(Str.includes("· pushed")(written)).toBe(true)
        expect(Str.includes("The demo plan.")(written)).toBe(false)
        expect(
          A.contains(
            outcomeLines(result),
            "pr open: #7 is already open; its title and body were left as they are (replace the body with `bun run beep pr body 7 --body-file <file.md>`)"
          )
        ).toBe(true)
      })
    )
  )

  it.effect("a sweep opens labelled `sweep` while no other sweep is open", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* onBranch({ branch: "chore/sweep", pushed: true })
        yield* repo.write(repo.join(repo.root, "body.md"), BODY)
        const { result, github } = yield* withStandIns(
          openPr(openRequest(Struct.assign(request, { sweep: true }))),
          [],
          {}
        )
        const created = yield* Ref.get(github.created)
        const sweeps = yield* Ref.get(github.sweeps)
        expect(prOutcomeIs.Opened(result)).toBe(true)
        expect(A.map(created, (made) => made.labels)).toEqual([["sweep"]])
        expect(A.map(sweeps, (pr) => pr.headRefName)).toEqual(["chore/sweep"])
      })
    )
  )

  it.effect("labels a pull request from the prepared loop branch when it opens", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        const branch = `agent-loop/proposal-${Str.repeat("a", 40)}`
        yield* onBranch({ branch, pushed: true })
        yield* repo.write(repo.join(repo.root, "body.md"), BODY)
        const { result, github } = yield* withStandIns(
          openPr(openRequest(Struct.assign(request, { agentLoop: true }))),
          [],
          {}
        )
        const created = yield* Ref.get(github.created)
        expect(prOutcomeIs.Opened(result)).toBe(true)
        expect(A.map(created, (made) => made.labels)).toEqual([["agent-loop"]])
      })
    )
  )

  it.effect(
    "refuses a second sweep while one is open, naming it, and opens nothing; a plain pull request still opens",
    () =>
      inTree(
        {},
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onBranch({ branch: "chore/second-sweep", pushed: true })
          yield* repo.write(repo.join(repo.root, "body.md"), BODY)
          const other = pullRequest({ number: 41, body: BODY, head: "chore/first-sweep" })
          const { result: refused, github } = yield* standingIn({
            open: [other],
            table: SESSION.table,
            scenario: (github) =>
              Ref.set(github.sweeps, [other]).pipe(
                Effect.andThen(openPr(openRequest(Struct.assign(request, { sweep: true }))).pipe(Effect.flip))
              )
          })
          expect(refused.message).toBe(
            "pr open: #41 (chore/first-sweep) is the sweep open now, and one sweep is open at a time (docs/standards/sweeps.md). Open this one once it has merged or closed: https://github.com/example/repo/pull/41"
          )
          const none = yield* Ref.get(github.created)
          expect(none).toEqual([])
          const plain = yield* openPr(request).pipe(withEnv(SESSION.env))
          expect(prOutcomeIs.Opened(plain)).toBe(true)
          const created = yield* Ref.get(github.created)
          expect(A.map(created, (made) => made.labels)).toEqual([[]])
        })
      )
  )

  it.effect(
    "refuses a branch that holds a file as it was before a change main has, naming the file and the change; --revert opens it",
    () =>
      inTree(
        { "goals/x/SPEC.md": "the first spec\n" },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onBranch({ branch: "feat/old-copy", pushed: false })
          // main moves on, the branch takes it in, then puts the spec back as it was: the shape of a revert the guard exists for.
          yield* git("switch", "-q", "main")
          yield* commit({ file: "goals/x/SPEC.md", subject: "docs: the spec moves on" })
          yield* git("push", "-q", "origin", "main")
          const change = yield* git("rev-parse", "HEAD")
          yield* git("switch", "-q", "feat/old-copy")
          yield* git("merge", "-q", "--no-edit", "main")
          yield* repo.write(repo.join(repo.root, "goals/x/SPEC.md"), "the first spec\n")
          yield* git("commit", "-q", "-am", "docs: an old copy of the spec")
          yield* git("push", "-q", "-u", "origin", "feat/old-copy")
          yield* repo.write(repo.join(repo.root, "body.md"), BODY)
          const { result: refused, github } = yield* withStandIns(openPr(request).pipe(Effect.flip), [], {})
          expect(Str.split("\n")(refused.message)).toEqual([
            "pr open: merging this branch would undo changes origin/main already has: it holds 1 file as it was before them.",
            `  goals/x/SPEC.md: as before ${Str.slice(0, 12)(change)} (docs: the spec moves on)`,
            "Take origin/main's copy of each (`git checkout origin/main -- <file>`) and make the branch's own change again; a branch that moves onto a newer origin/main merges or rebases, never `git reset --soft` and `git add -A`. A pull request that undoes them on purpose passes --revert."
          ])
          const none = yield* Ref.get(github.created)
          expect(none).toEqual([])
          const opened = yield* openPr(openRequest(Struct.assign(request, { revert: true }))).pipe(withEnv(SESSION.env))
          expect(prOutcomeIs.Opened(opened)).toBe(true)
        })
      )
  )

  it.effect("lets a branch through that changes a file main changed too, to a copy of its own", () =>
    inTree(
      { "goals/x/SPEC.md": "the first spec\n" },
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* onBranch({ branch: "feat/new-copy", pushed: false })
        yield* git("switch", "-q", "main")
        yield* commit({ file: "goals/x/SPEC.md", subject: "docs: the spec moves on" })
        yield* git("push", "-q", "origin", "main")
        yield* git("switch", "-q", "feat/new-copy")
        yield* git("merge", "-q", "--no-edit", "main")
        yield* commit({ file: "goals/x/SPEC.md", subject: "docs: the spec moves further" })
        yield* git("push", "-q", "-u", "origin", "feat/new-copy")
        yield* repo.write(repo.join(repo.root, "body.md"), BODY)
        const { result } = yield* withStandIns(openPr(request), [], {})
        expect(prOutcomeIs.Opened(result)).toBe(true)
      })
    )
  )

  it.effect("refuses a branch origin does not have, naming the push, and opens nothing", () =>
    inTree(
      {},
      Effect.gen(function* () {
        yield* onBranch({ branch: "feat/demo", pushed: false })
        const { result: refused, github } = yield* withStandIns(openPr(request).pipe(Effect.flip), [], {})
        const created = yield* Ref.get(github.created)
        expect(refused.message).toBe(
          "pr open: origin has no feat/demo. Push it first: `git push -u origin feat/demo`, then run this again."
        )
        expect(created).toEqual([])
      })
    )
  )

  it.effect("refuses a head origin does not have yet, naming the push", () =>
    inTree(
      {},
      Effect.gen(function* () {
        yield* onBranch({ branch: "feat/demo", pushed: true })
        yield* commit({ file: "goals/demo/SPEC.md", subject: "docs(goals): the demo spec" })
        const { result } = yield* withStandIns(openPr(request).pipe(Effect.flip), [], {})
        expect(Str.startsWith("pr open: origin/feat/demo is at ")(result.message)).toBe(true)
        expect(Str.endsWith("Push first: `git push -u origin feat/demo`, then run this again.")(result.message)).toBe(
          true
        )
      })
    )
  )

  it.effect("refuses main and a release branch", () =>
    inTree(
      {},
      Effect.gen(function* () {
        yield* onBranch({ branch: "release/0.7", pushed: true })
        const release = yield* withStandIns(openPr(request).pipe(Effect.flip), [], {})
        yield* git("switch", "-q", "main")
        const main = yield* withStandIns(openPr(request).pipe(Effect.flip), [], {})
        expect(
          Str.startsWith("pr open: a pull request comes from a work branch, never release/0.7.")(release.result.message)
        ).toBe(true)
        expect(
          Str.startsWith("pr open: a pull request comes from a work branch, never main.")(main.result.message)
        ).toBe(true)
      })
    )
  )

  it.effect("a session lookup that fails is said, and the pull request still opens with an untitled line", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* onBranch({ branch: "feat/demo", pushed: true })
        yield* repo.write(repo.join(repo.root, "body.md"), BODY)
        const { result, github } = yield* withStandIns(openPr(request), [], {
          table: {
            t3: { "thread-1": { fails: "exit 1: database is locked" } }
          }
        })
        const writes = yield* Ref.get(github.writes)
        expect(prOutcomeIs.Opened(result)).toBe(true)
        expect(
          Str.includes("  - **untitled**\\\n    T3 thread · `claude-code` (t3) · `unknown` · opened")(
            O.getOrThrow(A.head(writes)).body
          )
        ).toBe(true)
        expect(A.take(outcomeLines(result), 2)).toEqual([
          "provenance: the T3 thread's title was not read: t3 thread show failed (exit 1: database is locked)",
          'provenance: no title was found for this session: its line reads "untitled" until a later stamp finds one'
        ])
      })
    )
  )

  it.effect("with no pull request open, it asks for the title and the body file", () =>
    inTree(
      {},
      Effect.gen(function* () {
        yield* onBranch({ branch: "feat/demo", pushed: true })
        const { result } = yield* withStandIns(
          openPr(openRequest(Struct.assign(request, { title: O.none() }))).pipe(Effect.flip),
          [],
          {}
        )
        expect(result.message).toBe(
          "pr open: no pull request is open for feat/demo; opening one needs --title and --body-file."
        )
      })
    )
  )

  it.effect("names what to write when the body file is missing", () =>
    inTree(
      {},
      Effect.gen(function* () {
        yield* onBranch({ branch: "feat/demo", pushed: true })
        const { result } = yield* withStandIns(openPr(request).pipe(Effect.flip), [], {})
        expect(result.message).toContain("body.md could not be read")
        expect(result.message).toContain(
          "Write the Markdown body to that path or pass an existing readable file with --body-file."
        )
      })
    )
  )
})

prFixtures("pr body", (it) => {
  it.effect("replaces the text before the footer, keeps the footer and what a bot added after it", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* onBranch({ branch: "feat/demo", pushed: true })
        yield* repo.write(repo.join(repo.root, "body.md"), BODY)
        yield* standingIn({
          open: [],
          table: SESSION.table,
          scenario: Effect.fnUntraced(function* (
            github: StandInGitHub
          ): Effect.fn.Return<void, RepoError, Repo | GitHub | SessionSources> {
            yield* openPr(request)
            const tail = "<!-- This is an auto-generated comment: release notes by coderabbit.ai -->\nSummary\n"
            yield* Ref.update(
              github.prs,
              A.map((pr) => pullRequest({ number: pr.number, body: `${pr.body}${tail}`, head: pr.headRefName }))
            )
            yield* repo.write(repo.join(repo.root, "new.md"), "## What changed\n\nA better description.\n")
            const replaced = yield* replaceBody({ number: 100, bodyFile: "new.md" })
            const writes = yield* Ref.get(github.writes)
            const written = O.getOrThrow(A.last(writes)).body
            expect(prOutcomeIs.Replaced(replaced)).toBe(true)
            expect(A.last(outcomeLines(replaced))).toEqual(
              O.some("Replaced the body of #100, footer kept: https://github.com/example/repo/pull/100")
            )
            const current = yield* replaceBody({ number: 100, bodyFile: "new.md" })
            expect(prOutcomeIs.BodyCurrent(current)).toBe(true)
            expect(A.last(outcomeLines(current))).toEqual(
              O.some(
                "The provenance footer of #100 already names this session; nothing written: https://github.com/example/repo/pull/100"
              )
            )
            const finalWrites = yield* Ref.get(github.writes)
            expect(finalWrites).toEqual(writes)
            expect(A.length(writes)).toBe(2)
            expect(Str.startsWith(`## What changed\n\nA better description.\n\n---\n\n${START_MARKER}`)(written)).toBe(
              true
            )
            expect(Str.includes("The demo plan.")(written)).toBe(false)
            expect(Str.endsWith(`${END_MARKER}\n${tail}`)(written)).toBe(true)
            expect(A.length(Str.split(START_MARKER)(written))).toBe(2)
          })
        })
      })
    )
  )

  it.effect("a replacement that pastes an old footer in does not make two", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* onBranch({ branch: "feat/demo", pushed: true })
        yield* repo.write(repo.join(repo.root, "body.md"), BODY)
        yield* standingIn({
          open: [],
          table: SESSION.table,
          scenario: Effect.fnUntraced(function* (
            github: StandInGitHub
          ): Effect.fn.Return<void, RepoError, Repo | GitHub | SessionSources> {
            yield* openPr(request)
            const before = yield* Ref.get(github.writes)
            const first = O.getOrThrow(A.head(before)).body
            yield* repo.write(repo.join(repo.root, "new.md"), `New text.\n\n${first}`)
            yield* replaceBody({ number: 100, bodyFile: "new.md" })
            const after = yield* Ref.get(github.writes)
            const written = O.getOrThrow(A.last(after)).body
            expect(A.length(Str.split(START_MARKER)(written))).toBe(2)
            const expectedStart = `New text.\n\n${Str.trimEnd(BODY)}\n\nChange-Class: packet\n\n---\n\n${START_MARKER}`
            expect(Str.startsWith(expectedStart)(written)).toBe(true)
          })
        })
      })
    )
  )
})

layer(sessionFixtureLayer, { buildPerTest: true })("pr footer", (it) => {
  it.effect("prints the footer this session would write, reaching no GitHub", () =>
    inTree(
      {},
      Effect.gen(function* () {
        yield* onBranch({ branch: "feat/demo", pushed: true })
        yield* seedSources(SESSION.table)
        const lines = yield* previewFooter({ pr: O.none(), base: "main" }).pipe(withEnv(SESSION.env))
        const footer = O.getOrThrow(A.last(lines))
        expect(A.length(lines)).toBe(1)
        expect(Str.startsWith(`---\n\n${START_MARKER}\n## Provenance\n`)(footer)).toBe(true)
        expect(Str.includes("- Packets: `goals/demo`")(footer)).toBe(true)
        expect(Str.includes('"pr"')(footer)).toBe(false)
        expect(Str.endsWith(END_MARKER)(footer)).toBe(true)
      })
    )
  )
})

interface RecordedCall {
  readonly command: string
  readonly args: ReadonlyArray<string>
  readonly stdin: O.Option<string>
}

const recordingGitHub = Effect.fn("test.recordingGitHub")(function* (stdout: string): Effect.fn.Return<
  {
    readonly github: GitHub["Service"]
    readonly calls: Effect.Effect<ReadonlyArray<RecordedCall>>
  },
  never,
  Repo | Scope.Scope
> {
  const calls = yield* Ref.make<ReadonlyArray<RecordedCall>>([])
  const answer = toolAnswer({ bytes: new TextEncoder().encode(stdout), stdout, stderr: "", code: 0 })
  const recording = repoRunLayer((command, args, options) =>
    Ref.update(calls, A.append({ command, args, stdin: O.fromUndefinedOr(options?.stdin) })).pipe(Effect.as(answer))
  )
  const context = yield* Layer.build(GitHubLive.pipe(Layer.provide(recording)))
  return { github: Context.get(context, GitHub), calls: Ref.get(calls) }
})

const body = '--looks-like-a-flag\nA "quoted" line\n\nLast line.\n'
const creation = newPullRequest({ title: "A change", body, base: "main", head: "work", draft: true, labels: ["sweep"] })

describe("GitHubLive", () => {
  it.effect("patches the requested pull request with the entire body on stdin", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const { github, calls } = yield* recordingGitHub("")
        yield* github.setBody(bodyUpdate({ number: 71, body }))
        const recorded = yield* calls
        expect(A.map(recorded, ({ command, args }) => [command, ...args])).toEqual([
          ["gh", "api", "-X", "PATCH", "repos/{owner}/{repo}/pulls/71", "--input", "-", "--silent"]
        ])
        const call = yield* Effect.fromOption(A.head(recorded))
        const stdin = yield* Effect.fromOption(call.stdin)
        const payload = yield* S.decodeEffect(S.fromJsonString(S.Struct({ body: S.String })))(stdin)
        expect(payload.body).toBe(body)
      })
    )
  )

  it.effect("opens a draft with the exact multiline body on stdin and returns the PR number", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const { github, calls } = yield* recordingGitHub("https://github.com/example/project/pull/71\n")
        const number = yield* github.create(creation)
        expect(number).toBe(71)
        const recorded = yield* calls
        expect(recorded).toEqual([
          {
            command: "gh",
            args: [
              "pr",
              "create",
              "--title",
              "A change",
              "--body-file",
              "-",
              "--base",
              "main",
              "--head",
              "work",
              "--draft",
              "--label",
              "sweep"
            ],
            stdin: O.some(body)
          }
        ])
      })
    )
  )

  it.effect("reports successful gh output without a pull request address", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const { github } = yield* recordingGitHub("Opened\n")
        const failure = yield* Effect.flip(github.create(creation))
        expect([failure.path, failure.message]).toEqual([
          "gh",
          "Opening the pull request: gh printed no pull request address: Opened\n"
        ])
      })
    )
  )
})
