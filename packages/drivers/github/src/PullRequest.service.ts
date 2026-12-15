/**
 * Pull requests through GitHub's REST and GraphQL APIs.
 *
 * **Details**
 *
 * Reads, lists, creates, updates, upserts, merges and labels pull requests, requests reviewers, turns auto-merge on or
 * off, and adds to, removes from and reads merge-queue entries. REST answers are projected to `PullRequestInfo`, the
 * only pull-request type the package exports.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import * as O from "@beep/utils/Option"

import type { GitHubClientShape } from "./GitHubClient.service.ts"
import { GitHubClient } from "./GitHubClient.service.ts"
import type { CommitFile } from "./GitHubCommit.service.ts"
import { fileOf } from "./GitHubCommit.service.ts"
import { GitHubError } from "./GitHubError.rules.ts"
import type { GitHubGraphQLError } from "./GraphQL.schema.ts"
import { GraphQLDocument } from "./GraphQL.schema.ts"
import { Repo } from "./Repo.service.ts"
import { PageOptions } from "./Rest.schema.ts"
import { $I } from "./internal/identity.ts"
import { pageOrAll } from "./internal/responses.ts"
import { UnstubbedTarget, unstubbedFor } from "./internal/testDouble.ts"

/**
 * How a pull request is merged.
 *
 * **Example** (Validate a squash merge method)
 *
 * ```ts
 * import { MergeMethod } from "@beep/github/PullRequest"
 *
 * MergeMethod.is.squash("squash") // => true
 * ```
 *
 * @category models
 */
// literal-case: GitHub REST merge_method values
export const MergeMethod = LiteralKit(["merge", "squash", "rebase"]).pipe(
  $I.annotate("MergeMethod", { description: "How a pull request is merged." })
)

export type MergeMethod = typeof MergeMethod.Type

export declare namespace MergeMethod {
  /**
   * {@link MergeMethod} as it is encoded.
   *
   * @category models
   */
  export type Encoded = "merge" | "squash" | "rebase"
}

// literal-case: GitHub REST pull request state values
const PullRequestState = LiteralKit(["open", "closed"]).pipe(
  $I.annotate("PullRequestState", {
    description: "Whether a pull request is open or closed, with merge status reported separately."
  })
)

/**
 * A pull request, projected to what callers read.
 *
 * **Details**
 *
 * This is the **domain** shape, and the only pull-request type this package exports. It flattens GitHub's nested
 * `head`/`base` objects to `head`/`headSha` and `base`/`baseSha`, and spells the link `url`. If you are writing a test
 * double or a fixture, this is the type you build.
 *
 * **Example** (Build an unmerged pull request fixture)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { PullRequestInfo } from "@beep/github/PullRequest"
 *
 * const pullRequest = PullRequestInfo.make({
 *   number: 123,
 *   nodeId: "PR_123",
 *   url: "https://github.com/effect-ts/effect/pull/123",
 *   title: "Fix a bug",
 *   state: "open",
 *   head: "fix",
 *   headSha: "abc",
 *   base: "main",
 *   baseSha: "def",
 *   draft: false,
 *   merged: false,
 *   mergedAt: O.none()
 * })
 * O.isNone(pullRequest.mergedAt) // => true
 * ```
 *
 * @category models
 */
export class PullRequestInfo extends S.Opaque<PullRequestInfo, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The number in `#123`. */
    number: S.Int.pipe(S.annotateKey({ description: "The number in `#123`." })),
    /** The GraphQL node id, which the auto-merge mutations need. */
    nodeId: S.String.pipe(S.annotateKey({ description: "The GraphQL node id, which the auto-merge mutations need." })),
    /** The web URL. */
    url: S.String.pipe(S.annotateKey({ description: "The web URL." })),
    title: S.String.pipe(S.annotateKey({ description: "The pull request's heading as reported by GitHub" })),
    state: PullRequestState.pipe(
      S.annotateKey({
        description: "Whether the pull request is `open` or `closed`, with merge status reported separately"
      })
    ),
    /** The source branch name. */
    head: S.String.pipe(S.annotateKey({ description: "The source branch name." })),
    /** The sha the source branch pointed at when GitHub answered. */
    headSha: S.String.pipe(
      S.annotateKey({ description: "The sha the source branch pointed at when GitHub answered." })
    ),
    /** The target branch name. */
    base: S.String.pipe(S.annotateKey({ description: "The target branch name." })),
    /** The sha the target branch pointed at when GitHub answered: the commit the pull request branches from. */
    baseSha: S.String.pipe(
      S.annotateKey({
        description:
          "The sha the target branch pointed at when GitHub answered: the commit the pull request branches from."
      })
    ),
    draft: S.Boolean.pipe(
      S.annotateKey({
        description: "Whether GitHub marks the pull request as a draft, defaulting to false when omitted"
      })
    ),
    merged: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Whether the pull request merged, using GitHub's explicit flag or, when absent, the presence of a merge timestamp"
      })
    ),
    /**
     * When it merged, if it did.
     *
     * **Details**
     *
     * An `Option`, not an optional field. Whether a pull request has merged is a fact GitHub always reports, so
     * modelling it as "maybe absent" would be modelling a gap in our fixtures rather than a gap in the domain.
     */
    mergedAt: S.Option(S.DateTimeUtcFromString).pipe(S.annotateKey({ description: "When it merged, if it did." })),
    /** The description, when GitHub sent one. */
    body: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The description, when GitHub sent one." })),
    /** The merge commit, once there is one. */
    mergeCommitSha: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The merge commit, once there is one." }))
  }).pipe($I.annotate("PullRequestInfo", { description: "A pull request, projected to what callers read." }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace PullRequestInfo {
  /**
   * {@link PullRequestInfo} as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly number: number
    readonly nodeId: string
    readonly url: string
    readonly title: string
    // literal-case: GitHub REST pull request state values
    readonly state: "open" | "closed"
    readonly head: string
    readonly headSha: string
    readonly base: string
    readonly baseSha: string
    readonly draft: boolean
    readonly merged: boolean
    readonly mergedAt: O.Option<string>
    readonly body?: string
    readonly mergeCommitSha?: string
  }
}

/**
 * What PullRequest.upsert did: the pull request and whether this call opened it.
 *
 * **Example** (Describe a newly opened pull request)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { PullRequestInfo, UpsertedPullRequest } from "@beep/github/PullRequest"
 *
 * const pullRequest = PullRequestInfo.make({
 *   number: 123,
 *   nodeId: "PR_123",
 *   url: "https://github.com/effect-ts/effect/pull/123",
 *   title: "Fix a bug",
 *   state: "open",
 *   head: "fix",
 *   headSha: "abc",
 *   base: "main",
 *   baseSha: "def",
 *   draft: false,
 *   merged: false,
 *   mergedAt: O.none()
 * })
 * UpsertedPullRequest.make({ pullRequest, created: true }).created // => true
 * ```
 *
 * @category models
 */
export class UpsertedPullRequest extends S.Opaque<UpsertedPullRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The pull request, as created or as updated. */
    pullRequest: PullRequestInfo.pipe(S.annotateKey({ description: "The pull request, as created or as updated." })),
    /** `true` when a new pull request was opened, `false` when an open one was updated. */
    created: S.Boolean.pipe(
      S.annotateKey({ description: "Whether this operation opened a new pull request rather than updating one." })
    )
  }).pipe(
    $I.annotate("UpsertedPullRequest", {
      description: "What PullRequest.upsert did: the pull request and whether this call opened it."
    })
  )
) {}

