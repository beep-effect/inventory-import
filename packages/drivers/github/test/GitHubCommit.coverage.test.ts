import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import type * as R from "effect/Record"
import * as Str from "effect/String"

import { CommitComparison, CommitSummary, GitHubCommit } from "@beep/github/GitHubCommit"
import type { GitHubError } from "@beep/github/GitHubError"
import { Repo, RepoRef } from "@beep/github/Repo"
import { PageOptions } from "@beep/github/Rest"

import type { ScriptedFetch } from "./support/fixtures.ts"
import { defectMessage } from "./support/fixtures.ts"
import { assertFailsWith, resourceCase } from "./support/services.ts"

const STUB_REPO = RepoRef.make({ owner: "o", repo: "r" })
const summary = CommitSummary.make({ sha: "c", message: "", author: "Unknown", url: "u", parents: [] })
const comparison = CommitComparison.make({ status: "identical", aheadBy: 0, behindBy: 0, commits: [], files: [] })
const rawCommit = (extra: R.ReadonlyRecord<string, unknown>): R.ReadonlyRecord<string, unknown> => ({
  sha: "c",
  html_url: "u",
  commit: { message: "" },
  parents: [],
  ...extra
})

for (const [name, invalid] of [
  ["message", rawCommit({ commit: { message: 42 } })],
  ["login", rawCommit({ author: { login: null } })],
  ["missing commit", { sha: "c", html_url: "u", parents: [] }],
  ["null commit", rawCommit({ commit: null })],
  ["parent sha", rawCommit({ parents: [{ sha: null }] })]
] as const) {
  resourceCase({
    name: `returns typed get/list/compare decode failures for invalid ${name}`,
    layer: GitHubCommit.layer,
    replies: [
      { status: 200, body: invalid },
      { status: 200, body: [rawCommit({}), invalid] },
      { status: 200, body: { status: "ahead", ahead_by: 1, behind_by: 0, commits: [rawCommit({}), invalid] } }
    ],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitHubCommit | Repo> {
      const service = yield* GitHubCommit
      yield* assertFailsWith({ effect: service.get("c"), kind: "Decode", operation: "GitHubCommit.get" })
      yield* assertFailsWith({ effect: service.list(), kind: "Decode", operation: "GitHubCommit.list" })
      yield* assertFailsWith({ effect: service.compare("a", "b"), kind: "Decode", operation: "GitHubCommit.compare" })
    })
  })
}

for (const [field, value] of [
  ["status", "unknown"],
  ["ahead_by", 1.5],
  ["behind_by", 1.5],
  ["commits", null],
  ["files", [null]]
] as const) {
  resourceCase({
    name: `returns a typed comparison decode failure for invalid ${field}`,
    layer: GitHubCommit.layer,
    replies: [{ status: 200, body: { status: "identical", ahead_by: 0, behind_by: 0, commits: [], [field]: value } }],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitHubCommit | Repo> {
      const service = yield* GitHubCommit
      yield* assertFailsWith({ effect: service.compare("a", "b"), kind: "Decode", operation: "GitHubCommit.compare" })
    })
  })
}

