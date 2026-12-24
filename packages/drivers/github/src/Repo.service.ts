/**
 * The repository a program acts on: the `owner/repo` coordinate value and the `Repo` service every resource service
 * reads it from.
 *
 * **Details**
 *
 * `RepoRef` validates both segments and parses `owner/repo` slugs. `Repo` carries one `RepoRef` in `R`, so no resource
 * method takes an `{ owner, repo }` argument, and `Repo.provide` redirects an operation to another repository.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { UnknownValue } from "@beep/schema/Wire"

import { $I } from "./internal/identity.ts"

const quoted = (text: string): string =>
  UnknownValue.FromJson.encodeUnknownResult(text).pipe(
    Result.mapError((error) => error.message),
    Result.merge
  )

/**
 * A repository slug was not `owner/repo`.
 *
 * **Example** (Describe an invalid repository slug)
 *
 * ```ts
 * import { InvalidRepoRefError } from "@beep/github/Repo"
 *
 * InvalidRepoRefError.make({ input: "app" }).message // => "not an owner/repo slug: \"app\""
 * ```
 *
 * @see {@link InvalidRepoRefError.Encoded} for the `_tag` and `input` fields
 * @see {@link RepoRef.parse} for the slug parser that reports this error
 * @category errors
 */
export class InvalidRepoRefError extends S.TaggedError<InvalidRepoRefError, { readonly brand: unique symbol }>(
  $I.id("InvalidRepoRefError")
)(
  "InvalidRepoRefError",
  {
    input: S.String.pipe(S.annotateKey({ description: "What was handed in." }))
  },
  { description: "A repository slug was not `owner/repo`." }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)

  /**
   * Explains which input failed repository-slug validation, quoted as JSON.
   *
   * **Example** (Inspect the rejected repository slug)
   *
   * ```ts
   * import { InvalidRepoRefError } from "@beep/github/Repo"
   *
   * InvalidRepoRefError.make({ input: "acme/app/extra" }).message // => "not an owner/repo slug: \"acme/app/extra\""
   * ```
   *
   * @category formatting
   */
  override get message(): string {
    return `not an owner/repo slug: ${quoted(this.input)}`
  }
}

export declare namespace InvalidRepoRefError {
  /**
   * {@link InvalidRepoRefError} as it is encoded.
   *
   * @see {@link InvalidRepoRefError} for the schema that checks the `_tag` and `input` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "InvalidRepoRefError"
    readonly input: string
  }
}

const Segment = S.NonEmptyString.check(S.isPattern(/^[^/]+$/u))

/**
 * Which repository an operation acts on.
 *
 * **Example** (Construct repository coordinates)
 *
 * ```ts
 * import { RepoRef } from "@beep/github/Repo"
 *
 * RepoRef.make({ owner: "acme", repo: "app" }).slug // => "acme/app"
 * ```
 *
 * @see {@link RepoRef.Encoded} for the `owner` and `repo` fields
 * @category models
 */
export class RepoRef extends S.Class<RepoRef, { readonly brand: unique symbol }>($I.id("RepoRef"))(
  {
    owner: Segment.pipe(S.annotateKey({ description: "The user or organization." })),
    repo: Segment.pipe(S.annotateKey({ description: "The repository name, without the owner." }))
  },
  { description: "Which repository an operation acts on." }
) {
  static readonly is = S.is(this)
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)

  /**
   * Validates an `"owner/repo"` slug synchronously without throwing for invalid input.
   *
   * **Details**
   *
   * The sync `Result` primitive; {@link RepoRef.parse} is the `Effect` form over it. `make` is reserved by the class
   * factory for the validated field constructor, which is why string parsing is named rather than overloaded. A slug
   * is exactly two non-empty segments separated by one `/`.
   *
   * **Example** (Parse repository coordinates without an effect)
   *
   * ```ts
   * import * as Result from "effect/Result"
   *
   * import { RepoRef } from "@beep/github/Repo"
   *
   * Result.isSuccess(RepoRef.parseResult("acme/app")) // => true
   * Result.isFailure(RepoRef.parseResult("acme/app/extra")) // => true
   * ```
   *
   * @category converting
   */
  static parseResult(slug: string): Result.Result<RepoRef, InvalidRepoRefError> {
    const segments = Str.split(slug, "/")
    const parts = A.length(segments) === 2 ? O.all({ owner: A.get(segments, 0), repo: A.get(segments, 1) }) : O.none()
    return parts.pipe(
      O.flatMap((fields) => RepoRef.makeOption(fields)),
      Result.fromOption(() => InvalidRepoRefError.make({ input: slug }))
    )
  }

  /**
   * Validates an `"owner/repo"` slug and reports invalid input through the Effect error channel.
   *
   * **Example** (Parse repository coordinates in an effect)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { RepoRef } from "@beep/github/Repo"
   *
   * Effect.runSync(RepoRef.parse("acme/app")).slug // => "acme/app"
   * ```
   *
   * @category converting
   */
  static readonly parse = Effect.fn("RepoRef.parse")((slug: string): Effect.Effect<RepoRef, InvalidRepoRefError> =>
    RepoRef.parseResult(slug).pipe(Effect.fromResult)
  )

