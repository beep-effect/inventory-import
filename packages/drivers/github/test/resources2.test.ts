import { assert, describe, it } from "@effect/vitest"
import {
  assertDefined,
  assertExitFailure,
  assertNone,
  assertSome,
  assertSuccess,
  assertTrue
} from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Latch from "effect/Latch"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestClock from "effect/testing/TestClock"

import { Attestation } from "@beep/github/Attestation"
import { Annotation, CheckRun, CheckRunOutput, CheckRunVerdict } from "@beep/github/CheckRun"
import type { CommitFile } from "@beep/github/GitHubCommit"
import { GitHubError } from "@beep/github/GitHubError"
import type { CommentOnceResult } from "@beep/github/GitHubIssue"
import { GitHubIssue } from "@beep/github/GitHubIssue"
import { GitHubRelease, ReleaseInfo } from "@beep/github/GitHubRelease"
import type { GitHubGraphQlError } from "@beep/github/GraphQL"
import { PullRequest, PullRequestInfo, UpsertedPullRequest } from "@beep/github/PullRequest"
import { CommentMarker, PullRequestComment } from "@beep/github/PullRequestComment"
import type { Repo } from "@beep/github/Repo"
import { PageOptions } from "@beep/github/Rest"
import type { WorkflowRunStatus } from "@beep/github/WorkflowDispatch"
import { WorkflowDispatch, WorkflowInfo } from "@beep/github/WorkflowDispatch"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import type { Reply } from "./support/fixtures.ts"
import { linkNext } from "./support/fixtures.ts"
import { callAt, resourceCase, runOverScript, sentBody, unstubbedMessage } from "./support/services.ts"

const SentCheckOutput = S.fromJsonString(
  S.Struct({
    conclusion: S.optionalKey(S.String),
    output: S.Struct({ title: S.String, summary: S.String })
  })
).pipe(withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) })))

