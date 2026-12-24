/**
 * Commits, comparisons and changed files through GitHub's commits API.
 *
 * **Details**
 *
 * Reads one commit, lists commits reachable from a ref, compares two refs and pages every file one commit touched.
 * Commits as Git Database objects (trees, parents for new commits) live in `GitCommit`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import * as O from "@beep/utils/Option"

import type { GitHubClientShape } from "./GitHubClient.service.ts"
import { GitHubClient } from "./GitHubClient.service.ts"
import { GitHubError } from "./GitHubError.rules.ts"
import { Repo } from "./Repo.service.ts"
import type { PageOptions } from "./Rest.schema.ts"
import { $I } from "./internal/identity.ts"
import type { PageSource } from "./internal/paginate.ts"
import { paginate } from "./internal/paginate.ts"
import { pageOrAll, perPageOf } from "./internal/responses.ts"
import { UnstubbedTarget, unstubbedFor } from "./internal/testDouble.ts"

// GitHub's largest page: what an absent `perPage` asks for.
const UNKNOWN_AUTHOR = "Unknown"

/**
 * A commit, projected to what callers read.
 *
 * **Example** (Read a commit subject)
 *
 * ```ts
 * import { CommitSummary } from "@beep/github/GitHubCommit"
 *
 * const commit = CommitSummary.make({
 *   sha: "abc123",
 *   message: "Fix parser\n\nPreserve empty input.",
 *   author: "Ada",
 *   url: "https://github.com/acme/project/commit/abc123",
 *   parents: ["def456"]
 * })
 * commit.subject // => "Fix parser"
 * ```
 *
 * @see {@link CommitSummary.Encoded} for fields such as `sha` and `message`
 * @category models
 */
export class CommitSummary extends S.Class<CommitSummary, { readonly brand: unique symbol }>($I.id("CommitSummary"))(
  {
    /** The commit sha. */
    sha: S.String.pipe(S.annotateKey({ description: "The commit sha." })),
    /** The full commit message, untrimmed: this package does not decide what "the message" means. */
    message: S.String.pipe(
      S.annotateKey({
        description: 'The full commit message, untrimmed: this package does not decide what "the message" means.'
      })
    ),
    /** The author's name as git recorded it, or `"Unknown"` when GitHub reports none. */
    author: S.String.pipe(
      S.annotateKey({ description: 'The author\'s name as git recorded it, or `"Unknown"` when GitHub reports none.' })
    ),
    /** The GitHub login of the authoring account, when GitHub could attribute one. */
    authorLogin: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The GitHub login of the authoring account, when GitHub could attribute one." })
    ),
    /** The web URL for the commit. */
    url: S.String.pipe(S.annotateKey({ description: "The web URL for the commit." })),
    /**
     * The parent commit shas, in the order GitHub lists them.
     *
     * **Details**
     *
     * Empty for a root commit, two or more for a merge commit. A required field, not an optional one: every commit
     * endpoint this package reads reports `parents`, so "which commit(s) did this come from" never needs a raw route.
     */
    parents: S.Array(S.String).pipe(
      S.annotateKey({ description: "The parent commit shas, in the order GitHub lists them." })
    )
  },
  { description: "A commit, projected to what callers read." }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)

  /**
   * The message's first line.
   *
   * **Example** (Extract the first message line)
   *
   * ```ts
   * import { CommitSummary } from "@beep/github/GitHubCommit"
   *
   * const commit = CommitSummary.make({
   *   sha: "abc123",
   *   message: "Fix parser\n\nPreserve empty input.",
   *   author: "Ada",
   *   url: "https://github.com/acme/project/commit/abc123",
   *   parents: ["def456"]
   * })
   * commit.subject // => "Fix parser"
   * ```
   *
   * @category getters
   */
  get subject(): string {
    return O.match(Str.indexOf("\n")(this.message), {
      onNone: () => this.message,
      onSome: (end) => Str.takeLeft(this.message, end)
    })
  }
}

