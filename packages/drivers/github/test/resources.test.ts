import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Base64 from "effect/encoding/Base64"

import { FileContent, FileDeletion, GitCommit } from "@beep/github/GitCommit"
import type { CommitComparison, CommitFile } from "@beep/github/GitHubCommit"
import { GitHubCommit } from "@beep/github/GitHubCommit"
import { GitHubContent } from "@beep/github/GitHubContent"
import { GitHubError } from "@beep/github/GitHubError"
import { GitHubRepository } from "@beep/github/GitHubRepository"
import { GitTag, versionFromTag } from "@beep/github/GitTag"
import type { Repo } from "@beep/github/Repo"
import { PageOptions } from "@beep/github/Rest"

import type { Reply } from "./support/fixtures.ts"
import { linkNext } from "./support/fixtures.ts"
import { callAt, resourceCase, sentBody } from "./support/services.ts"

describe("GitCommit", () => {
  resourceCase({
    name: "reads a commit's sha, tree and parents",
    layer: GitCommit.layer,
    replies: [{ status: 200, body: { sha: "c1", tree: { sha: "t1" }, parents: [{ sha: "p1" }, { sha: "p2" }] } }],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError, GitCommit | Repo> {
      const commit = yield* GitCommit
      const value = yield* commit.get("c1")
      assert.strictEqual(value.treeSha, "t1")
      assert.deepStrictEqual(value.parents, ["p1", "p2"])
      assert.include(callAt(script, 0).path, "/git/commits/c1")
    })
  })

  resourceCase({
    name: "builds a tree with contents and deletions",
    layer: GitCommit.layer,
    replies: [{ status: 201, body: { sha: "t2" } }],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError | S.SchemaError, GitCommit | Repo> {
      const commit = yield* GitCommit
      yield* commit.createTree({
        changes: [
          FileContent.make({ path: "a.txt", content: "hello" }),
          FileDeletion.make({ path: "gone.txt" }),
          FileContent.make({ path: "run.sh", content: "#!/bin/sh", mode: "100755" })
        ],
        baseTree: "t1"
      })
      const body = yield* sentBody(callAt(script, 0))
      assert.strictEqual(body["base_tree"], "t1")
      assert.deepStrictEqual(
        body["tree"],
        [
          { path: "a.txt", mode: "100644", type: "blob", content: "hello" },
          { path: "gone.txt", mode: "100644", type: "blob", sha: null },
          { path: "run.sh", mode: "100755", type: "blob", content: "#!/bin/sh" }
        ],
        "a null sha is how the Git Database API spells a removal"
      )
    })
  })

  resourceCase({
    name: "commitFiles walks ref, commit, tree, commit, ref",
    layer: GitCommit.layer,
    replies: [
      { status: 200, body: { object: { sha: "head", type: "commit" } } },
      { status: 200, body: { sha: "head", tree: { sha: "headtree" }, parents: [] } },
      { status: 201, body: { sha: "newtree" } },
      { status: 201, body: { sha: "newcommit" } },
      { status: 200, body: {} }
    ],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError | S.SchemaError, GitCommit | Repo> {
      const commit = yield* GitCommit
      const value = yield* commit.commitFiles({
        branch: "main",
        message: "chore: update",
        changes: [FileContent.make({ path: "a.txt", content: "x" })]
      })
      assert.strictEqual(value, "newcommit")
      const tree = yield* sentBody(callAt(script, 2))
      assert.strictEqual(tree["base_tree"], "headtree")
      const created = yield* sentBody(callAt(script, 3))
      assert.deepStrictEqual(created["parents"], ["head"])
      const moved = yield* sentBody(callAt(script, 4))
      assert.deepStrictEqual(
        moved,
        { sha: "newcommit", force: false },
        "not forced: a branch that moved underneath is a conflict worth hearing about"
      )
    })
  })
})

/** One page of the tags listing: the tag names, and the next page's URL when there is one. */
interface TagsPage {
  readonly names: ReadonlyArray<string>
  readonly next?: string
}