const SentComment = S.fromJsonString(S.Struct({ body: S.String })).pipe(
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

const SentGraphQL = S.fromJsonString(S.Struct({ query: S.String, variables: S.Unknown })).pipe(
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

/** How many bytes `value` takes as UTF-8, the unit GitHub's check-run limits count. */
const utf8Length = (value: string): number => new TextEncoder().encode(value).byteLength

const replacements = (value: string): number => A.length(A.fromIterable(Str.matchAll(/�/g)(value)))

// Unicode scalar values only: a lone surrogate is not text a check run could carry.
const ScalarValue = S.Union([
  S.Int.check(S.isBetween({ minimum: 0, maximum: 0xd7ff })),
  S.Int.check(S.isBetween({ minimum: 0xe000, maximum: 0x10ffff }))
])
const budgetCrossingRunOptions = { arbitrary: { size: 40_000, runs: 50 }, timeout: 30_000 }

describe("CheckRunOutput byte budgeting", () => {
  it("leaves an output that fits alone", () => {
    const output = CheckRunOutput.make({ title: "t", summary: "short" })
    assert.strictEqual(output.truncated().summary, "short")
  })

  it("cuts a summary that exceeds the byte budget", () => {
    const output = CheckRunOutput.make({ title: "t", summary: Str.repeat(70_000)("a") })
    const cut = output.truncated().summary
    assert.isAtMost(utf8Length(cut), CheckRunOutput.LIMIT_BYTES)
    assertTrue(Str.endsWith(CheckRunOutput.NOTICE)(cut))
  })

  it("counts BYTES, not characters", () => {
    const summary = Str.repeat(30_000)("🦋")
    assert.isBelow(summary.length, CheckRunOutput.LIMIT_BYTES, "under the limit by characters")
    assert.isAbove(
      utf8Length(summary),
      CheckRunOutput.LIMIT_BYTES,
      "over it by bytes, which a character-count check would send for a 422"
    )
    const cut = CheckRunOutput.make({ title: "t", summary }).truncated().summary
    assert.isAtMost(utf8Length(cut), CheckRunOutput.LIMIT_BYTES)
  })

  it("leaves no broken code point behind", () => {
    const cut = CheckRunOutput.make({ title: "t", summary: Str.repeat(30_000)("🦋") }).truncated().summary
    assert.notInclude(Str.slice(0, -CheckRunOutput.NOTICE.length)(cut), "�")
  })

  it("preserves complete replacement characters at the byte boundary", () => {
    const budget = CheckRunOutput.LIMIT_BYTES - utf8Length(CheckRunOutput.NOTICE)
    const prefix = `${Str.repeat(budget - 6)("a")}��`
    const cut = CheckRunOutput.make({ title: "t", summary: prefix + Str.repeat(100)("b") }).truncated().summary
    assert.strictEqual(cut, prefix + CheckRunOutput.NOTICE)
    assert.strictEqual(utf8Length(cut), CheckRunOutput.LIMIT_BYTES)
  })

  it("removes only an incomplete trailing UTF-8 sequence", () => {
    const budget = CheckRunOutput.LIMIT_BYTES - utf8Length(CheckRunOutput.NOTICE)
    A.forEach(["é", "€", "🦋", "�"], (character) => {
      A.forEach(A.range(1, utf8Length(character) - 1), (included) => {
        const prefix = `${Str.repeat(budget - included - 3)("a")}�`
        const output = CheckRunOutput.make({ title: "t", summary: prefix + character + Str.repeat(100)("b") })
        const cut = output.truncated().summary
        assert.strictEqual(cut, prefix + CheckRunOutput.NOTICE)
        assert.isAtMost(utf8Length(cut), CheckRunOutput.LIMIT_BYTES)
      })
    })
  })

  it("caps text as well as summary", () => {
    const output = CheckRunOutput.make({ title: "t", summary: "s", text: Str.repeat(70_000)("b") })
    const text = output.truncated().text
    assertDefined(text)
    assert.isAtMost(utf8Length(text), CheckRunOutput.LIMIT_BYTES)
  })

  it("drops annotations past GitHub's per-request cap", () => {
    const annotations = A.makeBy(80, (index) =>
      Annotation.make({ path: `f${index}`, startLine: 1, endLine: 1, level: "warning", message: "m" })
    )
    const output = CheckRunOutput.make({ title: "t", summary: "s", annotations })
    assertSome(O.map(O.fromUndefinedOr(output.truncated().annotations), A.length), CheckRunOutput.MAX_ANNOTATIONS)
  })

  const binaryText = S.Array(ScalarValue)
    .check(S.isMaxLength(40_000))
    .pipe(
      Arbitrary.schema,
      Arbitrary.map((codePoints) =>
        A.join(
          A.map(codePoints, (codePoint) => String.fromCodePoint(codePoint)),
          ""
        )
      )
    )

  it.prop(
    "stays valid UTF-8 within budget for any input",
    [binaryText],
    ([summary]) => {
      const cut = CheckRunOutput.make({ title: "t", summary }).truncated().summary
      const withinBudget = utf8Length(cut) <= CheckRunOutput.LIMIT_BYTES
      const noNewDamage = replacements(cut) <= replacements(summary) + 1
      return withinBudget && noNewDamage
    },
    budgetCrossingRunOptions
  )
})

const CREATED_RUN: Reply = { status: 201, body: { id: 7, name: "n", status: "in_progress", html_url: "u" } }
const COMPLETED_RUN: Reply = { status: 200, body: { id: 7, name: "n", status: "completed", html_url: "u" } }

describe("CheckRun", () => {
  resourceCase({
    name: "sends a truncated output on the wire, not the raw one",
    layer: CheckRun.layer,
    replies: [{ status: 200, body: { id: 1, name: "n", status: "completed", html_url: "u" } }],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError | S.SchemaError, CheckRun | Repo> {
      const check = yield* CheckRun
      yield* check.update(1, CheckRunOutput.make({ title: "t", summary: Str.repeat(70_000)("x") }))
      const body = yield* SentCheckOutput.decodeUnknownEffect(callAt(script, 0).body)
      assert.isAtMost(utf8Length(body.output.summary), CheckRunOutput.LIMIT_BYTES)
    })
  })

  resourceCase({
    name: "withCheckRun completes the run on success",
    layer: CheckRun.layer,
    replies: [CREATED_RUN, COMPLETED_RUN],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError | S.SchemaError, CheckRun | Repo> {
      const check = yield* CheckRun
      const value = yield* check.withCheckRun("build", "sha", (id) => Effect.succeed(id * 2))
      assert.strictEqual(value, 14)
      const body = yield* sentBody(callAt(script, 1))
      assert.strictEqual(body["conclusion"], "success")
    })
  })

  resourceCase({
    name: "withCheckRun completes it as a failure and re-fails",
    layer: CheckRun.layer,
    replies: [CREATED_RUN, COMPLETED_RUN],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, S.SchemaError, CheckRun | Repo> {
      const check = yield* CheckRun
      const error = yield* Effect.flip(check.withCheckRun("build", "sha", () => Effect.fail("boom" as const)))
      assert.strictEqual(error, "boom")
      const body = yield* sentBody(callAt(script, 1))
      assert.strictEqual(body["conclusion"], "failure")
    })
  })

  resourceCase({
    name: "withCheckRun concludes as cancelled when `use` is interrupted",
    layer: CheckRun.layer,
    replies: [CREATED_RUN, COMPLETED_RUN],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, S.SchemaError, CheckRun | Repo> {
      const check = yield* CheckRun
      const openedInsideUse = yield* Latch.make()
      const fiber = yield* Effect.forkChild(
        check.withCheckRun("build", "sha", () => Effect.flatMap(openedInsideUse.open, () => Effect.never))
      )
      yield* openedInsideUse.await
      yield* Fiber.interrupt(fiber)
      assert.lengthOf(script.calls, 2, "the run was created, then concluded rather than left in_progress")
      const body = yield* sentBody(callAt(script, 1))
      assert.strictEqual(body["conclusion"], "cancelled")
      assert.strictEqual(body["status"], "completed")
    })
  })

  resourceCase({
    name: "an explicit conclusion replaces the success default",
    layer: CheckRun.layer,
    replies: [CREATED_RUN, COMPLETED_RUN],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError | S.SchemaError, CheckRun | Repo> {
      const check = yield* CheckRun
      const value = yield* check.withCheckRun("build", "sha", (id, conclude) =>
        conclude(CheckRunVerdict.make({ conclusion: "neutral" })).pipe(Effect.as(id * 2))
      )
      assert.strictEqual(value, 14, "`use`'s own value is untouched by concluding")
      assert.lengthOf(script.calls, 2, "concluded exactly once — recorded, then written by the finalizer")
      const body = yield* sentBody(callAt(script, 1))
      assert.strictEqual(body["conclusion"], "neutral")
    })
  })

  resourceCase({
    name: "an explicit conclusion carries its own output",
    layer: CheckRun.layer,
    replies: [CREATED_RUN, COMPLETED_RUN],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError | S.SchemaError, CheckRun | Repo> {
      const check = yield* CheckRun
      yield* check.withCheckRun("build", "sha", (_id, conclude) =>
        conclude(
          CheckRunVerdict.make({
            conclusion: "action_required",
            output: CheckRunOutput.make({ title: "Needs a maintainer", summary: "Two advisory warnings." })
          })
        )
      )
      const body = yield* SentCheckOutput.decodeUnknownEffect(callAt(script, 1).body)
      assert.strictEqual(body.conclusion, "action_required")
      assert.strictEqual(body.output.title, "Needs a maintainer")
      assert.strictEqual(body.output.summary, "Two advisory warnings.")
    })
  })

  resourceCase({
    name: "an explicit conclusion wins over the FAILURE default",
    layer: CheckRun.layer,
    replies: [CREATED_RUN, COMPLETED_RUN],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, S.SchemaError, CheckRun | Repo> {
      const check = yield* CheckRun
      const error = yield* Effect.flip(
        check.withCheckRun("build", "sha", (_id, conclude) =>
          Effect.flatMap(conclude(CheckRunVerdict.make({ conclusion: "skipped" })), () => Effect.fail("boom" as const))
        )
      )
      assert.strictEqual(error, "boom", "the failure still propagates")
      const body = yield* sentBody(callAt(script, 1))
      assert.strictEqual(body["conclusion"], "skipped")
    })
  })

  resourceCase({
    name: "an explicit conclusion wins over the CANCELLED default",
    layer: CheckRun.layer,
    replies: [CREATED_RUN, COMPLETED_RUN],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, S.SchemaError, CheckRun | Repo> {
      const check = yield* CheckRun
      const started = yield* Latch.make()
      const fiber = yield* Effect.forkChild(
        check.withCheckRun("build", "sha", (_id, conclude) =>
          conclude(CheckRunVerdict.make({ conclusion: "timed_out" })).pipe(
            Effect.andThen(started.open),
            Effect.andThen(Effect.never)
          )
        )
      )
      yield* started.await
      yield* Fiber.interrupt(fiber)
      const body = yield* sentBody(callAt(script, 1))
      assert.strictEqual(
        body["conclusion"],
        "timed_out",
        "the teardown interrupt does not overwrite a watchdog's timed_out"
      )
    })
  })

  resourceCase({
    name: "the last conclusion recorded is the one written",
    layer: CheckRun.layer,
    replies: [CREATED_RUN, COMPLETED_RUN],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError | S.SchemaError, CheckRun | Repo> {
      const check = yield* CheckRun
      yield* check.withCheckRun("build", "sha", (_id, conclude) =>
        Effect.flatMap(conclude(CheckRunVerdict.make({ conclusion: "neutral" })), () =>
          conclude(CheckRunVerdict.make({ conclusion: "failure" }))
        )
      )
      assert.lengthOf(script.calls, 2, "two conclude calls still produce ONE completion")
      const body = yield* sentBody(callAt(script, 1))
      assert.strictEqual(body["conclusion"], "failure")
    })
  })

  for (const completionStatus of [200, 422]) {
    const defect = GitHubError.decode("callback", { reason: "construction defect" })
    resourceCase({
      name: `a synchronous callback defect concludes the run and survives PATCH status ${completionStatus}`,
      layer: CheckRun.layer,
      replies: [CREATED_RUN, { status: completionStatus, body: COMPLETED_RUN.body }],
      use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, S.SchemaError, CheckRun | Repo> {
        const check = yield* CheckRun
        // Unwrapping an empty Option throws `defect`, so the callback throws while it is being called.
        const exit = yield* Effect.exit(
          check.withCheckRun("build", "sha", (): Effect.Effect<never> =>
            O.none<Effect.Effect<never>>().pipe(O.getOrThrowWith(() => defect))
          )
        )
        assertExitFailure(exit, Exit.match(exit, { onFailure: (cause) => cause, onSuccess: () => Cause.empty }))
        assert.lengthOf(exit.cause.reasons, 1)
        assertSuccess(Cause.findDefect(exit.cause), defect)
        assert.lengthOf(script.calls, 2)
        assert.strictEqual(callAt(script, 1).method, "PATCH")
        assert.strictEqual(callAt(script, 1).path, "/repos/acme/widget/check-runs/7")
        const body = yield* sentBody(callAt(script, 1))
        assert.strictEqual(body["status"], "completed")
        assert.strictEqual(body["conclusion"], "failure")
      })
    })
  }

  resourceCase({
    name: "a defect in `use` still concludes the run",
    layer: CheckRun.layer,
    replies: [CREATED_RUN, COMPLETED_RUN],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, S.SchemaError, CheckRun | Repo> {
      const check = yield* CheckRun
      const exit = yield* Effect.exit(
        check.withCheckRun("build", "sha", () => Effect.die(GitHubError.decode("use", { reason: "kaboom" })))
      )
      assertExitFailure(exit, Exit.match(exit, { onFailure: (cause) => cause, onSuccess: () => Cause.empty }))
      const body = yield* sentBody(callAt(script, 1))
      assert.strictEqual(body["conclusion"], "failure")
    })
  })
})

