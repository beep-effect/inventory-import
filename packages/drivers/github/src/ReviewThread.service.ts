/**
 * Pull request review threads through GitHub's GraphQL API: every thread with its comments, resolution state and a
 * truncation flag, plus the reply, resolve and unresolve mutations.
 *
 * **Details**
 *
 * REST review comments carry no `isResolved`, so this resource is GraphQL only. `list` walks every page of
 * `reviewThreads(first: 100)` and reads one `comments(first: 100)` page per thread: a thread with more comments comes
 * back with `commentsTruncated` set and is named in one warning per page. The thread's newest comment is read
 * separately (`comments(last: 1)`), so the merge-gate rule in {@link outstanding} sees it even on a truncated thread.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import * as O from "@beep/utils/Option"

import type { GitHubClientShape } from "./GitHubClient.service.ts"
import { GitHubClient } from "./GitHubClient.service.ts"
import { GitHubErrorKind } from "./GitHubError.rules.ts"
import { GitHubGraphQlError, GraphQLDocument } from "./GraphQL.schema.ts"
import { Repo } from "./Repo.service.ts"
import { $I } from "./internal/identity.ts"
import { UnstubbedTarget, unstubbedFor } from "./internal/testDouble.ts"

/**
 * Which side of the diff a review thread is anchored to.
 *
 * **Example** (Validate a diff side)
 *
 * ```ts
 * import { DiffSide } from "@beep/github/ReviewThread"
 *
 * DiffSide.is.RIGHT("RIGHT") // => true
 * ```
 *
 * @see {@link DiffSide.Encoded} for the input alternatives `"LEFT"` and `"RIGHT"`
 * @category models
 */
// literal-case: GitHub GraphQL DiffSide enum values
export const DiffSide = LiteralKit(["LEFT", "RIGHT"]).pipe(
  $I.annotate("DiffSide", { description: "Which side of the diff a review thread is anchored to." })
)

export type DiffSide = typeof DiffSide.Type

export declare namespace DiffSide {
  /**
   * {@link DiffSide} as it is encoded.
   *
   * @see {@link DiffSide} for the schema that distinguishes the cases `"LEFT"` and `"RIGHT"`
   * @category models
   */
  export type Encoded = "LEFT" | "RIGHT"
}

const ReviewThreadActorType = LiteralKit(["Bot"]).pipe(
  $I.annotate("ReviewThreadActorType", { description: "The GraphQL actor type that marks an account as a bot." })
)

/**
 * Who wrote a review thread comment, and whether that account is a bot.
 *
 * **Details**
 *
 * GraphQL reports the actor's `__typename`; `isBot` is `true` exactly when it is `"Bot"`. The rule in {@link
 * outstanding} needs the distinction: a bot acknowledging a resolved thread owes the author nothing, a human
 * following up does.
 *
 * **Example** (Describe a bot reviewer)
 *
 * ```ts
 * import { ReviewThreadActor } from "@beep/github/ReviewThread"
 *
 * ReviewThreadActor.make({ login: "greptile-apps", isBot: true }).isBot // => true
 * ```
 *
 * @see {@link ReviewThreadActor.Encoded} for the `login` and `isBot` fields
 * @category models
 */
export class ReviewThreadActor extends S.Opaque<ReviewThreadActor, { readonly brand: unique symbol }>()(
  S.Struct({
    login: S.String.pipe(S.annotateKey({ description: "The account's login." })),
    isBot: S.Boolean.pipe(S.annotateKey({ description: "Whether GraphQL typed the actor as a `Bot`." }))
  }).pipe(
    $I.annotate("ReviewThreadActor", {
      description: "Who wrote a review thread comment, and whether that account is a bot."
    })
  )
) {}

export declare namespace ReviewThreadActor {
  /**
   * {@link ReviewThreadActor} as it is encoded.
   *
   * @see {@link ReviewThreadActor} for the schema that checks the `login` and `isBot` fields
   * @category models
   */
  export interface Encoded {
    readonly login: string
    readonly isBot: boolean
  }
}

/**
 * One comment inside a review thread, carrying both the GraphQL node id and the REST database id.
 *
 * **Details**
 *
 * `id` is the GraphQL node id (`PRRC_...`); `databaseId` is the numeric REST comment id, the only field that joins
 * the two id surfaces. `createdAt` is GitHub's ISO-8601 instant, kept as the string GraphQL returns.
 *
 * **Example** (Construct a thread comment)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { ReviewThreadComment } from "@beep/github/ReviewThread"
 *
 * const comment = ReviewThreadComment.make({
 *   id: "PRRC_1",
 *   databaseId: O.some(42),
 *   author: O.none(),
 *   body: "nit: rename",
 *   path: "src/a.ts",
 *   line: O.some(3),
 *   originalLine: O.none(),
 *   createdAt: "2026-11-02T00:00:00Z",
 *   url: "https://github.com/acme/app/pull/1#discussion_r42"
 * })
 * comment.body // => "nit: rename"
 * ```
 *
 * @see {@link ReviewThreadComment.Encoded} for fields such as `id` and `databaseId`
 * @category models
 */