describe("GitHubCommit coverage", () => {
  for (const { name, message, subject } of [
    { name: "empty", message: "", subject: "" },
    { name: "without a newline", message: "  subject  ", subject: "  subject  " },
    { name: "multiline", message: "subject\n\nbody\nmore body", subject: "subject" },
    { name: "with a long body", message: `subject\n${Str.repeat(200_000)("body\n")}`, subject: "subject" }
  ]) {
    it.effect(`extracts the first line of a message ${name}`, () =>
      Effect.sync(() => {
        const commit = CommitSummary.make({ sha: "c", message, author: "Unknown", url: "u", parents: [] })
        assert.strictEqual(commit.subject, subject)
        assert.strictEqual(commit.message, message)
      })
    )
  }

  it.effect(
    "unstubbed members name the missing override when they run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const commits = GitHubCommit.makeTest()
      const get = yield* commits.get("c").pipe(Repo.provide(STUB_REPO), defectMessage)
      assert.match(get, /get\(\) was called but not stubbed/)
      const list = yield* commits.list().pipe(Repo.provide(STUB_REPO), defectMessage)
      assert.match(list, /list\(\) was called but not stubbed/)
      const compare = yield* commits.compare("a", "b").pipe(Repo.provide(STUB_REPO), defectMessage)
      assert.match(compare, /compare\(\) was called but not stubbed/)
      const changedFiles = yield* commits.changedFiles("c", {}).pipe(Repo.provide(STUB_REPO), defectMessage)
      assert.match(changedFiles, /changedFiles\(\) was called but not stubbed/)
      assert.strictEqual(summary.subject, "")
    })
  )

  it.layer(
    Layer.merge(
      GitHubCommit.layerTest({
        get: () => Effect.succeed(summary),
        list: () => Effect.succeed([summary]),
        compare: dual(2, (_base: string, _head: string) => Effect.succeed(comparison)),
        changedFiles: dual(2, (_ref: string, _options: unknown) => Effect.succeed([]))
      }),
      Repo.layer(STUB_REPO)
    ),
    { timeout: "30 seconds" }
  )((it) => {
    it.effect(
      "test layer preserves every override",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitHubCommit | Repo> {
        const commits = yield* GitHubCommit
        const got = yield* commits.get("c")
        assert.strictEqual(got, summary)
        const listed = yield* commits.list()
        assert.deepStrictEqual(listed, [summary])
        const compared = yield* commits.compare("a", "b")
        assert.strictEqual(compared, comparison)
        const changedFiles = yield* commits.changedFiles("c", {})
        assert.deepStrictEqual(changedFiles, [])
      })
    )
  })

  it.layer(GitHubCommit.layerTest(), { timeout: "30 seconds" })((it) => {
    it.effect(
      "default test layer leaves reads unstubbed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, GitHubCommit> {
        const commits = yield* GitHubCommit
        const list = yield* commits.list().pipe(Repo.provide(STUB_REPO), defectMessage)
        assert.match(list, /list/)
      })
    )
  })

  resourceCase({
    name: "lists optional filters, defaults absent author data, and ends absent file pages",
    layer: GitHubCommit.layer,
    replies: [
      {
        status: 200,
        body: [rawCommit({}), rawCommit({ author: null, commit: { message: "subject\nbody", author: { name: null } } })]
      },
      {
        status: 200,
        body: [rawCommit({ author: { login: "ada" }, commit: { message: "s", author: { name: "Ada" } } })]
      },
      { status: 200, body: [rawCommit({})] },
      { status: 200, body: { status: "identical", ahead_by: 0, behind_by: 0, commits: [rawCommit({})] } },
      { status: 200, body: rawCommit({}) },
      {
        status: 200,
        body: rawCommit({ files: [{ filename: "a", status: "modified", additions: 1, deletions: 0 }] })
      },
      { status: 200, body: rawCommit({ files: [] }) }
    ],
    use: Effect.fnUntraced(function* (script: ScriptedFetch): Effect.fn.Return<void, GitHubError, GitHubCommit | Repo> {
      const commits = yield* GitHubCommit
      const listed = yield* commits.list()
      assert.deepStrictEqual(
        A.map(listed, (commit) => commit.author),
        ["Unknown", "Unknown"]
      )
      assert.deepStrictEqual(
        A.map(listed, (commit) => commit.subject),
        ["", "subject"]
      )
      assert.deepStrictEqual(
        A.map(listed, (commit) => commit.authorLogin),
        [undefined, undefined]
      )
      const filtered = yield* commits.list({
        ref: "topic",
        path: "src",
        page: PageOptions.make({ perPage: 2, maxPages: 1 })
      })
      assert.deepStrictEqual(
        A.map(filtered, (commit) => commit.author),
        ["Ada"]
      )
      assert.strictEqual(script.queryOf(1).get("sha"), "topic")
      assert.strictEqual(script.queryOf(1).get("path"), "src")
      assert.strictEqual(script.queryOf(1).get("per_page"), "2")
      const unfiltered = yield* commits.list({})
      assert.strictEqual(A.length(unfiltered), 1)
      const compared = yield* commits.compare("a", "b")
      assert.deepStrictEqual(compared.files, [])
      assert.deepStrictEqual(
        A.map(compared.commits, (commit) => commit.author),
        ["Unknown"]
      )
      const noFiles = yield* commits.changedFiles("c", {})
      assert.deepStrictEqual(noFiles, [])
      const files = yield* commits.changedFiles("c", { page: PageOptions.make({ perPage: 1 }) })
      assert.deepStrictEqual(
        A.map(files, (file) => file.path),
        ["a"]
      )
      assert.strictEqual(script.queryOf(5).get("page"), "1")
      assert.strictEqual(script.queryOf(6).get("page"), "2")
    })
  })
})