describe("CommentMarker", () => {
  it("renders an HTML comment nobody sees", () => {
    assert.strictEqual(CommentMarker.make({ namespace: "acme", key: "release" }).html, "<!-- acme:release -->")
  })

  it("matches only its own marker", () => {
    const marker = CommentMarker.make({ namespace: "acme", key: "release" })
    assertTrue(marker.matches("hello\n\n<!-- acme:release -->"))
    assert.isFalse(marker.matches("hello\n\n<!-- acme:other -->"))
  })

  it("needs no client, no layer and no vendor name baked into the library", () => {
    assert.strictEqual(CommentMarker.make({ namespace: "anyone", key: "k" }).html, "<!-- anyone:k -->")
  })
})

/** A comment as the comments routes answer it. */
interface CommentReply {
  readonly id: number
  readonly body: string
}

const comment = ({ id, body }: CommentReply) => ({ id, body, html_url: `https://x/${id}` })

describe("PullRequestComment", () => {
  const marker = CommentMarker.make({ namespace: "acme", key: "release" })

  resourceCase({
    name: "find PAGINATES, so a busy pull request does not lose the marker",
    layer: PullRequestComment.layer,
    replies: [
      {
        status: 200,
        body: [comment({ id: 1, body: "chatter" }), comment({ id: 2, body: "more" })],
        headers: linkNext("https://api.github.com/repositories/1/issues/5/comments?page=2")
      },
      { status: 200, body: [comment({ id: 3, body: `sticky\n\n${marker.html}` })] }
    ],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError, PullRequestComment | Repo> {
      const comments = yield* PullRequestComment
      const value = yield* comments.find(5, marker, {})
      assertSome(
        O.map(value, (found) => found.id),
        3
      )
      assert.strictEqual(script.count(), 2)
    })
  })

  resourceCase({
    name: "upsert posts when there is nothing marked yet",
    layer: PullRequestComment.layer,
    replies: [
      { status: 200, body: [] },
      { status: 201, body: comment({ id: 9, body: "x" }) }
    ],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<
      void,
      GitHubError | S.SchemaError,
      PullRequestComment | Repo
    > {
      const comments = yield* PullRequestComment
      yield* comments.upsert(5, marker, "the body")
      assert.strictEqual(callAt(script, 1).method, "POST")
      const sent = yield* SentComment.decodeUnknownEffect(callAt(script, 1).body)
      assert.include(sent.body, marker.html)
    })
  })

  resourceCase({
    name: "upsert edits the marked comment when there is one",
    layer: PullRequestComment.layer,
    replies: [
      { status: 200, body: [comment({ id: 9, body: `old\n\n${marker.html}` })] },
      { status: 200, body: comment({ id: 9, body: "new" }) }
    ],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError, PullRequestComment | Repo> {
      const comments = yield* PullRequestComment
      yield* comments.upsert(5, marker, "the body")
      assert.strictEqual(callAt(script, 1).method, "PATCH")
      assert.include(callAt(script, 1).path, "/issues/comments/9")
    })
  })
})