export class ReviewThreadComment extends S.Opaque<ReviewThreadComment, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The GraphQL node id (`PRRC_...`)." })),
    databaseId: S.Option(S.Int).pipe(
      S.annotateKey({ description: "The numeric REST comment id, when GitHub has one." })
    ),
    author: S.Option(ReviewThreadActor).pipe(
      S.annotateKey({ description: "The author, absent for a deleted account." })
    ),
    body: S.String.pipe(S.annotateKey({ description: "The comment's Markdown body." })),
    path: S.String.pipe(S.annotateKey({ description: "The file the comment is on." })),
    line: S.Option(S.Int).pipe(S.annotateKey({ description: "The line in the current diff, absent when outdated." })),
    originalLine: S.Option(S.Int).pipe(S.annotateKey({ description: "The line in the diff the comment was made on." })),
    createdAt: S.String.pipe(S.annotateKey({ description: "When the comment was created, ISO-8601." })),
    url: S.String.pipe(S.annotateKey({ description: "The comment's web URL." }))
  }).pipe(
    $I.annotate("ReviewThreadComment", {
      description: "One comment inside a review thread, carrying both the GraphQL node id and the REST database id."
    })
  )
) {}

export declare namespace ReviewThreadComment {
  /**
   * {@link ReviewThreadComment} as it is encoded.
   *
   * @see {@link ReviewThreadComment} for the schema that checks fields such as `id` and `databaseId`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly databaseId: O.Option<number>
    readonly author: O.Option<ReviewThreadActor.Encoded>
    readonly body: string
    readonly path: string
    readonly line: O.Option<number>
    readonly originalLine: O.Option<number>
    readonly createdAt: string
    readonly url: string
  }
}

/**
 * One review thread: anchor, resolution state, first comment page and truncation flag.
 *
 * **Details**
 *
 * `comments` is the first `comments(first: 100)` page; `commentsTruncated` is that connection's `hasNextPage`.
 * `newestComment` is read separately with `comments(last: 1)`, so it is correct even when the thread is truncated.
 * `resolvedBy` is the login of whoever resolved the thread.
 *
 * **Example** (Construct an unresolved thread)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { ReviewThreadNode } from "@beep/github/ReviewThread"
 *
 * const thread = ReviewThreadNode.make({
 *   id: "PRRT_1",
 *   isResolved: false,
 *   isOutdated: false,
 *   isCollapsed: false,
 *   path: "src/a.ts",
 *   line: O.some(3),
 *   startLine: O.none(),
 *   diffSide: "RIGHT",
 *   resolvedBy: O.none(),
 *   comments: [],
 *   commentsTruncated: false,
 *   newestComment: O.none()
 * })
 * thread.isResolved // => false
 * ```
 *
 * @see {@link ReviewThreadNode.Encoded} for fields such as `id` and `isResolved`
 * @category models
 */
export class ReviewThreadNode extends S.Opaque<ReviewThreadNode, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The GraphQL node id (`PRRT_...`)." })),
    isResolved: S.Boolean.pipe(S.annotateKey({ description: "Whether the thread has been resolved." })),
    isOutdated: S.Boolean.pipe(S.annotateKey({ description: "Whether a later push moved the anchored lines." })),
    isCollapsed: S.Boolean.pipe(S.annotateKey({ description: "Whether GitHub shows the thread collapsed." })),
    path: S.String.pipe(S.annotateKey({ description: "The file the thread is on." })),
    line: S.Option(S.Int).pipe(
      S.annotateKey({ description: "The anchored line in the current diff, absent when outdated." })
    ),
    startLine: S.Option(S.Int).pipe(S.annotateKey({ description: "The first line of a multi-line anchor." })),
    diffSide: DiffSide.pipe(S.annotateKey({ description: "Which side of the diff the thread is anchored to." })),
    resolvedBy: S.Option(S.String).pipe(S.annotateKey({ description: "The login of whoever resolved the thread." })),
    comments: S.Array(ReviewThreadComment).pipe(
      S.annotateKey({ description: "The first page (100) of the thread's comments." })
    ),
    commentsTruncated: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the thread has more comments than `comments` holds." })
    ),
    newestComment: S.Option(ReviewThreadComment).pipe(
      S.annotateKey({ description: "The thread's newest comment, read separately so truncation cannot hide it." })
    )
  }).pipe(
    $I.annotate("ReviewThreadNode", {
      description: "One review thread: anchor, resolution state, first comment page and truncation flag."
    })
  )
) {}

