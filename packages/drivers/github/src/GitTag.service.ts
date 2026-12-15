/**
 * Tag refs through GitHub's Git Database API.
 *
 * **Details**
 *
 * Creates, moves, resolves, lists and removes tag refs, and finds the highest version-shaped tag with `@beep/semver`.
 * Annotated tags are dereferenced to the commit they point at.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual, flow, pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { SemVer } from "@beep/semver/SemVer"

import type { GitHubClientShape } from "./GitHubClient.service.ts"
import { GitHubClient } from "./GitHubClient.service.ts"
import { GitHubError } from "./GitHubError.rules.ts"
import { Repo } from "./Repo.service.ts"
import type * as Rest from "./Rest.schema.ts"
import { PageOptions } from "./Rest.schema.ts"
import { $I } from "./internal/identity.ts"
import { pageOrAll } from "./internal/responses.ts"
import { UnstubbedTarget, unstubbedFor } from "./internal/testDouble.ts"

const MAX_TAG_PEEL = 5

// literal-case: GitHub Git Database object types a tag ref can point at
const GitTagObjectKind = LiteralKit(["commit", "tag"]).pipe(
  $I.annotate("GitTagObjectKind", { description: "The Git object types a tag is dereferenced through." })
)

class GitTagName extends S.Opaque<GitTagName, { readonly brand: unique symbol }>()(
  S.Struct({ name: S.String }).pipe(
    $I.annotate("GitTagName", { description: "The tag name inspected before semver candidate selection." })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
}

class GitTagEntry extends S.Opaque<GitTagEntry, { readonly brand: unique symbol }>()(
  S.Struct({ name: S.String, commit: S.Struct({ sha: S.String }) }).pipe(
    $I.annotate("GitTagEntry", {
      description: "The name and nested commit SHA selected from a GitHub tag page entry."
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
}

/**
 * A tag and the commit it ultimately points at.
 *
 * **Example** (Construct a resolved tag reference)
 *
 * ```ts
 * import { TagRef } from "@beep/github/GitTag"
 *
 * TagRef.make({ tag: "v1.2.3", sha: "abc123" }).sha // => "abc123"
 * ```
 *
 * @category models
 */
export class TagRef extends S.Opaque<TagRef, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The tag name, without `refs/tags/`. */
    tag: S.NonEmptyString.pipe(S.annotateKey({ description: "The tag name, without `refs/tags/`." })),
    /** The **commit** sha, with annotated tags already dereferenced. */
    sha: S.String.pipe(S.annotateKey({ description: "The **commit** sha, with annotated tags already dereferenced." }))
  }).pipe($I.annotate("TagRef", { description: "A tag and the commit it ultimately points at." }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace TagRef {
  /**
   * {@link TagRef} as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly tag: string
    readonly sha: string
  }
}

/**
 * A tag whose name carries a version.
 *
 * **Example** (Construct a tag with its parsed version)
 *
 * ```ts
 * import { SemverTag } from "@beep/github/GitTag"
 * import { SemVer } from "@beep/semver/SemVer"
 *
 * const tag = SemverTag.make({ tag: "v1.2.3", sha: "abc123", version: SemVer.of(1, 2, 3) })
 * tag.version.toString() // => "1.2.3"
 * ```
 *
 * @category models
 */
export class SemverTag extends S.Opaque<SemverTag, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The tag name as GitHub has it. */
    tag: S.NonEmptyString.pipe(S.annotateKey({ description: "The tag name as GitHub has it." })),
    /** The commit sha. */
    sha: S.String.pipe(S.annotateKey({ description: "The commit sha." })),
    /** The version read out of the name. */
    version: SemVer.pipe(S.annotateKey({ description: "The version read out of the name." }))
  }).pipe($I.annotate("SemverTag", { description: "A tag whose name carries a version." }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace SemverTag {
  /**
   * {@link SemverTag} as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly tag: string
    readonly sha: string
    readonly version: SemVer.Encoded
  }
}

/**
 * Reads a version out of a tag name.
 *
 * **Details**
 *
 * The default covers the three shapes `@effected/workspaces`' `ReleaseTag` produces: `v1.2.3`, `pkg@v1.2.3` and
 * `@scope/pkg@1.2.3`. Taking the text after the **last** `@` is what makes the scoped form work, since the scope
 * itself contains one.
 *
 * @category models
 */
export type VersionFromTag = (tag: string) => O.Option<string>

/**
 * The default {@link VersionFromTag}: the text after the last `@` that is not the first character, without a
 * leading `v`, and none when nothing is left.
 *
 * **Example** (Extract a scoped package version and detect absence)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { versionFromTag } from "@beep/github/GitTag"
 *
 * versionFromTag("@scope/pkg@v1.2.3") // => O.some("1.2.3")
 * O.isNone(versionFromTag("v")) // => true
 * ```
 *
 * @category converting
 */
export const versionFromTag: VersionFromTag = (tag) =>
  pipe(tag, Str.replace(/^[\s\S]+@/, ""), Str.replace(/^v/, ""), O.liftPredicate(Str.isNonEmpty))

/**
 * How to pick the newest version-shaped tag.
 *
 * **Details**
 *
 * A service option record rather than wire data: `extract` is a function and `page` a `PageOptions` value, so both
 * are declared with their encoded side equal to their decoded side and callers pass them as they are.
 *
 * **Example** (Consider prereleases under one prefix)
 *
 * ```ts
 * import { LatestSemverOptions } from "@beep/github/GitTag"
 *
 * LatestSemverOptions.make({ prefix: "pkg@", includePrerelease: true }).prefix // => "pkg@"
 * ```
 *
 * @category models
 */
export class LatestSemverOptions extends S.Opaque<LatestSemverOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    /** Override the tag-name to version convention. */
    extract: S.optionalKey(S.declare((input: unknown): input is VersionFromTag => P.isFunction(input))).pipe(
      S.annotateKey({ description: "Override the tag-name to version convention." })
    ),
    /** Consider prereleases too. Off by default: `1.0.0-rc.1` is not the latest release. */
    includePrerelease: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Consider prereleases too; off by default because 1.0.0-rc.1 is not the latest release."
      })
    ),
    /** How far to walk. */
    page: S.optionalKey(PageOptions.pipe(S.toType)).pipe(
      S.annotateKey({ description: "How far to walk the tag pages." })
    ),
    /** Only consider tags starting with this. */
    prefix: S.optionalKey(S.String).pipe(S.annotateKey({ description: "Only consider tags starting with this." }))
  }).pipe($I.annotate("LatestSemverOptions", { description: "How to pick the newest version-shaped tag." }))
) {}

