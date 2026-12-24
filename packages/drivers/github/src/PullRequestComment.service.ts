/**
 * Pull request and issue comments through GitHub's REST API.
 *
 * **Details**
 *
 * Posts, finds, updates and removes comments, including a sticky comment that an HTML-comment `CommentMarker` makes
 * findable again.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { GitHubClientShape } from "./GitHubClient.service.ts"
import { GitHubClient } from "./GitHubClient.service.ts"
import { GitHubError } from "./GitHubError.rules.ts"
import { Repo } from "./Repo.service.ts"
import type { PageOptions } from "./Rest.schema.ts"
import { $I } from "./internal/identity.ts"
import { numericId } from "./internal/ids.ts"
import { pageOrAll } from "./internal/responses.ts"
import { UnstubbedTarget, unstubbedFor } from "./internal/testDouble.ts"

/**
 * The hidden marker that makes a comment findable again.
 *
 * **Details**
 *
 * The marker is `<!-- namespace:key -->`, an HTML comment appended to the body. The namespace is the caller's, so the
 * library has no opinion about whose comments these are, and a marker is testable without a client.
 *
 * **Example** (Build a searchable report marker)
 *
 * ```ts
 * import { CommentMarker } from "@beep/github/PullRequestComment"
 *
 * CommentMarker.make({ namespace: "ci", key: "report" }).html // => "<!-- ci:report -->"
 * ```
 *
 * @see {@link CommentMarker.Encoded} for the `namespace` and `key` fields
 * @category models
 */
export class CommentMarker extends S.Class<CommentMarker, { readonly brand: unique symbol }>($I.id("CommentMarker"))(
  {
    /** Whose comments these are, e.g. your action's name. */
    namespace: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Whose comments these are, e.g. your action's name." })
    ),
    /** Which comment, within that namespace. */
    key: S.NonEmptyString.pipe(S.annotateKey({ description: "Which comment, within that namespace." }))
  },
  { description: "The hidden marker that makes a comment findable again." }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)

  /**
   * The HTML comment appended to a body so the comment can be found again.
   *
   * **Example** (Render a hidden marker)
   *
   * ```ts
   * import { CommentMarker } from "@beep/github/PullRequestComment"
   *
   * CommentMarker.make({ namespace: "ci", key: "report" }).html // => "<!-- ci:report -->"
   * ```
   *
   * @category getters
   */
  get html(): string {
    return `<!-- ${this.namespace}:${this.key} -->`
  }

  /**
   * Checks whether a comment body contains this hidden marker.
   *
   * **Example** (Recognize a marked comment)
   *
   * ```ts
   * import { CommentMarker } from "@beep/github/PullRequestComment"
   *
   * const marker = CommentMarker.make({ namespace: "ci", key: "report" })
   * marker.matches("Build passed\n\n<!-- ci:report -->") // => true
   * ```
   *
   * @category predicates
   */
  matches(body: string): boolean {
    return Str.includes(this.html)(body)
  }
}

export declare namespace CommentMarker {
  /**
   * {@link CommentMarker} as it is encoded.
   *
   * @see {@link CommentMarker} for the schema that checks the `namespace` and `key` fields
   * @category models
   */
  export interface Encoded {
    readonly namespace: string
    readonly key: string
  }
}

/**
 * A comment this package wrote or found: its id, body and web URL.
 *
 * **Example** (Construct a returned comment)
 *
 * ```ts
 * import { CommentRecord } from "@beep/github/PullRequestComment"
 *
 * const comment = CommentRecord.make({ id: 42, body: "Build passed", url: "https://github.com/acme/app/issues/1#issuecomment-42" })
 * comment.body // => "Build passed"
 * ```
 *
 * @see {@link CommentRecord.Encoded} for the `id`, `body` and `url` fields
 * @category models
 */
