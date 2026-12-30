/**
 * What `ci census-pulls` asks GitHub beyond the runs and jobs `CiGitHub` reads: the pull requests updated since an
 * instant, each with its branch, life, merge and file paths, through GitHub's GraphQL API, so a test stands in for it
 * and no test reaches GitHub.
 *
 * **Details**
 *
 * GraphQL, never REST's file listing of each pull request: the account's REST quota is what the census spends on runs
 * and jobs, and GraphQL has its own. The query goes to `gh api graphql` on standard input (`-F query=@-`), the
 * variables as `-f` for a string and `-F` for a number. Pull requests come fifty a page, most recently updated first,
 * until a page ends before the instant; each with its first hundred files, and further pages of files while every path read
 * is a document, or to the end when the query wants every file.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { ghOf } from "../../Gh.task.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { ghAgain } from "./Census.task.ts"
import { endsBefore, pullRequestRead, readsMoreFiles } from "./CensusPulls.rules.ts"
import type { FilesPage, FilesWanted, PullRequestNode, PullRequestRead, PullsQuery } from "./CensusPulls.schema.ts"
import { FilesAnswer, PullsAnswer } from "./CensusPulls.schema.ts"

/**
 * What `ci census-pulls` asks GitHub's GraphQL API.
 *
 * @category services
 */
export interface CensusPullsGitHubShape {
  /** Every pull request updated since the query's instant, with its file paths, read as far as the query wants. */
  readonly pullRequestsSince: (query: PullsQuery) => Effect.Effect<ReadonlyArray<PullRequestRead>, RepoError>
}

/**
 * What `ci census-pulls` asks GitHub's GraphQL API.
 *
 * @category services
 */
export class CensusPullsGitHub extends Context.Service<CensusPullsGitHub, CensusPullsGitHubShape>()(
  $I.id("CensusPullsGitHub")
) {}

/** A page of pull requests, most recently updated first, each with its first hundred files. */
const pullsQuery = `query($owner: String!, $name: String!, $after: String) {
  repository(owner: $owner, name: $name) {
    pullRequests(first: 50, after: $after, orderBy: {field: UPDATED_AT, direction: DESC}) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number headRefName baseRefName createdAt updatedAt closedAt mergedAt mergeCommit { oid }
        files(first: 100) { totalCount pageInfo { hasNextPage endCursor } nodes { path } }
      }
    }
  }
}`

/** A further page of one pull request's files. */
const filesQuery = `query($owner: String!, $name: String!, $number: Int!, $after: String) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) {
      files(first: 100, after: $after) { totalCount pageInfo { hasNextPage endCursor } nodes { path } }
    }
  }
}`

/** The `after` variable of a page, none for the first. */
const afterArgs = (after: O.Option<string>): ReadonlyArray<string> =>
  O.match(after, { onNone: () => A.empty<string>(), onSome: (cursor) => ["-f", `after=${cursor}`] })

/**
 * The real GitHub: `gh api graphql` started from the repository's root, each call tried again twice on a failure.
 *
 * @category layers
 */