export declare namespace UpsertedPullRequest {
  /**
   * {@link UpsertedPullRequest} as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly pullRequest: PullRequestInfo.Encoded
    readonly created: boolean
  }
}

/**
 * Where a pull request stands in a merge queue.
 *
 * **Details**
 *
 * GitHub's `MergeQueueEntryState`. An entry is `QUEUED` until the queue builds its merge group, `AWAITING_CHECKS`
 * while the group's required checks run, `MERGEABLE` once they pass, `UNMERGEABLE` when it cannot merge, and `LOCKED`
 * while the queue is merging it.
 *
 * **Example** (Validate a queued state)
 *
 * ```ts
 * import { MergeQueueEntryState } from "@beep/github/PullRequest"
 *
 * MergeQueueEntryState.is.AWAITING_CHECKS("AWAITING_CHECKS") // => true
 * ```
 *
 * @category models
 */
// literal-case: GitHub GraphQL MergeQueueEntryState enum values
export const MergeQueueEntryState = LiteralKit([
  "AWAITING_CHECKS",
  "LOCKED",
  "MERGEABLE",
  "QUEUED",
  "UNMERGEABLE"
]).pipe($I.annotate("MergeQueueEntryState", { description: "Where a pull request stands in a merge queue." }))

export type MergeQueueEntryState = typeof MergeQueueEntryState.Type

export declare namespace MergeQueueEntryState {
  /**
   * {@link MergeQueueEntryState} as it is encoded.
   *
   * @category models
   */
  export type Encoded = "AWAITING_CHECKS" | "LOCKED" | "MERGEABLE" | "QUEUED" | "UNMERGEABLE"
}

/**
 * A pull request's entry in a merge queue, projected to what callers read.
 *
 * **Details**
 *
 * `headOid` and `baseOid` are the merge group's commits. GitHub leaves them empty while the entry is `QUEUED` and
 * fills them once the group is built, so they are `Option`s. With a squash queue the landed commit is `headOid`.
 *
 * **Example** (Build a queued entry fixture)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import * as O from "effect/Option"
 *
 * import { MergeQueueEntry } from "@beep/github/PullRequest"
 *
 * const entry = MergeQueueEntry.make({
 *   id: "MQE_1",
 *   pullRequestNumber: 123,
 *   state: "QUEUED",
 *   position: 1,
 *   enqueuedAt: DateTime.makeUnsafe("2026-11-10T04:54:37Z"),
 *   estimatedTimeToMerge: O.none(),
 *   jump: false,
 *   solo: false,
 *   enqueuer: O.some("beep-fleet-orchestrator"),
 *   headOid: O.none(),
 *   baseOid: O.none()
 * })
 * entry.state // => "QUEUED"
 * ```
 *
 * @category models
 */
export class MergeQueueEntry extends S.Opaque<MergeQueueEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The entry's GraphQL node id, which dequeue needs." })),
    pullRequestNumber: S.Int.pipe(S.annotateKey({ description: "The queued pull request's number." })),
    state: MergeQueueEntryState.pipe(S.annotateKey({ description: "Where the entry stands in the queue." })),
    position: S.Int.pipe(S.annotateKey({ description: "The entry's place in the queue, counting from 1." })),
    enqueuedAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the pull request joined the queue." })),
    estimatedTimeToMerge: S.Option(S.Int).pipe(
      S.annotateKey({ description: "GitHub's estimate, in seconds, of when the entry merges, when it gives one." })
    ),
    jump: S.Boolean.pipe(S.annotateKey({ description: "Whether the entry was put at the front of the queue." })),
    solo: S.Boolean.pipe(S.annotateKey({ description: "Whether the entry merges alone, outside any group." })),
    enqueuer: S.Option(S.String).pipe(S.annotateKey({ description: "The login that queued the pull request." })),
    headOid: S.Option(S.String).pipe(
      S.annotateKey({ description: "The merge group's head commit, once the queue has built the group." })
    ),
    baseOid: S.Option(S.String).pipe(
      S.annotateKey({
        description: "The base commit the merge group was built on, once the queue has built the group."
      })
    )
  }).pipe(
    $I.annotate("MergeQueueEntry", {
      description: "A pull request's entry in a merge queue, projected to what callers read."
    })
  )
) {}

