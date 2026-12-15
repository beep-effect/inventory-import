import { assert, describe, it } from "@effect/vitest"
import { assertFailure, assertFalse, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { GitHubClient } from "@beep/github/GitHubClient"
import type { GitHubError } from "@beep/github/GitHubError"
import type { GitHubIssueCloseOptions, GitHubIssueShape } from "@beep/github/GitHubIssue"
import { CommentOnceResult, GitHubIssue, IssueInfo, LinkedIssue } from "@beep/github/GitHubIssue"
import type { GitHubGraphQlError } from "@beep/github/GraphQL"
import { CommentMarker, CommentRecord } from "@beep/github/PullRequestComment"
import { Repo } from "@beep/github/Repo"
import type * as Rest from "@beep/github/Rest"
import { PageOptions } from "@beep/github/Rest"
import { deliberatelyInvalid } from "@beep/schema-tests/DeliberatelyInvalid"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import type { Reply } from "./support/fixtures.ts"
import { REPO } from "./support/harness.ts"
import { callAt, resourceCase, unstubbedMessage } from "./support/services.ts"

type IssueComment = Rest.Item<"GET /repos/{owner}/{repo}/issues/{issue_number}/comments">
type IssueRead =
  | IssueInfo
  | ReadonlyArray<IssueInfo>
  | void
  | number
  | CommentOnceResult
  | ReadonlyArray<LinkedIssue>
  | boolean

const marker = CommentMarker.make({ namespace: "test", key: "coverage" })
const issue = IssueInfo.make({ number: 1, title: "Bug", state: "open", labels: [], url: "web", nodeId: "node" })
const closedIssue = IssueInfo.make({
  number: 1,
  title: "Bug",
  state: "closed",
  labels: ["bug", "help"],
  url: "web",
  nodeId: "node"
})
const reopenedIssue = IssueInfo.make({
  number: 1,
  title: "Bug",
  state: "open",
  labels: ["bug", "help"],
  url: "web",
  nodeId: "node"
})
const linked = LinkedIssue.make({
  number: 1,
  title: "Bug",
  state: "OPEN",
  url: "web",
  nodeId: "node",
  userLinked: false
})
const comment = CommentRecord.make({ id: 2, body: "", url: "web" })
const once = CommentOnceResult.make({ wrote: true, comment })

const raw = {
  number: 1,
  title: "Bug",
  state: "closed",
  labels: ["bug", { name: "help" }, {}],
  html_url: "web",
  node_id: "node"
}

const failureOf = (result: Result.Result<unknown, GitHubError>) =>
  Result.mapError(result, (error) => ({ kind: error.kind, operation: error.operation }))

const fixtureLayer = (comments: ReadonlyArray<IssueComment>): Layer.Layer<GitHubIssue | GitHubClient | Repo> =>
  GitHubIssue.layer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        Repo.layer(REPO),
        GitHubClient.layerFixture({
          paginate: {
            "GET /repos/{owner}/{repo}/issues/{issue_number}/comments": Result.succeed(comments)
          }
        })
      )
    )
  )