export declare namespace CommitSummary {
  /**
   * {@link CommitSummary} as it is encoded.
   *
   * @see {@link CommitSummary} for the schema that checks fields such as `sha` and `message`
   * @category models
   */
  export interface Encoded {
    readonly sha: string
    readonly message: string
    readonly author: string
    readonly authorLogin?: string
    readonly url: string
    readonly parents: ReadonlyArray<string>
  }
}

/**
 * How a file changed in a commit or a comparison.
 *
 * **Example** (Recognize a renamed file status)
 *
 * ```ts
 * import { FileStatus } from "@beep/github/GitHubCommit"
 *
 * FileStatus.is.renamed("renamed") // => true
 * ```
 *
 * @see {@link FileStatus.Encoded} for the input alternatives including `"added"` and `"removed"`
 * @category models
 */
// literal-case: GitHub's diff-entry status values, as its commits API reports them
export const FileStatus = LiteralKit([
  "added",
  "removed",
  "modified",
  "renamed",
  "copied",
  "changed",
  "unchanged"
]).pipe($I.annotate("FileStatus", { description: "How a file changed in a commit or a comparison." }))

export type FileStatus = typeof FileStatus.Type

export declare namespace FileStatus {
  /**
   * {@link FileStatus} as it is encoded.
   *
   * @see {@link FileStatus} for the schema that distinguishes the cases including `"added"` and `"removed"`
   * @category models
   */
  export type Encoded = "added" | "removed" | "modified" | "renamed" | "copied" | "changed" | "unchanged"
}

/**
 * One changed file.
 *
 * **Example** (Inspect the path before a rename)
 *
 * ```ts
 * import { CommitFile } from "@beep/github/GitHubCommit"
 *
 * const file = CommitFile.make({
 *   path: "src/new.ts",
 *   status: "renamed",
 *   additions: 2,
 *   deletions: 1,
 *   previousPath: "src/old.ts"
 * })
 * file.previousPath // => "src/old.ts"
 * ```
 *
 * @see {@link CommitFile.Encoded} for fields such as `path` and `status`
 * @category models
 */