const tags = (page: TagsPage): Reply => {
  const body = A.map(page.names, (name) => ({ name, commit: { sha: `sha-${name}` } }))
  return P.isUndefined(page.next) ? { status: 200, body } : { status: 200, body, headers: linkNext(page.next) }
}

describe("GitTag", () => {
  resourceCase({
    name: "lists tags and filters by prefix client-side",
    layer: GitTag.layer,
    replies: [tags({ names: ["pkg-a@v1.0.0", "pkg-b@v2.0.0"] })],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitTag | Repo> {
      const tag = yield* GitTag
      const value = yield* tag.list({ prefix: "pkg-a" })
      assert.deepStrictEqual(
        A.map(value, (ref) => [ref.tag, ref.sha]),
        [["pkg-a@v1.0.0", "sha-pkg-a@v1.0.0"]]
      )
    })
  })

  resourceCase({
    name: "upsert creates, then resets on already-exists",
    layer: GitTag.layer,
    replies: [
      { status: 422, body: { message: "Reference already exists" } },
      { status: 200, body: {} }
    ],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError, GitTag | Repo> {
      const tag = yield* GitTag
      yield* tag.upsert("v1.0.0", "abc")
      assert.strictEqual(callAt(script, 1).method, "PATCH")
      assert.include(callAt(script, 1).path, "/git/refs/tags/v1.0.0")
    })
  })

  resourceCase({
    name: "upsert resets when already-exists arrives only as a structured code",
    layer: GitTag.layer,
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
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError, GitTag | Repo> {
      const tag = yield* GitTag
      yield* tag.upsert("v1.0.0", "abc")
      assert.strictEqual(callAt(script, 1).method, "PATCH")
      assert.include(callAt(script, 1).path, "/git/refs/tags/v1.0.0")
    })
  })

  resourceCase({
    name: "resolve dereferences an annotated tag",
    layer: GitTag.layer,
    replies: [
      { status: 200, body: { object: { sha: "tagobj", type: "tag" } } },
      { status: 200, body: { object: { sha: "commit1", type: "commit" } } }
    ],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitTag | Repo> {
      const tag = yield* GitTag
      const value = yield* tag.resolve("v1.0.0")
      assert.strictEqual(value, "commit1")
    })
  })

  resourceCase({
    name: "resolve refuses a tag that nests too deep rather than looping",
    layer: GitTag.layer,
    replies: [{ status: 200, body: { object: { sha: "t", type: "tag" } } }],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, string, GitTag | Repo> {
      const tag = yield* GitTag
      const error = yield* Effect.flip(tag.resolve("v1.0.0"))
      assert.strictEqual(error.kind, "Rejected")
      assert.include(error.reason, "deeper than 5")
      assert.strictEqual(script.count(), 6, "one ref read plus five peels, then it stops")
    })
  })

  resourceCase({
    name: "latestSemver picks the newest release across pages",
    layer: GitTag.layer,
    replies: [
      tags({ names: ["v1.0.0", "v1.10.0"], next: "https://api.github.com/repositories/1/tags?page=2" }),
      tags({ names: ["v1.9.0", "not-a-version"] })
    ],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitTag | Repo> {
      const tag = yield* GitTag
      const value = yield* tag.latestSemver()
      assertSome(
        O.map(value, (latest) => latest.tag),
        "v1.10.0"
      )
    })
  })

  resourceCase({
    name: "latestSemver skips prereleases by default",
    layer: GitTag.layer,
    replies: [tags({ names: ["v1.0.0", "v2.0.0-rc.1"] })],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitTag | Repo> {
      const tag = yield* GitTag
      const value = yield* tag.latestSemver()
      assertSome(
        O.map(value, (latest) => latest.tag),
        "v1.0.0"
      )
    })
  })

  resourceCase({
    name: "latestSemver can include prereleases",
    layer: GitTag.layer,
    replies: [tags({ names: ["v1.0.0", "v2.0.0-rc.1"] })],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitTag | Repo> {
      const tag = yield* GitTag
      const value = yield* tag.latestSemver({ includePrerelease: true })
      assertSome(
        O.map(value, (latest) => latest.tag),
        "v2.0.0-rc.1"
      )
    })
  })

  resourceCase({
    name: "latestSemver reads scoped package tags",
    layer: GitTag.layer,
    replies: [tags({ names: ["@scope/pkg@1.2.3", "@scope/pkg@1.3.0"] })],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitTag | Repo> {
      const tag = yield* GitTag
      const value = yield* tag.latestSemver({ prefix: "@scope/pkg@" })
      assertSome(
        O.map(value, (latest) => latest.version.minor),
        3
      )
    })
  })

  resourceCase({
    name: "latestSemver is none when nothing is version-shaped",
    layer: GitTag.layer,
    replies: [tags({ names: ["nightly", "latest"] })],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitTag | Repo> {
      const tag = yield* GitTag
      const value = yield* tag.latestSemver()
      assertNone(value)
    })
  })
})