describe("GitHubIssue coverage", () => {
  const selectedBodies: ReadonlyArray<string | null> = [marker.html, null]
  for (const selectedBody of selectedBodies) {
    const reads: Array<string> = []
    let selectedReads = 0
    const metadata = {
      id: 2,
      node_id: "comment",
      url: "api",
      html_url: "web",
      user: null,
      created_at: "2026-10-09T00:00:00Z",
      updated_at: "2026-10-09T00:00:00Z",
      issue_url: "issue"
    }
    const first = deliberatelyInvalid<IssueComment>({
      ...metadata,
      get body() {
        reads.push("selected")
        selectedReads += 1
        return selectedReads === 1 ? marker.html : selectedBody
      }
    })
    const tail = deliberatelyInvalid<IssueComment>({
      ...metadata,
      id: 3,
      get body() {
        reads.push("tail")
        return marker.html
      }
    })
    const bodyRead = P.isNull(selectedBody) ? "" : selectedBody
    it.layer(fixtureLayer([first, tail]), { timeout: "30 seconds" })((it) => {
      it.effect(
        `stops at the first matching comment and rereads its ${P.isNull(selectedBody) ? "absent (wire null)" : "present"} body`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitHubIssue | Repo> {
          const service = yield* GitHubIssue
          const result = yield* service.commentOnce(1, marker, "text")
          assert.deepStrictEqual(
            result,
            CommentOnceResult.make({
              wrote: false,
              comment: CommentRecord.make({ id: 2, body: bodyRead, url: "web" })
            })
          )
          assert.deepStrictEqual(reads, ["selected", "selected"])
        })
      )
    })
  }

  it.layer(Layer.mergeAll(GitHubIssue.layerTest(), Repo.layer(REPO)), { timeout: "30 seconds" })((it) => {
    it.effect(
      "every missing test-double member names itself and every override is honored",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitHubIssue | Repo> {
        const service: GitHubIssueShape = GitHubIssue.makeTest()
        const calls: ReadonlyArray<
          readonly [string, Effect.Effect<IssueRead, GitHubError | GitHubGraphQlError, Repo>]
        > = [
          ["get", service.get(1)],
          ["list", service.list()],
          ["close", service.close(1, {})],
          ["comment", service.comment(1, "text")],
          ["commentOnce", service.commentOnce(1, marker, "text")],
          ["linkedIssues", service.linkedIssues(1)],
          ["isCrossReferencedBy", service.isCrossReferencedBy(1, 2)]
        ]
        for (const [name, call] of calls) {
          const message = yield* unstubbedMessage(call)
          assert.include(message, `GitHubIssue.makeTest: ${name}() was called but not stubbed`)
        }
        const stub = GitHubIssue.makeTest({
          get: () => Effect.succeed(issue),
          list: () => Effect.succeed([issue]),
          close: dual(2, (_self: number, _options: GitHubIssueCloseOptions) => Effect.void),
          comment: dual(2, (_self: number, _body: string) => Effect.succeed(2)),
          commentOnce: dual(3, (_self: number, _marker: CommentMarker, _body: string) => Effect.succeed(once)),
          linkedIssues: () => Effect.succeed([linked]),
          isCrossReferencedBy: dual(2, (_self: number, _prNumber: number) => Effect.succeed(false))
        })
        const got = yield* stub.get(1)
        assert.deepStrictEqual(got, issue)
        const listed = yield* stub.list()
        assert.deepStrictEqual(listed, [issue])
        const closed = yield* stub.close(1, {})
        assert.isUndefined(closed)
        const commented = yield* stub.comment(1, "text")
        assert.strictEqual(commented, 2)
        const commentedOnce = yield* stub.commentOnce(1, marker, "text")
        assert.deepStrictEqual(commentedOnce, once)
        const linkedIssues = yield* stub.linkedIssues(1)
        assert.deepStrictEqual(linkedIssues, [linked])
        const crossReferenced = yield* stub.isCrossReferencedBy(1, 2)
        assertFalse(crossReferenced)
        const defaults = yield* GitHubIssue
        const unstubbedGet = yield* unstubbedMessage(defaults.get(1))
        assert.include(unstubbedGet, "GitHubIssue.makeTest: get()")
      })
    )
  })

  resourceCase({
    name: "normalizes issue state and labels, forwards list filters, and treats empty comments and other references as absent",
    layer: GitHubIssue.layer,
    replies: [
      { status: 200, body: raw },
      { status: 200, body: [{ ...raw, state: "unexpected" }] },
      { status: 200, body: [raw] },
      { status: 200, body: [{ id: 2, body: null, html_url: "web" }] },
      { status: 201, body: { id: 2, body: null, html_url: "web" } },
      {
        status: 200,
        body: {
          data: {
            repository: {
              issue: {
                timelineItems: {
                  nodes: [
                    {},
                    { source: {} },
                    { source: { __typename: "Issue", number: 2 } },
                    { source: { __typename: "PullRequest", number: 3 } }
                  ]
                }
              }
            }
          }
        }
      }
    ],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, unknown, GitHubIssue | Repo> {
      const service = yield* GitHubIssue
      const got = yield* service.get(1)
      assert.deepStrictEqual(got, closedIssue)
      const listed = yield* service.list()
      assert.deepStrictEqual(listed, [reopenedIssue])
      const filtered = yield* service.list({
        state: "all",
        labels: ["bug", "help"],
        page: PageOptions.make({ perPage: 5, maxPages: 1 })
      })
      assert.deepStrictEqual(filtered, [closedIssue])
      assert.strictEqual(script.queryOf(2).get("labels"), "bug,help")
      assert.strictEqual(script.queryOf(2).get("state"), "all")
      assert.strictEqual(script.queryOf(2).get("per_page"), "5")
      const commentedOnce = yield* service.commentOnce(1, marker, "text")
      assert.deepStrictEqual(commentedOnce, once)
      const crossReferenced = yield* service.isCrossReferencedBy(1, 2)
      assertFalse(crossReferenced)
    })
  })
})

