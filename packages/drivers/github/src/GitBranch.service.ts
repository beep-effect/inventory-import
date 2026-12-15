/**
 * Branch refs through GitHub's Git Database API.
 *
 * **Details**
 *
 * Creates, moves, reads and removes branch refs over REST, and creates a branch linked to an issue over GraphQL. No
 * local git runs; `@beep/git` is the package that runs git.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { GitHubClientShape } from "./GitHubClient.service.ts"
import { GitHubClient } from "./GitHubClient.service.ts"
import { GitHubError } from "./GitHubError.rules.ts"
import type { GitHubGraphQLError } from "./GraphQL.schema.ts"
import { GraphQLDocument } from "./GraphQL.schema.ts"
import { Repo } from "./Repo.service.ts"
import { $I } from "./internal/identity.ts"
import { foundOption } from "./internal/responses.ts"
import { UnstubbedTarget, unstubbedFor } from "./internal/testDouble.ts"

class GitBranchRef extends S.Class<GitBranchRef, { readonly brand: unique symbol }>($I.id("GitBranchRef"))(
  {
    object: S.Struct({ sha: S.String }).pipe(S.annotateKey({ description: "The commit the ref points at." }))
  },
  { description: "The commit SHA selected from a GitHub branch ref response." }
) {
  static readonly decodeEffect = S.decodeEffect(this)
}

const CreateLinkedBranch = GraphQLDocument.make({
  name: "createLinkedBranch",
  document: `mutation ($issueId: ID!, $name: String!, $oid: GitObjectID!, $repositoryId: ID!) {
  createLinkedBranch(input: { issueId: $issueId, name: $name, oid: $oid, repositoryId: $repositoryId }) {
    linkedBranch { id }
  }
}`,
  response: S.Struct({})
})<{
  readonly issueId: string
  readonly name: string
  readonly oid: string
  readonly repositoryId: string
}>()

/**
 * What GitBranch.upsert did: created the branch or reset it.
 *
 * **Example** (Recognise an upsert outcome)
 *
 * ```ts
 * import { BranchOutcome } from "@beep/github/GitBranch"
 *
 * BranchOutcome.is.Reset("Reset") // => true
 * ```
 *
 * @category models
 */
export const BranchOutcome = LiteralKit(["Created", "Reset"]).pipe(
  $I.annotate("BranchOutcome", { description: "What GitBranch.upsert did: created the branch or reset it." })
)

export type BranchOutcome = typeof BranchOutcome.Type

export declare namespace BranchOutcome {
  /**
   * {@link BranchOutcome} as it is encoded.
   *
   * @category models
   */
  export type Encoded = "Created" | "Reset"
}

/**
 * Branch refs in GitHub's Git Database API.
 *
 * **Details**
 *
 * Not local git. Despite the name this is `POST /repos/…/git/refs` and friends: no subprocess, no working tree, no
 * checkout. `@beep/git` is the package that runs git.
 *
 * @category services
 */
