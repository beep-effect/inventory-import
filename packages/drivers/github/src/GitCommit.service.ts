/**
 * Commits and trees through GitHub's Git Database API.
 *
 * **Details**
 *
 * Reads a commit's sha, tree and parents, builds trees and commits, and commits a set of file changes onto a branch in
 * one operation. Every call is a REST request through `GitHubClient`; no local git runs.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import * as O from "@beep/utils/Option"

import { GitHubClient } from "./GitHubClient.service.ts"
import { GitHubError } from "./GitHubError.rules.ts"
import { Repo } from "./Repo.service.ts"
import { $I } from "./internal/identity.ts"
import { UnstubbedTarget, unstubbedFor } from "./internal/testDouble.ts"

/**
 * A blob's file mode, as the Git Database API spells it.
 *
 * **Example** (Recognize an executable file mode)
 *
 * ```ts
 * import { FileMode } from "@beep/github/GitCommit"
 *
 * FileMode.is("100755") // => true
 * ```
 *
 * @see {@link FileMode.Encoded} for the input alternatives including `"100644"` and `"100755"`
 * @category models
 */
// literal-case: Git's own blob file modes, as the Git Database API spells them
export const FileMode = LiteralKit(["100644", "100755", "120000"]).pipe(
  $I.annotate("FileMode", { description: "A blob's file mode, as the Git Database API spells it." })
)

export type FileMode = typeof FileMode.Type

export declare namespace FileMode {
  /**
   * {@link FileMode} as it is encoded.
   *
   * @see {@link FileMode} for the schema that distinguishes the cases including `"100644"` and `"100755"`
   * @category models
   */
  export type Encoded = "100644" | "100755" | "120000"
}

/**
 * A file to write in a commit.
 *
 * **Example** (Prepare a notes file)
 *
 * ```ts
 * import { FileContent } from "@beep/github/GitCommit"
 *
 * const file = FileContent.make({ path: "NOTES.md", content: "# Notes" })
 * file.path // => "NOTES.md"
 * ```
 *
 * @see {@link FileContent.Encoded} for the `_tag`, `path`, `content` and `mode` fields
 * @category models
 */