interface DecodeCase {
  readonly field: string
  readonly invalid: unknown
}

const issueDecodeCases = ({ field, invalid }: DecodeCase): void => {
  const reads: ReadonlyArray<
    readonly [string, Reply, (service: GitHubIssueShape) => Effect.Effect<unknown, GitHubError, Repo>]
  > = [
    ["get", { status: 200, body: invalid }, (service) => service.get(1)],
    ["list", { status: 200, body: [raw, invalid] }, (service) => service.list()]
  ]
  for (const [operation, reply, read] of reads) {
    resourceCase({
      name: `${operation} reports ${field} in the typed decode channel`,
      layer: GitHubIssue.layer,
      replies: [reply],
      use: Effect.fnUntraced(function* (): Effect.fn.Return<void, never, GitHubIssue | Repo> {
        const service = yield* GitHubIssue
        const result = yield* Effect.result(read(service))
        assertFailure(failureOf(result), { kind: "Decode", operation: `GitHubIssue.${operation}` })
      })
    })
  }
}

const commentDecodeCases = ({ field, invalid }: DecodeCase): void => {
  const phases: ReadonlyArray<readonly [string, ReadonlyArray<Reply>]> = [
    ["listed", [{ status: 200, body: [invalid] }]],
    [
      "created",
      [
        { status: 200, body: [] },
        { status: 201, body: invalid }
      ]
    ]
  ]
  for (const [phase, replies] of phases) {
    resourceCase({
      name: `commentOnce reports a malformed ${phase} ${field} as a typed decode failure`,
      layer: GitHubIssue.layer,
      replies,
      use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, never, GitHubIssue | Repo> {
        const service = yield* GitHubIssue
        const result = yield* Effect.result(service.commentOnce(1, marker, "text"))
        assertFailure(failureOf(result), { kind: "Decode", operation: "GitHubIssue.commentOnce" })
        assert.strictEqual(script.count(), A.length(replies))
      })
    })
  }
}

describe("GitHubIssue response decoding", () => {
  const issueCases: ReadonlyArray<readonly [string, unknown]> = [
    ["fractional number", { ...raw, number: 1.5 }],
    ["null label", { ...raw, labels: [null] }],
    ["null label name", { ...raw, labels: [{ name: null }] }]
  ]
  for (const [field, invalid] of issueCases) {
    issueDecodeCases({ field, invalid })
  }

  const commentCases: ReadonlyArray<readonly [string, unknown]> = [
    ["body", { id: 2, body: {}, html_url: "web" }],
    ["fractional id", { id: 2.5, body: marker.html, html_url: "web" }],
    ["URL", { id: 2, body: marker.html, html_url: null }]
  ]
  for (const [field, invalid] of commentCases) {
    commentDecodeCases({ field, invalid })
  }

  resourceCase({
    name: "decodes only inspected bodies and the first matching record, leaving a malformed tail untouched",
    layer: GitHubIssue.layer,
    replies: [
      {
        status: 200,
        body: [
          { id: null, body: null, html_url: null },
          { id: 2, body: marker.html, html_url: "web" },
          { id: 3.5, body: {}, html_url: null }
        ]
      }
    ],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, unknown, GitHubIssue | Repo> {
      const service = yield* GitHubIssue
      const result = yield* service.commentOnce(1, marker, "text")
      assert.deepStrictEqual(
        result,
        CommentOnceResult.make({
          wrote: false,
          comment: CommentRecord.make({ id: 2, body: marker.html, url: "web" })
        })
      )
      assert.strictEqual(script.count(), 1)
    })
  })

  resourceCase({
    name: "effectful list projection preserves issue and label order, omitted names, and state normalization",
    layer: GitHubIssue.layer,
    replies: [
      {
        status: 200,
        body: [
          raw,
          { ...raw, number: 2, state: "unexpected", labels: [{ name: undefined }, "second", { name: "third" }] }
        ]
      }
    ],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitHubIssue | Repo> {
      const service = yield* GitHubIssue
      const listed = yield* service.list()
      assert.deepStrictEqual(listed, [
        closedIssue,
        IssueInfo.make({
          number: 2,
          title: "Bug",
          state: "open",
          labels: ["second", "third"],
          url: "web",
          nodeId: "node"
        })
      ])
    })
  })

  let selectedReads = 0
  const selected = deliberatelyInvalid<IssueComment>({
    id: 2,
    html_url: "web",
    get body() {
      selectedReads += 1
      return selectedReads === 1 ? marker.html : {}
    }
  })
  it.layer(fixtureLayer([selected]), { timeout: "30 seconds" })((it) => {
    it.effect(
      "validates a selected body's second read in the typed channel",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, GitHubIssue | Repo> {
        const service = yield* GitHubIssue
        const result = yield* Effect.result(service.commentOnce(1, marker, "text"))
        assertFailure(failureOf(result), { kind: "Decode", operation: "GitHubIssue.commentOnce" })
        assert.strictEqual(selectedReads, 2)
      })
    )
  })
})

