/**
 * Issues through GitHub's REST and GraphQL APIs.
 *
 * **Details**
 *
 * Reads, lists and closes issues, comments on them, posts a marked comment at most once, and answers which issues a
 * pull request closes and whether one issue is cross-referenced by another.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import * as O from "@beep/utils/Option"

import type { GitHubClientShape } from "./GitHubClient.service.ts"
import { GitHubClient } from "./GitHubClient.service.ts"
import { GitHubError } from "./GitHubError.rules.ts"
import type { GitHubGraphQlError } from "./GraphQL.schema.ts"
import { GraphQLDocument } from "./GraphQL.schema.ts"
import type { CommentMarker } from "./PullRequestComment.service.ts"
import { CommentRecord } from "./PullRequestComment.service.ts"
import { Repo } from "./Repo.service.ts"
import { PageOptions } from "./Rest.schema.ts"
import { $I } from "./internal/identity.ts"
import { numericId } from "./internal/ids.ts"
import { pageOrAll, textOrEmpty } from "./internal/responses.ts"
import { UnstubbedTarget, unstubbedFor, withOverrides } from "./internal/testDouble.ts"

// literal-case: GitHub REST issue state values
const IssueState = LiteralKit(["open", "closed"]).pipe(
  $I.annotate("IssueState", { description: "Whether an issue is open or closed." })
)

// literal-case: GitHub GraphQL __typename of a cross-reference source
const CrossReferenceSource = LiteralKit(["PullRequest"]).pipe(
  $I.annotate("CrossReferenceSource", {
    description: "The GraphQL type of a cross-reference source this module counts."
  })
)

/**
 * An issue, projected to what callers read.
 *
 * **Example** (Construct a readable issue projection)
 *
 * ```ts
 * import { IssueInfo } from "@beep/github/GitHubIssue"
 *
 * const issue = IssueInfo.make({
 *   number: 42,
 *   title: "Fix startup",
 *   state: "open",
 *   labels: ["bug"],
 *   url: "https://github.com/acme/app/issues/42",
 *   nodeId: "I_42"
 * })
 * issue.state // => "open"
 * ```
 *
 * @see {@link IssueInfo.Encoded} for fields such as `number` and `title`
 * @category models
 */
