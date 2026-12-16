import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as LogLevel from "effect/LogLevel"
import * as Logger from "effect/Logger"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as References from "effect/References"
import type * as S from "effect/Schema"
import * as Str from "effect/String"

import type { GitHubFixtures } from "@beep/github/GitHubClient"
import { GitHubClient, RecordedCall } from "@beep/github/GitHubClient"
import { GitHubGraphQlError } from "@beep/github/GraphQL"
import { Repo } from "@beep/github/Repo"
import type { ReviewThreadShape } from "@beep/github/ReviewThread"
import {
  ReviewThread,
  ReviewThreadActor,
  ReviewThreadComment,
  ReviewThreadNode,
  ReviewThreads,
  isOutstanding,
  outstanding
} from "@beep/github/ReviewThread"
import { providedBy } from "@beep/layer-tests/ProvidedBy"

import type { ScriptedFetch } from "./support/fixtures.ts"
import { defectMessage } from "./support/fixtures.ts"
import { REPO } from "./support/harness.ts"
import { appendTo, callAt, requestedAt, resourceCase, sentBody } from "./support/services.ts"

const wireComment = (overrides?: Record<string, unknown>): Record<string, unknown> => ({
  id: "PRRC_1",
  databaseId: 1001,
  author: { __typename: "User", login: "reviewer" },
  body: "nit: rename this",
  path: "src/a.ts",
  line: 3,
  originalLine: 3,
  createdAt: "2026-11-02T00:00:00Z",
  url: "https://github.com/acme/widget/pull/7#discussion_r1001",
  ...overrides
})

const closedPage = { hasNextPage: false, endCursor: null }

const wireThread = (overrides?: Record<string, unknown>): Record<string, unknown> => ({
  id: "PRRT_1",
  isResolved: false,
  isOutdated: false,
  isCollapsed: false,
  path: "src/a.ts",
  line: 3,
  startLine: null,
  diffSide: "RIGHT",
  resolvedBy: null,
  comments: { pageInfo: closedPage, nodes: [wireComment()] },
  latest: { nodes: [wireComment()] },
  ...overrides
})

interface ListPage {
  readonly nodes: ReadonlyArray<unknown>
  readonly pageInfo: { readonly hasNextPage: boolean; readonly endCursor: string | null }
  readonly author: { readonly login: string } | null
}

const listPage = (page: ListPage): Record<string, unknown> => ({
  repository: { pullRequest: { author: page.author, reviewThreads: { pageInfo: page.pageInfo, nodes: page.nodes } } }
})

const octocatPage = (nodes: ReadonlyArray<unknown>): Record<string, unknown> =>
  listPage({ nodes, pageInfo: closedPage, author: { login: "octocat" } })

const truncatedThread = wireThread({
  id: "PRRT_trunc",
  comments: { pageInfo: { hasNextPage: true, endCursor: "comment-cursor" }, nodes: [wireComment()] },
  latest: { nodes: [wireComment({ id: "PRRC_newest", databaseId: null, author: null, line: null })] }
})

const resolvedThread = wireThread({
  id: "PRRT_resolved",
  isResolved: true,
  resolvedBy: { login: "octocat" },
  latest: { nodes: [wireComment({ id: "PRRC_bot", author: { __typename: "Bot", login: "greptile-apps" } })] }
})

const outdatedThread = wireThread({ id: "PRRT_outdated", isOutdated: true, line: null, startLine: 10 })

interface Warning {
  readonly message: unknown
  readonly annotations: R.ReadonlyRecord<string, unknown>
}

interface ThreadRun<A, E> {
  readonly fixtures: GitHubFixtures.Encoded
  /** Receives each warning the run logs; a run that does not look at its warnings leaves it out. */
  readonly warn?: (warning: Warning) => void
  readonly use: (service: ReviewThreadShape) => Effect.Effect<A, E, Repo>
}

/** A run's `warn` that appends each warning to `log`, the test's own array. */
const appendWarningTo =
  (log: Array<Warning>) =>
  (warning: Warning): void => {
    log.push(warning)
  }