  /**
   * Formats the repository coordinates as an `"owner/repo"` slug.
   *
   * **Example** (Format repository coordinates)
   *
   * ```ts
   * import { RepoRef } from "@beep/github/Repo"
   *
   * RepoRef.make({ owner: "acme", repo: "app" }).slug // => "acme/app"
   * ```
   *
   * @category converting
   */
  get slug(): string {
    return `${this.owner}/${this.repo}`
  }
}

export declare namespace RepoRef {
  /**
   * {@link RepoRef} as it is encoded.
   *
   * @see {@link RepoRef} for the schema that checks the `owner` and `repo` fields
   * @category models
   */
  export interface Encoded {
    readonly owner: string
    readonly repo: string
  }
}

/**
 * What `Repo` holds: the repository's coordinates, every field of `RepoRef` as it is.
 *
 * @category services
 */
export interface RepoShape extends RepoRef {}

/**
 * The repository the surrounding program acts on.
 *
 * **Details**
 *
 * Every resource service takes this in its `R` and no method takes an `{ owner, repo }` argument, which is what makes
 * a read like `GitHubRepository.defaultBranch` a single expression instead of a preamble.
 *
 * The coordinate is a plain value. The only env-driven way to get one is {@link Repo.layerFromConfig}, which is named
 * for being env-driven, and a program that acts on several repositories uses {@link Repo.provide}.
 *
 * The service is one immutable value (a `RepoRef`), with no methods, so `Repo.layer` is the correct test double.
 *
 * Repo is resolved per operation so Repo.provide can redirect an already built resource service. The Effect language
 * service therefore treats it as a leakable service: the class carries the \@effect-leakable-service marker (escaped
 * so TSDoc reads it as prose) and resource methods that require it do not trip `leakingRequirements`.
 *
 * **Example** (Run an operation across repositories concurrently)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { Repo, RepoRef } from "@beep/github/Repo"
 *
 * const syncOne = Effect.map(Repo, (ref) => ref.slug)
 * const targets = [RepoRef.make({ owner: "acme", repo: "app" }), RepoRef.make({ owner: "acme", repo: "docs" })]
 *
 * const syncAll = Effect.forEach(targets, (target) => syncOne.pipe(Repo.provide(target)), { concurrency: 4 })
 * Effect.runSync(syncAll) // => ["acme/app", "acme/docs"]
 * ```
 *
 * @category services
 */
export class Repo extends Context.Service<Repo, RepoShape>()($I.id("Repo")) {
  /**
   * The repository, as a value you already have.
   *
   * **Example** (Provide explicit repository coordinates)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   *
   * import { Repo, RepoRef } from "@beep/github/Repo"
   *
   * const program = Effect.map(Repo, (ref) => ref.slug)
   * const task = Effect.gen(function* () {
   *   const services = yield* Layer.build(Repo.layer(RepoRef.make({ owner: "acme", repo: "app" })))
   *   return yield* program.pipe(Effect.provideContext(services))
   * }).pipe(Effect.scoped)
   * Effect.runSync(task) // => "acme/app"
   * ```
   *
   * @category layers
   */
  static readonly layer = (ref: RepoRef): Layer.Layer<Repo> => Layer.succeed(Repo, ref)

  /**
   * The repository, from an `"owner/repo"` slug.
   *
   * **Example** (Provide a parsed repository slug)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Layer from "effect/Layer"
   *
   * import { Repo } from "@beep/github/Repo"
   *
   * const program = Effect.map(Repo, (ref) => ref.slug)
   * const task = Effect.gen(function* () {
   *   const services = yield* Layer.build(Repo.layerFromSlug("acme/app"))
   *   return yield* program.pipe(Effect.provideContext(services))
   * }).pipe(Effect.scoped)
   * Effect.runSync(task) // => "acme/app"
   * ```
   *
   * @category layers
   */
  static readonly layerFromSlug = (slug: string): Layer.Layer<Repo, InvalidRepoRefError> =>
    Layer.effect(Repo, RepoRef.parse(slug))

  /**
   * The repository from configuration, `GITHUB_REPOSITORY` unless `options.name` names another key.
   *
   * **Details**
   *
   * The one env-driven variant, read through the ambient `ConfigProvider` rather than the process environment, so a
   * test provides a provider instead of mutating the environment, and a consumer outside Actions can source it however
   * it likes.
   *
   * **Example** (Construct a layer using a configuration key)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { Repo } from "@beep/github/Repo"
   *
   * Layer.isLayer(Repo.layerFromConfig({ name: "TARGET_REPOSITORY" })) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerFromConfig = (options?: {
    readonly name?: string | undefined
  }): Layer.Layer<Repo, Config.ConfigError | InvalidRepoRefError> =>
    Layer.effect(
      Repo,
      Config.String(P.isUndefined(options?.name) ? "GITHUB_REPOSITORY" : options.name).pipe(
        Effect.flatMap((slug) => RepoRef.parse(slug))
      )
    )

  /**
   * Run `effect` against a different repository.
   *
   * **Example** (Redirect an operation to a repository)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { Repo, RepoRef } from "@beep/github/Repo"
   *
   * const program = Effect.map(Repo, (ref) => ref.slug).pipe(
   *   Repo.provide(RepoRef.make({ owner: "acme", repo: "app" }))
   * )
   * Effect.runSync(program) // => "acme/app"
   * ```
   *
   * @category combinators
   */
  static readonly provide =
    (ref: RepoRef) =>
    <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, Exclude<R, Repo>> =>
      Effect.provideService(effect, Repo, ref)
}
