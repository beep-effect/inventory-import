/**
 * What the `pr` tests stand on: a SessionSources and a GitHub that answer from a table and write down what they
 * were asked, and the session's variables as a config of their own. No real gh, t3, network or $HOME.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Struct from "effect/Struct"

import { RepoError } from "../../src/Cli.errors.ts"
import type { BodyUpdate, GitHubShape, NewPullRequest } from "../../src/commands/Pr/GitHub.service.ts"
import { GitHub } from "../../src/commands/Pr/GitHub.service.ts"
import type { SessionSourcesShape } from "../../src/commands/Pr/SessionSources.service.ts"
import { SessionSources } from "../../src/commands/Pr/SessionSources.service.ts"
import type { ClaudeIndex, CodexThreadRow } from "../../src/commands/Pr/Sources.schema.ts"
import { LookupFailed, OpenPullRequest, PullRequest, T3Thread } from "../../src/commands/Pr/Sources.schema.ts"

/** How a stand-in source answers one lookup: with a value, a failure, or never. */
export type Answer<A> = { readonly ok: A } | { readonly fails: string } | "Hangs"

const answered: {
  <A>(answer: Answer<A>): (lookup: string) => Effect.Effect<A, LookupFailed>
  <A>(lookup: string, answer: Answer<A>): Effect.Effect<A, LookupFailed>
} = dual(2, <A>(lookup: string, answer: Answer<A>): Effect.Effect<A, LookupFailed> =>
  answer === "Hangs"
    ? Effect.never
    : "ok" in answer
      ? Effect.succeed(answer.ok)
      : Effect.fail(LookupFailed.make({ lookup, reason: answer.fails }))
)

/** What each stand-in source answers; a lookup the table does not name finds nothing. */
export interface SourceTable {
  readonly t3?: Readonly<Record<string, Answer<T3Thread>>>
  readonly claudeIndex?: Answer<O.Option<ClaudeIndex>>
  readonly claudeTitle?: Answer<O.Option<string>>
  readonly claudeModel?: Answer<O.Option<string>>
  readonly codexRoot?: Answer<O.Option<CodexThreadRow>>
  readonly codexIndexName?: Answer<O.Option<string>>
  readonly titlesSetting?: Answer<O.Option<string>>
}

/** A T3 thread as `t3 thread show` would print it. */
export const thread = (shown: {
  readonly threadId: string
  readonly title: string
  readonly parent?: string
}): T3Thread =>
  T3Thread.make({
    threadId: shown.threadId,
    title: O.some(shown.title),
    parentThreadId: O.fromUndefinedOr(shown.parent),
    model: O.some("claude-fable-5-2")
  })

/** A stand-in service, and what it was asked. */
interface SessionFixtureShape {
  readonly asked: Ref.Ref<ReadonlyArray<string>>
  readonly table: Ref.Ref<SourceTable>
  readonly service: SessionSourcesShape
}

/** The stand-in sources, and the lookups they were asked, in order. */
const standInSources = Effect.fn("test.standInSources")(function* (): Effect.fn.Return<SessionFixtureShape> {
  const table = yield* Ref.make<SourceTable>({})
  const asked = yield* Ref.make<ReadonlyArray<string>>(A.empty())
  const ask: {
    <A>(
      answer: (table: SourceTable) => Answer<A> | undefined,
      empty: A
    ): (lookup: string) => Effect.Effect<A, LookupFailed>
    <A>(lookup: string, answer: (table: SourceTable) => Answer<A> | undefined, empty: A): Effect.Effect<A, LookupFailed>
  } = dual(3, <A>(lookup: string, answer: (table: SourceTable) => Answer<A> | undefined, empty: A) =>
    Ref.update(asked, A.append(lookup)).pipe(
      Effect.andThen(Ref.get(table)),
      Effect.flatMap((current) =>
        O.match(O.fromUndefinedOr(answer(current)), {
          onNone: () => Effect.succeed(empty),
          onSome: (found) => answered(lookup, found)
        })
      )
    )
  )
  const t3Thread: SessionSourcesShape["t3Thread"] = (lookup) =>
    Ref.update(asked, A.append(`t3 ${lookup.threadId}`)).pipe(
      Effect.andThen(Ref.get(table)),
      Effect.flatMap((current) => {
        const entry = O.flatMap(O.fromUndefinedOr(current.t3), (threads) => R.get(threads, lookup.threadId))
        return O.match(entry, {
          onNone: () => Effect.fail(LookupFailed.make({ lookup: "t3 thread show", reason: "no such thread" })),
          onSome: (answer) => answered("t3 thread show", answer)
        })
      })
    )
  const claudeIndex: SessionSourcesShape["claudeIndex"] = () =>
    ask("claudeIndex", (table) => table.claudeIndex, O.none())
  const claudeTitle: SessionSourcesShape["claudeTitle"] = () =>
    ask("claudeTitle", (table) => table.claudeTitle, O.none())
  const claudeModel: SessionSourcesShape["claudeModel"] = () =>
    ask("claudeModel", (table) => table.claudeModel, O.none())
  const codexRoot: SessionSourcesShape["codexRoot"] = () => ask("codexRoot", (table) => table.codexRoot, O.none())
  const codexIndexName: SessionSourcesShape["codexIndexName"] = () =>
    ask("codexIndexName", (table) => table.codexIndexName, O.none())
  const titlesSetting: SessionSourcesShape["titlesSetting"] = ask(
    "titlesSetting",
    (table) => table.titlesSetting,
    O.none()
  )
  return {
    asked,
    table,
    service: SessionSources.of({
      t3Thread,
      claudeIndex,
      claudeTitle,
      claudeModel,
      codexRoot,
      codexIndexName,
      titlesSetting
    })
  }
})