export class CommitFile extends S.Opaque<CommitFile, { readonly brand: unique symbol }>()(
  S.Struct({
    /** Repository-relative path, after any rename. */
    path: S.String.pipe(S.annotateKey({ description: "Repository-relative path, after any rename." })),
    /** What happened to it. */
    status: FileStatus.pipe(S.annotateKey({ description: "What happened to it." })),
    /** Lines added. */
    additions: S.Int.pipe(S.annotateKey({ description: "Lines added." })),
    /** Lines removed. */
    deletions: S.Int.pipe(S.annotateKey({ description: "Lines removed." })),
    /** The path before a rename or copy. */
    previousPath: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The path before a rename or copy." }))
  }).pipe($I.annotate("CommitFile", { description: "One changed file." }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace CommitFile {
  /**
   * {@link CommitFile} as it is encoded.
   *
   * @see {@link CommitFile} for the schema that checks fields such as `path` and `status`
   * @category models
   */
  export interface Encoded {
    readonly path: string
    readonly status: FileStatus.Encoded
    readonly additions: number
    readonly deletions: number
    readonly previousPath?: string
  }
}

/**
 * The result of comparing two refs.
 *
 * **Example** (Inspect commits ahead of base)
 *
 * ```ts
 * import { CommitComparison } from "@beep/github/GitHubCommit"
 *
 * const comparison = CommitComparison.make({ status: "ahead", aheadBy: 1, behindBy: 0, commits: [], files: [] })
 * comparison.aheadBy // => 1
 * ```
 *
 * @see {@link CommitComparison.Encoded} for fields such as `status` and `aheadBy`
 * @category models
 */
export class CommitComparison extends S.Opaque<CommitComparison, { readonly brand: unique symbol }>()(
  S.Struct({
    /** How head relates to base. */
    // literal-case: GitHub's comparison status values, as its compare API reports them
    status: S.Literals(["diverged", "ahead", "behind", "identical"]).pipe(
      S.annotateKey({ description: "How head relates to base." })
    ),
    /** Commits head has that base does not. */
    aheadBy: S.Int.pipe(S.annotateKey({ description: "Commits head has that base does not." })),
    /** Commits base has that head does not. */
    behindBy: S.Int.pipe(S.annotateKey({ description: "Commits base has that head does not." })),
    /** The commits in the range. */
    commits: S.Array(CommitSummary).pipe(S.annotateKey({ description: "The commits in the range." })),
    /** The files that differ, subject to GitHub's own 300-file cap on this endpoint. */
    files: S.Array(CommitFile).pipe(
      S.annotateKey({ description: "The files that differ, subject to GitHub's own 300-file cap on this endpoint." })
    )
  }).pipe($I.annotate("CommitComparison", { description: "The result of comparing two refs." }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace CommitComparison {
  /**
   * {@link CommitComparison} as it is encoded.
   *
   * @see {@link CommitComparison} for the schema that checks fields such as `status` and `aheadBy`
   * @category models
   */
  export interface Encoded {
    readonly status: "diverged" | "ahead" | "behind" | "identical"
    readonly aheadBy: number
    readonly behindBy: number
    readonly commits: ReadonlyArray<CommitSummary.Encoded>
    readonly files: ReadonlyArray<CommitFile.Encoded>
  }
}

/**
 * Read commits, list them, compare two refs and list the files a commit touched.
 *
 * @category services
 */
export interface GitHubCommitShape {
  /**
   * The files one commit touched, paginated by file.
   *
   * **Details**
   *
   * Data-first `changedFiles(ref, options)`; data-last `changedFiles(options)(ref)`. Pass `{}` to read every page,
   * 100 files at a time.
   *
   * GitHub pages this read by file inside a commit payload, at most 300 per page and 3000 in total. The payload is a
   * commit object, not an array, so it is not one of octokit's paginating routes: the walk is a custom page source
   * over the same engine every other paginated read uses.
   */
  readonly changedFiles: {
    /**
     * Data-last: the options first, then the ref.
     *
     * **Example** (List a commit's files, ref given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubCommitShape } from "@beep/github/GitHubCommit"
     * import { GitHubCommit } from "@beep/github/GitHubCommit"
     *
     * const program = Effect.gen(function* () {
     *   const commits: GitHubCommitShape = yield* GitHubCommit
     *   const filesOf = commits.changedFiles({})
     *   return yield* filesOf("abc123")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: {
      readonly page?: PageOptions | undefined
    }): (self: string) => Effect.Effect<ReadonlyArray<CommitFile>, GitHubError, Repo>
    /**
     * Data-first: the ref and the options in one call.
     *
     * **Example** (List every file a commit touched)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubCommitShape } from "@beep/github/GitHubCommit"
     * import { GitHubCommit } from "@beep/github/GitHubCommit"
     *
     * const program = Effect.gen(function* () {
     *   const commits: GitHubCommitShape = yield* GitHubCommit
     *   return yield* commits.changedFiles("abc123", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      self: string,
      options: { readonly page?: PageOptions | undefined }
    ): Effect.Effect<ReadonlyArray<CommitFile>, GitHubError, Repo>
  }

  /**
   * Compare two refs.
   *
   * **Details**
   *
   * Data-first `compare(base, head)`; data-last `compare(head)(base)`.
   *
   * **Gotchas**
   *
   * GitHub paginates this **by commit**, while the single-commit read paginates **by file** at 300 per page, so a
   * one-commit comparison is permanently truncated at 300 files no matter what you pass. That is GitHub's constraint;
   * use {@link GitHubCommitShape.changedFiles} to page every file of one commit.
   */
  readonly compare: {
    /**
     * Data-last: the head first, then the base.
     *
     * **Example** (Compare against a base given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubCommitShape } from "@beep/github/GitHubCommit"
     * import { GitHubCommit } from "@beep/github/GitHubCommit"
     *
     * const program = Effect.gen(function* () {
     *   const commits: GitHubCommitShape = yield* GitHubCommit
     *   const toFeature = commits.compare("feature")
     *   return yield* toFeature("main")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (head: string): (self: string) => Effect.Effect<CommitComparison, GitHubError, Repo>
    /**
     * Data-first: the base and the head in one call.
     *
     * **Example** (Compare main with a feature branch)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubCommitShape } from "@beep/github/GitHubCommit"
     * import { GitHubCommit } from "@beep/github/GitHubCommit"
     *
     * const program = Effect.gen(function* () {
     *   const commits: GitHubCommitShape = yield* GitHubCommit
     *   const comparison = yield* commits.compare("main", "feature")
     *   return comparison.aheadBy
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, head: string): Effect.Effect<CommitComparison, GitHubError, Repo>
  }

  /** Read one commit by sha or ref. */
  readonly get: (ref: string) => Effect.Effect<CommitSummary, GitHubError, Repo>

  /**
   * List commits reachable from `ref` (the default branch when omitted), newest first, optionally limited to those
   * touching `path`.
   */
  readonly list: (options?: {
    readonly ref?: string | undefined
    readonly path?: string | undefined
    readonly page?: PageOptions | undefined
  }) => Effect.Effect<ReadonlyArray<CommitSummary>, GitHubError, Repo>
}

const unstubbed = unstubbedFor(UnstubbedTarget.make({ service: "GitHubCommit" }))

/**
 * Read commits, compare refs and list changed files through GitHub's commits API.
 *
 * **Details**
 *
 * Provide it with {@link GitHubCommit.layer}, which needs a `GitHubClient`; each method also needs a `Repo` in `R`.
 * For commits as Git Database objects (trees, parents), use `GitCommit` instead.
 *
 * **Example** (List changed file paths between main and feature)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as Effect from "effect/Effect"
 *
 * import type { GitHubCommitShape } from "@beep/github/GitHubCommit"
 * import { GitHubCommit } from "@beep/github/GitHubCommit"
 *
 * const changedSinceMain = Effect.gen(function* () {
 *   const commits: GitHubCommitShape = yield* GitHubCommit
 *   const comparison = yield* commits.compare("main", "feature")
 *   return A.map(comparison.files, (file) => file.path)
 * })
 * Effect.isEffect(changedSinceMain) // => true
 * ```
 *
 * @category services
 */
export class GitHubCommit extends Context.Service<GitHubCommit, GitHubCommitShape>()($I.id("GitHubCommit")) {
  /**
   * The live service, built over a `GitHubClient`.
   *
   * **Example** (Construct a commit read with the live layer)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   *
   * import { GitHubCommit } from "@beep/github/GitHubCommit"
   *
   * const program = Effect.flatMap(GitHubCommit, (commits) => commits.get("main"))
   * const task = Effect.gen(function* () {
   *   const services = yield* Layer.build(GitHubCommit.layer)
   *   return yield* program.pipe(Effect.provideContext(services))
   * }).pipe(Effect.scoped)
   * Effect.isEffect(task) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<GitHubCommit, never, GitHubClient> = Layer.effect(
    GitHubCommit,
    Effect.gen(function* () {
      const client = yield* GitHubClient

      const get: GitHubCommitShape["get"] = Effect.fn("GitHubCommit.get")(function* (
        ref: string
      ): Effect.fn.Return<CommitSummary, GitHubError, Repo> {
        const { owner, repo } = yield* Repo
        const commit = yield* client.request("GET /repos/{owner}/{repo}/commits/{ref}", { owner, repo, ref })
        return yield* summarize(commit, "GitHubCommit.get")
      })

      const list: GitHubCommitShape["list"] = Effect.fn("GitHubCommit.list")(function* (options?: {
        readonly ref?: string | undefined
        readonly path?: string | undefined
        readonly page?: PageOptions | undefined
      }): Effect.fn.Return<ReadonlyArray<CommitSummary>, GitHubError, Repo> {
        const { owner, repo } = yield* Repo
        const params = {
          owner,
          repo,
          ...O.getSomesStruct({ sha: O.fromUndefinedOr(options?.ref), path: O.fromUndefinedOr(options?.path) })
        }
        const commits = yield* client.paginate("GET /repos/{owner}/{repo}/commits", params, pageOrAll(options?.page))
        return yield* Effect.forEach(commits, summarize("GitHubCommit.list"), { concurrency: 1 })
      })

      const compare: GitHubCommitShape["compare"] = dual(
        2,
        Effect.fn("GitHubCommit.compare")(function* (
          self: string,
          head: string
        ): Effect.fn.Return<CommitComparison, GitHubError, Repo> {
          const { owner, repo } = yield* Repo
          const comparison = yield* client.request("GET /repos/{owner}/{repo}/compare/{basehead}", {
            owner,
            repo,
            basehead: `${self}...${head}`
          })
          return yield* comparisonOf(comparison)
        })
      )

      const changedFiles: GitHubCommitShape["changedFiles"] = dual(
        2,
        Effect.fn("GitHubCommit.changedFiles")(function* (
          self: string,
          options: { readonly page?: PageOptions | undefined }
        ): Effect.fn.Return<ReadonlyArray<CommitFile>, GitHubError, Repo> {
          const { owner, repo } = yield* Repo
          const page = pageOrAll(options.page)
          const perPage = perPageOf(page)
          return yield* Stream.runCollect(
            paginate(() => filePages({ client, owner, repo, ref: self, perPage }), page.maxPages)
          )
        })
      )

      return GitHubCommit.of({ changedFiles, compare, get, list })
    })
  )

  /**
   * An in-memory double; an unstubbed member returns an effect that dies naming itself.
   *
   * **Example** (Override the commit listing)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { GitHubCommit } from "@beep/github/GitHubCommit"
   *
   * const commits = GitHubCommit.makeTest({ list: () => Effect.succeed([]) })
   * Effect.isEffect(commits.list()) // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<GitHubCommitShape>): GitHubCommitShape => {
    const given: Partial<GitHubCommitShape> = P.isUndefined(overrides) ? {} : overrides
    const changedFiles: GitHubCommitShape["changedFiles"] = P.isUndefined(given.changedFiles)
      ? dual(2, (_self: string, _options: unknown) => Effect.die(unstubbed("changedFiles")))
      : given.changedFiles
    const compare: GitHubCommitShape["compare"] = P.isUndefined(given.compare)
      ? dual(2, (_self: string, _head: string) => Effect.die(unstubbed("compare")))
      : given.compare
    const get: GitHubCommitShape["get"] = P.isUndefined(given.get) ? () => Effect.die(unstubbed("get")) : given.get
    const list: GitHubCommitShape["list"] = P.isUndefined(given.list) ? () => Effect.die(unstubbed("list")) : given.list
    return { changedFiles, compare, get, list }
  }

  /**
   * {@link GitHubCommit.makeTest} behind a `Layer`.
   *
   * **Example** (Provide a commit test layer)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   *
   * import { GitHubCommit } from "@beep/github/GitHubCommit"
   *
   * const program = GitHubCommit.pipe(Effect.as("ready"))
   * const task = Effect.gen(function* () {
   *   const services = yield* Layer.build(GitHubCommit.layerTest())
   *   return yield* program.pipe(Effect.provideContext(services))
   * }).pipe(Effect.scoped)
   * Effect.runSync(task) // => "ready"
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<GitHubCommitShape>): Layer.Layer<GitHubCommit> =>
    Layer.sync(GitHubCommit, () => {
      const shape = GitHubCommit.makeTest(overrides)
      const changedFiles: GitHubCommitShape["changedFiles"] = shape.changedFiles
      const compare: GitHubCommitShape["compare"] = shape.compare
      const get: GitHubCommitShape["get"] = shape.get
      const list: GitHubCommitShape["list"] = shape.list
      return GitHubCommit.of({ changedFiles, compare, get, list })
    })
}

class CommitResponse extends S.Opaque<CommitResponse, { readonly brand: unique symbol }>()(
  S.Struct({
    sha: S.String,
    html_url: S.String,
    commit: S.Struct({
      message: S.String,
      author: S.Struct({ name: S.String.pipe(S.NullOr, S.optionalKey) }).pipe(S.NullOr, S.optionalKey)
    }),
    author: S.Struct({ login: S.optionalKey(S.String) }).pipe(S.NullOr, S.optionalKey),
    parents: S.Array(S.Struct({ sha: S.String }))
  }).pipe(
    $I.annotate("CommitResponse", {
      description:
        "The selected fields used to summarize a commit response. `author.login` is optional: GitHub answers an empty `author` object for a commit it cannot attribute to an account."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

const summarize: {
  (operation: string): (input: unknown) => Effect.Effect<CommitSummary, GitHubError>
  (input: unknown, operation: string): Effect.Effect<CommitSummary, GitHubError>
} = dual(
  2,
  Effect.fn("GitHubCommit.summarize")(function* (
    input: unknown,
    operation: string
  ): Effect.fn.Return<CommitSummary, GitHubError> {
    const raw = yield* CommitResponse.decodeUnknownEffect(input).pipe(
      Effect.mapError((cause) =>
        GitHubError.decode(operation, { reason: "GitHub returned an unexpected commit", cause })
      )
    )
    const gitAuthor = raw.commit.author
    const author = P.isNotNullish(gitAuthor) && P.isString(gitAuthor.name) ? gitAuthor.name : UNKNOWN_AUTHOR
    const parents = A.map(raw.parents, (parent) => parent.sha)
    return CommitSummary.make({
      sha: raw.sha,
      message: raw.commit.message,
      author,
      ...O.getSomesStruct({ authorLogin: O.fromUndefinedOr(raw.author?.login) }),
      url: raw.html_url,
      parents
    })
  })
)

/**
 * The diff-entry fields the CommitFile projection reads.
 *
 * **Details**
 *
 * The projection produces a {@link CommitFile}. The files endpoint used by `PullRequest.listFiles` returns
 * the same wire shape.
 *
 * **Example** (Recognize a diff entry)
 *
 * ```ts
 * import { RawFile } from "@beep/github/GitHubCommit"
 *
 * RawFile.is({ filename: "src/parser.ts", status: "modified", additions: 3, deletions: 1 }) // => true
 * ```
 *
 * @see {@link RawFile.Encoded} for fields such as `additions` and `deletions`
 * @category models
 */
export class RawFile extends S.Opaque<RawFile, { readonly brand: unique symbol }>()(
  S.Struct({
    /** Lines added. */
    additions: S.Finite.pipe(S.annotateKey({ description: "Lines added." })),
    /** Lines removed. */
    deletions: S.Finite.pipe(S.annotateKey({ description: "Lines removed." })),
    /** Repository-relative path, after any rename. */
    filename: S.String.pipe(S.annotateKey({ description: "Repository-relative path, after any rename." })),
    /** The path before a rename or copy. */
    previous_filename: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The path before a rename or copy." })
    ),
    /** GitHub's change status, validated against {@link FileStatus} by the projection. */
    status: S.String.pipe(S.annotateKey({ description: "GitHub's change status, validated by the projection." }))
  }).pipe($I.annotate("RawFile", { description: "The diff-entry fields the CommitFile projection reads." }))
) {
  static readonly is = S.is(this)
}

export declare namespace RawFile {
  /**
   * The plain diff-entry shape accepted by {@link fileOf}, so a caller can pass a REST payload.
   *
   * @see {@link RawFile} for the schema that checks fields such as `additions` and `deletions`
   * @category models
   */
  export interface Encoded {
    readonly additions: number
    readonly deletions: number
    readonly filename: string
    readonly previous_filename?: string
    readonly status: string
  }
}

class ComparisonResponse extends S.Opaque<ComparisonResponse, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.String,
    ahead_by: S.Finite,
    behind_by: S.Finite,
    commits: S.Array(CommitResponse),
    files: RawFile.pipe(S.Array, S.OptionFromOptionalNullOr)
  }).pipe(
    $I.annotate("ComparisonResponse", {
      description: "The selected comparison fields, including nested commits and diff entries."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

/**
 * Project a GitHub diff entry to a {@link CommitFile}, failing as kind `Decode` under `operation` when its status is
 * not one GitHub defines.
 *
 * **Details**
 *
 * Shared with `PullRequest.listFiles`, whose files endpoint answers with the same wire shape.
 *
 * **Example** (Project a GitHub diff entry)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { fileOf } from "@beep/github/GitHubCommit"
 *
 * const file = Effect.runSync(
 *   fileOf({ filename: "src/parser.ts", status: "modified", additions: 3, deletions: 1 }, "example")
 * )
 * file.path // => "src/parser.ts"
 * ```
 *
 * @category converting
 */
export const fileOf: {
  /**
   * Data-last: the operation first, then the diff entry.
   *
   * **Example** (Project every entry of a page)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { fileOf } from "@beep/github/GitHubCommit"
   *
   * const entries = [{ filename: "a.ts", status: "added", additions: 1, deletions: 0 }]
   * const files = Effect.runSync(Effect.forEach(entries, fileOf("example"), { concurrency: 1 }))
   * files.length // => 1
   * ```
   */
  (operation: string): (raw: RawFile.Encoded) => Effect.Effect<CommitFile, GitHubError>
  /**
   * Data-first: the diff entry and the operation in one call.
   *
   * **Example** (Project one diff entry)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { fileOf } from "@beep/github/GitHubCommit"
   *
   * const file = Effect.runSync(fileOf({ filename: "a.ts", status: "added", additions: 1, deletions: 0 }, "example"))
   * file.status // => "added"
   * ```
   */
  (raw: RawFile.Encoded, operation: string): Effect.Effect<CommitFile, GitHubError>
} = dual(
  2,
  Effect.fn("GitHubCommit.fileOf")(function* (
    raw: RawFile.Encoded,
    operation: string
  ): Effect.fn.Return<CommitFile, GitHubError> {
    return yield* CommitFile.decodeUnknownEffect({
      path: raw.filename,
      status: raw.status,
      additions: raw.additions,
      deletions: raw.deletions,
      ...O.getSomesStruct({ previousPath: O.fromUndefinedOr(raw.previous_filename) })
    }).pipe(
      Effect.mapError((cause) =>
        GitHubError.decode(operation, { reason: "GitHub returned an unexpected commit file", cause })
      )
    )
  })
)

const comparisonFailure = (cause: unknown): GitHubError =>
  GitHubError.decode("GitHubCommit.compare", { reason: "GitHub returned an unexpected commit comparison", cause })

const comparisonOf = Effect.fn("GitHubCommit.comparisonOf")(function* (
  input: unknown
): Effect.fn.Return<CommitComparison, GitHubError> {
  const selected = yield* ComparisonResponse.decodeUnknownEffect(input).pipe(Effect.mapError(comparisonFailure))
  const commits = yield* Effect.forEach(selected.commits, summarize("GitHubCommit.compare"), { concurrency: 1 })
  const files = yield* O.match(selected.files, {
    onNone: () => Effect.succeed(A.empty<CommitFile>()),
    onSome: (entries) => Effect.forEach(entries, fileOf("GitHubCommit.compare"), { concurrency: 1 })
  })
  return yield* CommitComparison.decodeUnknownEffect({
    status: selected.status,
    aheadBy: selected.ahead_by,
    behindBy: selected.behind_by,
    commits,
    files
  }).pipe(Effect.mapError(comparisonFailure))
})

interface FilePagesRequest {
  readonly client: GitHubClientShape
  readonly owner: string
  readonly repo: string
  readonly ref: string
  readonly perPage: number
}

const filePages = (request: FilePagesRequest): PageSource<CommitFile> => {
  let page = 0
  let finished = false
  const next: PageSource<CommitFile>["next"] = Effect.suspend(() => {
    if (finished) return Effect.succeedNone
    page += 1
    return request.client
      .request("GET /repos/{owner}/{repo}/commits/{ref}", {
        owner: request.owner,
        repo: request.repo,
        ref: request.ref,
        page,
        per_page: request.perPage
      })
      .pipe(
        Effect.flatMap((commit) => {
          const files: ReadonlyArray<RawFile.Encoded> = P.isUndefined(commit.files) ? [] : commit.files
          if (A.length(files) < request.perPage) finished = true
          return A.isReadonlyArrayNonEmpty(files)
            ? Effect.asSome(Effect.forEach(files, fileOf("GitHubCommit.changedFiles"), { concurrency: 1 }))
            : Effect.succeedNone
        })
      )
  })
  return { next }
}