export declare namespace ReviewThreadNode {
  /**
   * {@link ReviewThreadNode} as it is encoded.
   *
   * @see {@link ReviewThreadNode} for the schema that checks fields such as `id` and `isResolved`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly isResolved: boolean
    readonly isOutdated: boolean
    readonly isCollapsed: boolean
    readonly path: string
    readonly line: O.Option<number>
    readonly startLine: O.Option<number>
    readonly diffSide: DiffSide.Encoded
    readonly resolvedBy: O.Option<string>
    readonly comments: ReadonlyArray<ReviewThreadComment.Encoded>
    readonly commentsTruncated: boolean
    readonly newestComment: O.Option<ReviewThreadComment.Encoded>
  }
}

/**
 * Cursor metadata for one page of review threads.
 *
 * **Example** (The last page)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { ReviewThreadPageInfo } from "@beep/github/ReviewThread"
 *
 * ReviewThreadPageInfo.make({ hasNextPage: false, endCursor: O.none() }).hasNextPage // => false
 * ```
 *
 * @see {@link ReviewThreadPageInfo.Encoded} for the `hasNextPage` and `endCursor` fields
 * @category models
 */
export class ReviewThreadPageInfo extends S.Opaque<ReviewThreadPageInfo, { readonly brand: unique symbol }>()(
  S.Struct({
    hasNextPage: S.Boolean.pipe(S.annotateKey({ description: "Whether another page follows." })),
    endCursor: S.Option(S.String).pipe(S.annotateKey({ description: "The cursor the next page starts after." }))
  }).pipe($I.annotate("ReviewThreadPageInfo", { description: "Cursor metadata for one page of review threads." }))
) {}

export declare namespace ReviewThreadPageInfo {
  /**
   * {@link ReviewThreadPageInfo} as it is encoded.
   *
   * @see {@link ReviewThreadPageInfo} for the schema that checks the `hasNextPage` and `endCursor` fields
   * @category models
   */
  export interface Encoded {
    readonly hasNextPage: boolean
    readonly endCursor: O.Option<string>
  }
}

/**
 * One decoded page of a pull request's review threads.
 *
 * **Example** (An empty page)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 *
 * import { ReviewThreadPage, ReviewThreadPageInfo } from "@beep/github/ReviewThread"
 *
 * const page = ReviewThreadPage.make({
 *   pullRequestAuthor: O.some("octocat"),
 *   threads: [],
 *   pageInfo: ReviewThreadPageInfo.make({ hasNextPage: false, endCursor: O.none() })
 * })
 * A.length(page.threads) // => 0
 * ```
 *
 * @see {@link ReviewThreadPage.Encoded} for the `pullRequestAuthor`, `threads` and `pageInfo` fields
 * @see {@link ReviewThreadPageInfo} for the cursor and flag for fetching another page
 * @category models
 */
export class ReviewThreadPage extends S.Opaque<ReviewThreadPage, { readonly brand: unique symbol }>()(
  S.Struct({
    pullRequestAuthor: S.Option(S.String).pipe(S.annotateKey({ description: "The pull request author's login." })),
    threads: S.Array(ReviewThreadNode).pipe(
      S.annotateKey({ description: "The threads on this page, in GitHub's order." })
    ),
    pageInfo: ReviewThreadPageInfo
  }).pipe($I.annotate("ReviewThreadPage", { description: "One decoded page of a pull request's review threads." }))
) {}

export declare namespace ReviewThreadPage {
  /**
   * {@link ReviewThreadPage} as it is encoded.
   *
   * @see {@link ReviewThreadPage} for the schema that checks the `pullRequestAuthor`, `threads` and `pageInfo` fields
   * @category models
   */
  export interface Encoded {
    readonly pullRequestAuthor: O.Option<string>
    readonly threads: ReadonlyArray<ReviewThreadNode.Encoded>
    readonly pageInfo: ReviewThreadPageInfo.Encoded
  }
}

/**
 * Every review thread on a pull request, plus the pull request's author.
 *
 * **Details**
 *
 * The author rides along because the merge-gate rule ({@link outstanding}) compares it against who resolved each
 * thread and who spoke last.
 *
 * **Example** (A pull request with no threads)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 *
 * import { ReviewThreads } from "@beep/github/ReviewThread"
 *
 * const read = ReviewThreads.make({ pullRequestAuthor: O.some("octocat"), threads: [] })
 * A.length(read.threads) // => 0
 * ```
 *
 * @see {@link ReviewThreads.Encoded} for the `pullRequestAuthor` and `threads` fields
 * @category models
 */
export class ReviewThreads extends S.Opaque<ReviewThreads, { readonly brand: unique symbol }>()(
  S.Struct({
    pullRequestAuthor: S.Option(S.String).pipe(S.annotateKey({ description: "The pull request author's login." })),
    threads: S.Array(ReviewThreadNode).pipe(S.annotateKey({ description: "Every thread, in page order." }))
  }).pipe(
    $I.annotate("ReviewThreads", {
      description: "Every review thread on a pull request, plus the pull request's author."
    })
  )
) {}

export declare namespace ReviewThreads {
  /**
   * {@link ReviewThreads} as it is encoded.
   *
   * @see {@link ReviewThreads} for the schema that checks the `pullRequestAuthor` and `threads` fields
   * @category models
   */
  export interface Encoded {
    readonly pullRequestAuthor: O.Option<string>
    readonly threads: ReadonlyArray<ReviewThreadNode.Encoded>
  }
}

class ReviewThreadWireLogin extends S.Opaque<ReviewThreadWireLogin, { readonly brand: unique symbol }>()(
  S.Struct({ login: S.String }).pipe(
    $I.annotate("ReviewThreadWireLogin", { description: "A GraphQL actor read for its login only." })
  )
) {}

class ReviewThreadWireActor extends S.Opaque<ReviewThreadWireActor, { readonly brand: unique symbol }>()(
  S.Struct({ __typename: S.OptionFromOptionalKey(S.String), login: S.String }).pipe(
    $I.annotate("ReviewThreadWireActor", { description: "A GraphQL comment author, with its type when sent." })
  )
) {}

class ReviewThreadWireComment extends S.Opaque<ReviewThreadWireComment, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String,
    databaseId: S.OptionFromNullOr(S.Int),
    author: S.OptionFromNullOr(ReviewThreadWireActor),
    body: S.String,
    path: S.String,
    line: S.OptionFromNullOr(S.Int),
    originalLine: S.OptionFromNullOr(S.Int),
    createdAt: S.String,
    url: S.String
  }).pipe($I.annotate("ReviewThreadWireComment", { description: "A review thread comment as GraphQL sends it." }))
) {}