const pull = (number: number) => ({
  number,
  node_id: `PR_${number}`,
  html_url: `https://x/${number}`,
  title: `pr ${number}`,
  state: "open",
  head: { ref: "feature", sha: "feature-sha" },
  base: { ref: "main", sha: "base-sha" },
  draft: false,
  merged: false,
  merged_at: null
})

const INFO = PullRequestInfo.make({
  number: 3,
  nodeId: "PR_3",
  url: "https://x/3",
  title: "t",
  state: "open",
  head: "feature",
  headSha: "feature-sha",
  base: "main",
  baseSha: "base-sha",
  draft: false,
  merged: false,
  mergedAt: O.none()
})

describe("PullRequest reads", () => {
  resourceCase({
    name: "listAssociatedWithCommit answers the question it is named for",
    layer: PullRequest.layer,
    replies: [{ status: 200, body: [{ ...pull(12), merged_at: "2026-01-01T00:00:00Z", state: "closed" }] }],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError, PullRequest | Repo> {
      const pulls = yield* PullRequest
      const value = yield* pulls.listAssociatedWithCommit("abc123", {})
      assert.deepStrictEqual(
        A.map(value, (found) => [found.number, O.isSome(found.mergedAt)]),
        [[12, true]]
      )
      assert.include(callAt(script, 0).path, "/commits/abc123/pulls")
    })
  })

  resourceCase({
    name: "carries the prior description, the input that marker-based body management reads",
    layer: PullRequest.layer,
    replies: [
      { status: 200, body: { ...pull(4), body: "prior description" } },
      { status: 200, body: [{ ...pull(4), body: "prior description" }] }
    ],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, PullRequest | Repo> {
      const pulls = yield* PullRequest
      const value = yield* pulls.get(4)
      assert.strictEqual(value.body, "prior description")
      const listed = yield* pulls.list()
      assert.deepStrictEqual(
        A.map(listed, (found) => found.body),
        ["prior description"],
        "list shares the projection"
      )
    })
  })

  resourceCase({
    name: "a null description projects as absent, not as a value",
    layer: PullRequest.layer,
    replies: [{ status: 200, body: { ...pull(5), body: null } }],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, PullRequest | Repo> {
      const pulls = yield* PullRequest
      const value = yield* pulls.get(5)
      assert.isUndefined(
        value.body,
        "GitHub sends body: null, and the projection omits the key rather than inventing one"
      )
    })
  })

  resourceCase({
    name: "mergedAt is none for an open pull request",
    layer: PullRequest.layer,
    replies: [{ status: 200, body: pull(1) }],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, PullRequest | Repo> {
      const pulls = yield* PullRequest
      const value = yield* pulls.get(1)
      assertNone(value.mergedAt)
      assert.isFalse(value.merged)
    })
  })

  resourceCase({
    name: "carries the head and base shas alongside the branch names",
    layer: PullRequest.layer,
    replies: [{ status: 200, body: pull(9) }],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, PullRequest | Repo> {
      const pulls = yield* PullRequest
      const value = yield* pulls.get(9)
      assert.strictEqual(value.head, "feature")
      assert.strictEqual(value.headSha, "feature-sha")
      assert.strictEqual(value.base, "main")
      assert.strictEqual(value.baseSha, "base-sha", "base.sha answers which commit the branch came from")
    })
  })

  resourceCase({
    name: "listFiles carries the status, not the path alone",
    layer: PullRequest.layer,
    replies: [
      {
        status: 200,
        body: [
          { filename: "a.txt", status: "modified", additions: 1, deletions: 2 },
          { filename: "new.txt", status: "renamed", additions: 0, deletions: 0, previous_filename: "old.txt" }
        ]
      }
    ],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError, PullRequest | Repo> {
      const pulls = yield* PullRequest
      const value = yield* pulls.listFiles(7, {})
      assert.deepStrictEqual(
        A.map(value, (changed) => [changed.path, changed.status, changed.previousPath]),
        [
          ["a.txt", "modified", undefined],
          ["new.txt", "renamed", "old.txt"]
        ],
        "the endpoint answers the diff-entry shape of the single-commit read"
      )
      assert.include(callAt(script, 0).path, "/pulls/7/files")
    })
  })

  resourceCase({
    name: "listFiles rejects an unknown file status through GitHubError",
    layer: PullRequest.layer,
    replies: [{ status: 200, body: [{ filename: "a.txt", status: "future_status", additions: 1, deletions: 0 }] }],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, ReadonlyArray<CommitFile>, PullRequest | Repo> {
      const pulls = yield* PullRequest
      const value = yield* Effect.flip(pulls.listFiles(7, {}))
      assert.instanceOf(value, GitHubError)
      assert.strictEqual(value.kind, "Decode")
      assert.strictEqual(value.operation, "PullRequest.listFiles")
      assert.isDefined(value.cause)
    })
  })
})

