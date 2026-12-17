/**
 * The GitHub reads the knowledge model's sources make, over `effect/http`'s `HttpClient`: a file at a commit, a pull
 * request, check runs, and the goals' files through one GraphQL query each. A pointer GitHub does not hold answers none;
 * every other failure (unreachable, rate-limited, a 5xx, an answer of another shape) is a `StorageUnavailable` after
 * one warning that names the failure's type alone, so the token never reaches a log line or an error.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { flow } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Hex from "effect/encoding/Hex"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { sha256 } from "@noble/hashes/sha2.js"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { storageUnreachable } from "@inventory/kernel/Storage"
import { Digest } from "@inventory/knowledge-contract/values/Digest.value"

import type { BranchName } from "../KnowledgeGitHub.config.ts"
import { knowledgeGitHubSource } from "../KnowledgeGitHub.config.ts"
import { $I } from "./identity.ts"

/**
 * Whether a pull request is open or closed on GitHub.
 *
 * **Details**
 *
 * A merged one is closed with a merge time.
 *
 * @see {@link GitHubPullRequestState.Encoded} for the form it is read from.
 * @category models
 */
// literal-case: GitHub's REST API spells a pull request's state this way.
export const GitHubPullRequestState = LiteralKit(["open", "closed"]).pipe(
  $I.annotate("GitHubPullRequestState", { description: "Whether a pull request is open or closed on GitHub." })
)
export type GitHubPullRequestState = typeof GitHubPullRequestState.Type
export declare namespace GitHubPullRequestState {
  /**
   * The state as GitHub writes it.
   *
   * @see {@link GitHubPullRequestState} for how the schema reads it.
   * @category models
   */
  export type Encoded = "open" | "closed"
}

/**
 * Where a check run is on GitHub.
 *
 * @see {@link GitHubCheckStatus.Encoded} for the form it is read from.
 * @category models
 */
// literal-case: GitHub's REST API spells a check run's status this way.
export const GitHubCheckStatus = LiteralKit([
  "queued",
  "in_progress",
  "completed",
  "waiting",
  "requested",
  "pending"
]).pipe($I.annotate("GitHubCheckStatus", { description: "Where a check run is on GitHub." }))
export type GitHubCheckStatus = typeof GitHubCheckStatus.Type
export declare namespace GitHubCheckStatus {
  /**
   * The status as GitHub writes it.
   *
   * @see {@link GitHubCheckStatus} for how the schema reads it.
   * @category models
   */
  export type Encoded = "queued" | "in_progress" | "completed" | "waiting" | "requested" | "pending"
}

/**
 * How a completed check run ended on GitHub.
 *
 * @see {@link GitHubCheckConclusion.Encoded} for the form it is read from.
 * @category models
 */
// literal-case: GitHub's REST API spells a check run's conclusion this way.
export const GitHubCheckConclusion = LiteralKit([
  "success",
  "failure",
  "neutral",
  "cancelled",
  "skipped",
  "timed_out",
  "action_required",
  "stale",
  "startup_failure"
]).pipe($I.annotate("GitHubCheckConclusion", { description: "How a completed check run ended on GitHub." }))
export type GitHubCheckConclusion = typeof GitHubCheckConclusion.Type
export declare namespace GitHubCheckConclusion {
  /**
   * The conclusion as GitHub writes it.
   *
   * @see {@link GitHubCheckConclusion} for how the schema reads it.
   * @category models
   */
  export type Encoded =
    | "success"
    | "failure"
    | "neutral"
    | "cancelled"
    | "skipped"
    | "timed_out"
    | "action_required"
    | "stale"
    | "startup_failure"
}

/**
 * The commit a pull request's head is at.
 *
 * @see {@link GitHubCommitRef.Encoded} for the form it is read from.
 * @category models
 */
export class GitHubCommitRef extends S.Opaque<GitHubCommitRef, { readonly brand: unique symbol }>()(
  S.Struct({ sha: S.String.annotateKey({ description: "The commit's SHA." }) }).pipe(
    $I.annotate("GitHubCommitRef", { description: "The commit a pull request's head is at." })
  )
) {}
export declare namespace GitHubCommitRef {
  /**
   * The head as GitHub writes it.
   *
   * @see {@link GitHubCommitRef} for how the schema reads it.
   * @category models
   */
  export interface Encoded {
    readonly sha: string
  }
}