class ReviewThreadWirePageInfo extends S.Opaque<ReviewThreadWirePageInfo, { readonly brand: unique symbol }>()(
  S.Struct({ hasNextPage: S.Boolean, endCursor: S.OptionFromNullOr(S.String) }).pipe(
    $I.annotate("ReviewThreadWirePageInfo", { description: "A GraphQL connection's page info as GraphQL sends it." })
  )
) {}

class ReviewThreadWireThread extends S.Opaque<ReviewThreadWireThread, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String,
    isResolved: S.Boolean,
    isOutdated: S.Boolean,
    isCollapsed: S.Boolean,
    path: S.String,
    line: S.OptionFromNullOr(S.Int),
    startLine: S.OptionFromNullOr(S.Int),
    diffSide: DiffSide,
    resolvedBy: S.OptionFromNullOr(ReviewThreadWireLogin),
    comments: S.Struct({ pageInfo: ReviewThreadWirePageInfo, nodes: S.Array(ReviewThreadWireComment) }),
    latest: S.Struct({ nodes: S.Array(ReviewThreadWireComment) })
  }).pipe($I.annotate("ReviewThreadWireThread", { description: "A review thread as GraphQL sends it." }))
) {}

class ReviewThreadWireConnection extends S.Opaque<ReviewThreadWireConnection, { readonly brand: unique symbol }>()(
  S.Struct({ pageInfo: ReviewThreadWirePageInfo, nodes: S.Array(ReviewThreadWireThread) }).pipe(
    $I.annotate("ReviewThreadWireConnection", { description: "One page of a `reviewThreads` connection." })
  )
) {}

class ReviewThreadListResponse extends S.Opaque<ReviewThreadListResponse, { readonly brand: unique symbol }>()(
  S.Struct({
    repository: S.Struct({
      pullRequest: S.Struct({
        author: S.OptionFromNullOr(ReviewThreadWireLogin),
        reviewThreads: ReviewThreadWireConnection
      })
    })
  }).pipe(
    $I.annotate("ReviewThreadListResponse", {
      description: "A pull request's review threads read through its repository and number."
    })
  )
) {}

class ReviewThreadNodeResponse extends S.Opaque<ReviewThreadNodeResponse, { readonly brand: unique symbol }>()(
  S.Struct({
    node: S.OptionFromNullOr(
      S.Struct({
        __typename: S.String,
        author: S.OptionFromOptionalNullOr(ReviewThreadWireLogin),
        reviewThreads: S.OptionFromOptionalKey(ReviewThreadWireConnection)
      })
    )
  }).pipe(
    $I.annotate("ReviewThreadNodeResponse", {
      description:
        "A `node(id:)` answer. GitHub sends `{ __typename }` alone for an id that is not a pull request, so absent pull-request fields mean the wrong kind of node."
    })
  )
) {}

class ReviewThreadResolutionResponse extends S.Opaque<
  ReviewThreadResolutionResponse,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    result: S.Struct({ thread: S.OptionFromNullOr(S.Struct({ id: S.String, isResolved: S.Boolean })) })
  }).pipe(
    $I.annotate("ReviewThreadResolutionResponse", {
      description: "The thread a resolve or unresolve mutation reports back."
    })
  )
) {}

const COMMENT_FIELDS = "id databaseId author { __typename login } body path line originalLine createdAt url"

const THREAD_CONNECTION = `pageInfo { hasNextPage endCursor }
      nodes {
        id isResolved isOutdated isCollapsed path line startLine diffSide
        resolvedBy { login }
        comments(first: 100) { pageInfo { hasNextPage endCursor } nodes { ${COMMENT_FIELDS} } }
        latest: comments(last: 1) { nodes { ${COMMENT_FIELDS} } }
      }`

const ListDocument = GraphQLDocument.make({
  name: "pullRequestReviewThreads",
  document: `query ($owner: String!, $name: String!, $number: Int!, $after: String) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) {
      author { login }
      reviewThreads(first: 100, after: $after) { ${THREAD_CONNECTION} }
    }
  }
}`,
  response: ReviewThreadListResponse
})<{ readonly owner: string; readonly name: string; readonly number: number; readonly after?: string }>()