describe("PullRequest writes", () => {
  resourceCase({
    name: "upsert opens one when none is open",
    layer: PullRequest.layer,
    replies: [
      { status: 200, body: [] },
      { status: 201, body: pull(3) }
    ],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError, PullRequest | Repo> {
      const pulls = yield* PullRequest
      const value = yield* pulls.upsert({ title: "t", head: "feature", base: "main" })
      assertTrue(value.created)
      assert.strictEqual(callAt(script, 1).method, "POST")
    })
  })

  resourceCase({
    name: "upsert updates the open one when there is one",
    layer: PullRequest.layer,
    replies: [
      { status: 200, body: [pull(3)] },
      { status: 200, body: { ...pull(3), title: "t2" } }
    ],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError, PullRequest | Repo> {
      const pulls = yield* PullRequest
      const value = yield* pulls.upsert({ title: "t2", head: "feature", base: "main" })
      assert.isFalse(value.created)
      assert.strictEqual(callAt(script, 1).method, "PATCH")
    })
  })

  resourceCase({
    name: "upsert returns schema-valid plain objects for create and update",
    layer: PullRequest.layer,
    replies: [
      { status: 200, body: [] },
      { status: 201, body: pull(3) },
      { status: 200, body: [pull(3)] },
      { status: 200, body: { ...pull(3), title: "t2" } }
    ],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, PullRequest | Repo> {
      const pulls = yield* PullRequest
      const created = yield* pulls.upsert({ title: "t", head: "feature", base: "main" })
      const updated = yield* pulls.upsert({ title: "t2", head: "feature", base: "main" })
      assert.deepStrictEqual(created, UpsertedPullRequest.make({ pullRequest: created.pullRequest, created: true }))
      assert.deepStrictEqual(updated, UpsertedPullRequest.make({ pullRequest: updated.pullRequest, created: false }))
      assert.strictEqual(created.pullRequest.number, 3)
      assert.strictEqual(updated.pullRequest.title, "t2")
    })
  })

  resourceCase({
    name: "upsert qualifies the head branch with the owner",
    layer: PullRequest.layer,
    replies: [
      { status: 200, body: [] },
      { status: 201, body: pull(3) }
    ],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError, PullRequest | Repo> {
      const pulls = yield* PullRequest
      yield* pulls.upsert({ title: "t", head: "feature", base: "main" })
      assert.strictEqual(script.queryOf(0).get("head"), "acme:feature")
    })
  })

  resourceCase({
    name: "setAutoMerge is its own call, carrying the GraphQL merge method",
    layer: PullRequest.layer,
    replies: [{ status: 200, body: { data: {} } }],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<
      void,
      GitHubGraphQlError | S.SchemaError,
      PullRequest | Repo
    > {
      const pulls = yield* PullRequest
      yield* pulls.setAutoMerge(INFO, "squash")
      const body = yield* SentGraphQL.decodeUnknownEffect(callAt(script, 0).body)
      assert.include(body.query, "enablePullRequestAutoMerge")
      assert.deepStrictEqual(
        body.variables,
        { pullRequestId: "PR_3", mergeMethod: "SQUASH" },
        "GraphQL spells merge methods in capitals; REST does not"
      )
    })
  })

  resourceCase({
    name: "setAutoMerge Off sends the disable mutation",
    layer: PullRequest.layer,
    replies: [{ status: 200, body: { data: {} } }],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<
      void,
      GitHubGraphQlError | S.SchemaError,
      PullRequest | Repo
    > {
      const pulls = yield* PullRequest
      yield* pulls.setAutoMerge(INFO, "Off")
      const body = yield* SentGraphQL.decodeUnknownEffect(callAt(script, 0).body)
      assert.include(body.query, "disablePullRequestAutoMerge")
      assert.deepStrictEqual(body.variables, { pullRequestId: "PR_3" })
    })
  })

  resourceCase({
    name: "a create that succeeds is not failed by auto-merge",
    layer: PullRequest.layer,
    replies: [{ status: 201, body: pull(4) }],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, PullRequest | Repo> {
      const pulls = yield* PullRequest
      const value = yield* pulls.create({ title: "t", head: "feature", base: "main" })
      assert.strictEqual(value.number, 4)
    })
  })
})

const ISSUE = {
  number: 169,
  title: "close me",
  state: "open",
  labels: ["release", { name: "bug" }],
  html_url: "https://x/169",
  node_id: "I_169"
}

const PINNED_API_VERSION = "2026-03-10"