const ignoreWarning: (warning: Warning) => void = () => undefined

const collectorOf = (warn: (warning: Warning) => void): Layer.Layer<never> =>
  Logger.layer([
    Logger.make(({ fiber, logLevel, message }) => {
      if (LogLevel.Equivalence(logLevel, "Warn")) {
        warn({ message, annotations: fiber.getRef(References.CurrentLogAnnotations) })
      }
    })
  ])

const withFixtures = <A, E>(run: ThreadRun<A, E>): Effect.Effect<A, E> =>
  providedBy(
    ReviewThread.pipe(Effect.flatMap(run.use)),
    ReviewThread.layer.pipe(
      Layer.provideMerge(Layer.mergeAll(GitHubClient.layerFixture(run.fixtures), Repo.layer(REPO))),
      Layer.provideMerge(collectorOf(P.isUndefined(run.warn) ? ignoreWarning : run.warn))
    )
  )

const messageText = (message: unknown): string =>
  A.isArray(message) ? A.join(A.filter(message, P.isString), " ") : P.isString(message) ? message : ""

const at: {
  (index: number): <X>(items: ReadonlyArray<X>) => X
  <X>(items: ReadonlyArray<X>, index: number): X
} = dual(2, <X>(items: ReadonlyArray<X>, index: number): X => O.getOrThrow(A.get(items, index)))

const newestComment = (author: O.Option<ReviewThreadActor>): O.Option<ReviewThreadComment> =>
  O.some(
    ReviewThreadComment.make({
      id: "PRRC_x",
      databaseId: O.none(),
      author,
      body: "",
      path: "src/a.ts",
      line: O.none(),
      originalLine: O.none(),
      createdAt: "2026-11-02T00:00:00Z",
      url: "https://example.test"
    })
  )

const lastWordFrom = (login: string): O.Option<ReviewThreadComment> =>
  newestComment(O.some(ReviewThreadActor.make({ login, isBot: false })))
const lastWordFromBot = (login: string): O.Option<ReviewThreadComment> =>
  newestComment(O.some(ReviewThreadActor.make({ login, isBot: true })))
const lastWordAnonymous = newestComment(O.none())

interface NodeSpec {
  readonly isResolved?: boolean
  readonly isOutdated?: boolean
  readonly resolvedBy?: O.Option<string>
  readonly newestComment?: O.Option<ReviewThreadComment>
}

const node = (spec?: NodeSpec): ReviewThreadNode => {
  const given: NodeSpec = P.isUndefined(spec) ? {} : spec
  return ReviewThreadNode.make({
    id: "PRRT_x",
    isResolved: given.isResolved === true,
    isOutdated: given.isOutdated === true,
    isCollapsed: false,
    path: "src/a.ts",
    line: O.some(1),
    startLine: O.none(),
    diffSide: "RIGHT",
    resolvedBy: P.isUndefined(given.resolvedBy) ? O.none() : given.resolvedBy,
    comments: [],
    commentsTruncated: false,
    newestComment: P.isUndefined(given.newestComment) ? O.none() : given.newestComment
  })
}