/**
 * The fields of a GitHub pull request the model reads.
 *
 * @see {@link GitHubPullRequest.Encoded} for the form it is read from.
 * @category models
 */
export class GitHubPullRequest extends S.Opaque<GitHubPullRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    number: S.Int.annotateKey({ description: "The pull request's number." }),
    title: S.String.annotateKey({ description: "The pull request's title." }),
    body: S.OptionFromNullOr(S.String).annotateKey({ description: "The pull request's description, none when empty." }),
    state: GitHubPullRequestState.annotateKey({ description: "Whether it is open or closed." }),
    merged_at: S.OptionFromNullOr(S.String).annotateKey({ description: "When it merged, none when it did not." }),
    head: GitHubCommitRef.annotateKey({ description: "The commit its head is at." })
  }).pipe($I.annotate("GitHubPullRequest", { description: "The fields of a GitHub pull request the model reads." }))
) {}
export declare namespace GitHubPullRequest {
  /**
   * The pull request as GitHub writes it, its other fields left out.
   *
   * @see {@link GitHubPullRequest} for how the schema reads it.
   * @category models
   */
  export interface Encoded {
    readonly number: number
    readonly title: string
    readonly body: string | null
    readonly state: GitHubPullRequestState.Encoded
    readonly merged_at: string | null
    readonly head: GitHubCommitRef.Encoded
  }
}

/**
 * What a check run wrote of its result.
 *
 * @see {@link GitHubCheckOutput.Encoded} for the form it is read from.
 * @category models
 */
export class GitHubCheckOutput extends S.Opaque<GitHubCheckOutput, { readonly brand: unique symbol }>()(
  S.Struct({
    title: S.OptionFromNullOr(S.String).annotateKey({ description: "The result's title, none when unset." }),
    summary: S.OptionFromNullOr(S.String).annotateKey({ description: "The result's summary, none when unset." })
  }).pipe($I.annotate("GitHubCheckOutput", { description: "What a check run wrote of its result." }))
) {}
export declare namespace GitHubCheckOutput {
  /**
   * The output as GitHub writes it.
   *
   * @see {@link GitHubCheckOutput} for how the schema reads it.
   * @category models
   */
  export interface Encoded {
    readonly title: string | null
    readonly summary: string | null
  }
}

/**
 * The fields of a GitHub check run the model reads.
 *
 * @see {@link GitHubCheckRun.Encoded} for the form it is read from.
 * @category models
 */
export class GitHubCheckRun extends S.Opaque<GitHubCheckRun, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.Int.annotateKey({ description: "The check run's identifier." }),
    name: S.String.annotateKey({ description: "The check's name." }),
    head_sha: S.String.annotateKey({ description: "The commit it checked." }),
    status: GitHubCheckStatus.annotateKey({ description: "Where the run is." }),
    conclusion: S.OptionFromNullOr(GitHubCheckConclusion).annotateKey({
      description: "How it ended, none while it runs."
    }),
    output: GitHubCheckOutput.annotateKey({ description: "What it wrote of its result." })
  }).pipe($I.annotate("GitHubCheckRun", { description: "The fields of a GitHub check run the model reads." }))
) {}
export declare namespace GitHubCheckRun {
  /**
   * The check run as GitHub writes it, its other fields left out.
   *
   * @see {@link GitHubCheckRun} for how the schema reads it.
   * @category models
   */
  export interface Encoded {
    readonly id: number
    readonly name: string
    readonly head_sha: string
    readonly status: GitHubCheckStatus.Encoded
    readonly conclusion: GitHubCheckConclusion.Encoded | null
    readonly output: GitHubCheckOutput.Encoded
  }
}

class GitHubCheckRuns extends S.Opaque<GitHubCheckRuns, { readonly brand: unique symbol }>()(
  S.Struct({
    check_runs: S.Array(GitHubCheckRun).annotateKey({ description: "The check runs of a commit." })
  }).pipe($I.annotate("GitHubCheckRuns", { description: "A commit's check runs, as GitHub lists them." }))
) {}

class GraphQlRequest extends S.Opaque<GraphQlRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    query: S.String.annotateKey({ description: "The GraphQL document." }),
    variables: S.Record(S.String, S.String).annotateKey({ description: "Its variables, every one a string." })
  }).pipe($I.annotate("GraphQlRequest", { description: "A GraphQL request to GitHub." }))
) {}