describe("versionFromTag", () => {
  it("reads the three tag shapes the kit cuts", () => {
    assertSome(versionFromTag("v1.2.3"), "1.2.3")
    assertSome(versionFromTag("pkg@v1.2.3"), "1.2.3")
    assertSome(versionFromTag("@scope/pkg@1.2.3"), "1.2.3")
  })

  it("takes the LAST @, so a scope does not confuse it", () => {
    assertSome(versionFromTag("@a/b@2.0.0"), "2.0.0")
  })

  it("has nothing to say about an empty name", () => {
    assertNone(versionFromTag("v"))
  })

  const Component = S.Int.check(S.isBetween({ minimum: 0, maximum: 999 }))
  const versionText = S.Tuple([Component, Component, Component]).pipe(
    Arbitrary.schema,
    Arbitrary.map(([major, minor, patch]) => `${major}.${minor}.${patch}`)
  )

  it.prop("reads the same version from every tag shape the kit cuts", [versionText], ([version]) =>
    A.every([`v${version}`, `pkg@v${version}`, `@scope/pkg@${version}`, version], (tag) =>
      O.contains(versionFromTag(tag), version)
    )
  )
})

const REPOSITORY: Reply = {
  status: 200,
  body: { default_branch: "trunk", node_id: "R_kg1", allow_auto_merge: true, name: "widget" }
}

describe("GitHubRepository", () => {
  resourceCase({
    name: "defaultBranch is one expression",
    layer: GitHubRepository.layer,
    replies: [REPOSITORY],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitHubRepository | Repo> {
      const repo = yield* GitHubRepository
      const value = yield* repo.defaultBranch
      assert.strictEqual(value, "trunk")
    })
  })

  resourceCase({
    name: "nodeId reads the GraphQL id the mutations need",
    layer: GitHubRepository.layer,
    replies: [REPOSITORY],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitHubRepository | Repo> {
      const repo = yield* GitHubRepository
      const value = yield* repo.nodeId
      assert.strictEqual(value, "R_kg1")
    })
  })

  resourceCase({
    name: "settings hands back the faithful payload, not a re-declaration",
    layer: GitHubRepository.layer,
    replies: [REPOSITORY],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitHubRepository | Repo> {
      const repo = yield* GitHubRepository
      const value = yield* repo.settings
      assert.strictEqual(value.allow_auto_merge, true)
      assert.strictEqual(value.name, "widget")
    })
  })

  resourceCase({
    name: "updateSettings PATCHes the coordinate in",
    layer: GitHubRepository.layer,
    replies: [REPOSITORY],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<
      void,
      GitHubError | S.SchemaError,
      GitHubRepository | Repo
    > {
      const repo = yield* GitHubRepository
      yield* repo.updateSettings({ allow_auto_merge: false })
      assert.strictEqual(callAt(script, 0).method, "PATCH")
      const body = yield* sentBody(callAt(script, 0))
      assert.deepStrictEqual(body, { allow_auto_merge: false })
    })
  })
})