/** The input table and evidence of the session stand-in for one test. */
export class SessionFixture extends Context.Service<SessionFixture, SessionFixtureShape>()(
  "@beep/repo-cli/test/support/pr/SessionFixture"
) {}

export const sessionFixtureLayer = standInSources().pipe(
  Effect.map((fixture) => Context.make(SessionSources, fixture.service).pipe(Context.add(SessionFixture, fixture))),
  Layer.effectContext
)

/** Start a scenario with its own answers and empty lookup evidence. */
export const seedSources = Effect.fn("test.seedSources")(function* (
  table: SourceTable
): Effect.fn.Return<SessionFixtureShape, never, SessionFixture> {
  const fixture = yield* SessionFixture
  yield* Ref.set(fixture.table, table)
  yield* Ref.set(fixture.asked, [])
  return fixture
})

/** `effect` with the session's variables set to `env` and nothing else. */
export const withEnv: {
  (env: Readonly<Record<string, string>>): <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
} =
  (env) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    Effect.provideService(effect, ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown(env))

/** One pull request on the stand-in GitHub. */
export const pullRequest = (fields: { readonly number: number; readonly body: string; readonly head: string }) =>
  PullRequest.make({
    number: fields.number,
    url: new URL(`https://github.com/example/repo/pull/${fields.number}`),
    body: fields.body,
    baseRefName: "main",
    headRefName: fields.head
  })

/** A stand-in GitHub, and what it was asked to do. */
interface GitHubFixtureShape {
  readonly prs: Ref.Ref<ReadonlyArray<PullRequest>>
  /** The open pull requests labelled `sweep`. */
  readonly sweeps: Ref.Ref<ReadonlyArray<PullRequest>>
  readonly created: Ref.Ref<ReadonlyArray<NewPullRequest>>
  readonly writes: Ref.Ref<ReadonlyArray<{ readonly number: number; readonly body: string }>>
  readonly service: GitHubShape
}

export type StandInGitHub = GitHubFixtureShape

/** A GitHub that holds pull requests in memory, and what it was asked to write. */
const standInGitHub = Effect.fn("test.standInGitHub")(function* (): Effect.fn.Return<GitHubFixtureShape> {
  const prs = yield* Ref.make<ReadonlyArray<PullRequest>>([])
  const sweeps = yield* Ref.make<ReadonlyArray<PullRequest>>([])
  const created = yield* Ref.make<ReadonlyArray<NewPullRequest>>(A.empty())
  const writes = yield* Ref.make<ReadonlyArray<{ readonly number: number; readonly body: string }>>(A.empty())
  const openFor: GitHubShape["openFor"] = (branch) =>
    prs.pipe(Ref.get, Effect.map(A.findFirst((pr) => pr.headRefName === branch)))
  const openSweeps: GitHubShape["openSweeps"] = Ref.get(sweeps)
  const openPullRequests: GitHubShape["openPullRequests"] = prs.pipe(
    Ref.get,
    Effect.map(
      A.map((pr) =>
        OpenPullRequest.make({
          number: pr.number,
          title: `#${pr.number}`,
          url: pr.url,
          body: pr.body,
          headRefName: pr.headRefName
        })
      )
    )
  )
  const view: GitHubShape["view"] = (number) =>
    Ref.get(prs).pipe(
      Effect.map(A.findFirst((pr) => pr.number === number)),
      Effect.flatMap(Effect.fromOption),
      Effect.mapError(() => RepoError.make({ path: "gh", message: `no pull request #${number}` }))
    )
  const create: GitHubShape["create"] = Effect.fn("test.create")(function* (
    request: NewPullRequest
  ): Effect.fn.Return<number> {
    const before = yield* Ref.get(created)
    const number = 100 + A.length(before)
    yield* Ref.update(created, A.append(request))
    const made = pullRequest({ number, body: request.body, head: request.head })
    yield* Ref.update(prs, A.append(made))
    if (A.contains(request.labels, "sweep")) yield* Ref.update(sweeps, A.append(made))
    return number
  })
  const setBody: GitHubShape["setBody"] = Effect.fn("test.setBody")(function* (
    update: BodyUpdate
  ): Effect.fn.Return<void> {
    yield* Ref.update(writes, A.append({ number: update.number, body: update.body }))
    yield* Ref.update(
      prs,
      A.map((pr) => (pr.number === update.number ? PullRequest.make(Struct.assign(pr, { body: update.body })) : pr))
    )
  })
  return {
    prs,
    sweeps,
    created,
    writes,
    service: GitHub.of({ openFor, latestForBranch: openFor, openSweeps, openPullRequests, view, create, setBody })
  }
})

/** The in-memory pull requests and recorded calls for one test. */
export class GitHubFixture extends Context.Service<GitHubFixture, GitHubFixtureShape>()(
  "@beep/repo-cli/test/support/pr/GitHubFixture"
) {}

export const githubFixtureLayer = standInGitHub().pipe(
  Effect.map((fixture) => Context.make(GitHub, fixture.service).pipe(Context.add(GitHubFixture, fixture))),
  Layer.effectContext
)