export declare namespace LatestSemverOptions {
  /**
   * {@link LatestSemverOptions} as it is encoded: the plain options `GitTag.latestSemver` accepts, so a caller can
   * pass an object literal.
   *
   * @category models
   */
  export interface Encoded {
    readonly extract?: VersionFromTag
    readonly includePrerelease?: boolean
    readonly page?: PageOptions
    readonly prefix?: string
  }
}

/**
 * Which tags `GitTag.list` returns.
 *
 * @category models
 */
export interface GitTagListOptions {
  /** Only tags starting with this, filtered client-side. */
  readonly prefix?: string | undefined
  /** How far to walk the tag pages; every page when absent. */
  readonly page?: PageOptions | undefined
}

/**
 * Tag refs in GitHub's Git Database API.
 *
 * @category services
 */
export interface GitTagShape {
  /**
   * Create a tag ref at a commit. Fails `AlreadyExists` when it is already there.
   *
   * **Details**
   *
   * Data-first `create(tag, sha)`; data-last `create(sha)(tag)`.
   */
  readonly create: {
    /**
     * Data-last: the commit first, then the tag.
     *
     * **Example** (Create a tag, tag given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitTagShape } from "@beep/github/GitTag"
     * import { GitTag } from "@beep/github/GitTag"
     *
     * const program = Effect.gen(function* () {
     *   const tags: GitTagShape = yield* GitTag
     *   const atCommit = tags.create("abc123")
     *   yield* atCommit("v1.2.3")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (sha: string): (self: string) => Effect.Effect<void, GitHubError, Repo>
    /**
     * Data-first: the tag and the commit in one call.
     *
     * **Example** (Create a tag)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitTagShape } from "@beep/github/GitTag"
     * import { GitTag } from "@beep/github/GitTag"
     *
     * const program = Effect.gen(function* () {
     *   const tags: GitTagShape = yield* GitTag
     *   yield* tags.create("v1.2.3", "abc123")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, sha: string): Effect.Effect<void, GitHubError, Repo>
  }
  /**
   * The newest version-shaped tag.
   *
   * **Gotchas**
   *
   * Parsing and comparison are both synchronous in `@beep/semver`, so this is a single pass over the page stream with
   * no extra round trips.
   *
   * **"Newest" means highest version, not most recent.** That is the right answer for a single-versioned repository
   * and the wrong instrument for a **monorepo publishing independently versioned packages**, where version ordering
   * and recency are unrelated: a `pkg-a@2.0.0` tag outranks a `pkg-b@1.4.0` cut yesterday, so the result can sit
   * several releases behind the actual head and never move. Nothing about the failure is visible: a stale but
   * plausible tag comes back. In a monorepo, filter by the package's tag prefix (see {@link LatestSemverOptions}) so
   * the comparison runs within one version line, or order by tagged-commit date instead.
   */
  readonly latestSemver: (
    options?: LatestSemverOptions.Encoded
  ) => Effect.Effect<O.Option<SemverTag>, GitHubError, Repo>
  /** Every tag, in GitHub's order. `prefix` filters client-side: the endpoint has no server-side filter. */
  readonly list: (options?: GitTagListOptions) => Effect.Effect<ReadonlyArray<TagRef>, GitHubError, Repo>
  /** Remove the tag ref. */
  readonly remove: (tag: string) => Effect.Effect<void, GitHubError, Repo>
  /**
   * The commit a tag points at, dereferencing annotated tags.
   *
   * **Details**
   *
   * Fails typed past five levels of nesting rather than looping.
   */
  readonly resolve: (tag: string) => Effect.Effect<string, GitHubError, Repo>
  /**
   * Point a tag at a commit, creating it if needed.
   *
   * **Details**
   *
   * Data-first `upsert(tag, sha)`; data-last `upsert(sha)(tag)`.
   */
  readonly upsert: {
    /**
     * Data-last: the commit first, then the tag.
     *
     * **Example** (Move a tag, tag given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitTagShape } from "@beep/github/GitTag"
     * import { GitTag } from "@beep/github/GitTag"
     *
     * const program = Effect.gen(function* () {
     *   const tags: GitTagShape = yield* GitTag
     *   const toCommit = tags.upsert("abc123")
     *   yield* toCommit("latest")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (sha: string): (self: string) => Effect.Effect<void, GitHubError, Repo>
    /**
     * Data-first: the tag and the commit in one call.
     *
     * **Example** (Move a tag)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitTagShape } from "@beep/github/GitTag"
     * import { GitTag } from "@beep/github/GitTag"
     *
     * const program = Effect.gen(function* () {
     *   const tags: GitTagShape = yield* GitTag
     *   yield* tags.upsert("latest", "abc123")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, sha: string): Effect.Effect<void, GitHubError, Repo>
  }
}

const unstubbed = unstubbedFor(UnstubbedTarget.make({ service: "GitTag" }))

/**
 * Create, move, resolve, list and remove tag refs through GitHub's Git Database API, and find the newest
 * version-shaped tag.
 *
 * **Details**
 *
 * Provide it with {@link GitTag.layer}, which needs a `GitHubClient`; each member also needs a `Repo`.
 *
 * **Example** (Find the highest version tag with a v prefix)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 *
 * import { GitTag } from "@beep/github/GitTag"
 *
 * const latest = Effect.gen(function* () {
 *   const tags = yield* GitTag
 *   const newest = yield* tags.latestSemver({ prefix: "v" })
 *   return O.map(newest, (tag) => tag.version.toString())
 * })
 * Effect.isEffect(latest) // => true
 * ```
 *
 * @category services
 */
export class GitTag extends Context.Service<GitTag, GitTagShape>()($I.id("GitTag")) {
  /**
   * The live service, built over a `GitHubClient`.
   *
   * **Example** (Inspect the live service layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { GitTag } from "@beep/github/GitTag"
   *
   * Layer.isLayer(GitTag.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<GitTag, never, GitHubClient> = Layer.effect(
    this,
    GitHubClient.pipe(Effect.map((client) => make(client)))
  )

  /**
   * An in-memory double: stub the members a test exercises, and every other member dies naming itself when it runs.
   *
   * **Example** (Override a test-double member)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { GitTag } from "@beep/github/GitTag"
   *
   * const service = GitTag.makeTest({ resolve: () => Effect.succeed("abc123") })
   * Effect.isEffect(service.resolve("v1.2.3")) // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<GitTagShape>): GitTagShape => {
    const given: Partial<GitTagShape> = P.isUndefined(overrides) ? {} : overrides
    const create: GitTagShape["create"] = P.isUndefined(given.create)
      ? dual(2, (_self: string, _sha: string) => Effect.die(unstubbed("create")))
      : given.create
    const latestSemver: GitTagShape["latestSemver"] = P.isUndefined(given.latestSemver)
      ? () => Effect.die(unstubbed("latestSemver"))
      : given.latestSemver
    const list: GitTagShape["list"] = P.isUndefined(given.list) ? () => Effect.die(unstubbed("list")) : given.list
    const remove: GitTagShape["remove"] = P.isUndefined(given.remove)
      ? () => Effect.die(unstubbed("remove"))
      : given.remove
    const resolve: GitTagShape["resolve"] = P.isUndefined(given.resolve)
      ? () => Effect.die(unstubbed("resolve"))
      : given.resolve
    const upsert: GitTagShape["upsert"] = P.isUndefined(given.upsert)
      ? dual(2, (_self: string, _sha: string) => Effect.die(unstubbed("upsert")))
      : given.upsert
    return { create, latestSemver, list, remove, resolve, upsert }
  }

  /**
   * {@link GitTag.makeTest} behind a `Layer`.
   *
   * **Example** (Provide an in-memory service layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { GitTag } from "@beep/github/GitTag"
   *
   * Layer.isLayer(GitTag.layerTest()) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<GitTagShape>): Layer.Layer<GitTag> =>
    Layer.sync(GitTag, () => {
      const shape = GitTag.makeTest(overrides)
      const create: GitTagShape["create"] = shape.create
      const latestSemver: GitTagShape["latestSemver"] = shape.latestSemver
      const list: GitTagShape["list"] = shape.list
      const remove: GitTagShape["remove"] = shape.remove
      const resolve: GitTagShape["resolve"] = shape.resolve
      const upsert: GitTagShape["upsert"] = shape.upsert
      return GitTag.of({ create, latestSemver, list, remove, resolve, upsert })
    })
}

type TagItem = Rest.Item<"GET /repos/{owner}/{repo}/tags">

const shortTag = (tag: string): string =>
  pipe(tag, Str.replace(/^refs\/tags\//, ""), Str.replace(/^tags\//, ""), Str.replace(/^\s+|\s+$/g, ""))

const rejectEmpty: {
  (tag: string): (operation: string) => Effect.Effect<string, GitHubError>
  (operation: string, tag: string): Effect.Effect<string, GitHubError>
} = dual(2, (operation: string, tag: string): Effect.Effect<string, GitHubError> => {
  const short = shortTag(tag)
  return Str.isEmpty(short)
    ? Effect.fail(GitHubError.rejected(operation, 422, "a tag name is required"))
    : Effect.succeed(short)
})

const candidateVersion = (options: LatestSemverOptions.Encoded): ((name: string) => O.Option<SemVer>) => {
  const prefix = P.isUndefined(options.prefix) ? "" : options.prefix
  const extract = P.isUndefined(options.extract) ? versionFromTag : options.extract
  const includePrerelease = options.includePrerelease === true
  return flow(
    O.liftPredicate(Str.startsWith(prefix)),
    O.flatMap(extract),
    O.flatMap((raw) => Result.getSuccess(SemVer.parseResult(raw))),
    O.filter((version) => includePrerelease || version.isStable)
  )
}

const outranks: {
  (best: O.Option<SemverTag>): (version: SemVer) => boolean
  (version: SemVer, best: O.Option<SemverTag>): boolean
} = dual(2, (version: SemVer, best: O.Option<SemverTag>): boolean =>
  O.match(best, { onNone: () => true, onSome: (tag) => SemVer.gt(version, tag.version) })
)

const make = (client: GitHubClientShape): GitTagShape => {
  const reset: {
    (sha: string): (self: string) => Effect.Effect<void, GitHubError, Repo>
    (self: string, sha: string): Effect.Effect<void, GitHubError, Repo>
  } = dual(
    2,
    Effect.fn("GitTag.reset")(function* (tag: string, sha: string): Effect.fn.Return<void, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      yield* client.request("PATCH /repos/{owner}/{repo}/git/refs/{ref}", {
        owner,
        repo,
        ref: `tags/${tag}`,
        sha,
        force: true
      })
    })
  )

  const listStream = (page: PageOptions): Stream.Stream<TagItem, GitHubError, Repo> =>
    Repo.pipe(
      Effect.map(({ owner, repo }) => client.paginateStream("GET /repos/{owner}/{repo}/tags", { owner, repo }, page)),
      Stream.unwrap
    )

  const toTagRef = Effect.fnUntraced(
    function* (entry: TagItem): Effect.fn.Return<TagRef, S.SchemaError> {
      const validated = yield* GitTagEntry.decodeEffect(entry)
      return yield* TagRef.decodeEffect({ tag: validated.name, sha: validated.commit.sha })
    },
    Effect.mapError((cause) =>
      GitHubError.decode("GitTag.list", { reason: "GitHub returned an unexpected tag", cause })
    )
  )

  const create: GitTagShape["create"] = dual(
    2,
    Effect.fn("GitTag.create")(function* (tag: string, sha: string): Effect.fn.Return<void, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      const short = yield* rejectEmpty("GitTag.create", tag)
      yield* client.request("POST /repos/{owner}/{repo}/git/refs", {
        owner,
        repo,
        ref: `refs/tags/${short}`,
        sha
      })
    })
  )

  const upsert: GitTagShape["upsert"] = dual(
    2,
    Effect.fn("GitTag.upsert")(function* (tag: string, sha: string): Effect.fn.Return<void, GitHubError, Repo> {
      const short = yield* rejectEmpty("GitTag.upsert", tag)
      yield* create(tag, sha).pipe(Effect.catchIf(GitHubError.hasKind("AlreadyExists"), () => reset(short, sha)))
    })
  )

  const remove: GitTagShape["remove"] = Effect.fn("GitTag.remove")(function* (
    tag: string
  ): Effect.fn.Return<void, GitHubError, Repo> {
    const { owner, repo } = yield* Repo
    const short = yield* rejectEmpty("GitTag.remove", tag)
    yield* client.request("DELETE /repos/{owner}/{repo}/git/refs/{ref}", {
      owner,
      repo,
      ref: `tags/${short}`
    })
  })

  const list: GitTagShape["list"] = Effect.fn("GitTag.list")(function* (
    options?: GitTagListOptions
  ): Effect.fn.Return<ReadonlyArray<TagRef>, GitHubError, Repo> {
    const prefix = options?.prefix
    const tags = yield* Stream.runCollect(listStream(pageOrAll(options?.page)))
    const refs = yield* Effect.forEach(tags, toTagRef, { concurrency: 1 })
    return A.filter(refs, (entry) => P.isUndefined(prefix) || Str.startsWith(prefix)(entry.tag))
  })

  const resolve: GitTagShape["resolve"] = Effect.fn("GitTag.resolve")(function* (
    tag: string
  ): Effect.fn.Return<string, GitHubError, Repo> {
    const { owner, repo } = yield* Repo
    const short = yield* rejectEmpty("GitTag.resolve", tag)
    const ref = yield* client.request("GET /repos/{owner}/{repo}/git/ref/{ref}", {
      owner,
      repo,
      ref: `tags/${short}`
    })
    let sha: string = ref.object.sha
    let type: string = ref.object.type
    for (let peeled = 0; GitTagObjectKind.is.tag(type); peeled += 1) {
      if (peeled >= MAX_TAG_PEEL) {
        return yield* Effect.fail(
          GitHubError.rejected("GitTag.resolve", 422, `tag ${short} nests deeper than ${MAX_TAG_PEEL} levels`)
        )
      }
      const annotated = yield* client.request("GET /repos/{owner}/{repo}/git/tags/{tag_sha}", {
        owner,
        repo,
        tag_sha: sha
      })
      sha = annotated.object.sha
      type = annotated.object.type
    }
    if (!GitTagObjectKind.is.commit(type)) {
      return yield* Effect.fail(
        GitHubError.rejected("GitTag.resolve", 422, `tag ${short} points at a ${type}, not a commit`)
      )
    }
    return sha
  })

  const latestSemver: GitTagShape["latestSemver"] = Effect.fn("GitTag.latestSemver")(function* (
    options?: LatestSemverOptions.Encoded
  ): Effect.fn.Return<O.Option<SemverTag>, GitHubError, Repo> {
    const given: LatestSemverOptions.Encoded = P.isUndefined(options) ? {} : options
    const candidate = candidateVersion(given)
    let best: O.Option<SemverTag> = O.none()
    yield* Stream.runForEach(
      listStream(pageOrAll(given.page)),
      Effect.fnUntraced(
        function* (entry: TagItem): Effect.fn.Return<void, S.SchemaError> {
          const { name } = yield* GitTagName.decodeEffect(entry)
          const version = candidate(name)
          if (O.isNone(version) || !outranks(version.value, best)) return
          const validated = yield* GitTagEntry.decodeEffect(entry)
          const chosen = yield* SemverTag.decodeEffect({ tag: name, sha: validated.commit.sha, version: version.value })
          best = O.some(chosen)
        },
        Effect.mapError((cause) =>
          GitHubError.decode("GitTag.latestSemver", { reason: "GitHub returned an unexpected semver tag", cause })
        )
      )
    )
    return best
  })

  return { create, latestSemver, list, remove, resolve, upsert }
}