const TimelineRequest = S.fromJsonString(
  S.Struct({
    query: S.String,
    variables: S.Struct({ before: S.optionalKey(S.String) })
  })
).pipe(withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) })))

const PreviousTimelineRequest = S.fromJsonString(S.Struct({ variables: S.Struct({ before: S.String }) })).pipe(
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

interface TimelinePage {
  readonly page: number
  readonly matchingPage: number
}

const timeline = ({ page, matchingPage }: TimelinePage) => ({
  data: {
    repository: {
      issue: {
        timelineItems: {
          pageInfo: { hasPreviousPage: page === 1 || page === matchingPage, startCursor: `page-${page}` },
          nodes: A.makeBy(page === 1 ? 50 : 1, () => ({
            source: { __typename: "PullRequest", number: page === matchingPage ? 2 : 3 }
          }))
        }
      }
    }
  }
})

describe("GitHubIssue cross-reference pagination", () => {
  for (const matchingPage of [1, 2, 0]) {
    resourceCase({
      name: `walks previous timeline pages until ${matchingPage === 0 ? "exhaustion" : `a match on page ${matchingPage}`}`,
      layer: GitHubIssue.layer,
      replies: [
        { status: 200, body: timeline({ page: 1, matchingPage }) },
        { status: 200, body: timeline({ page: 2, matchingPage }) }
      ],
      use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, unknown, GitHubIssue | Repo> {
        const service = yield* GitHubIssue
        const referenced = yield* service.isCrossReferencedBy(1, 2)
        assert.strictEqual(referenced, matchingPage !== 0)
        assert.strictEqual(script.count(), matchingPage === 1 ? 1 : 2)
        const request = yield* TimelineRequest.decodeUnknownEffect(callAt(script, 0).body)
        assert.include(request.query, "itemTypes: CROSS_REFERENCED_EVENT")
        assert.include(request.query, "before: $before")
        assert.include(request.query, "pageInfo { hasPreviousPage startCursor }")
        assertTrue(P.isUndefined(request.variables.before))
        if (matchingPage !== 1) {
          const previous = yield* PreviousTimelineRequest.decodeUnknownEffect(callAt(script, 1).body)
          assert.strictEqual(previous.variables.before, "page-1")
        }
      })
    })
  }

  resourceCase({
    name: "stops when an empty timeline supplies no previous cursor",
    layer: GitHubIssue.layer,
    replies: [
      {
        status: 200,
        body: {
          data: {
            repository: {
              issue: {
                timelineItems: {
                  pageInfo: { hasPreviousPage: true, startCursor: null },
                  nodes: []
                }
              }
            }
          }
        }
      }
    ],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, unknown, GitHubIssue | Repo> {
      const service = yield* GitHubIssue
      const crossReferenced = yield* service.isCrossReferencedBy(1, 2)
      assertFalse(crossReferenced)
      assert.strictEqual(script.count(), 1)
    })
  })
})
