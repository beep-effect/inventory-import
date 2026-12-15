/**
 * GitHub releases and their assets.
 *
 * **Details**
 *
 * Creates, reads, lists and updates releases, and uploads and lists the files attached to them. Asset upload is the
 * one route outside GitHub's generated endpoint map, so it carries an owned response schema.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import * as O from "@beep/utils/Option"

import type { GitHubClientShape } from "./GitHubClient.service.ts"
import { GitHubClient } from "./GitHubClient.service.ts"
import { GitHubError } from "./GitHubError.rules.ts"
import { Repo } from "./Repo.service.ts"
import type { PageOptions } from "./Rest.schema.ts"
import { $I } from "./internal/identity.ts"
import { foundOption, pageOrAll, textOrEmpty } from "./internal/responses.ts"
import { UnstubbedTarget, unstubbedFor } from "./internal/testDouble.ts"

const UPLOADS_BASE_URL = "https://uploads.github.com"

/**
 * A release, projected to the fields callers read.
 *
 * **Example** (Construct release metadata)
 *
 * ```ts
 * import { ReleaseInfo } from "@beep/github/GitHubRelease"
 *
 * const release = ReleaseInfo.make({
 *   id: 1,
 *   tag: "v1.2.3",
 *   name: "Version 1.2.3",
 *   body: "Release notes",
 *   draft: false,
 *   prerelease: false,
 *   url: "https://github.com/acme/app/releases/tag/v1.2.3",
 *   uploadUrl: "https://uploads.github.com/repos/acme/app/releases/1/assets{?name,label}"
 * })
 * release.tag // => "v1.2.3"
 * ```
 *
 * @category models
 */
