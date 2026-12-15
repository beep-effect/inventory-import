/**
 * Text-file reads out of a repository at a ref, through the contents API.
 *
 * **Details**
 *
 * `GitHubContent` decodes the base64 payload GitHub returns and reports a missing path as kind `NotFound`, or as
 * `Option.none()` through `getFileOption`. Directories, non-regular files and payloads too large for the contents API
 * fail as kind `Rejected` rather than answering an empty string.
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
import * as Str from "effect/String"
import * as Base64 from "effect/encoding/Base64"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import * as O from "@beep/utils/Option"

import { GitHubClient } from "./GitHubClient.service.ts"
import { GitHubError } from "./GitHubError.rules.ts"
import { Repo } from "./Repo.service.ts"
import { $I } from "./internal/identity.ts"
import { foundOption } from "./internal/responses.ts"
import { UnstubbedTarget, unstubbedFor } from "./internal/testDouble.ts"

const OPERATION = "GitHubContent.getFile"

/**
 * Read a text file out of a repository at a ref.
 *
 * @category services
 */
export interface GitHubContentShape {
  /**
   * A text file's contents at `options.ref`, or on the default branch when `ref` is omitted.
   *
   * **Details**
   *
   * Data-first `getFile(path, options)`; data-last `getFile(options)(path)`. Pass `{}` to read the default branch.
   *
   * **Gotchas**
   *
   * Fails as kind `NotFound` when the path does not exist, and as kind `Rejected` when it is a directory, is not a
   * regular file, or is too large for the contents API (which answers an empty body above roughly a megabyte). That
   * empty body is refused rather than decoded, because it would read as an empty file.
   */
  readonly getFile: {
    /**
     * Data-last: the options first, then the path.
     *
     * **Example** (Read a file at a ref, path given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubContentShape } from "@beep/github/GitHubContent"
     * import { GitHubContent } from "@beep/github/GitHubContent"
     *
     * const program = Effect.gen(function* () {
     *   const content: GitHubContentShape = yield* GitHubContent
     *   const onMain = content.getFile({ ref: "main" })
     *   return yield* onMain("README.md")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: { readonly ref?: string | undefined }): (self: string) => Effect.Effect<string, GitHubError, Repo>
    /**
     * Data-first: the path and the options in one call.
     *
     * **Example** (Read a README on the default branch)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubContentShape } from "@beep/github/GitHubContent"
     * import { GitHubContent } from "@beep/github/GitHubContent"
     *
     * const program = Effect.gen(function* () {
     *   const content: GitHubContentShape = yield* GitHubContent
     *   return yield* content.getFile("README.md", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, options: { readonly ref?: string | undefined }): Effect.Effect<string, GitHubError, Repo>
  }

  /**
   * As {@link GitHubContentShape.getFile}, with absence as `Option.none`.
   *
   * **Details**
   *
   * Data-first `getFileOption(path, options)`; data-last `getFileOption(options)(path)`. Only kind `NotFound` becomes
   * `Option.none`; every other failure stays a failure.
   */
  readonly getFileOption: {
    /**
     * Data-last: the options first, then the path.
     *
     * **Example** (Look for a file at a ref, path given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubContentShape } from "@beep/github/GitHubContent"
     * import { GitHubContent } from "@beep/github/GitHubContent"
     *
     * const program = Effect.gen(function* () {
     *   const content: GitHubContentShape = yield* GitHubContent
     *   const onMain = content.getFileOption({ ref: "main" })
     *   return yield* onMain("CHANGELOG.md")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (options: {
      readonly ref?: string | undefined
    }): (self: string) => Effect.Effect<O.Option<string>, GitHubError, Repo>
    /**
     * Data-first: the path and the options in one call.
     *
     * **Example** (Look for a changelog on the default branch)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { GitHubContentShape } from "@beep/github/GitHubContent"
     * import { GitHubContent } from "@beep/github/GitHubContent"
     *
     * const program = Effect.gen(function* () {
     *   const content: GitHubContentShape = yield* GitHubContent
     *   return yield* content.getFileOption("CHANGELOG.md", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, options: { readonly ref?: string | undefined }): Effect.Effect<O.Option<string>, GitHubError, Repo>
  }
}

const unstubbed = unstubbedFor(UnstubbedTarget.make({ service: "GitHubContent" }))

/**
 * Read a text file out of a repository at a ref, with absence as an `Option` when you want it.
 *
 * **Details**
 *
 * Provide it with {@link GitHubContent.layer}, which needs a `GitHubClient`; each method also needs a `Repo` in `R`.
 *
 * **Example** (Look for a README on main)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import type { GitHubContentShape } from "@beep/github/GitHubContent"
 * import { GitHubContent } from "@beep/github/GitHubContent"
 *
 * const readme = Effect.gen(function* () {
 *   const content: GitHubContentShape = yield* GitHubContent
 *   return yield* content.getFileOption("README.md", { ref: "main" })
 * })
 * Effect.isEffect(readme) // => true
 * ```
 *
 * @category services
 */
export class GitHubContent extends Context.Service<GitHubContent, GitHubContentShape>()($I.id("GitHubContent")) {
  /**
   * The live service, built over a `GitHubClient`.
   *
   * **Example** (Construct a file read with the live layer)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   *
   * import { GitHubContent } from "@beep/github/GitHubContent"
   *
   * const program = Effect.flatMap(GitHubContent, (content) => content.getFile("README.md", {}))
   * const task = Effect.gen(function* () {
   *   const services = yield* Layer.build(GitHubContent.layer)
   *   return yield* program.pipe(Effect.provideContext(services))
   * }).pipe(Effect.scoped)
   * Effect.isEffect(task) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<GitHubContent, never, GitHubClient> = Layer.effect(
    GitHubContent,
    Effect.gen(function* () {
      const client = yield* GitHubClient

      const getFile: GitHubContentShape["getFile"] = dual(
        2,
        Effect.fn("GitHubContent.getFile")(function* (
          self: string,
          options: { readonly ref?: string | undefined }
        ): Effect.fn.Return<string, GitHubError, Repo> {
          const { owner, repo } = yield* Repo
          const response = yield* client.request("GET /repos/{owner}/{repo}/contents/{path}", {
            owner,
            repo,
            path: self,
            ...O.getSomesStruct({ ref: O.fromUndefinedOr(options.ref) })
          })
          return yield* fileText(self, response)
        })
      )

      const getFileOption: GitHubContentShape["getFileOption"] = dual(
        2,
        Effect.fn("GitHubContent.getFileOption")(function* (
          self: string,
          options: { readonly ref?: string | undefined }
        ): Effect.fn.Return<O.Option<string>, GitHubError, Repo> {
          return yield* foundOption(getFile(self, options))
        })
      )

      return GitHubContent.of({ getFile, getFileOption })
    })
  )

  /**
   * An in-memory double; an unstubbed member returns an effect that dies naming itself.
   *
   * **Example** (Override a repository file read)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   *
   * import { GitHubContent } from "@beep/github/GitHubContent"
   *
   * const content = GitHubContent.makeTest({
   *   getFile: dual(2, (_path: string, _options: object) => Effect.succeed("# Project"))
   * })
   * Effect.isEffect(content.getFile("README.md", {})) // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<GitHubContentShape>): GitHubContentShape => {
    const given: Partial<GitHubContentShape> = P.isUndefined(overrides) ? {} : overrides
    const getFile: GitHubContentShape["getFile"] = P.isUndefined(given.getFile)
      ? dual(2, (_self: string, _options: unknown) => Effect.die(unstubbed("getFile")))
      : given.getFile
    const getFileOption: GitHubContentShape["getFileOption"] = P.isUndefined(given.getFileOption)
      ? dual(2, (_self: string, _options: unknown) => Effect.die(unstubbed("getFileOption")))
      : given.getFileOption
    return { getFile, getFileOption }
  }

  /**
   * {@link GitHubContent.makeTest} behind a `Layer`.
   *
   * **Example** (Provide a content test layer)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   *
   * import { GitHubContent } from "@beep/github/GitHubContent"
   *
   * const program = GitHubContent.pipe(Effect.as("ready"))
   * const task = Effect.gen(function* () {
   *   const services = yield* Layer.build(GitHubContent.layerTest())
   *   return yield* program.pipe(Effect.provideContext(services))
   * }).pipe(Effect.scoped)
   * Effect.runSync(task) // => "ready"
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<GitHubContentShape>): Layer.Layer<GitHubContent> =>
    Layer.sync(GitHubContent, () => {
      const shape = GitHubContent.makeTest(overrides)
      const getFile: GitHubContentShape["getFile"] = shape.getFile
      const getFileOption: GitHubContentShape["getFileOption"] = shape.getFileOption
      return GitHubContent.of({ getFile, getFileOption })
    })
}

class GitHubContentResponse extends S.Opaque<GitHubContentResponse, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.String,
    encoding: S.optionalKey(S.Unknown),
    content: S.optionalKey(S.Unknown)
  }).pipe(
    $I.annotate("GitHubContentResponse", {
      description: "The outer repository content response before file-specific decoding."
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

// literal-case: GitHub's contents API entry types
const ContentEntryType = LiteralKit(["file", "dir", "symlink", "submodule"]).pipe(
  $I.annotate("ContentEntryType", { description: "What a contents API entry is." })
)

// literal-case: GitHub's contents API payload encodings; `none` answers a file too large to inline
const ContentEncoding = LiteralKit(["base64", "none"]).pipe(
  $I.annotate("ContentEncoding", { description: "How a contents API payload is encoded." })
)

const Base64Text = S.String.pipe(
  $I.annotate("Base64Text", { description: "The base64 text of a file's contents." }),
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

const EncodingJson = S.String.pipe(
  S.NullOr,
  S.fromJsonString,
  $I.annotate("EncodingJson", { description: "A reported encoding, written as JSON for a message." }),
  withStatics((schema) => ({ encodeUnknownOption: S.encodeUnknownOption(schema) }))
)

const describeEncoding = (encoding: unknown): string =>
  EncodingJson.encodeUnknownOption(encoding).pipe(
    O.match({ onNone: () => "undefined", onSome: (json): string => `${json}` })
  )

const unexpectedBase64 = (cause: unknown): GitHubError =>
  GitHubError.decode(OPERATION, { reason: "GitHub returned unexpected base64 content", cause })

const fileText: {
  (response: unknown): (self: string) => Effect.Effect<string, GitHubError>
  (self: string, response: unknown): Effect.Effect<string, GitHubError>
} = dual(
  2,
  Effect.fn("GitHubContent.fileText")(function* (
    self: string,
    response: unknown
  ): Effect.fn.Return<string, GitHubError> {
    if (A.isArray(response)) {
      return yield* GitHubError.rejected(OPERATION, 422, `${self} is a directory`)
    }
    const content = yield* GitHubContentResponse.decodeUnknownEffect(response).pipe(
      Effect.mapError((cause) =>
        GitHubError.decode(OPERATION, { reason: "GitHub returned unexpected file content", cause })
      )
    )
    if (!ContentEntryType.is.file(content.type)) {
      return yield* GitHubError.rejected(OPERATION, 422, `${self} is a ${content.type}, not a file`)
    }
    if (!ContentEncoding.is.base64(content.encoding)) {
      return yield* GitHubError.rejected(
        OPERATION,
        422,
        `${self} came back with encoding ${describeEncoding(content.encoding)} — it is probably too large for the contents API`
      )
    }
    const encoded = yield* Base64Text.decodeUnknownEffect(content.content).pipe(Effect.mapError(unexpectedBase64))
    const compact = Str.replace(/\s/g, "")(encoded)
    return yield* Effect.fromResult(Base64.decodeString(compact)).pipe(Effect.mapError(unexpectedBase64))
  })
)