export const CensusPullsGitHubLive: Layer.Layer<CensusPullsGitHub, never, Repo> = Layer.effect(
  CensusPullsGitHub,
  Effect.gen(function* () {
    const repo = yield* Repo
    const gh = ghOf(repo)

    /** The owner and name of `<owner>/<name>`. */
    const ownerAndName = Effect.fn("CensusPullsGitHub.ownerAndName")(function* (
      repository: string
    ): Effect.fn.Return<readonly [string, string], RepoError> {
      const parts = Str.split("/")(repository)
      const named = O.all([A.get(parts, 0), A.get(parts, 1)]).pipe(
        O.filter(() => parts.length === 2 && !A.some(parts, Str.isEmpty))
      )
      if (O.isSome(named)) return named.value
      return yield* RepoError.make({
        path: "ci census-pulls",
        message: `The repository "${repository}" is not <owner>/<name>`
      })
    })

    /** A page of pull requests. */
    const pullsPage = Effect.fn("CensusPullsGitHub.pullsPage")(function* (page: {
      readonly owner: string
      readonly name: string
      readonly after: O.Option<string>
    }): Effect.fn.Return<PullsAnswer, RepoError> {
      const step = `Listing the pull requests of ${page.owner}/${page.name} through GraphQL`
      const said = yield* gh({
        step,
        args: [
          "api",
          "graphql",
          "-F",
          "query=@-",
          "-f",
          `owner=${page.owner}`,
          "-f",
          `name=${page.name}`,
          ...afterArgs(page.after)
        ],
        stdin: pullsQuery
      }).pipe(ghAgain)
      return yield* S.decodeEffect(S.fromJsonString(PullsAnswer))(said).pipe(
        Effect.mapError(RepoError.fromGhCodecError(step))
      )
    })

    /** A further page of one pull request's files. */
    const filesPage = Effect.fn("CensusPullsGitHub.filesPage")(function* (page: {
      readonly owner: string
      readonly name: string
      readonly number: number
      readonly after: O.Option<string>
    }): Effect.fn.Return<O.Option<FilesPage>, RepoError> {
      const step = `Reading the files of pull request #${page.number} through GraphQL`
      const said = yield* gh({
        step,
        args: [
          "api",
          "graphql",
          "-F",
          "query=@-",
          "-f",
          `owner=${page.owner}`,
          "-f",
          `name=${page.name}`,
          "-F",
          `number=${page.number}`,
          ...afterArgs(page.after)
        ],
        stdin: filesQuery
      }).pipe(ghAgain)
      const answer = yield* S.decodeEffect(S.fromJsonString(FilesAnswer))(said).pipe(
        Effect.mapError(RepoError.fromGhCodecError(step))
      )
      return answer.data.repository.pullRequest.files
    })

    /** The paths of a pull request: its first page, then further pages as far as `files` wants. */
    const pathsOf = Effect.fn("CensusPullsGitHub.pathsOf")(function* (pull: {
      readonly owner: string
      readonly name: string
      readonly number: number
      readonly paths: ReadonlyArray<string>
      readonly page: FilesPage
      readonly files: FilesWanted
    }): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
      if (!readsMoreFiles(pull)) return pull.paths
      const next = yield* filesPage({
        owner: pull.owner,
        name: pull.name,
        number: pull.number,
        after: pull.page.pageInfo.endCursor
      })
      return yield* O.match(next, {
        onNone: () => Effect.succeed(pull.paths),
        onSome: (page) =>
          pathsOf({
            ...pull,
            paths: A.appendAll(
              pull.paths,
              A.map(page.nodes, (file) => file.path)
            ),
            page
          })
      })
    })

    /** A listed pull request with its paths read. */
    const readOf =
      (from: { readonly owner: string; readonly name: string; readonly query: PullsQuery }) =>
      (node: PullRequestNode) =>
        O.match(node.files, {
          onNone: () => Effect.succeed(pullRequestRead({ node, paths: A.empty() })),
          onSome: (page) =>
            pathsOf({
              owner: from.owner,
              name: from.name,
              number: node.number,
              paths: A.map(page.nodes, (file) => file.path),
              page,
              files: from.query.files
            }).pipe(Effect.map((paths) => pullRequestRead({ node, paths })))
        })

    /** The pull requests from a cursor on, until a page ends before the instant or no page follows. */
    const pullsFrom = Effect.fn("CensusPullsGitHub.pullsFrom")(function* (from: {
      readonly owner: string
      readonly name: string
      readonly query: PullsQuery
      readonly after: O.Option<string>
    }): Effect.fn.Return<ReadonlyArray<PullRequestRead>, RepoError> {
      const answer = yield* pullsPage(from)
      const listing = answer.data.repository.pullRequests
      const kept = A.filter(listing.nodes, (node) => DateTime.isGreaterThanOrEqualTo(node.updatedAt, from.query.since))
      const reads = yield* Effect.forEach(kept, readOf(from), { concurrency: 1 })
      const stop = endsBefore({ nodes: listing.nodes, since: from.query.since }) || !listing.pageInfo.hasNextPage
      if (stop) return reads
      const later = yield* pullsFrom({ ...from, after: listing.pageInfo.endCursor })
      return A.appendAll(reads, later)
    })

    const pullRequestsSince: CensusPullsGitHubShape["pullRequestsSince"] = Effect.fn(
      "CensusPullsGitHub.pullRequestsSince"
    )(function* (query: PullsQuery): Effect.fn.Return<ReadonlyArray<PullRequestRead>, RepoError> {
      const [owner, name] = yield* ownerAndName(query.repository)
      return yield* pullsFrom({ owner, name, query, after: O.none() })
    })

    return CensusPullsGitHub.of({ pullRequestsSince })
  })
)
