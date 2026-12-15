import { assert, describe } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"

import type { GitBranchShape } from "@beep/github/GitBranch"
import { BranchOutcome, GitBranch } from "@beep/github/GitBranch"
import type { GitHubError } from "@beep/github/GitHubError"
import { Repo, RepoRef } from "@beep/github/Repo"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

import type { Reply, ScriptedFetch } from "./support/fixtures.ts"
import { callAt, resourceCase, sentBody } from "./support/services.ts"

const ref = (sha: string): Reply => ({ status: 200, body: { ref: "refs/heads/x", object: { sha, type: "commit" } } })
const notFound: Reply = { status: 404, body: { message: "Not Found" } }
const alreadyExists: Reply = {
  status: 422,
  body: { message: "Reference already exists", errors: [{ message: "Reference already exists" }] }
}

interface BranchCase {
  readonly name: string
  readonly replies: ReadonlyArray<Reply>
  readonly use: (script: ScriptedFetch) => Effect.Effect<void, unknown, GitBranch | Repo>
}

const branchCase = (test: BranchCase): void =>
  resourceCase({ name: test.name, layer: GitBranch.layer, replies: test.replies, use: test.use })

describe("GitBranch.create", () => {
  branchCase({
    name: "posts a full refs/heads ref",
    replies: [{ status: 201, body: {} }],
    use: Effect.fnUntraced(function* (script: ScriptedFetch): Effect.fn.Return<void, unknown, GitBranch | Repo> {
      const branch = yield* GitBranch
      yield* branch.create("release/1.2", "abc")
      const call = callAt(script, 0)
      assert.strictEqual(call.method, "POST")
      assert.include(call.path, "/repos/acme/widget/git/refs")
      const body = yield* sentBody(call)
      assert.deepStrictEqual(body, { ref: "refs/heads/release/1.2", sha: "abc" })
    })
  })

  branchCase({
    name: "takes the commit first in the data-last form",
    replies: [{ status: 201, body: {} }],
    use: Effect.fnUntraced(function* (script: ScriptedFetch): Effect.fn.Return<void, unknown, GitBranch | Repo> {
      const branch = yield* GitBranch
      yield* branch.create("abc")("release/1.2")
      const body = yield* sentBody(callAt(script, 0))
      assert.deepStrictEqual(body, { ref: "refs/heads/release/1.2", sha: "abc" })
    })
  })

  branchCase({
    name: "accepts a name the caller already qualified",
    replies: [{ status: 201, body: {} }],
    use: Effect.fnUntraced(function* (script: ScriptedFetch): Effect.fn.Return<void, unknown, GitBranch | Repo> {
      const branch = yield* GitBranch
      yield* branch.create("refs/heads/main", "abc")
      const body = yield* sentBody(callAt(script, 0))
      assert.strictEqual(
        body["ref"],
        "refs/heads/main",
        "GitHub is inconsistent about qualified names, so callers pass either form"
      )
    })
  })

  branchCase({
    name: "fails AlreadyExists structurally",
    replies: [alreadyExists],
    use: Effect.fnUntraced(function* (script: ScriptedFetch): Effect.fn.Return<void, void, GitBranch | Repo> {
      const branch = yield* GitBranch
      const error = yield* Effect.flip(branch.create("main", "abc"))
      assert.strictEqual(error.kind, "AlreadyExists")
      assert.strictEqual(script.count(), 1)
    })
  })

  branchCase({
    name: "refuses an empty branch name before any request",
    replies: [],
    use: Effect.fnUntraced(function* (script: ScriptedFetch): Effect.fn.Return<void, void, GitBranch | Repo> {
      const branch = yield* GitBranch
      const error = yield* Effect.flip(branch.create("   ", "abc"))
      assert.strictEqual(error.kind, "Rejected")
      assert.strictEqual(script.count(), 0, "no request may be issued for a nameless branch")
    })
  })
})