export class ReleaseInfo extends S.Opaque<ReleaseInfo, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.Int.pipe(
      S.annotateKey({
        description: "GitHub's identifier for updating the release and uploading or listing its assets"
      })
    ),
    tag: S.String.pipe(S.annotateKey({ description: "The Git tag associated with the release, used to look it up" })),
    name: S.String.pipe(
      S.annotateKey({ description: "The release's display heading, or an empty string when GitHub leaves it unset" })
    ),
    body: S.String.pipe(
      S.annotateKey({ description: "The release's description, or an empty string when GitHub leaves it unset" })
    ),
    draft: S.Boolean.pipe(S.annotateKey({ description: "Whether GitHub marks the release as a draft" })),
    prerelease: S.Boolean.pipe(S.annotateKey({ description: "Whether GitHub marks the release as a prerelease" })),
    /** The web URL. */
    url: S.String.pipe(S.annotateKey({ description: "The web URL." })),
    /** The templated upload endpoint GitHub hands back for assets. */
    uploadUrl: S.String.pipe(
      S.annotateKey({ description: "The templated upload endpoint GitHub hands back for assets." })
    )
  }).pipe($I.annotate("ReleaseInfo", { description: "A release, projected to the fields callers read." }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace ReleaseInfo {
  /**
   * {@link ReleaseInfo} as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: number
    readonly tag: string
    readonly name: string
    readonly body: string
    readonly draft: boolean
    readonly prerelease: boolean
    readonly url: string
    readonly uploadUrl: string
  }
}

/**
 * A file attached to a release.
 *
 * **Example** (Construct a release asset)
 *
 * ```ts
 * import { ReleaseAsset } from "@beep/github/GitHubRelease"
 *
 * ReleaseAsset.make({ id: 2, name: "app.zip", url: "https://example.com/app.zip", size: 1024 }).size // => 1024
 * ```
 *
 * @category models
 */
export class ReleaseAsset extends S.Opaque<ReleaseAsset, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.Int.pipe(S.annotateKey({ description: "GitHub's identifier for the file attached to the release" })),
    name: S.String.pipe(S.annotateKey({ description: "The attached file's filename as reported by GitHub" })),
    /** The browser download URL. */
    url: S.String.pipe(S.annotateKey({ description: "The browser download URL." })),
    /** Size in bytes. */
    size: S.Int.pipe(S.annotateKey({ description: "Size in bytes." }))
  }).pipe($I.annotate("ReleaseAsset", { description: "A file attached to a release." }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace ReleaseAsset {
  /**
   * {@link ReleaseAsset} as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: number
    readonly name: string
    readonly url: string
    readonly size: number
  }
}

/**
 * What `GitHubRelease.create` sends: the tag, and the fields left to GitHub's defaults when unset.
 *
 * @category models
 */
export interface GitHubReleaseCreateInput {
  /** The tag the release is for. */
  readonly tag: string
  /** The display heading. */
  readonly name?: string | undefined
  /** The description. */
  readonly body?: string | undefined
  /** Whether the release is a draft. */
  readonly draft?: boolean | undefined
  /** Whether the release is a prerelease. */
  readonly prerelease?: boolean | undefined
  /** Whether GitHub writes the notes from the merged pull requests. */
  readonly generateReleaseNotes?: boolean | undefined
}

/**
 * The fields `GitHubRelease.update` patches; only the fields given are sent.
 *
 * @category models
 */
export interface GitHubReleasePatch {
  /** The display heading. */
  readonly name?: string | undefined
  /** The description. */
  readonly body?: string | undefined
  /** Whether the release is a draft. */
  readonly draft?: boolean | undefined
  /** Whether the release is a prerelease. */
  readonly prerelease?: boolean | undefined
}

/**
 * The file `GitHubRelease.uploadAsset` attaches.
 *
 * @category models
 */
export interface GitHubReleaseAssetUpload {
  /** The file name, sent as the `name` query parameter. */
  readonly name: string
  /** The file's bytes, or its text. */
  readonly data: Uint8Array | string
  /** The file's media type, sent as `content-type`. */
  readonly contentType: string
  /** The display label shown in place of the file name on the release page. */
  readonly label?: string | undefined
}

/**
 * How far a release read walks GitHub's pages.
 *
 * @category models
 */
export interface GitHubReleasePageOptions {
  /** How far to walk the pages; every page when absent. */
  readonly page?: PageOptions | undefined
}

/**
 * Create, read, list and update releases, and upload and list their assets.
 *
 * @category services
 */
export interface GitHubReleaseShape {
  /** Create a release for `tag`. Unset fields are left to GitHub's defaults. */
  readonly create: (input: GitHubReleaseCreateInput) => Effect.Effect<ReleaseInfo, GitHubError, Repo>
  /** Read the release for `tag`. Fails `NotFound` when there is none. */
  readonly getByTag: (tag: string) => Effect.Effect<ReleaseInfo, GitHubError, Repo>
  /** As {@link GitHubReleaseShape.getByTag}, with absence as `Option.none`. */
  readonly getByTagOption: (tag: string) => Effect.Effect<O.Option<ReleaseInfo>, GitHubError, Repo>
  /** List releases, paginated. */
  readonly list: (options?: GitHubReleasePageOptions) => Effect.Effect<ReadonlyArray<ReleaseInfo>, GitHubError, Repo>
  /**
   * List a release's assets, paginated.
   *
   * **Details**
   *
   * Data-first `listAssets(id, options)`; data-last `listAssets(options)(id)`. Pass `{}` to read every page.
   */
  readonly listAssets: {
    /**
     * Data-last: the page options first, then the release id.
     *
     * **Example** (List every asset, release given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubReleaseShape } from "@beep/github/GitHubRelease"
     * import { GitHubRelease } from "@beep/github/GitHubRelease"
     *
     * const program = Effect.gen(function* () {
     *   const releases: GitHubReleaseShape = yield* GitHubRelease
     *   const everyAsset = releases.listAssets({})
     *   return yield* everyAsset(1)
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: GitHubReleasePageOptions): (self: number) => Effect.Effect<ReadonlyArray<ReleaseAsset>, GitHubError, Repo>
    /**
     * Data-first: the release id and the page options in one call.
     *
     * **Example** (List every asset of a release)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubReleaseShape } from "@beep/github/GitHubRelease"
     * import { GitHubRelease } from "@beep/github/GitHubRelease"
     *
     * const program = Effect.gen(function* () {
     *   const releases: GitHubReleaseShape = yield* GitHubRelease
     *   return yield* releases.listAssets(1, {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: number, options: GitHubReleasePageOptions): Effect.Effect<ReadonlyArray<ReleaseAsset>, GitHubError, Repo>
  }
  /**
   * Patch a release by id; only the fields given are sent.
   *
   * **Details**
   *
   * Data-first `update(id, patch)`; data-last `update(patch)(id)`.
   */
  readonly update: {
    /**
     * Data-last: the patch first, then the release id.
     *
     * **Example** (Publish a draft, release given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubReleaseShape } from "@beep/github/GitHubRelease"
     * import { GitHubRelease } from "@beep/github/GitHubRelease"
     *
     * const program = Effect.gen(function* () {
     *   const releases: GitHubReleaseShape = yield* GitHubRelease
     *   const publish = releases.update({ draft: false })
     *   return yield* publish(1)
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (patch: GitHubReleasePatch): (self: number) => Effect.Effect<ReleaseInfo, GitHubError, Repo>
    /**
     * Data-first: the release id and the patch in one call.
     *
     * **Example** (Publish a draft)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubReleaseShape } from "@beep/github/GitHubRelease"
     * import { GitHubRelease } from "@beep/github/GitHubRelease"
     *
     * const program = Effect.gen(function* () {
     *   const releases: GitHubReleaseShape = yield* GitHubRelease
     *   return yield* releases.update(1, { draft: false })
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: number, patch: GitHubReleasePatch): Effect.Effect<ReleaseInfo, GitHubError, Repo>
  }
  /**
   * Attach a file to a release.
   *
   * **Details**
   *
   * Data-first `uploadAsset(release, asset)`; data-last `uploadAsset(asset)(release)`.
   *
   * **Gotchas**
   *
   * The one route in this package that is **not** in GitHub's generated endpoint map: asset upload goes to
   * `uploads.github.com` with a raw binary body, and the map omits it. So it goes through `requestDecoded` with an
   * owned schema: the escape hatch is from the route table, never from typing.
   *
   * Being outside the map cuts the other way too: octokit has no schema saying `name` is a **query** parameter, so the
   * route template must carry it (`assets{?name}`) or octokit silently drops it and GitHub answers 400 `Invalid name
   * for request`. A hand-written route owns its query parameters in the template, always. `label` is the endpoint's
   * optional display label, shown in place of the file name on the release page.
   *
   * An asset without a `label` uses the `assets{?name}` template: `{?name,label}` with an absent label expands to a
   * dangling `&`.
   */
  readonly uploadAsset: {
    /**
     * Data-last: the asset first, then the release.
     *
     * **Example** (Attach a file, release given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubReleaseShape } from "@beep/github/GitHubRelease"
     * import { GitHubRelease } from "@beep/github/GitHubRelease"
     *
     * const program = Effect.gen(function* () {
     *   const releases: GitHubReleaseShape = yield* GitHubRelease
     *   const release = yield* releases.getByTag("v1.2.3")
     *   const attach = releases.uploadAsset({ name: "notes.txt", data: "hello", contentType: "text/plain" })
     *   return yield* attach(release)
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (asset: GitHubReleaseAssetUpload): (self: ReleaseInfo) => Effect.Effect<ReleaseAsset, GitHubError, Repo>
    /**
     * Data-first: the release and the asset in one call.
     *
     * **Example** (Attach a file to a release)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubReleaseShape } from "@beep/github/GitHubRelease"
     * import { GitHubRelease } from "@beep/github/GitHubRelease"
     *
     * const program = Effect.gen(function* () {
     *   const releases: GitHubReleaseShape = yield* GitHubRelease
     *   const release = yield* releases.getByTag("v1.2.3")
     *   return yield* releases.uploadAsset(release, { name: "notes.txt", data: "hello", contentType: "text/plain" })
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: ReleaseInfo, asset: GitHubReleaseAssetUpload): Effect.Effect<ReleaseAsset, GitHubError, Repo>
  }
}

const unstubbed = unstubbedFor(UnstubbedTarget.make({ service: "GitHubRelease" }))

/**
 * Create, read, list and update GitHub releases, and upload and list their assets.
 *
 * **Details**
 *
 * Provide it with {@link GitHubRelease.layer}, which needs a `GitHubClient`; each member also needs a `Repo`.
 *
 * **Example** (Create a release with generated notes)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { GitHubRelease } from "@beep/github/GitHubRelease"
 *
 * const publish = Effect.gen(function* () {
 *   const releases = yield* GitHubRelease
 *   const release = yield* releases.create({ tag: "v1.2.3", generateReleaseNotes: true })
 *   return release.url
 * })
 * Effect.isEffect(publish) // => true
 * ```
 *
 * @category services
 */
export class GitHubRelease extends Context.Service<GitHubRelease, GitHubReleaseShape>()($I.id("GitHubRelease")) {
  /**
   * The live service, built over a `GitHubClient`.
   *
   * **Example** (Inspect the live service layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { GitHubRelease } from "@beep/github/GitHubRelease"
   *
   * Layer.isLayer(GitHubRelease.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<GitHubRelease, never, GitHubClient> = Layer.effect(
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
   * import { GitHubRelease } from "@beep/github/GitHubRelease"
   *
   * const service = GitHubRelease.makeTest({ getByTagOption: () => Effect.succeedNone })
   * Effect.isEffect(service.getByTagOption("v1.2.3")) // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<GitHubReleaseShape>): GitHubReleaseShape => {
    const given: Partial<GitHubReleaseShape> = P.isUndefined(overrides) ? {} : overrides
    const create: GitHubReleaseShape["create"] = P.isUndefined(given.create)
      ? () => Effect.die(unstubbed("create"))
      : given.create
    const getByTag: GitHubReleaseShape["getByTag"] = P.isUndefined(given.getByTag)
      ? () => Effect.die(unstubbed("getByTag"))
      : given.getByTag
    const getByTagOption: GitHubReleaseShape["getByTagOption"] = P.isUndefined(given.getByTagOption)
      ? () => Effect.die(unstubbed("getByTagOption"))
      : given.getByTagOption
    const list: GitHubReleaseShape["list"] = P.isUndefined(given.list)
      ? () => Effect.die(unstubbed("list"))
      : given.list
    const listAssets: GitHubReleaseShape["listAssets"] = P.isUndefined(given.listAssets)
      ? dual(2, (_self: number, _options: GitHubReleasePageOptions) => Effect.die(unstubbed("listAssets")))
      : given.listAssets
    const update: GitHubReleaseShape["update"] = P.isUndefined(given.update)
      ? dual(2, (_self: number, _patch: GitHubReleasePatch) => Effect.die(unstubbed("update")))
      : given.update
    const uploadAsset: GitHubReleaseShape["uploadAsset"] = P.isUndefined(given.uploadAsset)
      ? dual(2, (_self: ReleaseInfo, _asset: GitHubReleaseAssetUpload) => Effect.die(unstubbed("uploadAsset")))
      : given.uploadAsset
    return { create, getByTag, getByTagOption, list, listAssets, update, uploadAsset }
  }

  /**
   * {@link GitHubRelease.makeTest} behind a `Layer`.
   *
   * **Example** (Provide an in-memory service layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { GitHubRelease } from "@beep/github/GitHubRelease"
   *
   * Layer.isLayer(GitHubRelease.layerTest()) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<GitHubReleaseShape>): Layer.Layer<GitHubRelease> =>
    Layer.sync(GitHubRelease, () => {
      const shape = GitHubRelease.makeTest(overrides)
      const create: GitHubReleaseShape["create"] = shape.create
      const getByTag: GitHubReleaseShape["getByTag"] = shape.getByTag
      const getByTagOption: GitHubReleaseShape["getByTagOption"] = shape.getByTagOption
      const list: GitHubReleaseShape["list"] = shape.list
      const listAssets: GitHubReleaseShape["listAssets"] = shape.listAssets
      const update: GitHubReleaseShape["update"] = shape.update
      const uploadAsset: GitHubReleaseShape["uploadAsset"] = shape.uploadAsset
      return GitHubRelease.of({ create, getByTag, getByTagOption, list, listAssets, update, uploadAsset })
    })
}

class GitHubReleaseResponse extends S.Opaque<GitHubReleaseResponse, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.Int,
    tag_name: S.String,
    name: S.String.pipe(S.NullOr, S.optionalKey),
    body: S.String.pipe(S.NullOr, S.optionalKey),
    draft: S.Boolean,
    prerelease: S.Boolean,
    html_url: S.String,
    upload_url: S.String
  }).pipe($I.annotate("GitHubReleaseResponse", { description: "The selected fields of a release response." }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class GitHubReleaseAssetResponse extends S.Opaque<GitHubReleaseAssetResponse, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.Int,
    name: S.String,
    browser_download_url: S.String,
    size: S.Int
  }).pipe(
    $I.annotate("GitHubReleaseAssetResponse", { description: "The selected fields of a release asset response." })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

const project: {
  (operation: string): (input: unknown) => Effect.Effect<ReleaseInfo, GitHubError>
  (input: unknown, operation: string): Effect.Effect<ReleaseInfo, GitHubError>
} = dual(
  2,
  Effect.fn("GitHubRelease.project")(function* (
    input: unknown,
    operation: string
  ): Effect.fn.Return<ReleaseInfo, GitHubError> {
    const raw = yield* GitHubReleaseResponse.decodeUnknownEffect(input).pipe(
      Effect.mapError((cause) =>
        GitHubError.decode(operation, { reason: "GitHub returned an unexpected release", cause })
      )
    )
    return ReleaseInfo.make({
      id: raw.id,
      tag: raw.tag_name,
      name: textOrEmpty(raw.name),
      body: textOrEmpty(raw.body),
      draft: raw.draft,
      prerelease: raw.prerelease,
      url: raw.html_url,
      uploadUrl: raw.upload_url
    })
  })
)

const assetOf: {
  (operation: string): (input: unknown) => Effect.Effect<ReleaseAsset, GitHubError>
  (input: unknown, operation: string): Effect.Effect<ReleaseAsset, GitHubError>
} = dual(
  2,
  Effect.fn("GitHubRelease.assetOf")(function* (
    input: unknown,
    operation: string
  ): Effect.fn.Return<ReleaseAsset, GitHubError> {
    const raw = yield* GitHubReleaseAssetResponse.decodeUnknownEffect(input).pipe(
      Effect.mapError((cause) =>
        GitHubError.decode(operation, { reason: "GitHub returned an unexpected release asset", cause })
      )
    )
    return ReleaseAsset.make({ id: raw.id, name: raw.name, url: raw.browser_download_url, size: raw.size })
  })
)

const uploadRoute = (asset: GitHubReleaseAssetUpload): string =>
  P.isUndefined(asset.label)
    ? "POST /repos/{owner}/{repo}/releases/{release_id}/assets{?name}"
    : "POST /repos/{owner}/{repo}/releases/{release_id}/assets{?name,label}"

const make = (client: GitHubClientShape): GitHubReleaseShape => {
  const getByTag: GitHubReleaseShape["getByTag"] = Effect.fn("GitHubRelease.getByTag")(function* (
    tag: string
  ): Effect.fn.Return<ReleaseInfo, GitHubError, Repo> {
    const { owner, repo } = yield* Repo
    const raw = yield* client.request("GET /repos/{owner}/{repo}/releases/tags/{tag}", { owner, repo, tag })
    return yield* project(raw, "GitHubRelease.getByTag")
  })

  const create: GitHubReleaseShape["create"] = Effect.fn("GitHubRelease.create")(function* (
    input: GitHubReleaseCreateInput
  ): Effect.fn.Return<ReleaseInfo, GitHubError, Repo> {
    const { owner, repo } = yield* Repo
    const created = yield* client.request("POST /repos/{owner}/{repo}/releases", {
      owner,
      repo,
      tag_name: input.tag,
      ...O.getSomesStruct({
        name: O.fromUndefinedOr(input.name),
        body: O.fromUndefinedOr(input.body),
        draft: O.fromUndefinedOr(input.draft),
        prerelease: O.fromUndefinedOr(input.prerelease),
        generate_release_notes: O.fromUndefinedOr(input.generateReleaseNotes)
      })
    })
    return yield* project(created, "GitHubRelease.create")
  })

  const getByTagOption: GitHubReleaseShape["getByTagOption"] = Effect.fn("GitHubRelease.getByTagOption")(function* (
    tag: string
  ): Effect.fn.Return<O.Option<ReleaseInfo>, GitHubError, Repo> {
    return yield* foundOption(getByTag(tag))
  })

  const list: GitHubReleaseShape["list"] = Effect.fn("GitHubRelease.list")(function* (
    options?: GitHubReleasePageOptions
  ): Effect.fn.Return<ReadonlyArray<ReleaseInfo>, GitHubError, Repo> {
    const { owner, repo } = yield* Repo
    const raw = yield* client.paginate("GET /repos/{owner}/{repo}/releases", { owner, repo }, pageOrAll(options?.page))
    return yield* Effect.forEach(raw, project("GitHubRelease.list"), { concurrency: 1 })
  })

  const update: GitHubReleaseShape["update"] = dual(
    2,
    Effect.fn("GitHubRelease.update")(function* (
      id: number,
      patch: GitHubReleasePatch
    ): Effect.fn.Return<ReleaseInfo, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      const updated = yield* client.request("PATCH /repos/{owner}/{repo}/releases/{release_id}", {
        owner,
        repo,
        release_id: id,
        ...O.getSomesStruct({
          name: O.fromUndefinedOr(patch.name),
          body: O.fromUndefinedOr(patch.body),
          draft: O.fromUndefinedOr(patch.draft),
          prerelease: O.fromUndefinedOr(patch.prerelease)
        })
      })
      return yield* project(updated, "GitHubRelease.update")
    })
  )

  const uploadAsset: GitHubReleaseShape["uploadAsset"] = dual(
    2,
    Effect.fn("GitHubRelease.uploadAsset")(function* (
      release: ReleaseInfo,
      asset: GitHubReleaseAssetUpload
    ): Effect.fn.Return<ReleaseAsset, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      const raw = yield* client.requestDecoded(
        uploadRoute(asset),
        {
          owner,
          repo,
          release_id: release.id,
          name: asset.name,
          ...O.getSomesStruct({ label: O.fromUndefinedOr(asset.label) }),
          data: asset.data,
          baseUrl: UPLOADS_BASE_URL,
          headers: { "content-type": asset.contentType }
        },
        GitHubReleaseAssetResponse
      )
      return yield* assetOf(raw, "GitHubRelease.uploadAsset")
    })
  )

  const listAssets: GitHubReleaseShape["listAssets"] = dual(
    2,
    Effect.fn("GitHubRelease.listAssets")(function* (
      id: number,
      options: GitHubReleasePageOptions
    ): Effect.fn.Return<ReadonlyArray<ReleaseAsset>, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      const raw = yield* client.paginate(
        "GET /repos/{owner}/{repo}/releases/{release_id}/assets",
        { owner, repo, release_id: id },
        pageOrAll(options?.page)
      )
      return yield* Effect.forEach(raw, assetOf("GitHubRelease.listAssets"), { concurrency: 1 })
    })
  )

  return { create, getByTag, getByTagOption, list, listAssets, update, uploadAsset }
}