export class FileContent extends S.Opaque<FileContent, { readonly brand: unique symbol }>()(
  S.TaggedStruct("FileContent", {
    /** Repository-relative path. */
    path: S.NonEmptyString.pipe(S.annotateKey({ description: "Repository-relative path." })),
    /** The file's new contents. */
    content: S.String.pipe(S.annotateKey({ description: "The file's new contents." })),
    /** Defaults to a regular file. */
    mode: S.optionalKey(FileMode).pipe(S.annotateKey({ description: "Defaults to a regular file." }))
  }).pipe($I.annotate("FileContent", { description: "A file to write in a commit." }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace FileContent {
  /**
   * {@link FileContent} as it is encoded.
   *
   * @see {@link FileContent} for the schema that checks the `_tag`, `path`, `content` and `mode` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "FileContent"
    readonly path: string
    readonly content: string
    readonly mode?: FileMode.Encoded
  }
}

/**
 * A file to remove in a commit.
 *
 * **Example** (Prepare a file removal)
 *
 * ```ts
 * import { FileDeletion } from "@beep/github/GitCommit"
 *
 * const file = FileDeletion.make({ path: "obsolete.txt" })
 * file.path // => "obsolete.txt"
 * ```
 *
 * @see {@link FileDeletion.Encoded} for the `_tag` and `path` fields
 * @category models
 */
export class FileDeletion extends S.Opaque<FileDeletion, { readonly brand: unique symbol }>()(
  S.TaggedStruct("FileDeletion", {
    /** Repository-relative path. */
    path: S.NonEmptyString.pipe(S.annotateKey({ description: "Repository-relative path." }))
  }).pipe($I.annotate("FileDeletion", { description: "A file to remove in a commit." }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace FileDeletion {
  /**
   * {@link FileDeletion} as it is encoded.
   *
   * @see {@link FileDeletion} for the schema that checks the `_tag` and `path` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "FileDeletion"
    readonly path: string
  }
}

/**
 * One change in a commit.
 *
 * **Example** (Recognize a file deletion)
 *
 * ```ts
 * import { FileChange, FileDeletion } from "@beep/github/GitCommit"
 *
 * FileChange.guards.FileDeletion(FileDeletion.make({ path: "obsolete.txt" })) // => true
 * ```
 *
 * @see {@link FileChange.Encoded} for the file content and deletion alternatives
 * @category models
 */
export const FileChange = S.Union([FileContent, FileDeletion]).pipe(
  $I.annotate("FileChange", { description: "One change in a commit." }),
  S.toTaggedUnion("_tag")
)

export type FileChange = typeof FileChange.Type

export declare namespace FileChange {
  /**
   * {@link FileChange} as it is encoded.
   *
   * @see {@link FileChange} for the schema that checks the file content and deletion alternatives
   * @category models
   */
  export type Encoded = FileContent.Encoded | FileDeletion.Encoded
}

/**
 * A commit, projected to the three fields callers actually use.
 *
 * **Details**
 *
 * `treeSha` is here because the Git Data API's `base_tree` wants a tree SHA, not a commit SHA.
 *
 * **Example** (Inspect the tree referenced by a commit)
 *
 * ```ts
 * import { CommitRef } from "@beep/github/GitCommit"
 *
 * const commit = CommitRef.make({ sha: "commit-sha", treeSha: "tree-sha", parents: ["parent-sha"] })
 * commit.treeSha // => "tree-sha"
 * ```
 *
 * @see {@link CommitRef.Encoded} for the `sha`, `treeSha` and `parents` fields
 * @category models
 */
export class CommitRef extends S.Opaque<CommitRef, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The commit's own sha. */
    sha: S.String.pipe(S.annotateKey({ description: "The commit's own sha." })),
    /** The tree the commit points at: what `baseTree` wants. */
    treeSha: S.String.pipe(S.annotateKey({ description: "The tree the commit points at: what `baseTree` wants." })),
    /** Parent commit shas, in order. */
    parents: S.Array(S.String).pipe(S.annotateKey({ description: "Parent commit shas, in order." }))
  }).pipe($I.annotate("CommitRef", { description: "A commit, projected to the three fields callers actually use." }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace CommitRef {
  /**
   * {@link CommitRef} as it is encoded.
   *
   * @see {@link CommitRef} for the schema that checks the `sha`, `treeSha` and `parents` fields
   * @category models
   */
  export interface Encoded {
    readonly sha: string
    readonly treeSha: string
    readonly parents: ReadonlyArray<string>
  }
}

/**
 * Commits and trees in GitHub's Git Database API.
 *
 * @category services
 */
export interface GitCommitShape {
  /**
   * Write `changes` onto `branch` as one commit, returning its sha.
   *
   * **Gotchas**
   *
   * The four-call sequence (read the branch, build a tree on its commit's tree, create the commit, move the ref) as
   * one operation. The ref update is **not** forced: a branch that moved underneath you is a conflict worth hearing
   * about, not one to overwrite.
   *
   * **This is "commit onto a branch you own", not a rebase.** Putting a commit on top of *another* branch's head, the
   * release-branch pattern, is a different operation, and it composes from the members above with no observable
   * intermediate state: {@link GitCommitShape.get} the target head for its `treeSha`, {@link GitCommitShape.createTree}
   * on it, {@link GitCommitShape.createCommit} with the target as parent, then one `GitBranch.upsert` straight to the
   * finished commit. Do **not** spell a rebase as `upsert(branch, targetHead)` followed by `commitFiles`: between
   * those calls the branch *is* the target head, an open pull request from it has an empty diff, and GitHub
   * auto-closes pull requests in that state.
   */
  readonly commitFiles: (options: {
    readonly branch: string
    readonly message: string
    readonly changes: ReadonlyArray<FileChange>
  }) => Effect.Effect<string, GitHubError, Repo>

  /** Create a commit object, returning its sha. */
  readonly createCommit: (options: {
    readonly message: string
    readonly tree: string
    readonly parents: ReadonlyArray<string>
  }) => Effect.Effect<string, GitHubError, Repo>

  /** Build a tree, optionally on top of an existing one, returning its sha. */
  readonly createTree: (options: {
    readonly changes: ReadonlyArray<FileChange>
    readonly baseTree?: string | undefined
  }) => Effect.Effect<string, GitHubError, Repo>

  /** Read a commit's sha, tree and parents. */
  readonly get: (sha: string) => Effect.Effect<CommitRef, GitHubError, Repo>
}

const unstubbed = unstubbedFor(UnstubbedTarget.make({ service: "GitCommit" }))

/**
 * Read commits and build trees and commits through GitHub's Git Database API, including a one-call "commit these
 * files onto a branch".
 *
 * **Details**
 *
 * Provide it with {@link GitCommit.layer}, which needs a `GitHubClient`; each method also needs a `Repo` in `R`. No
 * local git runs: this is the REST API.
 *
 * **Example** (Commit a notes file onto a branch)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import type { GitCommitShape } from "@beep/github/GitCommit"
 * import { FileContent, GitCommit } from "@beep/github/GitCommit"
 *
 * const writeNotes = Effect.gen(function* () {
 *   const commits: GitCommitShape = yield* GitCommit
 *   return yield* commits.commitFiles({
 *     branch: "docs/notes",
 *     message: "docs: add notes",
 *     changes: [FileContent.make({ path: "NOTES.md", content: "# Notes\n" })]
 *   })
 * })
 * Effect.isEffect(writeNotes) // => true
 * ```
 *
 * @category services
 */
export class GitCommit extends Context.Service<GitCommit, GitCommitShape>()($I.id("GitCommit")) {
  /**
   * The live service, built over a `GitHubClient`.
   *
   * **Example** (Inspect the live service layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { GitCommit } from "@beep/github/GitCommit"
   *
   * Layer.isLayer(GitCommit.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<GitCommit, never, GitHubClient> = Layer.effect(
    GitCommit,
    Effect.gen(function* () {
      const client = yield* GitHubClient

      const get: GitCommitShape["get"] = Effect.fn("GitCommit.get")(function* (
        sha: string
      ): Effect.fn.Return<CommitRef, GitHubError, Repo> {
        const { owner, repo } = yield* Repo
        const commit = yield* client.request("GET /repos/{owner}/{repo}/git/commits/{commit_sha}", {
          owner,
          repo,
          commit_sha: sha
        })
        const selected = yield* GitCommitResponse.decodeUnknownEffect(commit).pipe(
          Effect.mapError((cause) =>
            GitHubError.decode("GitCommit.get", { reason: "GitHub returned an unexpected Git Database commit", cause })
          )
        )
        const parents = A.map(selected.parents, (parent) => parent.sha)
        return CommitRef.make({ sha: selected.sha, treeSha: selected.tree.sha, parents })
      })

      const createTree: GitCommitShape["createTree"] = Effect.fn("GitCommit.createTree")(function* (options: {
        readonly changes: ReadonlyArray<FileChange>
        readonly baseTree?: string | undefined
      }): Effect.fn.Return<string, GitHubError, Repo> {
        const { owner, repo } = yield* Repo
        const entries = A.map(options.changes, treeEntry)
        const tree = yield* client.request("POST /repos/{owner}/{repo}/git/trees", {
          owner,
          repo,
          tree: entries,
          ...O.getSomesStruct({ base_tree: O.fromUndefinedOr(options.baseTree) })
        })
        return tree.sha
      })

      const createCommit: GitCommitShape["createCommit"] = Effect.fn("GitCommit.createCommit")(function* (options: {
        readonly message: string
        readonly tree: string
        readonly parents: ReadonlyArray<string>
      }): Effect.fn.Return<string, GitHubError, Repo> {
        const { owner, repo } = yield* Repo
        const commit = yield* client.request("POST /repos/{owner}/{repo}/git/commits", {
          owner,
          repo,
          message: options.message,
          tree: options.tree,
          parents: [...options.parents]
        })
        return commit.sha
      })

      const commitFiles: GitCommitShape["commitFiles"] = Effect.fn("GitCommit.commitFiles")(function* (options: {
        readonly branch: string
        readonly message: string
        readonly changes: ReadonlyArray<FileChange>
      }): Effect.fn.Return<string, GitHubError, Repo> {
        const { owner, repo } = yield* Repo
        const short = pipe(options.branch, Str.replace(/^refs\/heads\//, ""), Str.replace(/^heads\//, ""))
        const ref = yield* client.request("GET /repos/{owner}/{repo}/git/ref/{ref}", {
          owner,
          repo,
          ref: `heads/${short}`
        })
        const head = yield* get(ref.object.sha)
        const tree = yield* createTree({ changes: options.changes, baseTree: head.treeSha })
        const commit = yield* createCommit({ message: options.message, tree, parents: [head.sha] })
        yield* client.request("PATCH /repos/{owner}/{repo}/git/refs/{ref}", {
          owner,
          repo,
          ref: `heads/${short}`,
          sha: commit,
          force: false
        })
        return commit
      })

      return GitCommit.of({ commitFiles, createCommit, createTree, get })
    })
  )

  /**
   * An in-memory double; an unstubbed member returns an effect that dies naming itself.
   *
   * **Example** (Stub a test service member)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { CommitRef, GitCommit } from "@beep/github/GitCommit"
   *
   * const service = GitCommit.makeTest({
   *   get: () => Effect.succeed(CommitRef.make({ sha: "commit-sha", treeSha: "tree-sha", parents: [] }))
   * })
   * Effect.isEffect(service.get("commit-sha")) // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<GitCommitShape>): GitCommitShape => {
    const given: Partial<GitCommitShape> = P.isUndefined(overrides) ? {} : overrides
    const commitFiles: GitCommitShape["commitFiles"] = P.isUndefined(given.commitFiles)
      ? () => Effect.die(unstubbed("commitFiles"))
      : given.commitFiles
    const createCommit: GitCommitShape["createCommit"] = P.isUndefined(given.createCommit)
      ? () => Effect.die(unstubbed("createCommit"))
      : given.createCommit
    const createTree: GitCommitShape["createTree"] = P.isUndefined(given.createTree)
      ? () => Effect.die(unstubbed("createTree"))
      : given.createTree
    const get: GitCommitShape["get"] = P.isUndefined(given.get) ? () => Effect.die(unstubbed("get")) : given.get
    return { commitFiles, createCommit, createTree, get }
  }

  /**
   * {@link GitCommit.makeTest} behind a `Layer`.
   *
   * **Example** (Construct a test service layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { GitCommit } from "@beep/github/GitCommit"
   *
   * Layer.isLayer(GitCommit.layerTest()) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<GitCommitShape>): Layer.Layer<GitCommit> =>
    Layer.sync(GitCommit, () => {
      const shape = GitCommit.makeTest(overrides)
      const commitFiles: GitCommitShape["commitFiles"] = shape.commitFiles
      const createCommit: GitCommitShape["createCommit"] = shape.createCommit
      const createTree: GitCommitShape["createTree"] = shape.createTree
      const get: GitCommitShape["get"] = shape.get
      return GitCommit.of({ commitFiles, createCommit, createTree, get })
    })
}

// A tree entry whose sha is null removes the path from the new tree.
const REMOVE_PATH_SHA = null

const treeEntry = FileChange.match({
  FileContent: (change) => ({
    path: change.path,
    mode: P.isUndefined(change.mode) ? FileMode.Enum["100644"] : change.mode,
    type: "blob" as const,
    content: change.content
  }),
  FileDeletion: (change) => ({
    path: change.path,
    mode: FileMode.Enum["100644"],
    type: "blob" as const,
    sha: REMOVE_PATH_SHA
  })
})

class GitCommitResponse extends S.Opaque<GitCommitResponse, { readonly brand: unique symbol }>()(
  S.Struct({
    sha: S.String,
    tree: S.Struct({ sha: S.String }),
    parents: S.Array(S.Struct({ sha: S.String }))
  }).pipe(
    $I.annotate("GitCommitResponse", {
      description: "The commit, tree and parent SHAs selected from a Git Database response."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}