describe("GitBranch.upsert", () => {
  branchCase({
    name: "creates in one round trip when the branch is absent",
    replies: [{ status: 201, body: {} }],
    use: Effect.fnUntraced(function* (script: ScriptedFetch): Effect.fn.Return<void, GitHubError, GitBranch | Repo> {
      const branch = yield* GitBranch
      const outcome = yield* branch.upsert("main", "abc")
      assert.strictEqual(outcome, BranchOutcome.Enum.Created)
      assert.strictEqual(script.count(), 1, "the common case must not cost an existence check")
    })
  })

  branchCase({
    name: "resets in two when a concurrent creator won the race",
    replies: [alreadyExists, { status: 200, body: {} }],
    use: Effect.fnUntraced(function* (script: ScriptedFetch): Effect.fn.Return<void, unknown, GitBranch | Repo> {
      const branch = yield* GitBranch
      const outcome = yield* branch.upsert("abc")("main")
      assert.strictEqual(outcome, BranchOutcome.Enum.Reset)
      assert.strictEqual(script.count(), 2)
      const call = callAt(script, 1)
      assert.strictEqual(call.method, "PATCH")
      assert.include(call.path, "/git/refs/heads/main")
      const body = yield* sentBody(call)
      assert.deepStrictEqual(
        body,
        { sha: "abc", force: true },
        "a concurrent creator that rooted the branch elsewhere is reset, not inherited"
      )
    })
  })

  branchCase({
    name: "resets when already-exists arrives only as a structured code",
    replies: [
      {
        status: 422,
        body: {
          message: "Validation Failed",
          errors: [{ resource: "Reference", code: "already_exists", field: "ref" }]
        }
      },
      { status: 200, body: {} }
    ],
    use: Effect.fnUntraced(function* (script: ScriptedFetch): Effect.fn.Return<void, GitHubError, GitBranch | Repo> {
      const branch = yield* GitBranch
      const outcome = yield* branch.upsert("main", "abc")
      assert.strictEqual(
        outcome,
        BranchOutcome.Enum.Reset,
        "the releases endpoint answers with only the generic top-level message"
      )
      assert.strictEqual(callAt(script, 1).method, "PATCH")
    })
  })

  branchCase({
    name: "does not recover from a failure that is not already-exists",
    replies: [{ status: 422, body: { message: "Object does not exist" } }],
    use: Effect.fnUntraced(function* (script: ScriptedFetch): Effect.fn.Return<void, BranchOutcome, GitBranch | Repo> {
      const branch = yield* GitBranch
      const error = yield* Effect.flip(branch.upsert("main", "abc"))
      assert.strictEqual(error.kind, "Rejected")
      assert.strictEqual(script.count(), 1, "a genuine failure must not be retried as a reset")
    })
  })

  branchCase({
    name: "surfaces a failure of the recovery itself",
    replies: [alreadyExists, { status: 403, body: { message: "protected branch" } }],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, BranchOutcome, GitBranch | Repo> {
      const branch = yield* GitBranch
      const error = yield* Effect.flip(branch.upsert("main", "abc"))
      assert.strictEqual(error.kind, "Unauthorized")
    })
  })
})

/** One read of a branch, the operation its decode failure names, and how to run it. */
interface BranchRead {
  readonly method: string
  readonly operation: string
  readonly read: (branch: GitBranchShape) => Effect.Effect<void, GitHubError, Repo>
}

const reads: ReadonlyArray<BranchRead> = [
  { method: "sha", operation: "GitBranch.sha", read: (branch) => branch.sha("main").pipe(Effect.asVoid) },
  {
    method: "shaOption",
    operation: "GitBranch.shaOption",
    read: (branch) => branch.shaOption("main").pipe(Effect.asVoid)
  },
  { method: "exists", operation: "GitBranch.shaOption", read: (branch) => branch.exists("main").pipe(Effect.asVoid) }
]

const malformedRefs: ReadonlyArray<readonly [string, unknown]> = [
  ["wrong-type SHA", { object: { sha: 42 } }],
  ["missing object", {}]
]