export class IssueInfo extends S.Opaque<IssueInfo, { readonly brand: unique symbol }>()(
  S.Struct({
    number: S.Int.pipe(
      S.annotateKey({ description: "The issue's repository-local number, used to read, close and comment on it" })
    ),
    title: S.String.pipe(S.annotateKey({ description: "The issue's heading as reported by GitHub" })),
    state: IssueState.pipe(S.annotateKey({ description: "Whether the issue is `open` or `closed`" })),
    /** Label names, normalized from GitHub's `string | { name }` union. */
    labels: S.Array(S.String).pipe(
      S.annotateKey({ description: "Label names, normalized from GitHub's `string | { name }` union." })
    ),
    url: S.String.pipe(S.annotateKey({ description: "The web URL of the issue on GitHub" })),
    /** The GraphQL node id. */
    nodeId: S.String.pipe(S.annotateKey({ description: "The GraphQL node id." }))
  }).pipe($I.annotate("IssueInfo", { description: "An issue, projected to what callers read." }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace IssueInfo {
  /**
   * {@link IssueInfo} as it is encoded.
   *
   * @see {@link IssueInfo} for the schema that checks fields such as `number` and `title`
   * @category models
   */
  export interface Encoded {
    readonly number: number
    readonly title: string
    readonly state: "open" | "closed"
    readonly labels: ReadonlyArray<string>
    readonly url: string
    readonly nodeId: string
  }
}

/**
 * An issue a pull request closes.
 *
 * **Example** (Identify a manually linked issue)
 *
 * ```ts
 * import { LinkedIssue } from "@beep/github/GitHubIssue"
 *
 * const issue = LinkedIssue.make({
 *   number: 42,
 *   title: "Fix startup",
 *   state: "OPEN",
 *   userLinked: true,
 *   url: "https://github.com/acme/app/issues/42",
 *   nodeId: "I_42"
 * })
 * issue.userLinked // => true
 * ```
 *
 * @see {@link LinkedIssue.Encoded} for fields such as `number` and `title`
 * @category models
 */
export class LinkedIssue extends S.Opaque<LinkedIssue, { readonly brand: unique symbol }>()(
  S.Struct({
    number: S.Int.pipe(
      S.annotateKey({ description: "The repository-local number of an issue the pull request closes" })
    ),
    title: S.String.pipe(
      S.annotateKey({ description: "The heading of an issue the pull request closes, as reported by GitHub" })
    ),
    state: S.String.pipe(
      S.annotateKey({
        description:
          "The linked issue's state as returned by GitHub's GraphQL closing references, without normalization"
      })
    ),
    url: S.String.pipe(S.annotateKey({ description: "The web URL of an issue the pull request closes" })),
    nodeId: S.String.pipe(
      S.annotateKey({ description: "GitHub's GraphQL node identifier for an issue the pull request closes" })
    ),
    /**
     * Whether a human wrote the link, rather than GitHub inferring it from the branch or commit messages.
     *
     * **Details**
     *
     * Resolved by querying the pull request's closing references twice, once with `userLinkedOnly`, and marking the
     * issues present in the second result.
     */
    userLinked: S.Boolean.pipe(
      S.annotateKey({
        description:
          "Whether a human wrote the link, rather than GitHub inferring it from the branch or commit messages."
      })
    )
  }).pipe($I.annotate("LinkedIssue", { description: "An issue a pull request closes." }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace LinkedIssue {
  /**
   * {@link LinkedIssue} as it is encoded.
   *
   * @see {@link LinkedIssue} for the schema that checks fields such as `number` and `title`
   * @category models
   */
  export interface Encoded {
    readonly number: number
    readonly title: string
    readonly state: string
    readonly url: string
    readonly nodeId: string
    readonly userLinked: boolean
  }
}

/**
 * What GitHubIssueShape.commentOnce found or wrote.
 *
 * **Details**
 *
 * `wrote` is the field the caller branches on: `true` means this call created the comment, `false` means the marker
 * was already on the issue and nothing was posted. Either way `comment` is the marked {@link CommentRecord}.
 *
 * **Example** (Inspect a skipped marked comment)
 *
 * ```ts
 * import { CommentOnceResult } from "@beep/github/GitHubIssue"
 * import { CommentRecord } from "@beep/github/PullRequestComment"
 *
 * const result = CommentOnceResult.make({
 *   wrote: false,
 *   comment: CommentRecord.make({
 *     id: 7,
 *     body: "Already posted",
 *     url: "https://github.com/acme/app/issues/42#issuecomment-7"
 *   })
 * })
 * result.wrote // => false
 * ```
 *
 * @see {@link CommentOnceResult.Encoded} for the `wrote` and `comment` fields
 * @see {@link GitHubIssueShape.commentOnce} for the operation that creates or finds the marked comment
 * @category models
 */
export class CommentOnceResult extends S.Opaque<CommentOnceResult, { readonly brand: unique symbol }>()(
  S.Struct({
    /** Did this call post the comment (`true`), or find it already there (`false`)? */
    wrote: S.Boolean.pipe(
      S.annotateKey({ description: "Did this call post the comment (`true`), or find it already there (`false`)?" })
    ),
    /** The marked comment: the one created, or the one that made the call skip. */
    comment: CommentRecord
  }).pipe($I.annotate("CommentOnceResult", { description: "What GitHubIssueShape.commentOnce found or wrote." }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace CommentOnceResult {
  /**
   * {@link CommentOnceResult} as it is encoded.
   *
   * @see {@link CommentOnceResult} for the schema that checks the `wrote` and `comment` fields
   * @category models
   */
  export interface Encoded {
    readonly wrote: boolean
    readonly comment: CommentRecord.Encoded
  }
}

class GitHubIssueNode extends S.Opaque<GitHubIssueNode, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String,
    number: S.Int,
    title: S.String,
    state: S.String,
    url: S.String
  }).pipe($I.annotate("GitHubIssueNode", { description: "One issue node of a closing-references answer." }))
) {}

class GitHubIssueLinkedResponse extends S.Opaque<GitHubIssueLinkedResponse, { readonly brand: unique symbol }>()(
  S.Struct({
    repository: S.Struct({
      pullRequest: S.Struct({
        allLinked: S.Struct({ nodes: S.Array(GitHubIssueNode) }),
        manuallyLinked: S.Struct({ nodes: S.Array(GitHubIssueNode) })
      })
    })
  }).pipe(
    $I.annotate("GitHubIssueLinkedResponse", {
      description: "Every closing reference of a pull request, and the ones a person linked."
    })
  )
) {}

const LinkedIssuesDocument = GraphQLDocument.make({
  name: "linkedIssues",
  document: `query ($owner: String!, $repo: String!, $prNumber: Int!) {
  repository(owner: $owner, name: $repo) {
    pullRequest(number: $prNumber) {
      allLinked: closingIssuesReferences(first: 50) { nodes { id number title state url } }
      manuallyLinked: closingIssuesReferences(first: 50, userLinkedOnly: true) { nodes { id number title state url } }
    }
  }
}`,
  response: GitHubIssueLinkedResponse
})<{ readonly owner: string; readonly repo: string; readonly prNumber: number }>()

class GitHubIssueTimeline extends S.Opaque<GitHubIssueTimeline, { readonly brand: unique symbol }>()(
  S.Struct({
    pageInfo: S.optionalKey(
      S.Struct({
        hasPreviousPage: S.Boolean,
        startCursor: S.NullOr(S.String)
      })
    ),
    nodes: S.Array(
      S.Struct({
        source: S.optionalKey(
          S.Struct({
            __typename: S.optionalKey(S.String),
            number: S.optionalKey(S.Int)
          })
        )
      })
    )
  }).pipe(
    $I.annotate("GitHubIssueTimeline", { description: "One page of an issue's cross-referenced timeline events." })
  )
) {}

class GitHubIssueCrossReferencedResponse extends S.Opaque<
  GitHubIssueCrossReferencedResponse,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    repository: S.Struct({
      issue: S.Struct({ timelineItems: GitHubIssueTimeline })
    })
  }).pipe(
    $I.annotate("GitHubIssueCrossReferencedResponse", {
      description: "The cross-referenced timeline of an issue."
    })
  )
) {}

const CrossReferencedDocument = GraphQLDocument.make({
  name: "issueCrossReferences",
  document: `query ($owner: String!, $repo: String!, $issueNumber: Int!, $before: String) {
  repository(owner: $owner, name: $repo) {
    issue(number: $issueNumber) {
      timelineItems(last: 50, before: $before, itemTypes: CROSS_REFERENCED_EVENT) {
        pageInfo { hasPreviousPage startCursor }
        nodes {
          __typename
          ... on CrossReferencedEvent { source { __typename ... on PullRequest { number } } }
        }
      }
    }
  }
}`,
  response: GitHubIssueCrossReferencedResponse
})<{ readonly owner: string; readonly repo: string; readonly issueNumber: number; readonly before?: string }>()

/**
 * How `GitHubIssue.close` closes an issue.
 *
 * @category models
 */
export interface GitHubIssueCloseOptions {
  /** Sent as `state_reason` when given; unset, GitHub chooses. */
  readonly reason?: "completed" | "not_planned" | undefined
}

/**
 * Which issues `GitHubIssue.list` reads.
 *
 * @category models
 */
export interface GitHubIssueListOptions {
  /** Omitted from the request when unset, so GitHub's default applies. */
  readonly state?: "open" | "closed" | "all" | undefined
  /** Only issues carrying every one of these labels. */
  readonly labels?: ReadonlyArray<string> | undefined
  /** How far to walk the pages; every page when absent. */
  readonly page?: PageOptions | undefined
}

/**
 * Read, list, close and comment on issues, and resolve the issues a pull request closes.
 *
 * @category services
 */
export interface GitHubIssueShape {
  /**
   * Close an issue.
   *
   * **Details**
   *
   * Data-first `close(number, options)`; data-last `close(options)(number)`. Pass `{}` to let GitHub choose the
   * reason.
   */
  readonly close: {
    /**
     * Data-last: the options first, then the issue number.
     *
     * **Example** (Close an issue as not planned, issue given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubIssueShape } from "@beep/github/GitHubIssue"
     * import { GitHubIssue } from "@beep/github/GitHubIssue"
     *
     * const program = Effect.gen(function* () {
     *   const issues: GitHubIssueShape = yield* GitHubIssue
     *   const wontFix = issues.close({ reason: "not_planned" })
     *   yield* wontFix(42)
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: GitHubIssueCloseOptions): (self: number) => Effect.Effect<void, GitHubError, Repo>
    /**
     * Data-first: the issue number and the options in one call.
     *
     * **Example** (Close an issue as completed)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubIssueShape } from "@beep/github/GitHubIssue"
     * import { GitHubIssue } from "@beep/github/GitHubIssue"
     *
     * const program = Effect.gen(function* () {
     *   const issues: GitHubIssueShape = yield* GitHubIssue
     *   yield* issues.close(42, { reason: "completed" })
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: number, options: GitHubIssueCloseOptions): Effect.Effect<void, GitHubError, Repo>
  }
  /**
   * Post a comment and return its id.
   *
   * **Details**
   *
   * Data-first `comment(number, body)`; data-last `comment(body)(number)`.
   */
  readonly comment: {
    /**
     * Data-last: the body first, then the issue number.
     *
     * **Example** (Comment on an issue, issue given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubIssueShape } from "@beep/github/GitHubIssue"
     * import { GitHubIssue } from "@beep/github/GitHubIssue"
     *
     * const program = Effect.gen(function* () {
     *   const issues: GitHubIssueShape = yield* GitHubIssue
     *   const thank = issues.comment("Thanks for the report.")
     *   return yield* thank(42)
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (body: string): (self: number) => Effect.Effect<number, GitHubError, Repo>
    /**
     * Data-first: the issue number and the body in one call.
     *
     * **Example** (Comment on an issue)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubIssueShape } from "@beep/github/GitHubIssue"
     * import { GitHubIssue } from "@beep/github/GitHubIssue"
     *
     * const program = Effect.gen(function* () {
     *   const issues: GitHubIssueShape = yield* GitHubIssue
     *   return yield* issues.comment(42, "Thanks for the report.")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: number, body: string): Effect.Effect<number, GitHubError, Repo>
  }
  /**
   * Post a marked comment once: create it, or skip if it already exists.
   *
   * **Details**
   *
   * Data-first `commentOnce(issueNumber, marker, body)`; data-last `commentOnce(marker, body)(issueNumber)`.
   *
   * **Gotchas**
   *
   * Create-or-skip, **never edit**: the counterpart to `PullRequestComment.upsert`, which edits in place. The marker is
   * appended to the body exactly as `upsert` formats it, so a comment either member writes stays findable by the
   * other.
   *
   * The check-then-create is **not atomic**: GitHub offers no conditional create, so two callers racing the same issue
   * can both observe no marker and both post. The guard is idempotence across *sequential* invocations (a re-run
   * workflow, the motivating case), not mutual exclusion across concurrent ones; a caller needing the latter must
   * serialize externally.
   *
   * The existence check is the comment itself: the issue's comments are paginated and the first body carrying the
   * marker means skip. That is the guard {@link GitHubIssueShape.isCrossReferencedBy} tells you to build: an issue
   * reached via `linkedIssues` is cross-referenced from the outset, so only the marker answers "have I commented yet?".
   */
  readonly commentOnce: {
    /**
     * Data-last: the marker and the body first, then the issue number.
     *
     * **Example** (Post a marked comment once, issue given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubIssueShape } from "@beep/github/GitHubIssue"
     * import { GitHubIssue } from "@beep/github/GitHubIssue"
     * import { CommentMarker } from "@beep/github/PullRequestComment"
     *
     * const marker = CommentMarker.make({ namespace: "ci", key: "report" })
     * const program = Effect.gen(function* () {
     *   const issues: GitHubIssueShape = yield* GitHubIssue
     *   const report = issues.commentOnce(marker, "Build passed")
     *   return yield* report(42)
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (marker: CommentMarker, body: string): (self: number) => Effect.Effect<CommentOnceResult, GitHubError, Repo>
    /**
     * Data-first: the issue number, the marker and the body in one call.
     *
     * **Example** (Post a marked comment once)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubIssueShape } from "@beep/github/GitHubIssue"
     * import { GitHubIssue } from "@beep/github/GitHubIssue"
     * import { CommentMarker } from "@beep/github/PullRequestComment"
     *
     * const marker = CommentMarker.make({ namespace: "ci", key: "report" })
     * const program = Effect.gen(function* () {
     *   const issues: GitHubIssueShape = yield* GitHubIssue
     *   const result = yield* issues.commentOnce(42, marker, "Build passed")
     *   return result.wrote
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: number, marker: CommentMarker, body: string): Effect.Effect<CommentOnceResult, GitHubError, Repo>
  }
  /** Read one issue. Fails `NotFound` when it does not exist. */
  readonly get: (number: number) => Effect.Effect<IssueInfo, GitHubError, Repo>
  /**
   * Has the pull request already been cross-referenced on this issue?
   *
   * **Details**
   *
   * Data-first `isCrossReferencedBy(issueNumber, prNumber)`; data-last `isCrossReferencedBy(prNumber)(issueNumber)`.
   *
   * **Gotchas**
   *
   * An idempotence guard over the issue's timeline, so that re-running a workflow does not comment twice.
   *
   * Two hazards before building on it:
   *
   * - **An issue obtained from `linkedIssues(pr)` answers `true` from the outset**: the closing link itself puts a
   *   cross-reference on the issue's timeline. As a "have I commented yet?" guard on those issues the answer is always
   *   yes, and the comment is never posted. Guard a comment by looking for the comment (a marker in its body), not for
   *   a cross-reference.
   * - **It observes `CROSS_REFERENCED_EVENT` only, not `ConnectedEvent`**: an issue a human attached through the
   *   sidebar's Development section is connected, not cross-referenced, and reads `false` here even though GitHub's UI
   *   shows the link.
   */
  readonly isCrossReferencedBy: {
    /**
     * Data-last: the pull request number first, then the issue number.
     *
     * **Example** (Ask whether a pull request referenced an issue, issue given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubIssueShape } from "@beep/github/GitHubIssue"
     * import { GitHubIssue } from "@beep/github/GitHubIssue"
     *
     * const program = Effect.gen(function* () {
     *   const issues: GitHubIssueShape = yield* GitHubIssue
     *   const byPull = issues.isCrossReferencedBy(7)
     *   return yield* byPull(42)
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (prNumber: number): (self: number) => Effect.Effect<boolean, GitHubGraphQlError, Repo>
    /**
     * Data-first: the issue number and the pull request number in one call.
     *
     * **Example** (Ask whether a pull request referenced an issue)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubIssueShape } from "@beep/github/GitHubIssue"
     * import { GitHubIssue } from "@beep/github/GitHubIssue"
     *
     * const program = Effect.gen(function* () {
     *   const issues: GitHubIssueShape = yield* GitHubIssue
     *   return yield* issues.isCrossReferencedBy(42, 7)
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: number, prNumber: number): Effect.Effect<boolean, GitHubGraphQlError, Repo>
  }
  /** The issues a pull request closes, with `userLinked` telling you who linked them. */
  readonly linkedIssues: (prNumber: number) => Effect.Effect<ReadonlyArray<LinkedIssue>, GitHubGraphQlError, Repo>
  /**
   * List issues, paginated. `state` is omitted from the request when unset, so GitHub's default applies.
   *
   * **Gotchas**
   *
   * GitHub's issues endpoint also returns pull requests; this does not filter them out.
   */
  readonly list: (options?: GitHubIssueListOptions) => Effect.Effect<ReadonlyArray<IssueInfo>, GitHubError, Repo>
}

const unstubbed = unstubbedFor(UnstubbedTarget.make({ service: "GitHubIssue" }))

const unstubbedMembers: GitHubIssueShape = {
  close: dual(2, (_self: number, _options: GitHubIssueCloseOptions) => Effect.die(unstubbed("close"))),
  comment: dual(2, (_self: number, _body: string) => Effect.die(unstubbed("comment"))),
  commentOnce: dual(3, (_self: number, _marker: CommentMarker, _body: string) => Effect.die(unstubbed("commentOnce"))),
  get: () => Effect.die(unstubbed("get")),
  isCrossReferencedBy: dual(2, (_self: number, _prNumber: number) => Effect.die(unstubbed("isCrossReferencedBy"))),
  linkedIssues: () => Effect.die(unstubbed("linkedIssues")),
  list: () => Effect.die(unstubbed("list"))
}

/**
 * Read, list, close and comment on issues, and resolve the issues a pull request closes.
 *
 * **Details**
 *
 * Provide it with {@link GitHubIssue.layer}, which needs a `GitHubClient`; each member also needs a `Repo`.
 *
 * **Example** (Comment on an issue and close it as not planned)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import type { GitHubError } from "@beep/github/GitHubError"
 * import { GitHubIssue } from "@beep/github/GitHubIssue"
 * import type { Repo } from "@beep/github/Repo"
 *
 * const closeWontFix = Effect.fnUntraced(function* (
 *   number: number
 * ): Effect.fn.Return<void, GitHubError, GitHubIssue | Repo> {
 *   const issues = yield* GitHubIssue
 *   yield* issues.comment(number, "Closing as not planned.")
 *   yield* issues.close(number, { reason: "not_planned" })
 * })
 * Effect.isEffect(closeWontFix(42)) // => true
 * ```
 *
 * @category services
 */
export class GitHubIssue extends Context.Service<GitHubIssue, GitHubIssueShape>()($I.id("GitHubIssue")) {
  /**
   * The live service, built over a `GitHubClient`.
   *
   * **Example** (Inspect the live issue layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { GitHubIssue } from "@beep/github/GitHubIssue"
   *
   * Layer.isLayer(GitHubIssue.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<GitHubIssue, never, GitHubClient> = Layer.effect(
    this,
    GitHubClient.pipe(Effect.map((client) => make(client)))
  )

  /**
   * An in-memory double: stub the members a test exercises, and every other member dies naming itself when it runs.
   *
   * **Example** (Stub issue closing without running it)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   *
   * import type { GitHubIssueCloseOptions } from "@beep/github/GitHubIssue"
   * import { GitHubIssue } from "@beep/github/GitHubIssue"
   *
   * const issues = GitHubIssue.makeTest({
   *   close: dual(2, (_number: number, _options: GitHubIssueCloseOptions) => Effect.void)
   * })
   * Effect.isEffect(issues.close(42, {})) // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeTest: (overrides?: Partial<GitHubIssueShape>) => GitHubIssueShape = (overrides) =>
    withOverrides(unstubbedMembers, overrides)

  /**
   * {@link GitHubIssue.makeTest} behind a `Layer`.
   *
   * **Example** (Provide a test service to an issue program)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   * import * as Layer from "effect/Layer"
   *
   * import type { GitHubIssueCloseOptions } from "@beep/github/GitHubIssue"
   * import { GitHubIssue } from "@beep/github/GitHubIssue"
   *
   * const close = dual(2, (_number: number, _options: GitHubIssueCloseOptions) => Effect.void)
   * const program = Effect.gen(function* () {
   *   const issues = yield* GitHubIssue
   *   return Effect.isEffect(issues.close(42, {}))
   * })
   * const task = Effect.gen(function* () {
   *   const services = yield* Layer.build(GitHubIssue.layerTest({ close }))
   *   return yield* program.pipe(Effect.provideContext(services))
   * }).pipe(Effect.scoped)
   * Effect.runSync(task) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<GitHubIssueShape>): Layer.Layer<GitHubIssue> =>
    Layer.sync(GitHubIssue, () => {
      const shape = GitHubIssue.makeTest(overrides)
      const close: GitHubIssueShape["close"] = shape.close
      const comment: GitHubIssueShape["comment"] = shape.comment
      const commentOnce: GitHubIssueShape["commentOnce"] = shape.commentOnce
      const get: GitHubIssueShape["get"] = shape.get
      const isCrossReferencedBy: GitHubIssueShape["isCrossReferencedBy"] = shape.isCrossReferencedBy
      const linkedIssues: GitHubIssueShape["linkedIssues"] = shape.linkedIssues
      const list: GitHubIssueShape["list"] = shape.list
      return GitHubIssue.of({ close, comment, commentOnce, get, isCrossReferencedBy, linkedIssues, list })
    })
}

// Every issue call names the REST API version, so a later default version cannot reshape the payloads this module
// decodes.
const API_VERSION_HEADERS = { "x-github-api-version": "2026-03-10" } as const

const labelNames = (labels: ReadonlyArray<string | { readonly name?: string | undefined }>): ReadonlyArray<string> =>
  A.flatMap(labels, (label) => (P.isString(label) ? [label] : O.toArray(O.fromUndefinedOr(label.name))))

class GitHubIssueRaw extends S.Opaque<GitHubIssueRaw, { readonly brand: unique symbol }>()(
  S.Struct({
    number: S.Int,
    title: S.String,
    state: S.String,
    labels: S.Array(S.Union([S.String, S.Struct({ name: S.optionalKey(S.String) })])),
    html_url: S.String,
    node_id: S.String
  }).pipe($I.annotate("GitHubIssueRaw", { description: "The REST issue fields consumed by the issue projection." }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

const project: {
  (operation: string): (input: unknown) => Effect.Effect<IssueInfo, GitHubError>
  (input: unknown, operation: string): Effect.Effect<IssueInfo, GitHubError>
} = dual(
  2,
  Effect.fn("GitHubIssue.project")(function* (
    input: unknown,
    operation: string
  ): Effect.fn.Return<IssueInfo, GitHubError> {
    const raw = yield* GitHubIssueRaw.decodeUnknownEffect(input).pipe(
      Effect.mapError((cause) =>
        GitHubError.decode(operation, { reason: "GitHub returned an unexpected issue", cause })
      )
    )
    return IssueInfo.make({
      number: raw.number,
      title: raw.title,
      state: IssueState.is.closed(raw.state) ? IssueState.Enum.closed : IssueState.Enum.open,
      labels: labelNames(raw.labels),
      url: raw.html_url,
      nodeId: raw.node_id
    })
  })
)

class GitHubIssueCommentBody extends S.Opaque<GitHubIssueCommentBody, { readonly brand: unique symbol }>()(
  S.Struct({ body: S.String.pipe(S.NullOr, S.optionalKey) }).pipe(
    $I.annotate("GitHubIssueCommentBody", { description: "The nullable REST comment body inspected for a marker." })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class GitHubIssueRawComment extends S.Opaque<GitHubIssueRawComment, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.Union([S.Finite, S.BigInt]),
    body: S.String.pipe(S.NullOr, S.optionalKey),
    html_url: S.String
  }).pipe(
    $I.annotate("GitHubIssueRawComment", {
      description: "The REST comment fields consumed by a selected or created comment."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

const unexpectedComment = (cause: unknown): GitHubError =>
  GitHubError.decode("GitHubIssue.commentOnce", { reason: "GitHub returned an unexpected comment", cause })

const recordOf = Effect.fn("GitHubIssue.recordOf")(function* (
  input: unknown
): Effect.fn.Return<CommentRecord, S.SchemaError> {
  const raw = yield* GitHubIssueRawComment.decodeUnknownEffect(input)
  return yield* CommentRecord.decodeEffect({
    id: numericId(raw.id),
    body: textOrEmpty(raw.body),
    url: raw.html_url
  })
}, Effect.mapError(unexpectedComment))

const referencesPull: {
  (prNumber: number): (node: GitHubIssueTimeline["nodes"][number]) => boolean
  (node: GitHubIssueTimeline["nodes"][number], prNumber: number): boolean
} = dual(
  2,
  (node: GitHubIssueTimeline["nodes"][number], prNumber: number): boolean =>
    P.isNotUndefined(node.source) &&
    CrossReferenceSource.is.PullRequest(node.source.__typename) &&
    node.source.number === prNumber
)

const previousCursor = (timeline: GitHubIssueTimeline): O.Option<string> =>
  P.isNotUndefined(timeline.pageInfo) && timeline.pageInfo.hasPreviousPage
    ? O.fromNullishOr(timeline.pageInfo.startCursor)
    : O.none()

const make = (client: GitHubClientShape): GitHubIssueShape => {
  const get: GitHubIssueShape["get"] = Effect.fn("GitHubIssue.get")(function* (
    number: number
  ): Effect.fn.Return<IssueInfo, GitHubError, Repo> {
    const { owner, repo } = yield* Repo
    const raw = yield* client.request("GET /repos/{owner}/{repo}/issues/{issue_number}", {
      owner,
      repo,
      issue_number: number,
      headers: API_VERSION_HEADERS
    })
    return yield* project(raw, "GitHubIssue.get")
  })

  const list: GitHubIssueShape["list"] = Effect.fn("GitHubIssue.list")(function* (
    options?: GitHubIssueListOptions
  ): Effect.fn.Return<ReadonlyArray<IssueInfo>, GitHubError, Repo> {
    const given: GitHubIssueListOptions = P.isUndefined(options) ? {} : options
    const { owner, repo } = yield* Repo
    const raw = yield* client.paginate(
      "GET /repos/{owner}/{repo}/issues",
      {
        owner,
        repo,
        ...O.getSomesStruct({
          state: O.fromUndefinedOr(given.state),
          labels: O.fromUndefinedOr(given.labels).pipe(O.map(A.join(",")))
        }),
        headers: API_VERSION_HEADERS
      },
      pageOrAll(given.page)
    )
    return yield* Effect.forEach(raw, project("GitHubIssue.list"), { concurrency: 1 })
  })

  const close: GitHubIssueShape["close"] = dual(
    2,
    Effect.fn("GitHubIssue.close")(function* (
      number: number,
      options: GitHubIssueCloseOptions
    ): Effect.fn.Return<void, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      yield* client.request("PATCH /repos/{owner}/{repo}/issues/{issue_number}", {
        owner,
        repo,
        issue_number: number,
        state: "closed",
        ...O.getSomesStruct({ state_reason: O.fromUndefinedOr(options.reason) }),
        headers: API_VERSION_HEADERS
      })
    })
  )

  const comment: GitHubIssueShape["comment"] = dual(
    2,
    Effect.fn("GitHubIssue.comment")(function* (
      number: number,
      body: string
    ): Effect.fn.Return<number, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      const created = yield* client.request("POST /repos/{owner}/{repo}/issues/{issue_number}/comments", {
        owner,
        repo,
        issue_number: number,
        body,
        headers: API_VERSION_HEADERS
      })
      return numericId(created.id)
    })
  )

  const commentOnce: GitHubIssueShape["commentOnce"] = dual(
    3,
    Effect.fn("GitHubIssue.commentOnce")(function* (
      issueNumber: number,
      marker: CommentMarker,
      body: string
    ): Effect.fn.Return<CommentOnceResult, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      const comments = yield* client.paginate(
        "GET /repos/{owner}/{repo}/issues/{issue_number}/comments",
        { owner, repo, issue_number: issueNumber, headers: API_VERSION_HEADERS },
        PageOptions.all
      )
      for (const candidate of comments) {
        const inspected = yield* GitHubIssueCommentBody.decodeUnknownEffect(candidate).pipe(
          Effect.mapError(unexpectedComment)
        )
        if (marker.matches(textOrEmpty(inspected.body))) {
          const found = yield* recordOf(candidate)
          return CommentOnceResult.make({ wrote: false, comment: found })
        }
      }
      const created = yield* client.request("POST /repos/{owner}/{repo}/issues/{issue_number}/comments", {
        owner,
        repo,
        issue_number: issueNumber,
        body: `${body}\n\n${marker.html}`,
        headers: API_VERSION_HEADERS
      })
      const written = yield* recordOf(created)
      return CommentOnceResult.make({ wrote: true, comment: written })
    })
  )

  const linkedIssues: GitHubIssueShape["linkedIssues"] = Effect.fn("GitHubIssue.linkedIssues")(function* (
    prNumber: number
  ): Effect.fn.Return<ReadonlyArray<LinkedIssue>, GitHubGraphQlError, Repo> {
    const { owner, repo } = yield* Repo
    const result = yield* client.graphql(LinkedIssuesDocument, { owner, repo, prNumber })
    const manualNumbers = A.map(result.repository.pullRequest.manuallyLinked.nodes, (node) => node.number)
    const manual = HashSet.fromIterable(manualNumbers)
    return A.map(result.repository.pullRequest.allLinked.nodes, (node) =>
      LinkedIssue.make({
        number: node.number,
        title: node.title,
        state: node.state,
        url: node.url,
        nodeId: node.id,
        userLinked: HashSet.has(manual, node.number)
      })
    )
  })

  const isCrossReferencedBy: GitHubIssueShape["isCrossReferencedBy"] = dual(
    2,
    Effect.fn("GitHubIssue.isCrossReferencedBy")(function* (
      issueNumber: number,
      prNumber: number
    ): Effect.fn.Return<boolean, GitHubGraphQlError, Repo> {
      const { owner, repo } = yield* Repo
      let before: O.Option<string> = O.none()
      while (true) {
        const result = yield* client.graphql(CrossReferencedDocument, {
          owner,
          repo,
          issueNumber,
          ...O.getSomesStruct({ before })
        })
        const timeline = result.repository.issue.timelineItems
        if (A.some(timeline.nodes, referencesPull(prNumber))) return true
        before = previousCursor(timeline)
        if (O.isNone(before)) return false
      }
    })
  )

  return { close, comment, commentOnce, get, isCrossReferencedBy, linkedIssues, list }
}
