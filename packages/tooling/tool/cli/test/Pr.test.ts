/**
 * `pr open`, `pr body` and `pr footer` on a small repository of their own: a real git history in a temporary folder
 * with a bare repository inside its `.git` as origin, GitHub a stand-in holding pull requests in memory, and the
 * session's sources stand-ins that answer from a table. Nothing reaches GitHub, T3, the network or $HOME.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { GitHub } from "../src/commands/Pr/GitHub.service.ts"
import { openPr, outcomeLines, previewFooter, replaceBody } from "../src/commands/Pr/Pr.task.ts"
import { END_MARKER, START_MARKER } from "../src/commands/Pr/Provenance.rules.ts"
import { SessionSources } from "../src/commands/Pr/SessionSources.service.ts"
import type { PullRequest } from "../src/commands/Pr/Sources.schema.ts"
import type { SourceTable, StandInGitHub } from "./support/pr.ts"
import { pullRequest, standInGitHub, standInSources, thread, withEnv } from "./support/pr.ts"
import { inTree } from "./support/tree.ts"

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
  readonly effect: Effect.Effect<A, E, Repo | GitHub | SessionSources>
  readonly table: SourceTable
}): Effect.fn.Return<{ readonly result: A; readonly github: StandInGitHub }, E, Repo> {
  const github = yield* standInGitHub(run.open)
  const sources = yield* standInSources(run.table)
  const result = yield* run.effect.pipe(
    Effect.provideService(GitHub, github.service),
    Effect.provideService(SessionSources, sources.service),
    withEnv(SESSION.env)
  )
  return { result, github }
})

const withStandIns = <A, E>(
  open: ReadonlyArray<PullRequest>,
  effect: Effect.Effect<A, E, Repo | GitHub | SessionSources>,
  table: SourceTable = SESSION.table
) => standingIn({ open, effect, table })

const request = { title: O.some("feat: the demo"), bodyFile: O.some("body.md"), base: "main", draft: false }

const BODY = "## What changed\n\nThe demo plan.\n\nGenerated with Claude Code\n"

describe("pr open", () => {
  it.effect(
    "opens the pull request with the file's body, then writes the footer naming the session as its opener",
    () =>
      inTree(
        {},
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onBranch({ branch: "feat/demo", pushed: true })
          yield* repo.write(repo.join(repo.root, "body.md"), BODY)
          const { result, github } = yield* withStandIns([], openPr(request))
          const created = yield* Ref.get(github.created)
          const writes = yield* Ref.get(github.writes)
          expect(A.map(created, (made) => [made.title, made.body, made.base, made.head, made.draft])).toEqual([
            ["feat: the demo", BODY, "main", "feat/demo", false]
          ])
          expect(result.did).toBe("opened")
          expect(A.length(writes)).toBe(1)
          const written = O.getOrThrow(A.head(writes)).body
          expect(Str.startsWith(`${Str.trimEnd(BODY)}\n\n---\n\n${START_MARKER}\n## Provenance\n`)(written)).toBe(true)
          expect(Str.includes("- Packets: `goals/demo`")(written)).toBe(true)
          expect(Str.includes("- Branch: `feat/demo`")(written)).toBe(true)
          expect(
            Str.includes(
              "  - **Session Title in PR Provenance Footer**\\\n    T3 thread · `claude-code` (t3) · `claude-fable-5-2` · opened"
            )(written)
          ).toBe(true)
          expect(Str.endsWith(`${END_MARKER}\n`)(written)).toBe(true)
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
        const github = yield* standInGitHub([])
        const sources = yield* standInSources(SESSION.table)
        const run = openPr({ ...request, title: O.none(), bodyFile: O.none() }).pipe(
          Effect.provideService(GitHub, github.service),
          Effect.provideService(SessionSources, sources.service),
          withEnv(SESSION.env)
        )
        yield* openPr(request).pipe(
          Effect.provideService(GitHub, github.service),
          Effect.provideService(SessionSources, sources.service),
          withEnv(SESSION.env)
        )
        const again = yield* run
        const writes = yield* Ref.get(github.writes)
        expect(again.did).toBe("current")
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
        const { result, github } = yield* withStandIns([open], openPr(request))
        const created = yield* Ref.get(github.created)
        const writes = yield* Ref.get(github.writes)
        expect(created).toEqual([])
        expect(result.did).toBe("stamped")
        expect(result.ignored).toBe(true)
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

  it.effect("refuses a branch origin does not have, naming the push, and opens nothing", () =>
    inTree(
      {},
      Effect.gen(function* () {
        yield* onBranch({ branch: "feat/demo", pushed: false })
        const github = yield* standInGitHub([])
        const sources = yield* standInSources(SESSION.table)
        const refused = yield* openPr(request).pipe(
          Effect.provideService(GitHub, github.service),
          Effect.provideService(SessionSources, sources.service),
          withEnv(SESSION.env),
          Effect.flip
        )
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
        const { result } = yield* withStandIns([], openPr(request).pipe(Effect.flip))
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
        const release = yield* withStandIns([], openPr(request).pipe(Effect.flip))
        yield* git("switch", "-q", "main")
        const main = yield* withStandIns([], openPr(request).pipe(Effect.flip))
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
        const { result, github } = yield* withStandIns([], openPr(request), {
          t3: { "thread-1": { fails: "exit 1: database is locked" } }
        })
        const writes = yield* Ref.get(github.writes)
        expect(result.did).toBe("opened")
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
        const { result } = yield* withStandIns([], openPr({ ...request, title: O.none() }).pipe(Effect.flip))
        expect(result.message).toBe(
          "pr open: no pull request is open for feat/demo; opening one needs --title and --body-file."
        )
      })
    )
  )
})

describe("pr body", () => {
  it.effect("replaces the text before the footer, keeps the footer and what a bot added after it", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* onBranch({ branch: "feat/demo", pushed: true })
        yield* repo.write(repo.join(repo.root, "body.md"), BODY)
        const github = yield* standInGitHub([])
        const sources = yield* standInSources(SESSION.table)
        const provided = <A, E>(effect: Effect.Effect<A, E, Repo | GitHub | SessionSources>) =>
          effect.pipe(
            Effect.provideService(GitHub, github.service),
            Effect.provideService(SessionSources, sources.service),
            withEnv(SESSION.env)
          )
        yield* provided(openPr(request))
        const tail = "<!-- This is an auto-generated comment: release notes by coderabbit.ai -->\nSummary\n"
        yield* Ref.update(
          github.prs,
          A.map((pr) => pullRequest({ number: pr.number, body: `${pr.body}${tail}`, head: pr.headRefName }))
        )
        yield* repo.write(repo.join(repo.root, "new.md"), "## What changed\n\nA better description.\n")
        const replaced = yield* provided(replaceBody({ number: 100, bodyFile: "new.md" }))
        const writes = yield* Ref.get(github.writes)
        const written = O.getOrThrow(A.last(writes)).body
        expect(replaced.did).toBe("replaced")
        expect(A.length(writes)).toBe(2)
        expect(Str.startsWith(`## What changed\n\nA better description.\n\n---\n\n${START_MARKER}`)(written)).toBe(true)
        expect(Str.includes("The demo plan.")(written)).toBe(false)
        expect(Str.endsWith(`${END_MARKER}\n${tail}`)(written)).toBe(true)
        expect(A.length(Str.split(START_MARKER)(written))).toBe(2)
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
        const github = yield* standInGitHub([])
        const sources = yield* standInSources(SESSION.table)
        const provided = <A, E>(effect: Effect.Effect<A, E, Repo | GitHub | SessionSources>) =>
          effect.pipe(
            Effect.provideService(GitHub, github.service),
            Effect.provideService(SessionSources, sources.service),
            withEnv(SESSION.env)
          )
        yield* provided(openPr(request))
        const before = yield* Ref.get(github.writes)
        const first = O.getOrThrow(A.head(before)).body
        yield* repo.write(repo.join(repo.root, "new.md"), `New text.\n\n${first}`)
        yield* provided(replaceBody({ number: 100, bodyFile: "new.md" }))
        const after = yield* Ref.get(github.writes)
        const written = O.getOrThrow(A.last(after)).body
        expect(A.length(Str.split(START_MARKER)(written))).toBe(2)
        expect(Str.startsWith(`New text.\n\n${Str.trimEnd(BODY)}\n\n---\n\n${START_MARKER}`)(written)).toBe(true)
      })
    )
  )
})

describe("pr footer", () => {
  it.effect("prints the footer this session would write, reaching no GitHub", () =>
    inTree(
      {},
      Effect.gen(function* () {
        yield* onBranch({ branch: "feat/demo", pushed: true })
        const sources = yield* standInSources(SESSION.table)
        const lines = yield* previewFooter({ pr: O.none(), base: "main" }).pipe(
          Effect.provideService(SessionSources, sources.service),
          withEnv(SESSION.env)
        )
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