describe("GitBranch reads", () => {
  for (const [label, body] of malformedRefs) {
    for (const { method, operation, read } of reads) {
      branchCase({
        name: `${method} fails typed on a ${label}`,
        replies: [{ status: 200, body }],
        use: Effect.fnUntraced(function* (script: ScriptedFetch): Effect.fn.Return<void, void, GitBranch | Repo> {
          const branch = yield* GitBranch
          const error = yield* Effect.flip(read(branch))
          assert.strictEqual(error.kind, "Decode")
          assert.strictEqual(error.operation, operation)
          assert.strictEqual(script.count(), 1)
        })
      })
    }
  }

  branchCase({
    name: "sha returns the ref's object sha",
    replies: [ref("deadbeef")],
    use: Effect.fnUntraced(function* (script: ScriptedFetch): Effect.fn.Return<void, GitHubError, GitBranch | Repo> {
      const branch = yield* GitBranch
      const sha = yield* branch.sha("main")
      assert.strictEqual(sha, "deadbeef")
      assert.include(callAt(script, 0).path, "/git/ref/heads/main")
    })
  })

  branchCase({
    name: "sha fails NotFound for a branch that is not there",
    replies: [notFound],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, string, GitBranch | Repo> {
      const branch = yield* GitBranch
      const error = yield* Effect.flip(branch.sha("gone"))
      assert.strictEqual(error.kind, "NotFound")
    })
  })

  branchCase({
    name: "shaOption degrades absence to none",
    replies: [notFound],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitBranch | Repo> {
      const branch = yield* GitBranch
      const sha = yield* branch.shaOption("gone")
      assertNone(sha)
    })
  })

  branchCase({
    name: "exists answers false on a 404 rather than failing",
    replies: [notFound],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitBranch | Repo> {
      const branch = yield* GitBranch
      const exists = yield* branch.exists("gone")
      assert.isFalse(exists)
    })
  })

  branchCase({
    name: "exists answers true for a branch that resolves",
    replies: [ref("abc")],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitBranch | Repo> {
      const branch = yield* GitBranch
      const exists = yield* branch.exists("main")
      assert.isTrue(exists)
    })
  })

  branchCase({
    name: "exists still fails on a real error",
    replies: [{ status: 500, body: { message: "boom" } }],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, boolean, GitBranch | Repo> {
      const branch = yield* GitBranch
      const error = yield* Effect.flip(branch.exists("main"))
      assert.strictEqual(error.kind, "Transport", "absent is a 404 and nothing else")
    })
  })
})

describe("GitBranch.remove", () => {
  branchCase({
    name: "returns undefined after HTTP 204",
    replies: [{ status: 204 }],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitBranch | Repo> {
      const branch = yield* GitBranch
      const removed = yield* branch.remove("release/1.2")
      assert.strictEqual(removed, undefined)
    })
  })

  branchCase({
    name: "deletes the short ref",
    replies: [{ status: 204 }],
    use: Effect.fnUntraced(function* (script: ScriptedFetch): Effect.fn.Return<void, GitHubError, GitBranch | Repo> {
      const branch = yield* GitBranch
      yield* branch.remove("release/1.2")
      const call = callAt(script, 0)
      assert.strictEqual(call.method, "DELETE")
      assert.include(call.path, "/git/refs/heads/release/1.2")
    })
  })
})

describe("the ManifestCommitter rewrite", () => {
  branchCase({
    name: "what took a 7-line comment and 4 round trips is one call",
    replies: [{ status: 201, body: {} }],
    use: Effect.fnUntraced(function* (script: ScriptedFetch): Effect.fn.Return<void, GitHubError, GitBranch | Repo> {
      const branch = yield* GitBranch
      const outcome = yield* branch.upsert("chore/manifest", "abc")
      assert.strictEqual(outcome, BranchOutcome.Enum.Created)
      assert.strictEqual(script.count(), 1)
    })
  })
})

describe("Repo", () => {
  branchCase({
    name: "acts on the repository in context",
    replies: [ref("abc")],
    use: Effect.fnUntraced(function* (script: ScriptedFetch): Effect.fn.Return<void, GitHubError, GitBranch | Repo> {
      const branch = yield* GitBranch
      yield* branch.sha("main")
      assert.include(callAt(script, 0).path, "/repos/acme/widget/")
    })
  })

  branchCase({
    name: "Repo.provide redirects a program at another repository",
    replies: [ref("abc")],
    use: Effect.fnUntraced(function* (script: ScriptedFetch): Effect.fn.Return<void, GitHubError, GitBranch> {
      const branch = yield* GitBranch
      yield* branch.sha("main").pipe(Repo.provide(RepoRef.make({ owner: "other", repo: "thing" })))
      assert.include(
        callAt(script, 0).path,
        "/repos/other/thing/",
        "the multi-repository case a sync action loops over"
      )
    })
  })
})

describe("BranchOutcome schema-derived properties", () => {
  roundTrips({ name: "BranchOutcome", schema: BranchOutcome })
})