const NodeDocument = GraphQLDocument.make({
  name: "pullRequestReviewThreadsByNodeId",
  document: `query ($id: ID!, $after: String) {
  node(id: $id) {
    __typename
    ... on PullRequest {
      author { login }
      reviewThreads(first: 100, after: $after) { ${THREAD_CONNECTION} }
    }
  }
}`,
  response: ReviewThreadNodeResponse
})<{ readonly id: string; readonly after?: string }>()

const ReplyDocument = GraphQLDocument.make({
  name: "addPullRequestReviewThreadReply",
  document: `mutation ($threadId: ID!, $body: String!) {
  addPullRequestReviewThreadReply(input: { pullRequestReviewThreadId: $threadId, body: $body }) {
    comment { ${COMMENT_FIELDS} }
  }
}`,
  response: S.Struct({
    addPullRequestReviewThreadReply: S.Struct({ comment: S.OptionFromNullOr(ReviewThreadWireComment) })
  })
})<{ readonly threadId: string; readonly body: string }>()

type ResolutionDocument = GraphQLDocument<ReviewThreadResolutionResponse, { readonly threadId: string }>

const resolutionDocument = (field: string): ResolutionDocument =>
  GraphQLDocument.make({
    name: field,
    document: `mutation ($threadId: ID!) {
  result: ${field}(input: { threadId: $threadId }) { thread { id isResolved } }
}`,
    response: ReviewThreadResolutionResponse
  })<{ readonly threadId: string }>()

const ResolveDocument = resolutionDocument("resolveReviewThread")
const UnresolveDocument = resolutionDocument("unresolveReviewThread")

const BLANK = /^\s*$/u

const loginOf = (actor: ReviewThreadWireLogin): string => actor.login

const actorOf = (actor: ReviewThreadWireActor): ReviewThreadActor =>
  ReviewThreadActor.make({ login: actor.login, isBot: O.exists(actor.__typename, ReviewThreadActorType.is.Bot) })

const commentOf = (wire: ReviewThreadWireComment): ReviewThreadComment =>
  ReviewThreadComment.make({
    id: wire.id,
    databaseId: wire.databaseId,
    author: O.map(wire.author, actorOf),
    body: wire.body,
    path: wire.path,
    line: wire.line,
    originalLine: wire.originalLine,
    createdAt: wire.createdAt,
    url: wire.url
  })

const threadOf = (wire: ReviewThreadWireThread): ReviewThreadNode =>
  ReviewThreadNode.make({
    id: wire.id,
    isResolved: wire.isResolved,
    isOutdated: wire.isOutdated,
    isCollapsed: wire.isCollapsed,
    path: wire.path,
    line: wire.line,
    startLine: wire.startLine,
    diffSide: wire.diffSide,
    resolvedBy: O.map(wire.resolvedBy, loginOf),
    comments: A.map(wire.comments.nodes, commentOf),
    commentsTruncated: wire.comments.pageInfo.hasNextPage,
    newestComment: O.map(A.last(wire.latest.nodes), commentOf)
  })

const pageOf: {
  (pullRequestAuthor: O.Option<string>): (connection: ReviewThreadWireConnection) => ReviewThreadPage
  (connection: ReviewThreadWireConnection, pullRequestAuthor: O.Option<string>): ReviewThreadPage
} = dual(2, (connection: ReviewThreadWireConnection, pullRequestAuthor: O.Option<string>): ReviewThreadPage =>
  ReviewThreadPage.make({
    pullRequestAuthor,
    threads: A.map(connection.nodes, threadOf),
    pageInfo: ReviewThreadPageInfo.make({
      hasNextPage: connection.pageInfo.hasNextPage,
      endCursor: connection.pageInfo.endCursor
    })
  })
)

const TRUNCATION_WARNING =
  "Review threads have more than 100 comments; ReviewThread reads only the first 100 comments per thread, so those threads are returned with commentsTruncated set."

const warnTruncated = (page: ReviewThreadPage): Effect.Effect<void> =>
  pipe(
    page.threads,
    A.filter((thread) => thread.commentsTruncated),
    A.map((thread) => thread.id),
    A.match({
      onEmpty: () => Effect.void,
      onNonEmpty: (threadIds) =>
        Effect.logWarning(TRUNCATION_WARNING).pipe(Effect.annotateLogs("reference", A.join(threadIds, ", ")))
    })
  )

const nextCursor: {
  (after: O.Option<string>, operation: string): (page: ReviewThreadPage) => Effect.Effect<string, GitHubGraphQlError>
  (page: ReviewThreadPage, after: O.Option<string>, operation: string): Effect.Effect<string, GitHubGraphQlError>
} = dual(
  3,
  Effect.fn("ReviewThread.nextCursor")(function* (
    page: ReviewThreadPage,
    after: O.Option<string>,
    operation: string
  ): Effect.fn.Return<string, GitHubGraphQlError> {
    const cursor = O.filter(page.pageInfo.endCursor, Str.isNonEmpty)
    if (O.isNone(cursor)) {
      return yield* GitHubGraphQlError.decode(operation, { reason: "another page was reported without an end cursor" })
    }
    if (O.contains(after, cursor.value)) {
      return yield* GitHubGraphQlError.decode(operation, { reason: "the same end cursor was reported twice" })
    }
    return cursor.value
  })
)