// literal-case: GitHub's GraphQL API spells a tree entry's type this way.
const GitHubTreeEntryType = LiteralKit(["tree", "blob", "commit"]).pipe(
  $I.annotate("GitHubTreeEntryType", { description: "What a git tree's entry is." })
)

class GitHubTreeEntry extends S.Opaque<GitHubTreeEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.annotateKey({ description: "The entry's name." }),
    type: GitHubTreeEntryType.annotateKey({ description: "What the entry is." })
  }).pipe($I.annotate("GitHubTreeEntry", { description: "One entry of a git tree." }))
) {}

class GitHubTree extends S.Opaque<GitHubTree, { readonly brand: unique symbol }>()(
  S.Struct({ entries: S.Array(GitHubTreeEntry).annotateKey({ description: "The tree's entries." }) }).pipe(
    $I.annotate("GitHubTree", { description: "A git tree's entries." })
  )
) {}

class GitHubCommitOid extends S.Opaque<GitHubCommitOid, { readonly brand: unique symbol }>()(
  S.Struct({
    oid: S.String.check(S.isPattern(/^[a-f0-9]{40}$/)).annotateKey({ description: "The commit's SHA." })
  }).pipe($I.annotate("GitHubCommitOid", { description: "The commit a branch is at." }))
) {}

class GoalsRepository extends S.Opaque<GoalsRepository, { readonly brand: unique symbol }>()(
  S.Struct({
    head: GitHubCommitOid.annotateKey({ description: "The commit the branch is at." }),
    goals: GitHubTree.annotateKey({ description: "The goals folder at the branch." })
  }).pipe($I.annotate("GoalsRepository", { description: "The branch's commit and its goals folder." }))
) {}

class GoalsData extends S.Opaque<GoalsData, { readonly brand: unique symbol }>()(
  S.Struct({ repository: GoalsRepository.annotateKey({ description: "The repository read." }) }).pipe(
    $I.annotate("GoalsData", { description: "The data of the goals query." })
  )
) {}

class GoalsAnswer extends S.Opaque<GoalsAnswer, { readonly brand: unique symbol }>()(
  S.Struct({ data: GoalsData.annotateKey({ description: "What the query read." }) }).pipe(
    $I.annotate("GoalsAnswer", { description: "GitHub's answer to the goals query." })
  )
) {}

class GitHubBlob extends S.Opaque<GitHubBlob, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.OptionFromNullOr(S.String).annotateKey({ description: "The file's text, none for a binary file." })
  }).pipe($I.annotate("GitHubBlob", { description: "A file's text." }))
) {}

class TextsData extends S.Opaque<TextsData, { readonly brand: unique symbol }>()(
  S.Struct({
    repository: S.Record(S.String, S.OptionFromNullOr(GitHubBlob)).annotateKey({
      description: "Each asked file by its alias, none where the commit holds no such file."
    })
  }).pipe($I.annotate("TextsData", { description: "The data of the texts query." }))
) {}

class TextsAnswer extends S.Opaque<TextsAnswer, { readonly brand: unique symbol }>()(
  S.Struct({ data: TextsData.annotateKey({ description: "What the query read." }) }).pipe(
    $I.annotate("TextsAnswer", { description: "GitHub's answer to the texts query." })
  )
) {}

const goalsQuery = `query($owner: String!, $repo: String!, $head: String!, $goals: String!) {
  repository(owner: $owner, name: $repo) {
    head: object(expression: $head) { ... on Commit { oid } }
    goals: object(expression: $goals) { ... on Tree { entries { name type } } }
  }
}`

/** The GraphQL document that reads each expression's text under the alias `f<index>`. */
const textsQuery = (count: number): string => {
  const indexes = A.makeBy(count, (index) => index)
  const declared = A.join(
    A.map(indexes, (index) => `, $e${index}: String!`),
    ""
  )
  const fields = A.join(
    A.map(indexes, (index) => `    f${index}: object(expression: $e${index}) { ... on Blob { text } }\n`),
    ""
  )
  return `query($owner: String!, $repo: String!${declared}) {\n  repository(owner: $owner, name: $repo) {\n${fields}  }\n}`
}

/** A repository path as it goes in a URL: each segment escaped, the slashes kept. */
const pathInUrl = (path: string): string => Str.replaceAll(encodeURIComponent(path), "%2F", "/")

/**
 * Any failure of a read of GitHub, refused as `StorageUnavailable` after one warning that names its type alone.
 *
 * @category combinators
 */