const file = (content: string): Reply => ({
  status: 200,
  body: { type: "file", encoding: "base64", content: Base64.encode(content), name: "f", path: "f" }
})

describe("GitHubContent", () => {
  resourceCase({
    name: "decodes a base64 file",
    layer: GitHubContent.layer,
    replies: [file("hello\n")],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitHubContent | Repo> {
      const content = yield* GitHubContent
      const value = yield* content.getFile("README.md", {})
      assert.strictEqual(value, "hello\n")
    })
  })

  resourceCase({
    name: "passes a ref through",
    layer: GitHubContent.layer,
    replies: [file("x")],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError, GitHubContent | Repo> {
      const content = yield* GitHubContent
      yield* content.getFile("a.txt", { ref: "v1.0.0" })
      assert.strictEqual(script.queryOf(0).get("ref"), "v1.0.0")
    })
  })

  resourceCase({
    name: "refuses a directory rather than reading it as a file",
    layer: GitHubContent.layer,
    replies: [{ status: 200, body: [{ type: "file", name: "a" }] }],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, string, GitHubContent | Repo> {
      const content = yield* GitHubContent
      const error = yield* Effect.flip(content.getFile("src", {}))
      assert.include(error.reason, "directory")
    })
  })

  resourceCase({
    name: "refuses a non-base64 encoding rather than decoding garbage",
    layer: GitHubContent.layer,
    replies: [{ status: 200, body: { type: "file", encoding: "none", content: "" } }],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, string, GitHubContent | Repo> {
      const content = yield* GitHubContent
      const error = yield* Effect.flip(content.getFile("big.bin", {}))
      assert.include(error.reason, "too large")
    })
  })

  resourceCase({
    name: "getFileOption reads absence as none",
    layer: GitHubContent.layer,
    replies: [{ status: 404, body: { message: "Not Found" } }],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitHubContent | Repo> {
      const content = yield* GitHubContent
      const value = yield* content.getFileOption("missing.md", {})
      assertNone(value)
    })
  })
})

const commit = (sha: string) => ({
  sha,
  html_url: `https://github.com/acme/widget/commit/${sha}`,
  commit: { message: `subject for ${sha}\n\nbody`, author: { name: "Ada" } },
  author: { login: "ada" },
  parents: [{ sha: `parent-of-${sha}` }]
})

const changedPage = (names: ReadonlyArray<string>): Reply => ({
  status: 200,
  body: {
    ...commit("c1"),
    files: A.map(names, (filename) => ({ filename, status: "modified", additions: 1, deletions: 0 }))
  }
})