describe("ReviewThread.list pagination", () => {
  resourceCase({
    name: "walks every page and threads the end cursor into the next request",
    layer: ReviewThread.layer,
    replies: [
      {
        status: 200,
        body: {
          data: listPage({
            nodes: [wireThread({ id: "PRRT_1" }), wireThread({ id: "PRRT_2" })],
            pageInfo: { hasNextPage: true, endCursor: "cursor-1" },
            author: { login: "octocat" }
          })
        }
      },
      { status: 200, body: { data: octocatPage([wireThread({ id: "PRRT_3" })]) } }
    ],
    use: Effect.fnUntraced(function* (
      script: ScriptedFetch
    ): Effect.fn.Return<void, GitHubGraphQlError | S.SchemaError, ReviewThread | Repo> {
      const threads = yield* ReviewThread
      const read = yield* threads.list(7)
      assert.deepStrictEqual(
        A.map(read.threads, (thread) => thread.id),
        ["PRRT_1", "PRRT_2", "PRRT_3"]
      )
      assertSome(read.pullRequestAuthor, "octocat")
      assert.strictEqual(script.count(), 2)
      assert.strictEqual(callAt(script, 0).path, "/graphql")
      const first = yield* sentBody(callAt(script, 0))
      assert.deepStrictEqual(first["variables"], { owner: "acme", name: "widget", number: 7 })
      const second = yield* sentBody(callAt(script, 1))
      assert.deepStrictEqual(second["variables"], { owner: "acme", name: "widget", number: 7, after: "cursor-1" })
    })
  })

  for (const endCursor of [null, ""]) {
    resourceCase({
      name: `fails typed when GitHub reports a next page without a cursor (${String(endCursor)})`,
      layer: ReviewThread.layer,
      replies: [
        {
          status: 200,
          body: {
            data: listPage({
              nodes: [wireThread()],
              pageInfo: { hasNextPage: true, endCursor },
              author: { login: "octocat" }
            })
          }
        }
      ],
      use: Effect.fnUntraced(function* (
        script: ScriptedFetch
      ): Effect.fn.Return<void, ReviewThreads, ReviewThread | Repo> {
        const threads = yield* ReviewThread
        const error = yield* Effect.flip(threads.list(7))
        assert.instanceOf(error, GitHubGraphQlError)
        assert.strictEqual(error.kind, "Decode")
        assert.strictEqual(error.operation, "pullRequestReviewThreads")
        assert.strictEqual(error.reason, "another page was reported without an end cursor")
        assert.strictEqual(script.count(), 1)
      })
    })
  }

  resourceCase({
    name: "refuses a page that names the cursor it was read from",
    layer: ReviewThread.layer,
    replies: [
      {
        status: 200,
        body: {
          data: listPage({
            nodes: [wireThread({ id: "PRRT_1" })],
            pageInfo: { hasNextPage: true, endCursor: "cursor-1" },
            author: { login: "octocat" }
          })
        }
      }
    ],
    use: Effect.fnUntraced(function* (
      script: ScriptedFetch
    ): Effect.fn.Return<void, ReviewThreads, ReviewThread | Repo> {
      const threads = yield* ReviewThread
      const error = yield* Effect.flip(threads.list(7))
      assert.strictEqual(error.kind, "Decode")
      assert.strictEqual(error.reason, "the same end cursor was reported twice")
      assert.strictEqual(script.count(), 2)
    })
  })

  resourceCase({
    name: "carries GitHub's GraphQL error list as a typed failure",
    layer: ReviewThread.layer,
    replies: [
      {
        status: 200,
        body: {
          data: null,
          errors: [{ message: "Could not resolve to a PullRequest with the number of 7.", type: "NOT_FOUND" }]
        }
      }
    ],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, ReviewThreads, ReviewThread | Repo> {
      const threads = yield* ReviewThread
      const error = yield* Effect.flip(threads.list(7))
      assert.isTrue(GitHubGraphQlError.is(error))
      assert.strictEqual(error.kind, "NotFound")
      assert.strictEqual(error.operation, "pullRequestReviewThreads")
      assert.lengthOf(error.errors, 1)
    })
  })
})

