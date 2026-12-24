/**
 * A repository's deployment environments through GitHub's REST API.
 *
 * **Details**
 *
 * Creates or updates, lists and removes deployment environments. Removing an environment also deletes its secrets and
 * variables.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import type { GitHubClientShape } from "./GitHubClient.service.ts"
import { GitHubClient } from "./GitHubClient.service.ts"
import type { GitHubError } from "./GitHubError.rules.ts"
import { Repo } from "./Repo.service.ts"
import { PageOptions } from "./Rest.schema.ts"
import { $I } from "./internal/identity.ts"
import { decodeListing } from "./internal/responses.ts"
import { UnstubbedTarget, unstubbedFor } from "./internal/testDouble.ts"

/**
 * A deployment environment's plain-object listing projection.
 *
 * **Example** (Name a listed environment)
 *
 * ```ts
 * import { DeploymentEnvironmentInfo } from "@beep/github/DeploymentEnvironment"
 *
 * DeploymentEnvironmentInfo.make({ name: "production" }).name // => "production"
 * ```
 *
 * @see {@link DeploymentEnvironmentInfo.Encoded} for the `name` field
 * @category models
 */
export class DeploymentEnvironmentInfo extends S.Opaque<DeploymentEnvironmentInfo, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The environment's name." }))
  }).pipe(
    $I.annotate("DeploymentEnvironmentInfo", {
      description: "A deployment environment's plain-object listing projection."
    })
  )
) {
  static readonly is = S.is(this)
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace DeploymentEnvironmentInfo {
  /**
   * {@link DeploymentEnvironmentInfo} as it is encoded.
   *
   * @see {@link DeploymentEnvironmentInfo} for the schema that checks the `name` field
   * @category models
   */
  export interface Encoded {
    readonly name: string
  }
}

/**
 * Create or update, list and remove a repository's deployment environments.
 *
 * @category services
 */
export interface DeploymentEnvironmentShape {
  /** The repository's deployment environments. */
  readonly list: Effect.Effect<ReadonlyArray<DeploymentEnvironmentInfo>, GitHubError, Repo>
  /**
   * Remove one deployment environment.
   *
   * **Gotchas**
   *
   * This deletes the environment's secrets and variables with it. Anything sequencing a cleanup pass depends on that:
   * removing an environment after its secrets is redundant, and removing it before them makes those deletions fail
   * against a resource that no longer exists.
   */
  readonly remove: (name: string) => Effect.Effect<void, GitHubError, Repo>
  /**
   * Create or update a deployment environment.
   *
   * **Details**
   *
   * Data-first `upsert(name, config)`; data-last `upsert(config)(name)`. Pass `{}` for an environment with no
   * protection rules.
   *
   * The route is idempotent (a `PUT` on an existing environment updates it), so there is no list-then-branch here,
   * unlike variables.
   *
   * `config` stays an open record because the protection-rule body is a moving target: wait timers, reviewers,
   * deployment-branch policies and whatever GitHub adds next.
   *
   * **Gotchas**
   *
   * A `config` key named `owner`, `repo` or `environment_name` is overridden by the coordinates: it can never retarget
   * the request at another repository.
   */
  readonly upsert: {
    /**
     * Data-last: the configuration first, then the environment's name.
     *
     * **Example** (Configure a wait timer, name given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { DeploymentEnvironmentShape } from "@beep/github/DeploymentEnvironment"
     * import { DeploymentEnvironment } from "@beep/github/DeploymentEnvironment"
     *
     * const program = Effect.gen(function* () {
     *   const environments: DeploymentEnvironmentShape = yield* DeploymentEnvironment
     *   const withTimer = environments.upsert({ wait_timer: 10 })
     *   return yield* withTimer("production")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (config: Record<string, unknown>): (self: string) => Effect.Effect<void, GitHubError, Repo>
    /**
     * Data-first: the environment's name and its configuration.
     *
     * **Example** (Configure a wait timer)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { DeploymentEnvironmentShape } from "@beep/github/DeploymentEnvironment"
     * import { DeploymentEnvironment } from "@beep/github/DeploymentEnvironment"
     *
     * const program = Effect.gen(function* () {
     *   const environments: DeploymentEnvironmentShape = yield* DeploymentEnvironment
     *   return yield* environments.upsert("production", { wait_timer: 10 })
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, config: Record<string, unknown>): Effect.Effect<void, GitHubError, Repo>
  }
}

const unstubbed = unstubbedFor(UnstubbedTarget.make({ service: "DeploymentEnvironment" }))

/**
 * Create or update, list and remove a repository's deployment environments.
 *
 * **Details**
 *
 * Provide it with {@link DeploymentEnvironment.layer}, which needs a `GitHubClient`; each member also needs a `Repo`.
 *
 * **Example** (Configure a production wait timer and list environments)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { DeploymentEnvironment } from "@beep/github/DeploymentEnvironment"
 *
 * const program = Effect.gen(function* () {
 *   const environments = yield* DeploymentEnvironment
 *   yield* environments.upsert("production", { wait_timer: 10 })
 *   return yield* environments.list
 * })
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category services
 */
export class DeploymentEnvironment extends Context.Service<DeploymentEnvironment, DeploymentEnvironmentShape>()(
  $I.id("DeploymentEnvironment")
) {
  /**
   * The live service, built over a `GitHubClient`.
   *
   * **Gotchas**
   *
   * `(client) => make(client)` rather than `make`: a static initializer runs while the module body is still
   * evaluating, so naming a `const` declared further down fails at import time with a clean type-check.
   *
   * **Example** (Inspect the live service layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { DeploymentEnvironment } from "@beep/github/DeploymentEnvironment"
   *
   * Layer.isLayer(DeploymentEnvironment.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<DeploymentEnvironment, never, GitHubClient> = Layer.effect(
    this,
    GitHubClient.pipe(Effect.map((client) => make(client)))
  )

  /**
   * An in-memory double: stub the members a test exercises, and every other member dies naming itself when it runs.
   *
   * **Example** (Stub a test service member)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { DeploymentEnvironment } from "@beep/github/DeploymentEnvironment"
   *
   * const service = DeploymentEnvironment.makeTest({ list: Effect.succeed([]) })
   * Effect.isEffect(service.list) // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<DeploymentEnvironmentShape>): DeploymentEnvironmentShape => {
    const given: Partial<DeploymentEnvironmentShape> = P.isUndefined(overrides) ? {} : overrides
    const list: DeploymentEnvironmentShape["list"] = P.isUndefined(given.list)
      ? Effect.die(unstubbed("list"))
      : given.list
    const remove: DeploymentEnvironmentShape["remove"] = P.isUndefined(given.remove)
      ? () => Effect.die(unstubbed("remove"))
      : given.remove
    const upsert: DeploymentEnvironmentShape["upsert"] = P.isUndefined(given.upsert)
      ? dual(2, (_self: string, _config: Record<string, unknown>) => Effect.die(unstubbed("upsert")))
      : given.upsert
    return { list, remove, upsert }
  }

  /**
   * {@link DeploymentEnvironment.makeTest} behind a `Layer`.
   *
   * **Example** (Construct a test service layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { DeploymentEnvironment } from "@beep/github/DeploymentEnvironment"
   *
   * Layer.isLayer(DeploymentEnvironment.layerTest()) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<DeploymentEnvironmentShape>): Layer.Layer<DeploymentEnvironment> =>
    Layer.sync(DeploymentEnvironment, () => {
      const double = DeploymentEnvironment.makeTest(overrides)
      const list: DeploymentEnvironmentShape["list"] = double.list
      const remove: DeploymentEnvironmentShape["remove"] = double.remove
      const upsert: DeploymentEnvironmentShape["upsert"] = double.upsert
      return DeploymentEnvironment.of({ list, remove, upsert })
    })
}

const make = (client: GitHubClientShape): DeploymentEnvironmentShape => {
  const upsert: DeploymentEnvironmentShape["upsert"] = dual(
    2,
    Effect.fn("DeploymentEnvironment.upsert")(function* (
      self: string,
      config: Record<string, unknown>
    ): Effect.fn.Return<void, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      yield* client.request("PUT /repos/{owner}/{repo}/environments/{environment_name}", {
        ...config,
        owner,
        repo,
        environment_name: self
      })
    })
  )

  const list: DeploymentEnvironmentShape["list"] = Effect.suspend(
    Effect.fn("DeploymentEnvironment.list")(function* (): Effect.fn.Return<
      ReadonlyArray<DeploymentEnvironmentInfo>,
      GitHubError,
      Repo
    > {
      const { owner, repo } = yield* Repo
      const environments = yield* client.paginate(
        "GET /repos/{owner}/{repo}/environments",
        { owner, repo },
        PageOptions.all
      )
      return yield* decodeListing(environments, {
        schema: DeploymentEnvironmentInfo,
        operation: "DeploymentEnvironment.list",
        reason: "GitHub returned an unexpected deployment environment"
      })
    })
  )

  const remove: DeploymentEnvironmentShape["remove"] = Effect.fn("DeploymentEnvironment.remove")(function* (
    name: string
  ): Effect.fn.Return<void, GitHubError, Repo> {
    const { owner, repo } = yield* Repo
    yield* client.request("DELETE /repos/{owner}/{repo}/environments/{environment_name}", {
      owner,
      repo,
      environment_name: name
    })
  })

  return { list, remove, upsert }
}