export const unreadable = <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, StorageUnavailable, R> =>
  Effect.catch(effect, (failure) => storageUnreachable({ during: "Read", failure }))

/**
 * The SHA-256 digest of a file's or an excerpt's bytes, as the knowledge model writes a digest.
 *
 * @category converting
 */
export const contentDigest = (bytes: Uint8Array): Digest => Digest.make(Hex.encode(sha256(bytes)))

/**
 * What the knowledge model reads from its GitHub repository.
 *
 * **Details**
 *
 * - `file`: a file's bytes at a commit or branch, none when it holds no such file.
 * - `pullRequest` and `checkRun`: by number and identifier, none when the repository has none.
 * - `latestCheckRuns`: the latest runs of the named check on a commit, empty when there are none.
 * - `goalFolders`: the branch's commit and the names of the folders under `goals/` there.
 * - `texts`: each `<revision>:<path>`'s text in one query, none where there is no such text file.
 *
 * @category services
 */
export interface GitHubReadsShape {
  readonly organizationId: OrganizationId
  readonly branch: BranchName
  readonly file: (request: {
    readonly path: string
    readonly ref: string
  }) => Effect.Effect<O.Option<Uint8Array>, StorageUnavailable>
  readonly pullRequest: (number: number) => Effect.Effect<O.Option<GitHubPullRequest>, StorageUnavailable>
  readonly checkRun: (runId: number) => Effect.Effect<O.Option<GitHubCheckRun>, StorageUnavailable>
  readonly latestCheckRuns: (request: {
    readonly commit: string
    readonly check: string
  }) => Effect.Effect<ReadonlyArray<GitHubCheckRun>, StorageUnavailable>
  readonly goalFolders: Effect.Effect<
    { readonly commit: string; readonly names: ReadonlyArray<string> },
    StorageUnavailable
  >
  readonly texts: (
    expressions: ReadonlyArray<string>
  ) => Effect.Effect<ReadonlyArray<O.Option<string>>, StorageUnavailable>
}

/**
 * What the knowledge model reads from its GitHub repository.
 *
 * @category services
 */
export class GitHubReads extends Context.Service<GitHubReads, GitHubReadsShape>()($I.id("GitHubReads")) {}

/**
 * `GitHubReads` over the `HttpClient` in context, for the repository and token its settings name
 * (`knowledgeGitHubSource`).
 *
 * @category layers
 */