describe("ReviewThread.list projection", () => {
  it.effect(
    "projects threads, flags truncated comment connections and warns once per page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubGraphQlError> {
      const requested: Array<RecordedCall> = []
      const warnings: Array<Warning> = []
      const read = yield* withFixtures({
        fixtures: {
          graphql: { pullRequestReviewThreads: octocatPage([truncatedThread, resolvedThread, outdatedThread]) },
          record: appendTo(requested)
        },
        warn: appendWarningTo(warnings),
        use: (threads) => threads.list(7)
      })

      assert.lengthOf(read.threads, 3)
      assertSome(read.pullRequestAuthor, "octocat")

      const truncated = at(read.threads, 0)
      const resolved = at(read.threads, 1)
      const outdated = at(read.threads, 2)
      assert.strictEqual(truncated.id, "PRRT_trunc")
      assert.isTrue(truncated.commentsTruncated)
      assert.lengthOf(truncated.comments, 1)
      const first = at(truncated.comments, 0)
      assertSome(first.databaseId, 1001)
      assertSome(first.author, ReviewThreadActor.make({ login: "reviewer", isBot: false }))
      const newest = O.getOrThrow(truncated.newestComment)
      assert.strictEqual(newest.id, "PRRC_newest")
      assertNone(newest.author)
      assertNone(newest.databaseId)
      assertNone(newest.line)
      assert.strictEqual(newest.url, "https://github.com/acme/widget/pull/7#discussion_r1001")

      assert.isTrue(resolved.isResolved)
      assert.isFalse(resolved.commentsTruncated)
      assertSome(resolved.resolvedBy, "octocat")
      assertSome(
        O.flatMap(resolved.newestComment, (comment) => comment.author),
        ReviewThreadActor.make({ login: "greptile-apps", isBot: true })
      )

      assert.isTrue(outdated.isOutdated)
      assertNone(outdated.line)
      assertSome(outdated.startLine, 10)
      assert.strictEqual(outdated.diffSide, "RIGHT")

      assert.deepStrictEqual(requested, [
        RecordedCall.make({
          kind: "graphql",
          route: "pullRequestReviewThreads",
          params: { owner: "acme", name: "widget", number: 7 }
        })
      ])

      assert.lengthOf(warnings, 1)
      const warning = at(warnings, 0)
      const text = messageText(warning.message)
      assert.isTrue(Str.includes("more than 100 comments")(text))
      assert.deepStrictEqual(warning.annotations["reference"], "PRRT_trunc")
    })
  )

  it.effect(
    "logs nothing when no thread is truncated",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubGraphQlError> {
      const warnings: Array<Warning> = []
      const read = yield* withFixtures({
        fixtures: {
          graphql: {
            pullRequestReviewThreads: listPage({ nodes: [wireThread()], pageInfo: closedPage, author: null })
          }
        },
        warn: appendWarningTo(warnings),
        use: (threads) => threads.list(7)
      })
      assertNone(read.pullRequestAuthor)
      assert.lengthOf(warnings, 0)
    })
  )
})