export class CommentRecord extends S.Opaque<CommentRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.Int.pipe(
      S.annotateKey({ description: "GitHub-assigned comment identifier used to update or remove the comment" })
    ),
    body: S.String.pipe(
      S.annotateKey({
        description: "Comment text returned by GitHub, including any hidden marker, or empty when GitHub supplies none"
      })
    ),
    url: S.String.pipe(S.annotateKey({ description: "Web URL for viewing the comment on GitHub" }))
  }).pipe(
    $I.annotate("CommentRecord", { description: "A comment this package wrote or found: its id, body and web URL." })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace CommentRecord {
  /**
   * {@link CommentRecord} as it is encoded.
   *
   * @see {@link CommentRecord} for the schema that checks the `id`, `body` and `url` fields
   * @category models
   */
  export interface Encoded {
    readonly id: number
    readonly body: string
    readonly url: string
  }
}

/**
 * Post, update, find and remove comments on a pull request or issue, including a "sticky" comment kept current
 * through a marker.
 *
 * @category services
 */
export interface PullRequestCommentShape {
  /**
   * Post a new comment.
   *
   * **Details**
   *
   * Data-first `create(issueNumber, body)`; data-last `create(body)(issueNumber)`.
   */
  readonly create: {
    /**
     * Data-last: the body first, then the issue or pull request number.
     *
     * **Example** (Post a comment, number given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { PullRequestCommentShape } from "@beep/github/PullRequestComment"
     * import { PullRequestComment } from "@beep/github/PullRequestComment"
     *
     * const program = Effect.gen(function* () {
     *   const comments: PullRequestCommentShape = yield* PullRequestComment
     *   const post = comments.create("Build passed")
     *   return yield* post(1)
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (body: string): (self: number) => Effect.Effect<CommentRecord, GitHubError, Repo>
    /**
     * Data-first: the issue or pull request number and the body in one call.
     *
     * **Example** (Post a comment)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { PullRequestCommentShape } from "@beep/github/PullRequestComment"
     * import { PullRequestComment } from "@beep/github/PullRequestComment"
     *
     * const program = Effect.gen(function* () {
     *   const comments: PullRequestCommentShape = yield* PullRequestComment
     *   return yield* comments.create(1, "Build passed")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: number, body: string): Effect.Effect<CommentRecord, GitHubError, Repo>
  }

  /**
   * Find the marked comment.
   *
   * **Details**
   *
   * Data-first `find(issueNumber, marker, options)`; data-last `find(marker, options)(issueNumber)`. **Paginates**,
   * so the marker is found on a busy pull request too; `options.page` bounds the walk, and `{}` reads every page.
   */
  readonly find: {
    /**
     * Data-last: the marker and options first, then the issue or pull request number.
     *
     * **Example** (Find a marked comment, number given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { PullRequestCommentShape } from "@beep/github/PullRequestComment"
     * import { CommentMarker, PullRequestComment } from "@beep/github/PullRequestComment"
     *
     * const marker = CommentMarker.make({ namespace: "ci", key: "report" })
     * const program = Effect.gen(function* () {
     *   const comments: PullRequestCommentShape = yield* PullRequestComment
     *   const findReport = comments.find(marker, {})
     *   return yield* findReport(1)
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      marker: CommentMarker,
      options: { readonly page?: PageOptions | undefined }
    ): (self: number) => Effect.Effect<O.Option<CommentRecord>, GitHubError, Repo>
    /**
     * Data-first: the issue or pull request number, the marker and the options in one call.
     *
     * **Example** (Find a marked comment)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { PullRequestCommentShape } from "@beep/github/PullRequestComment"
     * import { CommentMarker, PullRequestComment } from "@beep/github/PullRequestComment"
     *
     * const marker = CommentMarker.make({ namespace: "ci", key: "report" })
     * const program = Effect.gen(function* () {
     *   const comments: PullRequestCommentShape = yield* PullRequestComment
     *   return yield* comments.find(1, marker, {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: number,
      marker: CommentMarker,
      options: { readonly page?: PageOptions | undefined }
    ): Effect.Effect<O.Option<CommentRecord>, GitHubError, Repo>
  }

  /**
   * Remove a comment by id.
   *
   * **Details**
   *
   * Sends GitHub's `DELETE` comment route.
   */
  readonly remove: (commentId: number) => Effect.Effect<void, GitHubError, Repo>

  /**
   * Update the marked comment if there is one, or post it.
   *
   * **Details**
   *
   * Data-first `upsert(issueNumber, marker, body)`; data-last `upsert(marker, body)(issueNumber)`. The marker is
   * appended to the body, so a comment written by `upsert` is always findable by the same marker afterwards.
   */
  readonly upsert: {
    /**
     * Data-last: the marker and body first, then the issue or pull request number.
     *
     * **Example** (Keep a report comment current, number given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { PullRequestCommentShape } from "@beep/github/PullRequestComment"
     * import { CommentMarker, PullRequestComment } from "@beep/github/PullRequestComment"
     *
     * const marker = CommentMarker.make({ namespace: "ci", key: "report" })
     * const program = Effect.gen(function* () {
     *   const comments: PullRequestCommentShape = yield* PullRequestComment
     *   const report = comments.upsert(marker, "Build passed")
     *   return yield* report(1)
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (marker: CommentMarker, body: string): (self: number) => Effect.Effect<CommentRecord, GitHubError, Repo>
    /**
     * Data-first: the issue or pull request number, the marker and the body in one call.
     *
     * **Example** (Keep a report comment current)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { PullRequestCommentShape } from "@beep/github/PullRequestComment"
     * import { CommentMarker, PullRequestComment } from "@beep/github/PullRequestComment"
     *
     * const marker = CommentMarker.make({ namespace: "ci", key: "report" })
     * const program = Effect.gen(function* () {
     *   const comments: PullRequestCommentShape = yield* PullRequestComment
     *   return yield* comments.upsert(1, marker, "Build passed")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: number, marker: CommentMarker, body: string): Effect.Effect<CommentRecord, GitHubError, Repo>
  }
}

interface RawComment {
  readonly body?: string | null | undefined
  readonly html_url: string
  readonly id: number | bigint
}

const recordOf: {
  (operation: string): (raw: RawComment) => Effect.Effect<CommentRecord, GitHubError>
  (raw: RawComment, operation: string): Effect.Effect<CommentRecord, GitHubError>
} = dual(
  2,
  Effect.fn("PullRequestComment.recordOf")(function* (
    raw: RawComment,
    operation: string
  ): Effect.fn.Return<CommentRecord, GitHubError> {
    return yield* CommentRecord.decodeEffect({
      id: numericId(raw.id),
      // Only a missing body reads as empty: any other value goes to the decoder, which refuses what is not text.
      body: P.isNullish(raw.body) ? "" : raw.body,
      url: raw.html_url
    }).pipe(
      Effect.mapError((cause) =>
        GitHubError.decode(operation, { reason: "GitHub returned an unexpected comment", cause })
      )
    )
  })
)

const makeLive = (client: GitHubClientShape): PullRequestCommentShape => {
  const create: PullRequestCommentShape["create"] = dual(
    2,
    Effect.fn("PullRequestComment.create")(function* (
      issueNumber: number,
      body: string
    ): Effect.fn.Return<CommentRecord, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      const created = yield* client.request("POST /repos/{owner}/{repo}/issues/{issue_number}/comments", {
        owner,
        repo,
        issue_number: issueNumber,
        body
      })
      return yield* recordOf(created, "PullRequestComment.create")
    })
  )

  const find: PullRequestCommentShape["find"] = dual(
    3,
    Effect.fn("PullRequestComment.find")(function* (
      issueNumber: number,
      marker: CommentMarker,
      options: { readonly page?: PageOptions | undefined }
    ): Effect.fn.Return<O.Option<CommentRecord>, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      const comments = yield* client.paginate(
        "GET /repos/{owner}/{repo}/issues/{issue_number}/comments",
        { owner, repo, issue_number: issueNumber },
        pageOrAll(options.page)
      )
      const records = yield* Effect.forEach(comments, recordOf("PullRequestComment.find"), { concurrency: 1 })
      return A.findFirst(records, (comment) => marker.matches(comment.body))
    })
  )

  const remove: PullRequestCommentShape["remove"] = Effect.fn("PullRequestComment.remove")(function* (
    commentId: number
  ): Effect.fn.Return<void, GitHubError, Repo> {
    const { owner, repo } = yield* Repo
    yield* client.request("DELETE /repos/{owner}/{repo}/issues/comments/{comment_id}", {
      owner,
      repo,
      comment_id: commentId
    })
  })

  const upsert: PullRequestCommentShape["upsert"] = dual(
    3,
    Effect.fn("PullRequestComment.upsert")(function* (
      issueNumber: number,
      marker: CommentMarker,
      body: string
    ): Effect.fn.Return<CommentRecord, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      const marked = `${body}\n\n${marker.html}`
      const existing = yield* find(issueNumber, marker, {})
      if (O.isNone(existing)) {
        return yield* create(issueNumber, marked)
      }
      const updated = yield* client.request("PATCH /repos/{owner}/{repo}/issues/comments/{comment_id}", {
        owner,
        repo,
        comment_id: existing.value.id,
        body: marked
      })
      return yield* recordOf(updated, "PullRequestComment.upsert")
    })
  )

  return { create, find, remove, upsert }
}

const unstubbed = unstubbedFor(UnstubbedTarget.make({ service: "PullRequestComment" }))

/**
 * Post, update, find and remove comments on a pull request or issue, including a "sticky" comment kept current
 * through a `CommentMarker`.
 *
 * **Details**
 *
 * Provide it with {@link PullRequestComment.layer}, which needs a `GitHubClient`; each method also needs a `Repo` in
 * `R`.
 *
 * **Example** (Upsert a report comment with a hidden marker)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { CommentMarker, PullRequestComment } from "@beep/github/PullRequestComment"
 *
 * const marker = CommentMarker.make({ namespace: "my-action", key: "report" })
 *
 * const report = Effect.gen(function* () {
 *   const comments = yield* PullRequestComment
 *   return yield* comments.upsert(1, marker, "Build passed")
 * })
 * Effect.isEffect(report) // => true
 * ```
 *
 * @category services
 */
export class PullRequestComment extends Context.Service<PullRequestComment, PullRequestCommentShape>()(
  $I.id("PullRequestComment")
) {
  /**
   * The live service, built over a `GitHubClient`.
   *
   * **Example** (Construct the live service layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { PullRequestComment } from "@beep/github/PullRequestComment"
   *
   * Layer.isLayer(PullRequestComment.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<PullRequestComment, never, GitHubClient> = Layer.effect(
    PullRequestComment,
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
   * import { PullRequestComment } from "@beep/github/PullRequestComment"
   *
   * const service = PullRequestComment.makeTest({ remove: () => Effect.void })
   * Effect.isEffect(service.remove(42)) // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<PullRequestCommentShape>): PullRequestCommentShape => {
    const given: Partial<PullRequestCommentShape> = P.isUndefined(overrides) ? {} : overrides
    const create: PullRequestCommentShape["create"] = P.isUndefined(given.create)
      ? dual(2, (_issueNumber: number, _body: string) => Effect.die(unstubbed("create")))
      : given.create
    const find: PullRequestCommentShape["find"] = P.isUndefined(given.find)
      ? dual(3, (_issueNumber: number, _marker: CommentMarker, _options: unknown) => Effect.die(unstubbed("find")))
      : given.find
    const remove: PullRequestCommentShape["remove"] = P.isUndefined(given.remove)
      ? () => Effect.die(unstubbed("remove"))
      : given.remove
    const upsert: PullRequestCommentShape["upsert"] = P.isUndefined(given.upsert)
      ? dual(3, (_issueNumber: number, _marker: CommentMarker, _body: string) => Effect.die(unstubbed("upsert")))
      : given.upsert
    return { create, find, remove, upsert }
  }

  /**
   * {@link PullRequestComment.makeTest} behind a `Layer`.
   *
   * **Example** (Construct a test service layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { PullRequestComment } from "@beep/github/PullRequestComment"
   *
   * Layer.isLayer(PullRequestComment.layerTest()) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<PullRequestCommentShape>): Layer.Layer<PullRequestComment> =>
    Layer.sync(PullRequestComment, () => {
      const shape = PullRequestComment.makeTest(overrides)
      const create: PullRequestCommentShape["create"] = shape.create
      const find: PullRequestCommentShape["find"] = shape.find
      const remove: PullRequestCommentShape["remove"] = shape.remove
      const upsert: PullRequestCommentShape["upsert"] = shape.upsert
      return PullRequestComment.of({ create, find, remove, upsert })
    })
}