describe("GitHubIssue REST", () => {
  resourceCase({
    name: "close sends state, state_reason and the pinned api-version",
    layer: GitHubIssue.layer,
    replies: [{ status: 200, body: { ...ISSUE, state: "closed" } }],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError | S.SchemaError, GitHubIssue | Repo> {
      const issues = yield* GitHubIssue
      yield* issues.close(169, { reason: "not_planned" })
      const call = callAt(script, 0)
      assert.strictEqual(call.method, "PATCH")
      assert.strictEqual(call.path, "/repos/acme/widget/issues/169")
      assert.strictEqual(
        call.headers["x-github-api-version"],
        PINNED_API_VERSION,
        "the default 2022-11-28 version draws a Deprecation header that octokit prints"
      )
      const body = yield* sentBody(call)
      assert.strictEqual(body["state"], "closed")
      assert.strictEqual(body["state_reason"], "not_planned")
    })
  })

  resourceCase({
    name: "close without a reason leaves state_reason out of the body",
    layer: GitHubIssue.layer,
    replies: [{ status: 200, body: { ...ISSUE, state: "closed" } }],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError | S.SchemaError, GitHubIssue | Repo> {
      const issues = yield* GitHubIssue
      yield* issues.close(169, {})
      const body = yield* sentBody(callAt(script, 0))
      assert.strictEqual(body["state"], "closed")
      assert.notProperty(body, "state_reason")
      assert.notProperty(body, "headers", "the version header does not leak into the body as a parameter")
    })
  })

  resourceCase({
    name: "get pins the api-version and normalizes the label union",
    layer: GitHubIssue.layer,
    replies: [{ status: 200, body: ISSUE }],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError, GitHubIssue | Repo> {
      const issues = yield* GitHubIssue
      const value = yield* issues.get(169)
      assert.strictEqual(callAt(script, 0).headers["x-github-api-version"], PINNED_API_VERSION)
      assert.deepStrictEqual(value.labels, ["release", "bug"])
      assert.strictEqual(value.nodeId, "I_169")
    })
  })

  resourceCase({
    name: "comment pins the api-version and returns the new comment id",
    layer: GitHubIssue.layer,
    replies: [{ status: 201, body: { id: 77 } }],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError | S.SchemaError, GitHubIssue | Repo> {
      const issues = yield* GitHubIssue
      const value = yield* issues.comment(169, "done")
      assert.strictEqual(value, 77)
      const call = callAt(script, 0)
      assert.strictEqual(call.method, "POST")
      assert.strictEqual(call.path, "/repos/acme/widget/issues/169/comments")
      assert.strictEqual(call.headers["x-github-api-version"], PINNED_API_VERSION)
      const body = yield* sentBody(call)
      assert.strictEqual(body["body"], "done")
    })
  })

  resourceCase({
    name: "list pins the api-version and forwards its page options",
    layer: GitHubIssue.layer,
    replies: [{ status: 200, body: [ISSUE] }],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError, GitHubIssue | Repo> {
      const issues = yield* GitHubIssue
      const value = yield* issues.list({
        state: "open",
        labels: ["release", "bug"],
        page: PageOptions.make({ perPage: 5 })
      })
      assert.lengthOf(value, 1)
      assert.strictEqual(callAt(script, 0).headers["x-github-api-version"], PINNED_API_VERSION)
      assert.strictEqual(script.queryOf(0).get("per_page"), "5")
      assert.strictEqual(script.queryOf(0).get("state"), "open")
      assert.strictEqual(script.queryOf(0).get("labels"), "release,bug")
      assert.isNull(script.queryOf(0).get("headers"), "the header rides as a header, not as a query parameter")
    })
  })
})

describe("GitHubIssue.commentOnce", () => {
  const marker = CommentMarker.make({ namespace: "acme", key: "once" })

  resourceCase({
    name: "skips when the marker is already there — even on a later page",
    layer: GitHubIssue.layer,
    replies: [
      {
        status: 200,
        body: [comment({ id: 1, body: "chatter" }), comment({ id: 2, body: "more chatter" })],
        headers: linkNext("https://api.github.com/repositories/1/issues/5/comments?page=2")
      },
      { status: 200, body: [comment({ id: 3, body: `already said\n\n${marker.html}` })] }
    ],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError, GitHubIssue | Repo> {
      const issues = yield* GitHubIssue
      const value = yield* issues.commentOnce(5, marker, "the body")
      assert.isFalse(value.wrote, "found on page two, where a single-page read would post a duplicate")
      assert.strictEqual(value.comment.id, 3)
      assert.strictEqual(script.count(), 2)
      assert.deepStrictEqual(
        A.map(script.calls, (call) => call.method),
        ["GET", "GET"],
        "create-or-skip, never edit"
      )
    })
  })

  resourceCase({
    name: "creates with the marker appended exactly as upsert formats it",
    layer: GitHubIssue.layer,
    replies: [
      { status: 200, body: [comment({ id: 1, body: "unrelated chatter" })] },
      { status: 201, body: comment({ id: 9, body: `the body\n\n${marker.html}` }) }
    ],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError | S.SchemaError, GitHubIssue | Repo> {
      const issues = yield* GitHubIssue
      const value = yield* issues.commentOnce(5, marker, "the body")
      assertTrue(value.wrote)
      assert.strictEqual(value.comment.id, 9)
      const post = callAt(script, 1)
      assert.strictEqual(post.method, "POST")
      assert.strictEqual(post.path, "/repos/acme/widget/issues/5/comments")
      const sent = yield* sentBody(post)
      assert.strictEqual(
        sent["body"],
        `the body\n\n${marker.html}`,
        "the upsert spelling, so each member finds the other's marker"
      )
      assert.deepStrictEqual(
        A.map(script.calls, (call) => call.headers["x-github-api-version"]),
        [PINNED_API_VERSION, PINNED_API_VERSION],
        "the pinned version rides on read and write"
      )
    })
  })

  resourceCase({
    name: "passes the client's GitHubError through untouched",
    layer: GitHubIssue.layer,
    replies: [{ status: 404, body: { message: "Not Found" } }],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, CommentOnceResult, GitHubIssue | Repo> {
      const issues = yield* GitHubIssue
      const error = yield* Effect.flip(issues.commentOnce(5, marker, "the body"))
      assert.strictEqual(error.kind, "NotFound")
    })
  })

  it.effect(
    "makeTest dies loudly on the unstubbed member, naming it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Exit.Exit<CommentOnceResult, GitHubError> | S.SchemaError> {
      const message = yield* GitHubIssue.makeTest().commentOnce(1, marker, "x").pipe(unstubbedMessage)
      assert.match(message, /commentOnce\(\) was called but not stubbed/)
    })
  )
})