export declare namespace MergeQueueEntry {
  /**
   * {@link MergeQueueEntry} as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly pullRequestNumber: number
    readonly state: MergeQueueEntryState.Encoded
    readonly position: number
    readonly enqueuedAt: string
    readonly estimatedTimeToMerge: O.Option<number>
    readonly jump: boolean
    readonly solo: boolean
    readonly enqueuer: O.Option<string>
    readonly headOid: O.Option<string>
    readonly baseOid: O.Option<string>
  }
}

const EnableAutoMerge = GraphQLDocument.make({
  name: "enablePullRequestAutoMerge",
  document: `mutation ($pullRequestId: ID!, $mergeMethod: PullRequestMergeMethod!) {
  enablePullRequestAutoMerge(input: { pullRequestId: $pullRequestId, mergeMethod: $mergeMethod }) {
    clientMutationId
  }
}`,
  response: S.Struct({})
})<{ readonly pullRequestId: string; readonly mergeMethod: string }>()

const DisableAutoMerge = GraphQLDocument.make({
  name: "disablePullRequestAutoMerge",
  document: `mutation ($pullRequestId: ID!) {
  disablePullRequestAutoMerge(input: { pullRequestId: $pullRequestId }) { clientMutationId }
}`,
  response: S.Struct({})
})<{ readonly pullRequestId: string }>()

// The GraphQL `PullRequestMergeMethod` enum spells the REST merge methods in capitals.
const graphqlMergeMethodOf = (method: MergeMethod): string =>
  MergeMethod.match(method, { merge: () => "MERGE", squash: () => "SQUASH", rebase: () => "REBASE" })

class PullRequestWireQueueEntry extends S.Opaque<PullRequestWireQueueEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String,
    state: MergeQueueEntryState,
    position: S.Int,
    enqueuedAt: S.DateTimeUtcFromString,
    estimatedTimeToMerge: S.OptionFromNullOr(S.Int),
    jump: S.Boolean,
    solo: S.Boolean,
    enqueuer: S.OptionFromNullOr(S.Struct({ login: S.String })),
    headCommit: S.OptionFromNullOr(S.Struct({ oid: S.String })),
    baseCommit: S.OptionFromNullOr(S.Struct({ oid: S.String }))
  }).pipe($I.annotate("PullRequestWireQueueEntry", { description: "A merge-queue entry as GraphQL sends it." }))
) {}

const QUEUE_ENTRY_FIELDS =
  "id state position enqueuedAt estimatedTimeToMerge jump solo enqueuer { login } headCommit { oid } baseCommit { oid }"

const EnqueuePullRequest = GraphQLDocument.make({
  name: "enqueuePullRequest",
  document: `mutation ($pullRequestId: ID!, $expectedHeadOid: GitObjectID, $jump: Boolean) {
  enqueuePullRequest(input: { pullRequestId: $pullRequestId, expectedHeadOid: $expectedHeadOid, jump: $jump }) {
    mergeQueueEntry { ${QUEUE_ENTRY_FIELDS} }
  }
}`,
  response: S.Struct({
    enqueuePullRequest: S.Struct({ mergeQueueEntry: S.OptionFromNullOr(PullRequestWireQueueEntry) })
  })
})<{ readonly pullRequestId: string; readonly expectedHeadOid: string; readonly jump: boolean }>()

const DequeuePullRequest = GraphQLDocument.make({
  name: "dequeuePullRequest",
  document: `mutation ($id: ID!) {
  dequeuePullRequest(input: { id: $id }) {
    mergeQueueEntry { ${QUEUE_ENTRY_FIELDS} }
  }
}`,
  response: S.Struct({
    dequeuePullRequest: S.Struct({ mergeQueueEntry: S.OptionFromNullOr(PullRequestWireQueueEntry) })
  })
})<{ readonly id: string }>()

const ReadQueueEntry = GraphQLDocument.make({
  name: "pullRequestMergeQueueEntry",
  document: `query ($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) {
      mergeQueueEntry { ${QUEUE_ENTRY_FIELDS} }
    }
  }
}`,
  response: S.Struct({
    repository: S.OptionFromNullOr(
      S.Struct({
        pullRequest: S.OptionFromNullOr(S.Struct({ mergeQueueEntry: S.OptionFromNullOr(PullRequestWireQueueEntry) }))
      })
    )
  })
})<{ readonly owner: string; readonly name: string; readonly number: number }>()

const entryOf: {
  (pullRequestNumber: number): (wire: PullRequestWireQueueEntry) => MergeQueueEntry
  (wire: PullRequestWireQueueEntry, pullRequestNumber: number): MergeQueueEntry
} = dual(2, (wire: PullRequestWireQueueEntry, pullRequestNumber: number): MergeQueueEntry =>
  MergeQueueEntry.make({
    id: wire.id,
    pullRequestNumber,
    state: wire.state,
    position: wire.position,
    enqueuedAt: wire.enqueuedAt,
    estimatedTimeToMerge: wire.estimatedTimeToMerge,
    jump: wire.jump,
    solo: wire.solo,
    enqueuer: O.map(wire.enqueuer, (actor) => actor.login),
    headOid: O.map(wire.headCommit, (commit) => commit.oid),
    baseOid: O.map(wire.baseCommit, (commit) => commit.oid)
  })
)

/**
 * Read, list, create, update, merge and label pull requests, and control auto-merge and the merge queue.
 *
 * @category services
 */
export interface PullRequestShape {
  /**
   * Add labels to a pull request (as an issue), keeping the ones already there.
   *
   * **Details**
   *
   * Data-first `addLabels(number, labels)`; data-last `addLabels(labels)(number)`.
   */
  readonly addLabels: {
    /**
     * Data-last: the labels first, then the pull request number.
     *
     * **Example** (Label a pull request, number given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { PullRequestShape } from "@beep/github/PullRequest"
     * import { PullRequest } from "@beep/github/PullRequest"
     *
     * const program = Effect.gen(function* () {
     *   const pulls: PullRequestShape = yield* PullRequest
     *   const labelBug = pulls.addLabels(["bug"])
     *   return yield* labelBug(123)
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (labels: ReadonlyArray<string>): (self: number) => Effect.Effect<void, GitHubError, Repo>
    /**
     * Data-first: the pull request number and the labels in one call.
     *
     * **Example** (Label a pull request)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { PullRequestShape } from "@beep/github/PullRequest"
     * import { PullRequest } from "@beep/github/PullRequest"
     *
     * const program = Effect.gen(function* () {
     *   const pulls: PullRequestShape = yield* PullRequest
     *   return yield* pulls.addLabels(123, ["bug"])
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: number, labels: ReadonlyArray<string>): Effect.Effect<void, GitHubError, Repo>
  }

  /** Open a pull request from `head` into `base`. */
  readonly create: (input: {
    readonly title: string
    readonly head: string
    readonly base: string
    readonly body?: string | undefined
    readonly draft?: boolean | undefined
  }) => Effect.Effect<PullRequestInfo, GitHubError, Repo>

  /**
   * Remove a queue entry from its merge queue.
   *
   * **Details**
   *
   * Takes the entry, as `mergeQueueEntry` or `enqueuePullRequest` returned it, because GitHub's mutation is keyed by
   * the entry's id. Answers the entry GitHub reports back, if it reports one. Removing an entry rebuilds every group
   * behind it, and the timeline records the removal with reason `manual`.
   *
   * **Gotchas**
   *
   * GitHub does not cancel the merge-group workflow run of a removed entry; it keeps running until it ends or the
   * caller cancels it.
   */
  readonly dequeuePullRequest: (
    entry: MergeQueueEntry
  ) => Effect.Effect<O.Option<MergeQueueEntry>, GitHubGraphQLError, Repo>

  /**
   * Add a pull request to its base branch's merge queue.
   *
   * **Details**
   *
   * Data-first `enqueuePullRequest(pullRequest, options)`; data-last `enqueuePullRequest(options)(pullRequest)`. The
   * queue is pinned to `pullRequest.headSha` unless `options.expectedHeadOid` says otherwise, so a push after the
   * caller read the pull request fails the call instead of queueing a head nobody proved. GitHub refuses the call, as
   * a `GitHubGraphQLError`, when the pull request cannot be queued now; there is no auto-merge fallback.
   * `options.jump` puts the entry at the front and rebuilds every group already building.
   *
   * **Gotchas**
   *
   * The queue writes the squash commit itself: merge-method, title and body inputs do not exist on this call. An App
   * installation token can enqueue without a "merge queues" permission, and the queue merges a pull request that
   * edits workflow files even when the enqueuer has no `workflows` permission.
   */
  readonly enqueuePullRequest: {
    /**
     * Data-last: the options first, then the pull request.
     *
     * **Example** (Queue a pull request at the front, pull request given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as O from "effect/Option"
     *
     * import type { PullRequestShape } from "@beep/github/PullRequest"
     * import { PullRequest, PullRequestInfo } from "@beep/github/PullRequest"
     *
     * const pullRequest = PullRequestInfo.make({
     *   number: 123,
     *   nodeId: "PR_123",
     *   url: "https://github.com/effect-ts/effect/pull/123",
     *   title: "Fix a bug",
     *   state: "open",
     *   head: "fix",
     *   headSha: "abc",
     *   base: "main",
     *   baseSha: "def",
     *   draft: false,
     *   merged: false,
     *   mergedAt: O.none()
     * })
     * const program = Effect.gen(function* () {
     *   const pulls: PullRequestShape = yield* PullRequest
     *   const jumpTheQueue = pulls.enqueuePullRequest({ jump: true })
     *   return yield* jumpTheQueue(pullRequest)
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: {
      readonly expectedHeadOid?: string | undefined
      readonly jump?: boolean | undefined
    }): (self: PullRequestInfo) => Effect.Effect<O.Option<MergeQueueEntry>, GitHubGraphQLError, Repo>
    /**
     * Data-first: the pull request and the options in one call.
     *
     * **Example** (Queue a pull request at its read head)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as O from "effect/Option"
     *
     * import type { PullRequestShape } from "@beep/github/PullRequest"
     * import { PullRequest, PullRequestInfo } from "@beep/github/PullRequest"
     *
     * const pullRequest = PullRequestInfo.make({
     *   number: 123,
     *   nodeId: "PR_123",
     *   url: "https://github.com/effect-ts/effect/pull/123",
     *   title: "Fix a bug",
     *   state: "open",
     *   head: "fix",
     *   headSha: "abc",
     *   base: "main",
     *   baseSha: "def",
     *   draft: false,
     *   merged: false,
     *   mergedAt: O.none()
     * })
     * const program = Effect.gen(function* () {
     *   const pulls: PullRequestShape = yield* PullRequest
     *   return yield* pulls.enqueuePullRequest(pullRequest, {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: PullRequestInfo,
      options: {
        readonly expectedHeadOid?: string | undefined
        readonly jump?: boolean | undefined
      }
    ): Effect.Effect<O.Option<MergeQueueEntry>, GitHubGraphQLError, Repo>
  }

  /** Read one pull request. Fails `NotFound` when it does not exist. */
  readonly get: (number: number) => Effect.Effect<PullRequestInfo, GitHubError, Repo>

  /**
   * Open, closed or all pull requests, optionally filtered.
   *
   * **Details**
   *
   * Reads every page unless `options.page` bounds the walk.
   *
   * **Gotchas**
   *
   * `head` accepts **either** the qualified `owner:ref` GitHub's filter wants or a bare `ref`, which is qualified with
   * the current repo's owner on the way out. So for a pull request opened **from the current repository**, feeding
   * this method `PullRequestInfo.head` (the bare branch name) round-trips correctly; GitHub's own route ignores an
   * unqualified ref.
   *
   * **The round trip does not hold for a fork-originated pull request.** `PullRequestInfo` projects only the ref and
   * drops the source owner, so qualifying it here prefixes the *current* repo's owner and names a branch in the wrong
   * account: the filter then matches nothing, silently. When the head may live in a fork, pass a qualified
   * `owner:ref` built from the source owner rather than from anything this projection carries.
   */
  readonly list: (options?: {
    readonly head?: string | undefined
    readonly base?: string | undefined
    // literal-case: GitHub REST pull request list state filter values
    readonly state?: "open" | "closed" | "all" | undefined
    readonly page?: PageOptions | undefined
  }) => Effect.Effect<ReadonlyArray<PullRequestInfo>, GitHubError, Repo>

  /**
   * The pull requests associated with a commit.
   *
   * **Details**
   *
   * Data-first `listAssociatedWithCommit(sha, options)`; data-last `listAssociatedWithCommit(options)(sha)`.
   * Paginated: `options.page` bounds the walk, and `{}` reads every page.
   */
  readonly listAssociatedWithCommit: {
    /**
     * Data-last: the options first, then the commit sha.
     *
     * **Example** (List a commit's pull requests, sha given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { PullRequestShape } from "@beep/github/PullRequest"
     * import { PullRequest } from "@beep/github/PullRequest"
     *
     * const program = Effect.gen(function* () {
     *   const pulls: PullRequestShape = yield* PullRequest
     *   const associated = pulls.listAssociatedWithCommit({})
     *   return yield* associated("abc123")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: {
      readonly page?: PageOptions | undefined
    }): (self: string) => Effect.Effect<ReadonlyArray<PullRequestInfo>, GitHubError, Repo>
    /**
     * Data-first: the commit sha and the options in one call.
     *
     * **Example** (List a commit's pull requests)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { PullRequestShape } from "@beep/github/PullRequest"
     * import { PullRequest } from "@beep/github/PullRequest"
     *
     * const program = Effect.gen(function* () {
     *   const pulls: PullRequestShape = yield* PullRequest
     *   return yield* pulls.listAssociatedWithCommit("abc123", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: { readonly page?: PageOptions | undefined }
    ): Effect.Effect<ReadonlyArray<PullRequestInfo>, GitHubError, Repo>
  }

  /**
   * The files a pull request changes.
   *
   * **Details**
   *
   * Data-first `listFiles(number, options)`; data-last `listFiles(options)(number)`. Each entry is a full
   * `CommitFile` (path **and** status, plus the line counts and any pre-rename path), the same projection
   * `GitHubCommit.changedFiles` returns, because GitHub answers both endpoints with the same `diff-entry` shape.
   * `options.page` bounds the walk, and `{}` reads every page.
   */
  readonly listFiles: {
    /**
     * Data-last: the options first, then the pull request number.
     *
     * **Example** (List the changed files, number given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { PullRequestShape } from "@beep/github/PullRequest"
     * import { PullRequest } from "@beep/github/PullRequest"
     *
     * const program = Effect.gen(function* () {
     *   const pulls: PullRequestShape = yield* PullRequest
     *   const files = pulls.listFiles({})
     *   return yield* files(123)
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: {
      readonly page?: PageOptions | undefined
    }): (self: number) => Effect.Effect<ReadonlyArray<CommitFile>, GitHubError, Repo>
    /**
     * Data-first: the pull request number and the options in one call.
     *
     * **Example** (List the changed files)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { PullRequestShape } from "@beep/github/PullRequest"
     * import { PullRequest } from "@beep/github/PullRequest"
     *
     * const program = Effect.gen(function* () {
     *   const pulls: PullRequestShape = yield* PullRequest
     *   return yield* pulls.listFiles(123, {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: number,
      options: { readonly page?: PageOptions | undefined }
    ): Effect.Effect<ReadonlyArray<CommitFile>, GitHubError, Repo>
  }

  /**
   * Merge a pull request and return the merge commit sha.
   *
   * **Details**
   *
   * Data-first `merge(number, options)`; data-last `merge(options)(number)`. `options.method` defaults to GitHub's
   * choice; `{}` sends no merge parameters.
   */
  readonly merge: {
    /**
     * Data-last: the options first, then the pull request number.
     *
     * **Example** (Squash-merge a pull request, number given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { PullRequestShape } from "@beep/github/PullRequest"
     * import { PullRequest } from "@beep/github/PullRequest"
     *
     * const program = Effect.gen(function* () {
     *   const pulls: PullRequestShape = yield* PullRequest
     *   const squash = pulls.merge({ method: "squash" })
     *   return yield* squash(123)
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: {
      readonly method?: MergeMethod | undefined
      readonly commitTitle?: string | undefined
      readonly commitMessage?: string | undefined
    }): (self: number) => Effect.Effect<string, GitHubError, Repo>
    /**
     * Data-first: the pull request number and the options in one call.
     *
     * **Example** (Squash-merge a pull request)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { PullRequestShape } from "@beep/github/PullRequest"
     * import { PullRequest } from "@beep/github/PullRequest"
     *
     * const program = Effect.gen(function* () {
     *   const pulls: PullRequestShape = yield* PullRequest
     *   return yield* pulls.merge(123, { method: "squash" })
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: number,
      options: {
        readonly method?: MergeMethod | undefined
        readonly commitTitle?: string | undefined
        readonly commitMessage?: string | undefined
      }
    ): Effect.Effect<string, GitHubError, Repo>
  }

  /**
   * Read a pull request's merge-queue entry, if it is queued.
   *
   * **Details**
   *
   * One GraphQL read. `Option.none()` means the pull request is not in a queue (never queued, merged, or removed).
   * Fails `NotFound` when the pull request does not exist: GitHub answers with a `NOT_FOUND` error, not a null pull
   * request. GitHub has no REST read of a queue.
   */
  readonly mergeQueueEntry: (number: number) => Effect.Effect<O.Option<MergeQueueEntry>, GitHubGraphQLError, Repo>

  /**
   * Request reviews from users and/or teams (team slugs).
   *
   * **Details**
   *
   * Data-first `requestReviewers(number, reviewers)`; data-last `requestReviewers(reviewers)(number)`.
   */
  readonly requestReviewers: {
    /**
     * Data-last: the reviewers first, then the pull request number.
     *
     * **Example** (Request a review, number given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { PullRequestShape } from "@beep/github/PullRequest"
     * import { PullRequest } from "@beep/github/PullRequest"
     *
     * const program = Effect.gen(function* () {
     *   const pulls: PullRequestShape = yield* PullRequest
     *   const askOctocat = pulls.requestReviewers({ users: ["octocat"] })
     *   return yield* askOctocat(123)
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (reviewers: {
      readonly users?: ReadonlyArray<string> | undefined
      readonly teams?: ReadonlyArray<string> | undefined
    }): (self: number) => Effect.Effect<void, GitHubError, Repo>
    /**
     * Data-first: the pull request number and the reviewers in one call.
     *
     * **Example** (Request a review)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { PullRequestShape } from "@beep/github/PullRequest"
     * import { PullRequest } from "@beep/github/PullRequest"
     *
     * const program = Effect.gen(function* () {
     *   const pulls: PullRequestShape = yield* PullRequest
     *   return yield* pulls.requestReviewers(123, { users: ["octocat"] })
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: number,
      reviewers: {
        readonly users?: ReadonlyArray<string> | undefined
        readonly teams?: ReadonlyArray<string> | undefined
      }
    ): Effect.Effect<void, GitHubError, Repo>
  }

  /**
   * Turn auto-merge on or off.
   *
   * **Details**
   *
   * Data-first `setAutoMerge(pullRequest, method)`; data-last `setAutoMerge(method)(pullRequest)`. An explicit call,
   * not an option on `create`/`update`, so a create that worked is never reported as failed because auto-merge was
   * refused. Pass `"Off"` to disable it.
   */
  readonly setAutoMerge: {
    /**
     * Data-last: the method first, then the pull request.
     *
     * **Example** (Turn auto-merge off, pull request given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as O from "effect/Option"
     *
     * import type { PullRequestShape } from "@beep/github/PullRequest"
     * import { PullRequest, PullRequestInfo } from "@beep/github/PullRequest"
     *
     * const pullRequest = PullRequestInfo.make({
     *   number: 123,
     *   nodeId: "PR_123",
     *   url: "https://github.com/effect-ts/effect/pull/123",
     *   title: "Fix a bug",
     *   state: "open",
     *   head: "fix",
     *   headSha: "abc",
     *   base: "main",
     *   baseSha: "def",
     *   draft: false,
     *   merged: false,
     *   mergedAt: O.none()
     * })
     * const program = Effect.gen(function* () {
     *   const pulls: PullRequestShape = yield* PullRequest
     *   const turnOff = pulls.setAutoMerge("Off")
     *   return yield* turnOff(pullRequest)
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (method: MergeMethod | "Off"): (self: PullRequestInfo) => Effect.Effect<void, GitHubGraphQLError, Repo>
    /**
     * Data-first: the pull request and the method in one call.
     *
     * **Example** (Turn squash auto-merge on)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as O from "effect/Option"
     *
     * import type { PullRequestShape } from "@beep/github/PullRequest"
     * import { PullRequest, PullRequestInfo } from "@beep/github/PullRequest"
     *
     * const pullRequest = PullRequestInfo.make({
     *   number: 123,
     *   nodeId: "PR_123",
     *   url: "https://github.com/effect-ts/effect/pull/123",
     *   title: "Fix a bug",
     *   state: "open",
     *   head: "fix",
     *   headSha: "abc",
     *   base: "main",
     *   baseSha: "def",
     *   draft: false,
     *   merged: false,
     *   mergedAt: O.none()
     * })
     * const program = Effect.gen(function* () {
     *   const pulls: PullRequestShape = yield* PullRequest
     *   return yield* pulls.setAutoMerge(pullRequest, "squash")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: PullRequestInfo, method: MergeMethod | "Off"): Effect.Effect<void, GitHubGraphQLError, Repo>
  }

  /**
   * Patch a pull request; only the fields given are sent.
   *
   * **Details**
   *
   * Data-first `update(number, patch)`; data-last `update(patch)(number)`.
   */
  readonly update: {
    /**
     * Data-last: the patch first, then the pull request number.
     *
     * **Example** (Retitle a pull request, number given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { PullRequestShape } from "@beep/github/PullRequest"
     * import { PullRequest } from "@beep/github/PullRequest"
     *
     * const program = Effect.gen(function* () {
     *   const pulls: PullRequestShape = yield* PullRequest
     *   const retitle = pulls.update({ title: "Fix a bug" })
     *   return yield* retitle(123)
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (patch: {
      readonly title?: string | undefined
      readonly body?: string | undefined
      // literal-case: GitHub REST pull request state values
      readonly state?: "open" | "closed" | undefined
      readonly base?: string | undefined
    }): (self: number) => Effect.Effect<PullRequestInfo, GitHubError, Repo>
    /**
     * Data-first: the pull request number and the patch in one call.
     *
     * **Example** (Retitle a pull request)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { PullRequestShape } from "@beep/github/PullRequest"
     * import { PullRequest } from "@beep/github/PullRequest"
     *
     * const program = Effect.gen(function* () {
     *   const pulls: PullRequestShape = yield* PullRequest
     *   return yield* pulls.update(123, { title: "Fix a bug" })
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: number,
      patch: {
        readonly title?: string | undefined
        readonly body?: string | undefined
        // literal-case: GitHub REST pull request state values
        readonly state?: "open" | "closed" | undefined
        readonly base?: string | undefined
      }
    ): Effect.Effect<PullRequestInfo, GitHubError, Repo>
  }

  /**
   * Update the open pull request for `head` into `base`, or open one.
   *
   * **Gotchas**
   *
   * When a pull request is already open, only `title` and `body` are updated; `draft` applies only when a new pull
   * request is opened.
   */
  readonly upsert: (input: {
    readonly title: string
    readonly head: string
    readonly base: string
    readonly body?: string | undefined
    readonly draft?: boolean | undefined
  }) => Effect.Effect<UpsertedPullRequest, GitHubError, Repo>
}

interface RawPull {
  readonly base: { readonly ref: string; readonly sha: string }
  readonly body?: string | null | undefined
  readonly draft?: boolean | undefined
  readonly head: { readonly ref: string; readonly sha: string }
  readonly html_url: string
  readonly merge_commit_sha?: string | null | undefined
  readonly merged?: boolean | undefined
  readonly merged_at?: string | null | undefined
  readonly node_id: string
  readonly number: number
  readonly state: string
  readonly title: string
}

const mergedOf = (raw: RawPull): boolean => (P.isUndefined(raw.merged) ? P.isNotNullish(raw.merged_at) : raw.merged)

// A REST pull request becomes `PullRequestInfo` by decoding the fields it projects, not through a codec of GitHub's
// wire shape: the nullable ISO `merged_at` and the domain's `Option` of an instant are two different shapes.
const project = (raw: RawPull): Effect.Effect<PullRequestInfo, GitHubError> =>
  PullRequestInfo.decodeEffect({
    number: raw.number,
    nodeId: raw.node_id,
    url: raw.html_url,
    title: raw.title,
    state: PullRequestState.is.closed(raw.state) ? PullRequestState.Enum.closed : PullRequestState.Enum.open,
    head: raw.head.ref,
    headSha: raw.head.sha,
    base: raw.base.ref,
    baseSha: raw.base.sha,
    draft: P.isUndefined(raw.draft) ? false : raw.draft,
    merged: mergedOf(raw),
    mergedAt: O.fromNullishOr(raw.merged_at),
    ...O.getSomesStruct({
      body: O.fromNullishOr(raw.body),
      mergeCommitSha: O.fromNullishOr(raw.merge_commit_sha)
    })
  }).pipe(
    Effect.mapError((cause) =>
      GitHubError.decode("PullRequest", { reason: "GitHub returned an unexpected pull request", cause })
    )
  )

const qualifyHead: {
  (owner: string): (head: string) => string
  (head: string, owner: string): string
} = dual(2, (head: string, owner: string): string => (Str.includes(":")(head) ? head : `${owner}:${head}`))

const makeLive = (client: GitHubClientShape): PullRequestShape => {
  const list: PullRequestShape["list"] = Effect.fn("PullRequest.list")(function* (options?: {
    readonly head?: string | undefined
    readonly base?: string | undefined
    // literal-case: GitHub REST pull request list state filter values
    readonly state?: "open" | "closed" | "all" | undefined
    readonly page?: PageOptions | undefined
  }): Effect.fn.Return<ReadonlyArray<PullRequestInfo>, GitHubError, Repo> {
    const { owner, repo } = yield* Repo
    const raw = yield* client.paginate(
      "GET /repos/{owner}/{repo}/pulls",
      {
        owner,
        repo,
        ...O.getSomesStruct({
          state: O.fromUndefinedOr(options?.state),
          head: O.map(O.fromUndefinedOr(options?.head), qualifyHead(owner)),
          base: O.fromUndefinedOr(options?.base)
        })
      },
      pageOrAll(options?.page)
    )
    return yield* Effect.forEach(raw, project, { concurrency: 1 })
  })

  const create: PullRequestShape["create"] = Effect.fn("PullRequest.create")(function* (input: {
    readonly title: string
    readonly head: string
    readonly base: string
    readonly body?: string | undefined
    readonly draft?: boolean | undefined
  }): Effect.fn.Return<PullRequestInfo, GitHubError, Repo> {
    const { owner, repo } = yield* Repo
    const created = yield* client.request("POST /repos/{owner}/{repo}/pulls", {
      owner,
      repo,
      title: input.title,
      head: input.head,
      base: input.base,
      ...O.getSomesStruct({ body: O.fromUndefinedOr(input.body), draft: O.fromUndefinedOr(input.draft) })
    })
    return yield* project(created)
  })

  const update: PullRequestShape["update"] = dual(
    2,
    Effect.fn("PullRequest.update")(function* (
      number: number,
      patch: {
        readonly title?: string | undefined
        readonly body?: string | undefined
        // literal-case: GitHub REST pull request state values
        readonly state?: "open" | "closed" | undefined
        readonly base?: string | undefined
      }
    ): Effect.fn.Return<PullRequestInfo, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      const updated = yield* client.request("PATCH /repos/{owner}/{repo}/pulls/{pull_number}", {
        owner,
        repo,
        pull_number: number,
        ...O.getSomesStruct({
          title: O.fromUndefinedOr(patch.title),
          body: O.fromUndefinedOr(patch.body),
          state: O.fromUndefinedOr(patch.state),
          base: O.fromUndefinedOr(patch.base)
        })
      })
      return yield* project(updated)
    })
  )

  const get: PullRequestShape["get"] = Effect.fn("PullRequest.get")(function* (
    number: number
  ): Effect.fn.Return<PullRequestInfo, GitHubError, Repo> {
    const { owner, repo } = yield* Repo
    const raw = yield* client.request("GET /repos/{owner}/{repo}/pulls/{pull_number}", {
      owner,
      repo,
      pull_number: number
    })
    return yield* project(raw)
  })

  const listFiles: PullRequestShape["listFiles"] = dual(
    2,
    Effect.fn("PullRequest.listFiles")(function* (
      number: number,
      options: { readonly page?: PageOptions | undefined }
    ): Effect.fn.Return<ReadonlyArray<CommitFile>, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      const files = yield* client.paginate(
        "GET /repos/{owner}/{repo}/pulls/{pull_number}/files",
        { owner, repo, pull_number: number },
        pageOrAll(options.page)
      )
      return yield* Effect.forEach(files, fileOf("PullRequest.listFiles"), { concurrency: 1 })
    })
  )

  const listAssociatedWithCommit: PullRequestShape["listAssociatedWithCommit"] = dual(
    2,
    Effect.fn("PullRequest.listAssociatedWithCommit")(function* (
      sha: string,
      options: { readonly page?: PageOptions | undefined }
    ): Effect.fn.Return<ReadonlyArray<PullRequestInfo>, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      const raw = yield* client.paginate(
        "GET /repos/{owner}/{repo}/commits/{commit_sha}/pulls",
        { owner, repo, commit_sha: sha },
        pageOrAll(options.page)
      )
      return yield* Effect.forEach(raw, project, { concurrency: 1 })
    })
  )

  const upsert: PullRequestShape["upsert"] = Effect.fn("PullRequest.upsert")(function* (input: {
    readonly title: string
    readonly head: string
    readonly base: string
    readonly body?: string | undefined
    readonly draft?: boolean | undefined
  }): Effect.fn.Return<UpsertedPullRequest, GitHubError, Repo> {
    const existing = yield* list({
      head: input.head,
      base: input.base,
      state: "open",
      page: PageOptions.make({ perPage: 1, maxPages: 1 })
    })
    const found = A.head(existing)
    if (O.isNone(found)) {
      const opened = yield* create(input)
      return UpsertedPullRequest.make({ pullRequest: opened, created: true })
    }
    const updated = yield* update(found.value.number, {
      title: input.title,
      ...O.getSomesStruct({ body: O.fromUndefinedOr(input.body) })
    })
    return UpsertedPullRequest.make({ pullRequest: updated, created: false })
  })

  const merge: PullRequestShape["merge"] = dual(
    2,
    Effect.fn("PullRequest.merge")(function* (
      number: number,
      options: {
        readonly method?: MergeMethod | undefined
        readonly commitTitle?: string | undefined
        readonly commitMessage?: string | undefined
      }
    ): Effect.fn.Return<string, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      const merged = yield* client.request("PUT /repos/{owner}/{repo}/pulls/{pull_number}/merge", {
        owner,
        repo,
        pull_number: number,
        ...O.getSomesStruct({
          merge_method: O.fromUndefinedOr(options.method),
          commit_title: O.fromUndefinedOr(options.commitTitle),
          commit_message: O.fromUndefinedOr(options.commitMessage)
        })
      })
      return merged.sha
    })
  )

  const addLabels: PullRequestShape["addLabels"] = dual(
    2,
    Effect.fn("PullRequest.addLabels")(function* (
      number: number,
      labels: ReadonlyArray<string>
    ): Effect.fn.Return<void, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      yield* client.request("POST /repos/{owner}/{repo}/issues/{issue_number}/labels", {
        owner,
        repo,
        issue_number: number,
        labels: A.copy(labels)
      })
    })
  )

  const requestReviewers: PullRequestShape["requestReviewers"] = dual(
    2,
    Effect.fn("PullRequest.requestReviewers")(function* (
      number: number,
      reviewers: {
        readonly users?: ReadonlyArray<string> | undefined
        readonly teams?: ReadonlyArray<string> | undefined
      }
    ): Effect.fn.Return<void, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      yield* client.request("POST /repos/{owner}/{repo}/pulls/{pull_number}/requested_reviewers", {
        owner,
        repo,
        pull_number: number,
        ...O.getSomesStruct({
          reviewers: O.map(O.fromUndefinedOr(reviewers.users), (users) => A.copy(users)),
          team_reviewers: O.map(O.fromUndefinedOr(reviewers.teams), (teams) => A.copy(teams))
        })
      })
    })
  )

  const setAutoMerge: PullRequestShape["setAutoMerge"] = dual(
    2,
    Effect.fn("PullRequest.setAutoMerge")(function* (
      pullRequest: PullRequestInfo,
      method: MergeMethod | "Off"
    ): Effect.fn.Return<void, GitHubGraphQLError, Repo> {
      const mutation = MergeMethod.is(method)
        ? client.graphql(EnableAutoMerge, {
            pullRequestId: pullRequest.nodeId,
            mergeMethod: graphqlMergeMethodOf(method)
          })
        : client.graphql(DisableAutoMerge, { pullRequestId: pullRequest.nodeId })
      yield* mutation
    })
  )

  const enqueuePullRequest: PullRequestShape["enqueuePullRequest"] = dual(
    2,
    Effect.fn("PullRequest.enqueuePullRequest")(function* (
      pullRequest: PullRequestInfo,
      options: {
        readonly expectedHeadOid?: string | undefined
        readonly jump?: boolean | undefined
      }
    ): Effect.fn.Return<O.Option<MergeQueueEntry>, GitHubGraphQLError, Repo> {
      const response = yield* client.graphql(EnqueuePullRequest, {
        pullRequestId: pullRequest.nodeId,
        expectedHeadOid: P.isUndefined(options.expectedHeadOid) ? pullRequest.headSha : options.expectedHeadOid,
        jump: P.isUndefined(options.jump) ? false : options.jump
      })
      return O.map(response.enqueuePullRequest.mergeQueueEntry, entryOf(pullRequest.number))
    })
  )

  const dequeuePullRequest: PullRequestShape["dequeuePullRequest"] = Effect.fn("PullRequest.dequeuePullRequest")(
    function* (entry: MergeQueueEntry): Effect.fn.Return<O.Option<MergeQueueEntry>, GitHubGraphQLError, Repo> {
      const response = yield* client.graphql(DequeuePullRequest, { id: entry.id })
      return O.map(response.dequeuePullRequest.mergeQueueEntry, entryOf(entry.pullRequestNumber))
    }
  )

  const mergeQueueEntry: PullRequestShape["mergeQueueEntry"] = Effect.fn("PullRequest.mergeQueueEntry")(function* (
    number: number
  ): Effect.fn.Return<O.Option<MergeQueueEntry>, GitHubGraphQLError, Repo> {
    const { owner, repo } = yield* Repo
    const response = yield* client.graphql(ReadQueueEntry, { owner, name: repo, number })
    return response.repository.pipe(
      O.flatMap((repository) => repository.pullRequest),
      O.flatMap((pull) => pull.mergeQueueEntry),
      O.map(entryOf(number))
    )
  })

  return {
    addLabels,
    create,
    dequeuePullRequest,
    enqueuePullRequest,
    get,
    list,
    listAssociatedWithCommit,
    listFiles,
    merge,
    mergeQueueEntry,
    requestReviewers,
    setAutoMerge,
    update,
    upsert
  }
}

const unstubbed = unstubbedFor(UnstubbedTarget.make({ service: "PullRequest" }))

/**
 * Read, list, create, update, merge and label pull requests, and control auto-merge and the merge queue.
 *
 * **Details**
 *
 * Provide it with {@link PullRequest.layer}, which needs a `GitHubClient`; each method also needs a `Repo` in `R`.
 *
 * **Example** (Upsert a release pull request and enable squash auto-merge)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { PullRequest } from "@beep/github/PullRequest"
 *
 * const openOrUpdate = Effect.gen(function* () {
 *   const pulls = yield* PullRequest
 *   const upserted = yield* pulls.upsert({
 *     title: "chore: release",
 *     head: "changeset-release/main",
 *     base: "main"
 *   })
 *   yield* pulls.setAutoMerge(upserted.pullRequest, "squash")
 *   return upserted.created
 * })
 * Effect.isEffect(openOrUpdate) // => true
 * ```
 *
 * @category services
 */
export class PullRequest extends Context.Service<PullRequest, PullRequestShape>()($I.id("PullRequest")) {
  /**
   * The live service, built over a `GitHubClient`.
   *
   * **Example** (Compose the live service layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { PullRequest } from "@beep/github/PullRequest"
   *
   * Layer.isLayer(PullRequest.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<PullRequest, never, GitHubClient> = Layer.effect(
    PullRequest,
    GitHubClient.pipe(Effect.map(makeLive))
  )

  /**
   * An in-memory double: stub the members a test exercises, and every other member dies naming itself when it runs.
   *
   * **Example** (Stub a merge operation)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   *
   * import { PullRequest } from "@beep/github/PullRequest"
   *
   * const pulls = PullRequest.makeTest({
   *   merge: dual(2, (_number: number, _options: object) => Effect.succeed("abc123"))
   * })
   * Effect.isEffect(pulls.merge(123, {})) // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<PullRequestShape>): PullRequestShape => {
    const given: Partial<PullRequestShape> = P.isUndefined(overrides) ? {} : overrides
    const addLabels: PullRequestShape["addLabels"] = P.isUndefined(given.addLabels)
      ? dual(2, (_number: number, _labels: ReadonlyArray<string>) => Effect.die(unstubbed("addLabels")))
      : given.addLabels
    const create: PullRequestShape["create"] = P.isUndefined(given.create)
      ? () => Effect.die(unstubbed("create"))
      : given.create
    const dequeuePullRequest: PullRequestShape["dequeuePullRequest"] = P.isUndefined(given.dequeuePullRequest)
      ? () => Effect.die(unstubbed("dequeuePullRequest"))
      : given.dequeuePullRequest
    const enqueuePullRequest: PullRequestShape["enqueuePullRequest"] = P.isUndefined(given.enqueuePullRequest)
      ? dual(2, (_pullRequest: PullRequestInfo, _options: unknown) => Effect.die(unstubbed("enqueuePullRequest")))
      : given.enqueuePullRequest
    const get: PullRequestShape["get"] = P.isUndefined(given.get) ? () => Effect.die(unstubbed("get")) : given.get
    const list: PullRequestShape["list"] = P.isUndefined(given.list) ? () => Effect.die(unstubbed("list")) : given.list
    const listAssociatedWithCommit: PullRequestShape["listAssociatedWithCommit"] = P.isUndefined(
      given.listAssociatedWithCommit
    )
      ? dual(2, (_sha: string, _options: unknown) => Effect.die(unstubbed("listAssociatedWithCommit")))
      : given.listAssociatedWithCommit
    const listFiles: PullRequestShape["listFiles"] = P.isUndefined(given.listFiles)
      ? dual(2, (_number: number, _options: unknown) => Effect.die(unstubbed("listFiles")))
      : given.listFiles
    const merge: PullRequestShape["merge"] = P.isUndefined(given.merge)
      ? dual(2, (_number: number, _options: unknown) => Effect.die(unstubbed("merge")))
      : given.merge
    const mergeQueueEntry: PullRequestShape["mergeQueueEntry"] = P.isUndefined(given.mergeQueueEntry)
      ? () => Effect.die(unstubbed("mergeQueueEntry"))
      : given.mergeQueueEntry
    const requestReviewers: PullRequestShape["requestReviewers"] = P.isUndefined(given.requestReviewers)
      ? dual(2, (_number: number, _reviewers: unknown) => Effect.die(unstubbed("requestReviewers")))
      : given.requestReviewers
    const setAutoMerge: PullRequestShape["setAutoMerge"] = P.isUndefined(given.setAutoMerge)
      ? dual(2, (_pullRequest: PullRequestInfo, _method: unknown) => Effect.die(unstubbed("setAutoMerge")))
      : given.setAutoMerge
    const update: PullRequestShape["update"] = P.isUndefined(given.update)
      ? dual(2, (_number: number, _patch: unknown) => Effect.die(unstubbed("update")))
      : given.update
    const upsert: PullRequestShape["upsert"] = P.isUndefined(given.upsert)
      ? () => Effect.die(unstubbed("upsert"))
      : given.upsert
    return {
      addLabels,
      create,
      dequeuePullRequest,
      enqueuePullRequest,
      get,
      list,
      listAssociatedWithCommit,
      listFiles,
      merge,
      mergeQueueEntry,
      requestReviewers,
      setAutoMerge,
      update,
      upsert
    }
  }

  /**
   * {@link PullRequest.makeTest} behind a `Layer`.
   *
   * **Example** (Run a label operation with a test layer)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   *
   * import { PullRequest } from "@beep/github/PullRequest"
   *
   * const program = Effect.gen(function* () {
   *   const pulls = yield* PullRequest
   *   yield* pulls.addLabels(123, ["bug"])
   *   return "labels added"
   * })
   * const layer = PullRequest.layerTest({
   *   addLabels: dual(2, (_number: number, _labels: ReadonlyArray<string>) => Effect.void)
   * })
   * Effect.runSync(Effect.provide(program, layer)) // => "labels added"
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<PullRequestShape>): Layer.Layer<PullRequest> =>
    Layer.sync(PullRequest, () => {
      const shape = PullRequest.makeTest(overrides)
      const addLabels: PullRequestShape["addLabels"] = shape.addLabels
      const create: PullRequestShape["create"] = shape.create
      const dequeuePullRequest: PullRequestShape["dequeuePullRequest"] = shape.dequeuePullRequest
      const enqueuePullRequest: PullRequestShape["enqueuePullRequest"] = shape.enqueuePullRequest
      const get: PullRequestShape["get"] = shape.get
      const list: PullRequestShape["list"] = shape.list
      const listAssociatedWithCommit: PullRequestShape["listAssociatedWithCommit"] = shape.listAssociatedWithCommit
      const listFiles: PullRequestShape["listFiles"] = shape.listFiles
      const merge: PullRequestShape["merge"] = shape.merge
      const mergeQueueEntry: PullRequestShape["mergeQueueEntry"] = shape.mergeQueueEntry
      const requestReviewers: PullRequestShape["requestReviewers"] = shape.requestReviewers
      const setAutoMerge: PullRequestShape["setAutoMerge"] = shape.setAutoMerge
      const update: PullRequestShape["update"] = shape.update
      const upsert: PullRequestShape["upsert"] = shape.upsert
      return PullRequest.of({
        addLabels,
        create,
        dequeuePullRequest,
        enqueuePullRequest,
        get,
        list,
        listAssociatedWithCommit,
        listFiles,
        merge,
        mergeQueueEntry,
        requestReviewers,
        setAutoMerge,
        update,
        upsert
      })
    })
}