describe("ReviewThread.listByNodeId", () => {
  it.effect(
    "reads threads from a pull request node without a Repo",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubGraphQlError> {
      const requested: Array<RecordedCall> = []
      const fixtures: GitHubFixtures.Encoded = {
        graphql: {
          pullRequestReviewThreadsByNodeId: {
            node: {
              __typename: "PullRequest",
              author: { login: "octocat" },
              reviewThreads: { pageInfo: closedPage, nodes: [wireThread()] }
            }
          }
        },
        record: appendTo(requested)
      }
      const read = yield* providedBy(
        ReviewThread.pipe(Effect.flatMap((threads) => threads.listByNodeId("PR_kwDO"))),
        ReviewThread.layer.pipe(Layer.provide(GitHubClient.layerFixture(fixtures)))
      )
      assert.lengthOf(read.threads, 1)
      assertSome(read.pullRequestAuthor, "octocat")
      assert.deepStrictEqual(requestedAt(requested, 0).params, { id: "PR_kwDO" })
    })
  )

  for (const [label, missingNode] of [
    ["a missing node", null],
    ["a node of another kind", { __typename: "Issue" }]
  ] as const) {
    it.effect(
      `fails as NotFound for ${label}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ReviewThreads> {
        const error = yield* Effect.flip(
          withFixtures({
            fixtures: { graphql: { pullRequestReviewThreadsByNodeId: { node: missingNode } } },
            use: (threads) => threads.listByNodeId("I_kwDO")
          })
        )
        assert.strictEqual(error.kind, "NotFound")
        assert.strictEqual(error.operation, "pullRequestReviewThreadsByNodeId")
        assert.isTrue(Str.includes("I_kwDO")(error.reason))
      })
    )
  }
})

describe("ReviewThread mutations", () => {
  it.effect(
    "reply returns the new comment and sends the thread id and body",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubGraphQlError> {
      const requested: Array<RecordedCall> = []
      const created = yield* withFixtures({
        fixtures: {
          graphql: {
            addPullRequestReviewThreadReply: {
              addPullRequestReviewThreadReply: { comment: wireComment({ id: "PRRC_new", databaseId: 2002 }) }
            }
          },
          record: appendTo(requested)
        },
        use: (threads) => threads.reply("PRRT_1", "Fixed in abc123.")
      })
      assert.strictEqual(created.id, "PRRC_new")
      assertSome(created.databaseId, 2002)
      assert.deepStrictEqual(requestedAt(requested, 0).params, { threadId: "PRRT_1", body: "Fixed in abc123." })
    })
  )

  it.effect(
    "reply refuses a blank body before any request",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ReviewThreadComment> {
      const requested: Array<RecordedCall> = []
      const error = yield* Effect.flip(
        withFixtures({
          fixtures: { graphql: {}, record: appendTo(requested) },
          use: (threads) => threads.reply("  \n\t")("PRRT_1")
        })
      )
      assert.strictEqual(error.kind, "Rejected")
      assert.strictEqual(error.operation, "addPullRequestReviewThreadReply")
      assert.strictEqual(error.reason, "reply body is blank")
      assert.lengthOf(requested, 0)
    })
  )

  it.effect(
    "reply fails as Decode when GitHub returns no comment",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ReviewThreadComment> {
      const error = yield* Effect.flip(
        withFixtures({
          fixtures: {
            graphql: { addPullRequestReviewThreadReply: { addPullRequestReviewThreadReply: { comment: null } } }
          },
          use: (threads) => threads.reply("PRRT_1", "ok")
        })
      )
      assert.strictEqual(error.kind, "Decode")
      assert.strictEqual(error.reason, "GitHub returned no comment for the reply")
    })
  )

  it.effect(
    "resolve and unresolve answer with the thread's new resolution",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubGraphQlError> {
      const requested: Array<RecordedCall> = []
      const [resolved, unresolved] = yield* withFixtures({
        fixtures: {
          graphql: {
            resolveReviewThread: { result: { thread: { id: "PRRT_1", isResolved: true } } },
            unresolveReviewThread: { result: { thread: { id: "PRRT_1", isResolved: false } } }
          },
          record: appendTo(requested)
        },
        use: (threads) => Effect.all([threads.resolve("PRRT_1"), threads.unresolve("PRRT_1")], { concurrency: 1 })
      })
      assert.isTrue(resolved)
      assert.isFalse(unresolved)
      assert.deepStrictEqual(
        A.map(requested, (call) => call.route),
        ["resolveReviewThread", "unresolveReviewThread"]
      )
      assert.deepStrictEqual(requestedAt(requested, 0).params, { threadId: "PRRT_1" })
    })
  )

  it.effect(
    "resolve fails as Decode when GitHub returns no thread",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, boolean> {
      const error = yield* Effect.flip(
        withFixtures({
          fixtures: { graphql: { resolveReviewThread: { result: { thread: null } } } },
          use: (threads) => threads.resolve("PRRT_1")
        })
      )
      assert.strictEqual(error.kind, "Decode")
      assert.strictEqual(error.operation, "resolveReviewThread")
    })
  )

  it.effect(
    "a malformed recorded payload is a decode failure, never a defect",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ReviewThreads> {
      const error = yield* Effect.flip(
        withFixtures({
          fixtures: { graphql: { pullRequestReviewThreads: { repository: null } } },
          use: (threads) => threads.list(7)
        })
      )
      assert.isTrue(GitHubGraphQlError.is(error))
    })
  )
})

describe("ReviewThread.outstanding", () => {
  const author = O.some("octocat")

  it("counts an unresolved thread, outdated or not", () => {
    assert.isTrue(isOutstanding(node(), author))
    assert.isTrue(isOutstanding(node({ isOutdated: true }), O.none()))
  })

  it("a thread resolved by a reviewer owes nothing", () => {
    assert.isFalse(
      isOutstanding(
        node({ isResolved: true, resolvedBy: O.some("reviewer"), newestComment: lastWordFrom("reviewer") }),
        author
      )
    )
  })

  it("a thread the author resolved with a later human comment by someone else is outstanding", () => {
    assert.isTrue(
      isOutstanding(author)(node({ isResolved: true, resolvedBy: author, newestComment: lastWordFrom("reviewer") }))
    )
  })

  it("a bot acknowledgement after the author resolved is not outstanding", () => {
    assert.isFalse(
      isOutstanding(
        node({ isResolved: true, resolvedBy: author, newestComment: lastWordFromBot("greptile-apps") }),
        author
      )
    )
  })

  it("the author's own last word, a deleted author or an unknown pull request author owe nothing", () => {
    assert.isFalse(
      isOutstanding(node({ isResolved: true, resolvedBy: author, newestComment: lastWordFrom("octocat") }), author)
    )
    assert.isFalse(
      isOutstanding(node({ isResolved: true, resolvedBy: author, newestComment: lastWordAnonymous }), author)
    )
    assert.isFalse(isOutstanding(node({ isResolved: true, resolvedBy: author, newestComment: O.none() }), author))
    assert.isFalse(
      isOutstanding(node({ isResolved: true, resolvedBy: author, newestComment: lastWordFrom("reviewer") }), O.none())
    )
  })

  it("outstanding tallies the threads that block a merge", () => {
    const read = ReviewThreads.make({
      pullRequestAuthor: author,
      threads: [
        node(),
        node({ isResolved: true, resolvedBy: author, newestComment: lastWordFrom("reviewer") }),
        node({ isResolved: true, resolvedBy: author, newestComment: lastWordFromBot("greptile-apps") }),
        node({ isResolved: true, resolvedBy: O.some("reviewer") })
      ]
    })
    assert.strictEqual(outstanding(read), 2)
    assert.strictEqual(outstanding(ReviewThreads.make({ pullRequestAuthor: O.none(), threads: [] })), 0)
  })
})

/**
 * How the double's test can fail: the stubbed member's own error, or a call to an unstubbed member that does not die
 * with a message.
 */
type UnstubbedFailure =
  | GitHubGraphQlError
  | Exit.Exit<ReviewThreads, GitHubGraphQlError>
  | Exit.Exit<ReviewThreadComment, GitHubGraphQlError>
  | Exit.Exit<boolean, GitHubGraphQlError>
  | S.SchemaError

describe("ReviewThread test doubles", () => {
  it.layer(ReviewThread.layerTest({ resolve: () => Effect.succeed(true) }), { timeout: "30 seconds" })((it) => {
    it.effect(
      "unstubbed members name themselves and overrides are retained",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, UnstubbedFailure, ReviewThread> {
        const service = yield* ReviewThread
        const resolved = yield* service.resolve("PRRT_1")
        assert.isTrue(resolved)
        const list = yield* defectMessage(service.list(7).pipe(Repo.provide(REPO)))
        assert.include(list, "ReviewThread.makeTest: list() was called but not stubbed")
        const listByNodeId = yield* defectMessage(service.listByNodeId("PR_1"))
        assert.include(listByNodeId, "ReviewThread.makeTest: listByNodeId() was called but not stubbed")
        const reply = yield* defectMessage(service.reply("PRRT_1", "x"))
        assert.include(reply, "ReviewThread.makeTest: reply() was called but not stubbed")
        const unresolve = yield* defectMessage(service.unresolve("PRRT_1"))
        assert.include(unresolve, "ReviewThread.makeTest: unresolve() was called but not stubbed")
        const defaultResolve = yield* defectMessage(ReviewThread.makeTest().resolve("PRRT_1"))
        assert.include(defaultResolve, "ReviewThread.makeTest: resolve()")
      })
    )
  })
})