const issueNode = (number: number) => ({
  id: `I_${number}`,
  number,
  title: `issue ${number}`,
  state: "OPEN",
  url: `https://x/${number}`
})

const crossReference = (number: number) => ({
  data: {
    repository: {
      issue: { timelineItems: { nodes: [{ source: { __typename: "PullRequest", number } }] } }
    }
  }
})

describe("GitHubIssue GraphQL documents", () => {
  resourceCase({
    name: "linkedIssues distinguishes human links from inferred ones",
    layer: GitHubIssue.layer,
    replies: [
      {
        status: 200,
        body: {
          data: {
            repository: {
              pullRequest: {
                allLinked: { nodes: [issueNode(1), issueNode(2)] },
                manuallyLinked: { nodes: [issueNode(2)] }
              }
            }
          }
        }
      }
    ],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubGraphQlError, GitHubIssue | Repo> {
      const issues = yield* GitHubIssue
      const value = yield* issues.linkedIssues(7)
      assert.deepStrictEqual(
        A.map(value, (issue) => [issue.number, issue.userLinked]),
        [
          [1, false],
          [2, true]
        ],
        "userLinked is the field the owned document exists for"
      )
    })
  })

  resourceCase({
    name: "isCrossReferencedBy is the idempotence guard",
    layer: GitHubIssue.layer,
    replies: [
      { status: 200, body: crossReference(42) },
      { status: 200, body: crossReference(41) }
    ],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubGraphQlError, GitHubIssue | Repo> {
      const issues = yield* GitHubIssue
      const value = yield* issues.isCrossReferencedBy(1, 42)
      assertTrue(value)
      const other = yield* issues.isCrossReferencedBy(1, 42)
      assert.isFalse(other)
    })
  })
})

const RELEASE = {
  id: 5,
  tag_name: "v1.0.0",
  name: null,
  body: null,
  draft: false,
  prerelease: false,
  html_url: "https://x/5",
  upload_url: "https://uploads.github.com/x{?name,label}"
}

const RELEASE_INFO = ReleaseInfo.make({
  id: 5,
  tag: "v1.0.0",
  name: "",
  body: "",
  draft: false,
  prerelease: false,
  url: "https://x/5",
  uploadUrl: "https://uploads.github.com/x"
})

const UPLOADED: Reply = {
  status: 201,
  body: { id: 9, name: "app.zip", browser_download_url: "https://d/9", size: 12 }
}

describe("GitHubRelease", () => {
  resourceCase({
    name: "coalesces GitHub's nulls for name and body",
    layer: GitHubRelease.layer,
    replies: [{ status: 200, body: RELEASE }],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitHubRelease | Repo> {
      const releases = yield* GitHubRelease
      const value = yield* releases.getByTag("v1.0.0")
      assert.strictEqual(value.name, "")
      assert.strictEqual(value.body, "")
    })
  })

  resourceCase({
    name: "getByTagOption reads absence as none",
    layer: GitHubRelease.layer,
    replies: [{ status: 404, body: { message: "Not Found" } }],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitHubRelease | Repo> {
      const releases = yield* GitHubRelease
      const value = yield* releases.getByTagOption("v9.9.9")
      assertNone(value)
    })
  })

  resourceCase({
    name: "uploadAsset goes to the uploads host with a content type",
    layer: GitHubRelease.layer,
    replies: [UPLOADED],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError, GitHubRelease | Repo> {
      const releases = yield* GitHubRelease
      const value = yield* releases.uploadAsset(RELEASE_INFO, {
        name: "app.zip",
        data: "bytes",
        contentType: "application/zip"
      })
      assert.strictEqual(value.id, 9)
      assert.include(callAt(script, 0).url, "uploads.github.com")
      assert.strictEqual(callAt(script, 0).headers["content-type"], "application/zip")
      assert.strictEqual(
        script.queryOf(0).get("name"),
        "app.zip",
        "the route is outside the generated map, so octokit drops a name passed only as a parameter"
      )
      assert.isFalse(script.queryOf(0).has("label"))
      assert.notInclude(callAt(script, 0).url, "&")
    })
  })

  resourceCase({
    name: "uploadAsset carries an optional display label as a second query parameter",
    layer: GitHubRelease.layer,
    replies: [UPLOADED],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError, GitHubRelease | Repo> {
      const releases = yield* GitHubRelease
      yield* releases.uploadAsset(RELEASE_INFO, {
        name: "app.zip",
        data: "bytes",
        contentType: "application/zip",
        label: "Tarball (npm)"
      })
      assert.strictEqual(script.queryOf(0).get("name"), "app.zip")
      assert.strictEqual(script.queryOf(0).get("label"), "Tarball (npm)")
    })
  })

  resourceCase({
    name: "listAssets forwards the caller's page budget",
    layer: GitHubRelease.layer,
    replies: [{ status: 200, body: [] }],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError, GitHubRelease | Repo> {
      const releases = yield* GitHubRelease
      yield* releases.listAssets(5, { page: PageOptions.make({ perPage: 7 }) })
      assert.strictEqual(script.queryOf(0).get("per_page"), "7")
    })
  })
})

/** A workflow run as the runs routes answer it: its status, and its conclusion once it has one. */
interface RunState {
  readonly status: string
  readonly conclusion?: string
}

const runBody = (state: RunState) => ({
  id: 1,
  html_url: "https://x/1",
  path: ".github/workflows/ci.yml",
  ...state
})

const run = (state: RunState): Reply => ({ status: 200, body: runBody(state) })

const runs = (status: string): Reply => ({
  status: 200,
  body: { workflow_runs: [runBody({ status })], total_count: 1 }
})