interface ReviewThreadPageWalk {
  /** The GraphQL operation a cursor failure is reported under. */
  readonly operation: string
  /** Read the page that starts after the cursor, or the first page. */
  readonly fetchPage: (after: O.Option<string>) => Effect.Effect<ReviewThreadPage, GitHubGraphQlError>
}

const collectPages = Effect.fn("ReviewThread.collectPages")(function* (
  walk: ReviewThreadPageWalk
): Effect.fn.Return<ReviewThreads, GitHubGraphQlError> {
  const read = (after: O.Option<string>): Effect.Effect<ReviewThreadPage, GitHubGraphQlError> =>
    walk.fetchPage(after).pipe(Effect.tap(warnTruncated))
  let after = O.none<string>()
  let page = yield* read(after)
  let threads = page.threads
  while (page.pageInfo.hasNextPage) {
    const cursor = yield* nextCursor(page, after, walk.operation)
    after = O.some(cursor)
    page = yield* read(after)
    threads = A.appendAll(threads, page.threads)
  }
  return ReviewThreads.make({ pullRequestAuthor: page.pullRequestAuthor, threads })
})

const followUp: {
  (pullRequestAuthor: O.Option<string>): (thread: ReviewThreadNode) => O.Option<ReviewThreadActor>
  (thread: ReviewThreadNode, pullRequestAuthor: O.Option<string>): O.Option<ReviewThreadActor>
} = dual(2, (thread: ReviewThreadNode, pullRequestAuthor: O.Option<string>): O.Option<ReviewThreadActor> =>
  pipe(
    O.all({ author: pullRequestAuthor, resolvedBy: thread.resolvedBy }),
    O.filter(({ author, resolvedBy }) => Str.Equivalence(author, resolvedBy)),
    O.flatMap(({ author }) =>
      pipe(
        thread.newestComment,
        O.flatMap((comment) => comment.author),
        O.filter((actor) => !Str.Equivalence(actor.login, author))
      )
    )
  )
)

/**
 * Whether a thread still owes the pull request work before a merge.
 *
 * **Details**
 *
 * The rule a merge gate and a readiness monitor apply:
 *
 * - an unresolved thread is outstanding, outdated or not;
 * - a resolved thread is outstanding only when the pull request author resolved it and the newest comment is a later
 *   **human** follow-up by someone else;
 * - a bot's later comment is an acknowledgement, never outstanding; a thread resolved by a reviewer, or whose last
 *   word is the author's, owes nothing;
 * - with no known pull request author the resolution stands.
 *
 * @category predicates
 */
export const isOutstanding: {
  /**
   * Data-last: the pull request author first, giving a predicate over threads.
   *
   * **Example** (Filter the outstanding threads)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { isOutstanding, ReviewThreadNode } from "@beep/github/ReviewThread"
   *
   * const thread = ReviewThreadNode.make({
   *   id: "PRRT_1",
   *   isResolved: false,
   *   isOutdated: true,
   *   isCollapsed: false,
   *   path: "src/a.ts",
   *   line: O.none(),
   *   startLine: O.none(),
   *   diffSide: "RIGHT",
   *   resolvedBy: O.none(),
   *   comments: [],
   *   commentsTruncated: false,
   *   newestComment: O.none()
   * })
   * isOutstanding(O.some("octocat"))(thread) // => true
   * ```
   */
  (pullRequestAuthor: O.Option<string>): (self: ReviewThreadNode) => boolean
  /**
   * Data-first: the thread and the pull request author in one call.
   *
   * **Example** (An unresolved thread is outstanding)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { isOutstanding, ReviewThreadNode } from "@beep/github/ReviewThread"
   *
   * const thread = ReviewThreadNode.make({
   *   id: "PRRT_1",
   *   isResolved: false,
   *   isOutdated: true,
   *   isCollapsed: false,
   *   path: "src/a.ts",
   *   line: O.none(),
   *   startLine: O.none(),
   *   diffSide: "RIGHT",
   *   resolvedBy: O.none(),
   *   comments: [],
   *   commentsTruncated: false,
   *   newestComment: O.none()
   * })
   * isOutstanding(thread, O.some("octocat")) // => true
   * ```
   */
  (self: ReviewThreadNode, pullRequestAuthor: O.Option<string>): boolean
} = dual(
  2,
  (self: ReviewThreadNode, pullRequestAuthor: O.Option<string>): boolean =>
    !self.isResolved || O.exists(followUp(self, pullRequestAuthor), (actor) => !actor.isBot)
)

/**
 * Count the threads that block a merge, by the {@link isOutstanding} rule.
 *
 * **Example** (No threads, nothing outstanding)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { outstanding, ReviewThreads } from "@beep/github/ReviewThread"
 *
 * outstanding(ReviewThreads.make({ pullRequestAuthor: O.none(), threads: [] })) // => 0
 * ```
 *
 * @category getters
 */
export const outstanding = (read: ReviewThreads): number =>
  A.length(A.filter(read.threads, isOutstanding(read.pullRequestAuthor)))

/**
 * List a pull request's review threads and reply to, resolve or unresolve one.
 *
 * @category services
 */