export const GitHubReadsLive: Layer.Layer<GitHubReads, Config.ConfigError, HttpClient.HttpClient> = Layer.effect(
  GitHubReads,
  Effect.gen(function* () {
    const source = yield* knowledgeGitHubSource
    const base = yield* HttpClient.HttpClient
    const client = base.pipe(
      HttpClient.mapRequest(
        flow(
          HttpClientRequest.prependUrl("https://api.github.com"),
          HttpClientRequest.bearerToken(source.token),
          HttpClientRequest.setHeaders({
            "user-agent": "inventory-knowledge-reader",
            "x-github-api-version": "2022-11-28"
          })
        )
      )
    )
    const repository = `/repos/${source.owner}/${source.repo}`
    const found = (request: HttpClientRequest.HttpClientRequest) =>
      client
        .execute(request)
        .pipe(
          Effect.flatMap(
            (
              response
            ): Effect.Effect<O.Option<HttpClientResponse.HttpClientResponse>, HttpClientError.HttpClientError> =>
              response.status === 404
                ? Effect.succeedNone
                : response.pipe(HttpClientResponse.filterStatusOk, Effect.asSome)
          )
        )
    const json = HttpClientRequest.accept("application/vnd.github+json")
    const graphql = (body: GraphQlRequest) =>
      HttpClientRequest.post("/graphql").pipe(
        json,
        HttpClientRequest.schemaBodyJson(GraphQlRequest)(body),
        Effect.flatMap((request) => client.execute(request)),
        Effect.flatMap(HttpClientResponse.filterStatusOk)
      )

    const file: GitHubReadsShape["file"] = Effect.fn("GitHubReads.file")(function* (request): Effect.fn.Return<
      O.Option<Uint8Array>,
      StorageUnavailable
    > {
      const asked = HttpClientRequest.get(`${repository}/contents/${pathInUrl(request.path)}`).pipe(
        HttpClientRequest.accept("application/vnd.github.raw+json"),
        HttpClientRequest.setUrlParam("ref", request.ref)
      )
      const read = found(asked).pipe(
        Effect.flatMap((response) =>
          response.pipe(
            O.map((answer) => Effect.map(answer.arrayBuffer, (bytes) => new Uint8Array(bytes))),
            Effect.transposeOption
          )
        )
      )
      return yield* unreadable(read)
    })

    const pullRequest: GitHubReadsShape["pullRequest"] = Effect.fn("GitHubReads.pullRequest")(
      function* (number): Effect.fn.Return<O.Option<GitHubPullRequest>, StorageUnavailable> {
        const read = found(HttpClientRequest.get(`${repository}/pulls/${number}`).pipe(json)).pipe(
          Effect.flatMap((response) =>
            response.pipe(O.map(HttpClientResponse.schemaBodyJson(GitHubPullRequest)), Effect.transposeOption)
          )
        )
        return yield* unreadable(read)
      }
    )

    const checkRun: GitHubReadsShape["checkRun"] = Effect.fn("GitHubReads.checkRun")(
      function* (runId): Effect.fn.Return<O.Option<GitHubCheckRun>, StorageUnavailable> {
        const read = found(HttpClientRequest.get(`${repository}/check-runs/${runId}`).pipe(json)).pipe(
          Effect.flatMap((response) =>
            response.pipe(O.map(HttpClientResponse.schemaBodyJson(GitHubCheckRun)), Effect.transposeOption)
          )
        )
        return yield* unreadable(read)
      }
    )

    const latestCheckRuns: GitHubReadsShape["latestCheckRuns"] = Effect.fn("GitHubReads.latestCheckRuns")(
      function* (request): Effect.fn.Return<ReadonlyArray<GitHubCheckRun>, StorageUnavailable> {
        const asked = HttpClientRequest.get(`${repository}/commits/${request.commit}/check-runs`).pipe(
          json,
          HttpClientRequest.setUrlParams({ check_name: request.check, filter: "latest" })
        )
        const read = found(asked).pipe(
          Effect.flatMap((response) =>
            response.pipe(O.map(HttpClientResponse.schemaBodyJson(GitHubCheckRuns)), Effect.transposeOption)
          ),
          Effect.map(O.match({ onNone: A.empty<GitHubCheckRun>, onSome: (runs) => runs.check_runs }))
        )
        return yield* unreadable(read)
      }
    )

    const goalFolders: GitHubReadsShape["goalFolders"] = Effect.gen(function* () {
      const read = graphql(
        GraphQlRequest.make({
          query: goalsQuery,
          variables: { owner: source.owner, repo: source.repo, head: source.branch, goals: `${source.branch}:goals` }
        })
      ).pipe(Effect.flatMap(HttpClientResponse.schemaBodyJson(GoalsAnswer)))
      const answer = yield* unreadable(read)
      const { goals, head } = answer.data.repository
      const names = A.map(
        A.filter(goals.entries, (entry) => GitHubTreeEntryType.is.tree(entry.type)),
        (entry) => entry.name
      )
      return { commit: head.oid, names }
    }).pipe(Effect.withSpan("GitHubReads.goalFolders"))

    const texts: GitHubReadsShape["texts"] = Effect.fn("GitHubReads.texts")(function* (expressions): Effect.fn.Return<
      ReadonlyArray<O.Option<string>>,
      StorageUnavailable
    > {
      if (A.isReadonlyArrayEmpty(expressions)) return []
      const variables = R.fromEntries(A.map(expressions, (expression, index) => [`e${index}`, expression] as const))
      const read = graphql(
        GraphQlRequest.make({
          query: textsQuery(A.length(expressions)),
          variables: { ...variables, owner: source.owner, repo: source.repo }
        })
      ).pipe(Effect.flatMap(HttpClientResponse.schemaBodyJson(TextsAnswer)))
      const answer = yield* unreadable(read)
      const files = answer.data.repository
      return A.map(expressions, (_, index) =>
        R.get(files, `f${index}`).pipe(
          O.flatten,
          O.flatMap((blob) => blob.text)
        )
      )
    })

    const organizationId: GitHubReadsShape["organizationId"] = source.organizationId
    const branch: GitHubReadsShape["branch"] = source.branch
    return GitHubReads.of({
      organizationId,
      branch,
      file,
      pullRequest,
      checkRun,
      latestCheckRuns,
      goalFolders,
      texts
    })
  })
)