describe("WorkflowDispatch", () => {
  it.effect(
    "polls until the run finishes, with no sentinel error",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const fiber = yield* runOverScript({
        service: WorkflowDispatch.layer,
        replies: [
          { status: 204 },
          runs("queued"),
          run({ status: "in_progress" }),
          run({ status: "completed", conclusion: "success" })
        ],
        effect: Effect.flatMap(WorkflowDispatch, (workflows) =>
          workflows.dispatchAndWait("ci.yml", "main", {
            poll: { interval: Duration.seconds(1), timeout: Duration.seconds(30) }
          })
        )
      }).pipe(Effect.forkChild)
      yield* TestClock.adjust(Duration.seconds(10))
      const { value: status, script } = yield* Fiber.join(fiber)
      assert.strictEqual(status.conclusion, "success")
      assertTrue(status.isDone)
      assert.isAtLeast(script.count(), 4)
      assert.strictEqual(callAt(script, 1).path, "/repos/acme/widget/actions/workflows/ci.yml/runs")
      assert.strictEqual(callAt(script, 2).path, "/repos/acme/widget/actions/runs/1")
      assert.strictEqual(callAt(script, 3).path, "/repos/acme/widget/actions/runs/1")
    }),
    { timeout: 30_000 }
  )

  it.effect(
    "fails typed when the run never finishes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, WorkflowRunStatus> {
      const fiber = yield* runOverScript({
        service: WorkflowDispatch.layer,
        replies: [{ status: 204 }, runs("in_progress"), run({ status: "in_progress" })],
        effect: Effect.flatMap(WorkflowDispatch, (workflows) =>
          workflows
            .dispatchAndWait("ci.yml", "main", {
              poll: { interval: Duration.seconds(1), timeout: Duration.seconds(3) }
            })
            .pipe(Effect.flip)
        )
      }).pipe(Effect.forkChild)
      yield* TestClock.adjust(Duration.seconds(30))
      const { value: error, script } = yield* Fiber.join(fiber)
      assert.strictEqual(error.kind, "Rejected")
      assert.include(error.reason, "did not finish")
      assert.strictEqual(error.status, 408)
      assert.strictEqual(callAt(script, 1).path, "/repos/acme/widget/actions/workflows/ci.yml/runs")
      assert.strictEqual(callAt(script, 2).path, "/repos/acme/widget/actions/runs/1")
    }),
    { timeout: 30_000 }
  )
})

const workflowsBody = (workflows: ReadonlyArray<R.ReadonlyRecord<string, unknown>>): Reply => ({
  status: 200,
  body: { total_count: A.length(workflows), workflows }
})

describe("WorkflowDispatch.list", () => {
  resourceCase({
    name: "reports every workflow, including disabled ones, without interpreting state",
    layer: WorkflowDispatch.layer,
    replies: [
      workflowsBody([
        { id: 1, name: "CI", path: ".github/workflows/ci.yml", state: "active" },
        { id: 2, name: "Old", path: ".github/workflows/old.yml", state: "disabled_manually" }
      ])
    ],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError, WorkflowDispatch | Repo> {
      const dispatch = yield* WorkflowDispatch
      const workflows = yield* dispatch.list
      assert.deepStrictEqual(workflows, [
        WorkflowInfo.make({ id: 1, name: "CI", path: ".github/workflows/ci.yml", state: "active" }),
        WorkflowInfo.make({ id: 2, name: "Old", path: ".github/workflows/old.yml", state: "disabled_manually" })
      ])
      assert.include(callAt(script, 0).url, "/actions/workflows")
    })
  })

  resourceCase({
    name: "a repository with no workflows is an empty array, not a failure",
    layer: WorkflowDispatch.layer,
    replies: [workflowsBody([])],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, WorkflowDispatch | Repo> {
      const dispatch = yield* WorkflowDispatch
      const workflows = yield* dispatch.list
      assert.lengthOf(workflows, 0)
    })
  })
})

describe("Attestation", () => {
  resourceCase({
    name: "pins the api version on every call",
    layer: Attestation.layer,
    replies: [{ status: 201, body: { id: 3 } }],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError, Attestation | Repo> {
      const attestations = yield* Attestation
      yield* attestations.upload({ dsseEnvelope: {} })
      assert.strictEqual(callAt(script, 0).headers["x-github-api-version"], "2026-03-10")
    })
  })

  resourceCase({
    name: "reads a 404 as no attestations",
    layer: Attestation.layer,
    replies: [{ status: 404, body: { message: "Not Found" } }],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, Attestation | Repo> {
      const attestations = yield* Attestation
      const value = yield* attestations.listForSubject("abc", {})
      assert.deepStrictEqual(value, [])
    })
  })

  resourceCase({
    name: "reads a 422 as no attestations too",
    layer: Attestation.layer,
    replies: [{ status: 422, body: { message: "Validation Failed" } }],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, Attestation | Repo> {
      const attestations = yield* Attestation
      const value = yield* attestations.listForSubject("abc", {})
      assert.deepStrictEqual(value, [], "GitHub answers an unseen digest with a 404 or a 422 depending on path")
    })
  })

  resourceCase({
    name: "prefixes a bare hex digest",
    layer: Attestation.layer,
    replies: [{ status: 200, body: { attestations: [] } }],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError, Attestation | Repo> {
      const attestations = yield* Attestation
      yield* attestations.listForSubject("deadbeef", {})
      assert.include(callAt(script, 0).path, "sha256:deadbeef")
    })
  })

  resourceCase({
    name: "projects entries to url and predicate type",
    layer: Attestation.layer,
    replies: [
      {
        status: 200,
        body: {
          attestations: [{ id: 1, bundle_url: "https://b/1", predicate_type: "https://slsa.dev/provenance/v1" }]
        }
      }
    ],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, Attestation | Repo> {
      const attestations = yield* Attestation
      const value = yield* attestations.listForSubject("sha256:abc", {})
      assert.deepStrictEqual(
        A.map(value, (entry) => [entry.url, entry.predicateType]),
        [["https://b/1", "https://slsa.dev/provenance/v1"]]
      )
    })
  })
})