export interface GitBranchShape {
  /**
   * Create a branch at `sha`. Fails `AlreadyExists` when it is already there.
   *
   * **Details**
   *
   * Data-first `create(name, sha)`; data-last `create(sha)(name)`.
   */
  readonly create: {
    /**
     * Data-last: the commit first, then the branch name.
     *
     * **Example** (Create a branch, name given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitBranchShape } from "@beep/github/GitBranch"
     * import { GitBranch } from "@beep/github/GitBranch"
     *
     * const program = Effect.gen(function* () {
     *   const branches: GitBranchShape = yield* GitBranch
     *   return yield* branches.create("commit-sha")("release")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (sha: string): (self: string) => Effect.Effect<void, GitHubError, Repo>
    /**
     * Data-first: the branch name and the commit in one call.
     *
     * **Example** (Create a branch)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitBranchShape } from "@beep/github/GitBranch"
     * import { GitBranch } from "@beep/github/GitBranch"
     *
     * const program = Effect.gen(function* () {
     *   const branches: GitBranchShape = yield* GitBranch
     *   return yield* branches.create("release", "commit-sha")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, sha: string): Effect.Effect<void, GitHubError, Repo>
  }

  /**
   * Create a branch linked to an issue, as the GitHub UI's "create a branch" button does.
   *
   * **Details**
   *
   * The one operation in this package with no REST equivalent: GitHub exposes `createLinkedBranch` only through
   * GraphQL, which is why the document is owned here rather than left in a consumer. A linked branch shows up on the
   * issue and closes it when the branch's pull request merges; a branch made with `create` does neither.
   *
   * **Example** (Create a branch linked to an issue)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { GitBranchShape } from "@beep/github/GitBranch"
   * import { GitBranch } from "@beep/github/GitBranch"
   *
   * const program = Effect.gen(function* () {
   *   const branches: GitBranchShape = yield* GitBranch
   *   return yield* branches.createLinked({
   *     issueNodeId: "issue-id",
   *     repositoryNodeId: "repository-id",
   *     name: "fix-issue",
   *     sha: "commit-sha"
   *   })
   * })
   * Effect.isEffect(program) // => true
   * ```
   */
  readonly createLinked: (input: {
    readonly issueNodeId: string
    readonly repositoryNodeId: string
    readonly name: string
    readonly sha: string
  }) => Effect.Effect<void, GitHubGraphQLError, Repo>

  /**
   * Is the branch there? A 404 is `false`, not an error.
   *
   * **Example** (Ask whether a branch exists)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { GitBranchShape } from "@beep/github/GitBranch"
   * import { GitBranch } from "@beep/github/GitBranch"
   *
   * const program = Effect.gen(function* () {
   *   const branches: GitBranchShape = yield* GitBranch
   *   return yield* branches.exists("release")
   * })
   * Effect.isEffect(program) // => true
   * ```
   */
  readonly exists: (name: string) => Effect.Effect<boolean, GitHubError, Repo>

  /**
   * Remove the branch.
   *
   * **Example** (Remove a branch)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { GitBranchShape } from "@beep/github/GitBranch"
   * import { GitBranch } from "@beep/github/GitBranch"
   *
   * const program = Effect.gen(function* () {
   *   const branches: GitBranchShape = yield* GitBranch
   *   return yield* branches.remove("preview")
   * })
   * Effect.isEffect(program) // => true
   * ```
   */
  readonly remove: (name: string) => Effect.Effect<void, GitHubError, Repo>

  /**
   * Force the branch to `sha`. Fails `NotFound` when it does not exist.
   *
   * **Details**
   *
   * Data-first `reset(name, sha)`; data-last `reset(sha)(name)`.
   */
  readonly reset: {
    /**
     * Data-last: the commit first, then the branch name.
     *
     * **Example** (Reset a branch, name given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitBranchShape } from "@beep/github/GitBranch"
     * import { GitBranch } from "@beep/github/GitBranch"
     *
     * const program = Effect.gen(function* () {
     *   const branches: GitBranchShape = yield* GitBranch
     *   return yield* branches.reset("commit-sha")("release")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (sha: string): (self: string) => Effect.Effect<void, GitHubError, Repo>
    /**
     * Data-first: the branch name and the commit in one call.
     *
     * **Example** (Reset a branch)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitBranchShape } from "@beep/github/GitBranch"
     * import { GitBranch } from "@beep/github/GitBranch"
     *
     * const program = Effect.gen(function* () {
     *   const branches: GitBranchShape = yield* GitBranch
     *   return yield* branches.reset("release", "commit-sha")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, sha: string): Effect.Effect<void, GitHubError, Repo>
  }

  /**
   * The commit the branch points at. Fails `NotFound` when it does not exist.
   *
   * **Example** (Read the commit of a branch)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { GitBranchShape } from "@beep/github/GitBranch"
   * import { GitBranch } from "@beep/github/GitBranch"
   *
   * const program = Effect.gen(function* () {
   *   const branches: GitBranchShape = yield* GitBranch
   *   return yield* branches.sha("main")
   * })
   * Effect.isEffect(program) // => true
   * ```
   */
  readonly sha: (name: string) => Effect.Effect<string, GitHubError, Repo>

  /**
   * As `sha`, with absence as `Option.none`.
   *
   * **Example** (Read the commit of a branch that may be absent)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { GitBranchShape } from "@beep/github/GitBranch"
   * import { GitBranch } from "@beep/github/GitBranch"
   *
   * const program = Effect.gen(function* () {
   *   const branches: GitBranchShape = yield* GitBranch
   *   return yield* branches.shaOption("preview")
   * })
   * Effect.isEffect(program) // => true
   * ```
   */
  readonly shaOption: (name: string) => Effect.Effect<O.Option<string>, GitHubError, Repo>

  /**
   * Point `name` at `sha`, creating it if needed.
   *
   * **Details**
   *
   * Data-first `upsert(name, sha)`; data-last `upsert(sha)(name)`.
   *
   * **Gotchas**
   *
   * One call, one intent. Creating a branch that may already exist needs no `exists` check, no catch and no second
   * attempt: this creates the ref, and when GitHub answers `AlreadyExists` it resets the ref to `sha`. It is one round
   * trip in the common case and two in the raced one, and the recovery resets rather than inheriting a branch a
   * concurrent creator rooted somewhere else. The result says which happened: `"Created"` or `"Reset"`.
   *
   * A reset is observable, and open pull requests react to it. Resetting a branch to its pull request's base makes
   * that pull request's head equal its base, and GitHub auto-closes a pull request whose diff is empty. When the end
   * state is "the target head plus a commit", build the commit first (`GitCommit.get` the target for its `treeSha`,
   * `createTree` on it, `createCommit` with the target as parent) and upsert once, straight to the finished sha, so
   * the ref never rests on the bare target head.
   */
  readonly upsert: {
    /**
     * Data-last: the commit first, then the branch name.
     *
     * **Example** (Create or reset a branch, name given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitBranchShape } from "@beep/github/GitBranch"
     * import { GitBranch } from "@beep/github/GitBranch"
     *
     * const program = Effect.gen(function* () {
     *   const branches: GitBranchShape = yield* GitBranch
     *   return yield* branches.upsert("commit-sha")("release")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (sha: string): (self: string) => Effect.Effect<BranchOutcome, GitHubError, Repo>
    /**
     * Data-first: the branch name and the commit in one call.
     *
     * **Example** (Create or reset a branch)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitBranchShape } from "@beep/github/GitBranch"
     * import { GitBranch } from "@beep/github/GitBranch"
     *
     * const program = Effect.gen(function* () {
     *   const branches: GitBranchShape = yield* GitBranch
     *   return yield* branches.upsert("release", "commit-sha")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, sha: string): Effect.Effect<BranchOutcome, GitHubError, Repo>
  }
}

const unstubbed = unstubbedFor(UnstubbedTarget.make({ service: "GitBranch" }))

/**
 * Create, move, read and remove branch refs through GitHub's Git Database API, with an `upsert` that needs no
 * existence check.
 *
 * **Details**
 *
 * Provide it with {@link GitBranch.layer}, which needs a `GitHubClient`; each method also needs a `Repo` in `R`.
 * Branch names are accepted as `main`, `heads/main` or `refs/heads/main`.
 *
 * **Example** (Create or reset a branch to a commit)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { GitBranch } from "@beep/github/GitBranch"
 *
 * const ensureBranch = Effect.gen(function* () {
 *   const branches = yield* GitBranch
 *   return yield* branches.upsert("release", "commit-sha")
 * })
 * Effect.isEffect(ensureBranch) // => true
 * ```
 *
 * @category services
 */
export class GitBranch extends Context.Service<GitBranch, GitBranchShape>()($I.id("GitBranch")) {
  /**
   * The live service, built over a `GitHubClient`.
   *
   * **Gotchas**
   *
   * The callback is written `(client) => make(client)` rather than passed as `make` directly, and that is
   * load-bearing: a static initializer runs while the module body is still evaluating, so naming a `const` declared
   * further down throws at import time with a clean typecheck. Wrapping it in an arrow defers the read to when the
   * layer is built.
   *
   * **Example** (Inspect the live service layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { GitBranch } from "@beep/github/GitBranch"
   *
   * Layer.isLayer(GitBranch.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<GitBranch, never, GitHubClient> = Layer.effect(
    this,
    Effect.map(GitHubClient, (client) => make(client))
  )

  /**
   * An in-memory double: stub the members a test exercises, and every other member dies naming itself when it runs.
   *
   * **Example** (Stub a test service member)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { GitBranch } from "@beep/github/GitBranch"
   *
   * const service = GitBranch.makeTest({ exists: () => Effect.succeed(true) })
   * Effect.runSync(service.exists("main")) // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<GitBranchShape>): GitBranchShape => {
    const create: GitBranchShape["create"] = P.isUndefined(overrides?.create)
      ? dual(2, (_self: string, _sha: string) => Effect.die(unstubbed("create")))
      : overrides.create
    const createLinked: GitBranchShape["createLinked"] = P.isUndefined(overrides?.createLinked)
      ? () => Effect.die(unstubbed("createLinked"))
      : overrides.createLinked
    const exists: GitBranchShape["exists"] = P.isUndefined(overrides?.exists)
      ? () => Effect.die(unstubbed("exists"))
      : overrides.exists
    const remove: GitBranchShape["remove"] = P.isUndefined(overrides?.remove)
      ? () => Effect.die(unstubbed("remove"))
      : overrides.remove
    const reset: GitBranchShape["reset"] = P.isUndefined(overrides?.reset)
      ? dual(2, (_self: string, _sha: string) => Effect.die(unstubbed("reset")))
      : overrides.reset
    const sha: GitBranchShape["sha"] = P.isUndefined(overrides?.sha)
      ? () => Effect.die(unstubbed("sha"))
      : overrides.sha
    const shaOption: GitBranchShape["shaOption"] = P.isUndefined(overrides?.shaOption)
      ? () => Effect.die(unstubbed("shaOption"))
      : overrides.shaOption
    const upsert: GitBranchShape["upsert"] = P.isUndefined(overrides?.upsert)
      ? dual(2, (_self: string, _sha: string) => Effect.die(unstubbed("upsert")))
      : overrides.upsert
    return { create, createLinked, exists, remove, reset, sha, shaOption, upsert }
  }

  /**
   * {@link GitBranch.makeTest} behind a `Layer`.
   *
   * **Example** (Construct a test service layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { GitBranch } from "@beep/github/GitBranch"
   *
   * Layer.isLayer(GitBranch.layerTest()) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<GitBranchShape>): Layer.Layer<GitBranch> =>
    Layer.sync(GitBranch, () => {
      const shape = GitBranch.makeTest(overrides)
      const create: GitBranchShape["create"] = shape.create
      const createLinked: GitBranchShape["createLinked"] = shape.createLinked
      const exists: GitBranchShape["exists"] = shape.exists
      const remove: GitBranchShape["remove"] = shape.remove
      const reset: GitBranchShape["reset"] = shape.reset
      const sha: GitBranchShape["sha"] = shape.sha
      const shaOption: GitBranchShape["shaOption"] = shape.shaOption
      const upsert: GitBranchShape["upsert"] = shape.upsert
      return GitBranch.of({ create, createLinked, exists, remove, reset, sha, shaOption, upsert })
    })
}

const shortName = (name: string): string => pipe(name, Str.replace(/^refs\/heads\//u, ""), Str.replace(/^heads\//u, ""))

const stripSpaces = Str.replace(/^\s+|\s+$/gu, "")

const rejectEmpty: {
  (operation: string, name: string): Effect.Effect<string, GitHubError>
  (name: string): (operation: string) => Effect.Effect<string, GitHubError>
} = dual(2, (operation: string, name: string): Effect.Effect<string, GitHubError> => {
  const short = stripSpaces(shortName(name))
  return Str.isEmpty(short)
    ? Effect.fail(GitHubError.rejected(operation, 422, "a branch name is required"))
    : Effect.succeed(short)
})

const make = (client: GitHubClientShape): GitBranchShape => {
  const create: GitBranchShape["create"] = dual(
    2,
    Effect.fn("GitBranch.create")(function* (branch: string, sha: string): Effect.fn.Return<void, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      const short = yield* rejectEmpty("GitBranch.create", branch)
      yield* client.request("POST /repos/{owner}/{repo}/git/refs", { owner, repo, ref: `refs/heads/${short}`, sha })
    })
  )

  const reset: GitBranchShape["reset"] = dual(
    2,
    Effect.fn("GitBranch.reset")(function* (branch: string, sha: string): Effect.fn.Return<void, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      const short = yield* rejectEmpty("GitBranch.reset", branch)
      yield* client.request("PATCH /repos/{owner}/{repo}/git/refs/{ref}", {
        owner,
        repo,
        ref: `heads/${short}`,
        sha,
        force: true
      })
    })
  )

  const upsert: GitBranchShape["upsert"] = dual(
    2,
    Effect.fn("GitBranch.upsert")(function* (
      branch: string,
      sha: string
    ): Effect.fn.Return<BranchOutcome, GitHubError, Repo> {
      const short = yield* rejectEmpty("GitBranch.upsert", branch)
      return yield* create(short, sha).pipe(
        Effect.as(BranchOutcome.Enum.Created),
        Effect.catchIf(GitHubError.hasKind("AlreadyExists"), () =>
          reset(short, sha).pipe(Effect.as(BranchOutcome.Enum.Reset))
        )
      )
    })
  )

  const readRef: {
    (operation: string, branch: string): Effect.Effect<GitBranchRef, GitHubError, Repo>
    (branch: string): (operation: string) => Effect.Effect<GitBranchRef, GitHubError, Repo>
  } = dual(
    2,
    Effect.fn("GitBranch.readRef")(function* (
      operation: string,
      branch: string
    ): Effect.fn.Return<GitBranchRef, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      const short = yield* rejectEmpty(operation, branch)
      const ref = yield* client.request("GET /repos/{owner}/{repo}/git/ref/{ref}", {
        owner,
        repo,
        ref: `heads/${short}`
      })
      return yield* GitBranchRef.decodeEffect(ref).pipe(
        Effect.mapError((cause) =>
          GitHubError.decode(operation, { reason: "GitHub returned an unexpected branch ref", cause })
        )
      )
    })
  )

  const shaOption: GitBranchShape["shaOption"] = Effect.fn("GitBranch.shaOption")(function* (
    branch: string
  ): Effect.fn.Return<O.Option<string>, GitHubError, Repo> {
    return yield* foundOption(readRef("GitBranch.shaOption", branch).pipe(Effect.map((ref) => ref.object.sha)))
  })

  const exists: GitBranchShape["exists"] = Effect.fn("GitBranch.exists")(function* (
    branch: string
  ): Effect.fn.Return<boolean, GitHubError, Repo> {
    return yield* shaOption(branch).pipe(Effect.map(O.isSome))
  })

  const sha: GitBranchShape["sha"] = Effect.fn("GitBranch.sha")(function* (
    branch: string
  ): Effect.fn.Return<string, GitHubError, Repo> {
    const ref = yield* readRef("GitBranch.sha", branch)
    return ref.object.sha
  })

  const createLinked: GitBranchShape["createLinked"] = Effect.fn("GitBranch.createLinked")(function* (input: {
    readonly issueNodeId: string
    readonly repositoryNodeId: string
    readonly name: string
    readonly sha: string
  }): Effect.fn.Return<void, GitHubGraphQLError, Repo> {
    yield* client.graphql(CreateLinkedBranch, {
      issueId: input.issueNodeId,
      repositoryId: input.repositoryNodeId,
      name: shortName(input.name),
      oid: input.sha
    })
  })

  const remove: GitBranchShape["remove"] = Effect.fn("GitBranch.remove")(function* (
    branch: string
  ): Effect.fn.Return<void, GitHubError, Repo> {
    const { owner, repo } = yield* Repo
    const short = yield* rejectEmpty("GitBranch.remove", branch)
    yield* client.request("DELETE /repos/{owner}/{repo}/git/refs/{ref}", { owner, repo, ref: `heads/${short}` })
  })

  return { create, createLinked, exists, remove, reset, sha, shaOption, upsert }
}