export interface ReviewThreadShape {
  /**
   * Every review thread on the pull request, by number.
   *
   * **Details**
   *
   * Walks every page of `reviewThreads(first: 100)`. Each thread carries its first 100 comments; a thread with more
   * is returned with `commentsTruncated` and named in one warning per page.
   */
  readonly list: (pullNumber: number) => Effect.Effect<ReviewThreads, GitHubGraphQlError, Repo>

  /**
   * Every review thread on the pull request, by its GraphQL node id.
   *
   * **Details**
   *
   * The `node(id:)` form for callers that already hold the pull request's node id (`PullRequestInfo.nodeId`); it
   * needs no `Repo`. Same walk and truncation contract as `list`. A node that is not a pull request fails with kind
   * `NotFound`.
   */
  readonly listByNodeId: (pullRequestNodeId: string) => Effect.Effect<ReviewThreads, GitHubGraphQlError>

  /**
   * Reply to a thread; answers with the new comment.
   *
   * **Details**
   *
   * Data-first `reply(threadId, body)`; data-last `reply(body)(threadId)`. A blank body (empty or whitespace only) is
   * refused before any request is made, as kind `Rejected`.
   */
  readonly reply: {
    /**
     * Data-last: the body first, then the thread id.
     *
     * **Example** (Reply to a thread, thread given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ReviewThreadShape } from "@beep/github/ReviewThread"
     * import { ReviewThread } from "@beep/github/ReviewThread"
     *
     * const program = Effect.gen(function* () {
     *   const threads: ReviewThreadShape = yield* ReviewThread
     *   const answer = threads.reply("Fixed in abc123.")
     *   return yield* answer("PRRT_1")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (body: string): (self: string) => Effect.Effect<ReviewThreadComment, GitHubGraphQlError>
    /**
     * Data-first: the thread id and the body in one call.
     *
     * **Example** (Reply to a thread)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { ReviewThreadShape } from "@beep/github/ReviewThread"
     * import { ReviewThread } from "@beep/github/ReviewThread"
     *
     * const program = Effect.gen(function* () {
     *   const threads: ReviewThreadShape = yield* ReviewThread
     *   return yield* threads.reply("PRRT_1", "Fixed in abc123.")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, body: string): Effect.Effect<ReviewThreadComment, GitHubGraphQlError>
  }

  /** Resolve a thread; answers with its new `isResolved`. */
  readonly resolve: (threadId: string) => Effect.Effect<boolean, GitHubGraphQlError>

  /** Unresolve a thread; answers with its new `isResolved`. */
  readonly unresolve: (threadId: string) => Effect.Effect<boolean, GitHubGraphQlError>
}

const notAPullRequest = (pullRequestNodeId: string): GitHubGraphQlError =>
  GitHubGraphQlError.make({
    kind: GitHubErrorKind.Enum.NotFound,
    operation: NodeDocument.name,
    reason: `node ${pullRequestNodeId} is not a pull request`,
    errors: []
  })

const nodePageOf = (response: ReviewThreadNodeResponse): O.Option<ReviewThreadPage> =>
  O.flatMap(response.node, (node) =>
    O.map(node.reviewThreads, (connection) => pageOf(connection, O.map(node.author, loginOf)))
  )

const makeLive = (client: GitHubClientShape): ReviewThreadShape => {
  const resolution: {
    (threadId: string): (document: ResolutionDocument) => Effect.Effect<boolean, GitHubGraphQlError>
    (document: ResolutionDocument, threadId: string): Effect.Effect<boolean, GitHubGraphQlError>
  } = dual(
    2,
    Effect.fn("ReviewThread.resolution")(function* (
      document: ResolutionDocument,
      threadId: string
    ): Effect.fn.Return<boolean, GitHubGraphQlError> {
      const data = yield* client.graphql(document, { threadId })
      return yield* data.result.thread.pipe(
        O.map((thread) => thread.isResolved),
        Effect.fromOption,
        Effect.mapError(() =>
          GitHubGraphQlError.decode(document.name, { reason: "GitHub returned no thread for the mutation" })
        )
      )
    })
  )

  const list: ReviewThreadShape["list"] = Effect.fn("ReviewThread.list")(function* (
    pullNumber: number
  ): Effect.fn.Return<ReviewThreads, GitHubGraphQlError, Repo> {
    const { owner, repo } = yield* Repo
    return yield* collectPages({
      operation: ListDocument.name,
      fetchPage: (after) =>
        client
          .graphql(ListDocument, { owner, name: repo, number: pullNumber, ...O.getSomesStruct({ after }) })
          .pipe(
            Effect.map(({ repository: { pullRequest } }) =>
              pageOf(pullRequest.reviewThreads, O.map(pullRequest.author, loginOf))
            )
          )
    })
  })

  const listByNodeId: ReviewThreadShape["listByNodeId"] = Effect.fn("ReviewThread.listByNodeId")(function* (
    pullRequestNodeId: string
  ): Effect.fn.Return<ReviewThreads, GitHubGraphQlError> {
    return yield* collectPages({
      operation: NodeDocument.name,
      fetchPage: (after) =>
        client.graphql(NodeDocument, { id: pullRequestNodeId, ...O.getSomesStruct({ after }) }).pipe(
          Effect.flatMap((data) =>
            nodePageOf(data).pipe(
              Effect.fromOption,
              Effect.mapError(() => notAPullRequest(pullRequestNodeId))
            )
          )
        )
    })
  })

  const reply: ReviewThreadShape["reply"] = dual(
    2,
    Effect.fn("ReviewThread.reply")(function* (
      threadId: string,
      body: string
    ): Effect.fn.Return<ReviewThreadComment, GitHubGraphQlError> {
      if (BLANK.test(body)) {
        return yield* GitHubGraphQlError.make({
          kind: GitHubErrorKind.Enum.Rejected,
          operation: ReplyDocument.name,
          reason: "reply body is blank",
          errors: []
        })
      }
      const data = yield* client.graphql(ReplyDocument, { threadId, body })
      return yield* data.addPullRequestReviewThreadReply.comment.pipe(
        O.map(commentOf),
        Effect.fromOption,
        Effect.mapError(() =>
          GitHubGraphQlError.decode(ReplyDocument.name, { reason: "GitHub returned no comment for the reply" })
        )
      )
    })
  )

  const resolve: ReviewThreadShape["resolve"] = (threadId) => resolution(ResolveDocument, threadId)

  const unresolve: ReviewThreadShape["unresolve"] = (threadId) => resolution(UnresolveDocument, threadId)

  return { list, listByNodeId, reply, resolve, unresolve }
}

const unstubbed = unstubbedFor(UnstubbedTarget.make({ service: "ReviewThread" }))

/**
 * Pull request review threads: list them with their comments and resolution state, reply, resolve and unresolve.
 *
 * **Details**
 *
 * Provide it with {@link ReviewThread.layer}, which needs a `GitHubClient`; `list` also needs a `Repo` in `R`. Every
 * failure is a `GitHubGraphQlError`.
 *
 * **Example** (Count the threads that hold a merge)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { outstanding, ReviewThread } from "@beep/github/ReviewThread"
 *
 * const gate = Effect.gen(function* () {
 *   const threads = yield* ReviewThread
 *   const read = yield* threads.list(1)
 *   return outstanding(read)
 * })
 * Effect.isEffect(gate) // => true
 * ```
 *
 * @category services
 */
export class ReviewThread extends Context.Service<ReviewThread, ReviewThreadShape>()($I.id("ReviewThread")) {
  /**
   * The live service, built over a `GitHubClient`.
   *
   * **Example** (Construct the live service layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { ReviewThread } from "@beep/github/ReviewThread"
   *
   * Layer.isLayer(ReviewThread.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<ReviewThread, never, GitHubClient> = Layer.effect(
    ReviewThread,
    GitHubClient.pipe(Effect.map(makeLive))
  )

  /**
   * An in-memory double: stub the members a test exercises, and every other member dies naming itself when it runs.
   *
   * **Example** (Stub one service operation)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { ReviewThread } from "@beep/github/ReviewThread"
   *
   * const service = ReviewThread.makeTest({ resolve: () => Effect.succeed(true) })
   * Effect.runSync(service.resolve("PRRT_1")) // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<ReviewThreadShape>): ReviewThreadShape => {
    const given: Partial<ReviewThreadShape> = P.isUndefined(overrides) ? {} : overrides
    const list: ReviewThreadShape["list"] = P.isUndefined(given.list) ? () => Effect.die(unstubbed("list")) : given.list
    const listByNodeId: ReviewThreadShape["listByNodeId"] = P.isUndefined(given.listByNodeId)
      ? () => Effect.die(unstubbed("listByNodeId"))
      : given.listByNodeId
    const reply: ReviewThreadShape["reply"] = P.isUndefined(given.reply)
      ? dual(2, (_threadId: string, _body: string) => Effect.die(unstubbed("reply")))
      : given.reply
    const resolve: ReviewThreadShape["resolve"] = P.isUndefined(given.resolve)
      ? () => Effect.die(unstubbed("resolve"))
      : given.resolve
    const unresolve: ReviewThreadShape["unresolve"] = P.isUndefined(given.unresolve)
      ? () => Effect.die(unstubbed("unresolve"))
      : given.unresolve
    return { list, listByNodeId, reply, resolve, unresolve }
  }

  /**
   * {@link ReviewThread.makeTest} behind a `Layer`.
   *
   * **Example** (Construct a test service layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { ReviewThread } from "@beep/github/ReviewThread"
   *
   * Layer.isLayer(ReviewThread.layerTest()) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<ReviewThreadShape>): Layer.Layer<ReviewThread> =>
    Layer.sync(ReviewThread, () => {
      const shape = ReviewThread.makeTest(overrides)
      const list: ReviewThreadShape["list"] = shape.list
      const listByNodeId: ReviewThreadShape["listByNodeId"] = shape.listByNodeId
      const reply: ReviewThreadShape["reply"] = shape.reply
      const resolve: ReviewThreadShape["resolve"] = shape.resolve
      const unresolve: ReviewThreadShape["unresolve"] = shape.unresolve
      return ReviewThread.of({ list, listByNodeId, reply, resolve, unresolve })
    })
}