describe("GitHubCommit", () => {
  resourceCase({
    name: "projects a commit to the fields callers read",
    layer: GitHubCommit.layer,
    replies: [{ status: 200, body: commit("c1") }],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitHubCommit | Repo> {
      const commits = yield* GitHubCommit
      const value = yield* commits.get("c1")
      assert.strictEqual(value.sha, "c1")
      assert.strictEqual(value.author, "Ada")
      assert.strictEqual(value.authorLogin, "ada")
      assert.strictEqual(value.subject, "subject for c1")
      assert.deepStrictEqual(value.parents, ["parent-of-c1"])
    })
  })

  resourceCase({
    name: "carries every parent of a merge commit, in order",
    layer: GitHubCommit.layer,
    replies: [{ status: 200, body: { ...commit("m1"), parents: [{ sha: "p1" }, { sha: "p2" }] } }],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitHubCommit | Repo> {
      const commits = yield* GitHubCommit
      const value = yield* commits.get("m1")
      assert.deepStrictEqual(value.parents, ["p1", "p2"])
    })
  })

  resourceCase({
    name: "survives a commit GitHub cannot attribute",
    layer: GitHubCommit.layer,
    replies: [{ status: 200, body: { ...commit("c1"), author: {}, commit: { message: "m", author: null } } }],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, GitHubCommit | Repo> {
      const commits = yield* GitHubCommit
      const value = yield* commits.get("c1")
      assert.strictEqual(value.author, "Unknown", "GitHub sends an empty object, not null, for an unattributed author")
      assert.isUndefined(value.authorLogin)
    })
  })

  resourceCase({
    name: "compare projects status, counts, commits and files",
    layer: GitHubCommit.layer,
    replies: [
      {
        status: 200,
        body: {
          status: "ahead",
          ahead_by: 2,
          behind_by: 0,
          commits: [commit("c1"), commit("c2")],
          files: [
            { filename: "a.txt", status: "modified", additions: 1, deletions: 2 },
            { filename: "new.txt", status: "renamed", additions: 0, deletions: 0, previous_filename: "old.txt" }
          ]
        }
      }
    ],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError, GitHubCommit | Repo> {
      const commits = yield* GitHubCommit
      const value = yield* commits.compare("main", "feature")
      assert.strictEqual(value.aheadBy, 2)
      assert.lengthOf(value.commits, 2)
      assert.deepStrictEqual(
        A.map(value.files, (changed) => changed.previousPath),
        [undefined, "old.txt"]
      )
      assert.include(callAt(script, 0).path, "/compare/main...feature")
    })
  })

  resourceCase({
    name: "compare rejects an unknown file status through GitHubError",
    layer: GitHubCommit.layer,
    replies: [
      {
        status: 200,
        body: {
          status: "ahead",
          ahead_by: 1,
          behind_by: 0,
          commits: [commit("c1")],
          files: [{ filename: "a.txt", status: "future_status", additions: 1, deletions: 0 }]
        }
      }
    ],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, CommitComparison, GitHubCommit | Repo> {
      const commits = yield* GitHubCommit
      const value = yield* Effect.flip(commits.compare("main", "feature"))
      assert.instanceOf(value, GitHubError)
      assert.strictEqual(value.kind, "Decode")
      assert.strictEqual(value.operation, "GitHubCommit.compare")
      assert.isDefined(value.cause)
    })
  })

  resourceCase({
    name: "changedFiles rejects an unknown file status through GitHubError",
    layer: GitHubCommit.layer,
    replies: [
      {
        status: 200,
        body: {
          ...commit("c1"),
          files: [{ filename: "a.txt", status: "future_status", additions: 1, deletions: 0 }]
        }
      }
    ],
    use: Effect.fnUntraced(function* (): Effect.fn.Return<void, ReadonlyArray<CommitFile>, GitHubCommit | Repo> {
      const commits = yield* GitHubCommit
      const value = yield* Effect.flip(commits.changedFiles("c1", {}))
      assert.instanceOf(value, GitHubError)
      assert.strictEqual(value.kind, "Decode")
      assert.strictEqual(value.operation, "GitHubCommit.changedFiles")
      assert.isDefined(value.cause)
    })
  })

  resourceCase({
    name: "changedFiles pages BY FILE through the shared engine",
    layer: GitHubCommit.layer,
    replies: [changedPage(["a", "b"]), changedPage(["c"])],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError, GitHubCommit | Repo> {
      const commits = yield* GitHubCommit
      const value = yield* commits.changedFiles("c1", { page: PageOptions.make({ perPage: 2 }) })
      assert.deepStrictEqual(
        A.map(value, (changed) => changed.path),
        ["a", "b", "c"]
      )
      assert.strictEqual(script.queryOf(0).get("page"), "1")
      assert.strictEqual(script.queryOf(1).get("page"), "2")
    })
  })

  resourceCase({
    name: "changedFiles honors a page budget",
    layer: GitHubCommit.layer,
    replies: [changedPage(["a", "b"]), changedPage(["c", "d"])],
    use: Effect.fnUntraced(function* (script): Effect.fn.Return<void, GitHubError, GitHubCommit | Repo> {
      const commits = yield* GitHubCommit
      const value = yield* commits.changedFiles("c1", { page: PageOptions.make({ perPage: 2, maxPages: 1 }) })
      assert.lengthOf(value, 2)
      assert.strictEqual(script.count(), 1)
    })
  })
})
