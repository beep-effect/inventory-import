/**
 * Repository and environment Actions variables through GitHub's REST API.
 *
 * **Details**
 *
 * Creates or updates, lists and removes Actions variables on a repository and on its environments. Unlike secrets,
 * variables are readable, so listings carry each variable's value.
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
import { decodeListing, found } from "./internal/responses.ts"
import { UnstubbedTarget, unstubbedFor } from "./internal/testDouble.ts"

/**
 * A variable name and value returned by repository or environment listings.
 *
 * **Details**
 *
 * Unlike a secret this carries its value: variables are readable, so a consumer comparing desired against live can
 * detect an edited variable and not merely a deleted one. Discarding the value in a projection here would throw that
 * away silently.
 *
 * **Example** (Read a listed variable's value)
 *
 * ```ts
 * import { VariableInfo } from "@beep/github/RepositoryVariable"
 *
 * VariableInfo.make({ name: "DEPLOY_REGION", value: "eu-west-1" }).value // => "eu-west-1"
 * ```
 *
 * @category models
 */
export class VariableInfo extends S.Opaque<VariableInfo, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The variable's name." })),
    value: S.String.pipe(S.annotateKey({ description: "The variable's current readable value." }))
  }).pipe(
    $I.annotate("VariableInfo", {
      description: "A variable name and value returned by repository or environment listings."
    })
  )
) {
  static readonly is = S.is(this)
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace VariableInfo {
  /**
   * {@link VariableInfo} as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly value: string
  }
}

/**
 * Create or update, list and remove Actions variables on a repository and on its environments.
 *
 * @category services
 */
export interface RepositoryVariableShape {
  /**
   * Remove one environment variable.
   *
   * **Details**
   *
   * Data-first `deleteForEnvironment(environment, name)`; data-last `deleteForEnvironment(name)(environment)`.
   */
  readonly deleteForEnvironment: {
    /**
     * Data-last: the variable's name first, then the environment.
     *
     * **Example** (Remove an environment variable, environment given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { RepositoryVariableShape } from "@beep/github/RepositoryVariable"
     * import { RepositoryVariable } from "@beep/github/RepositoryVariable"
     *
     * const program = Effect.gen(function* () {
     *   const variables: RepositoryVariableShape = yield* RepositoryVariable
     *   const removeRegion = variables.deleteForEnvironment("DEPLOY_REGION")
     *   return yield* removeRegion("production")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (name: string): (self: string) => Effect.Effect<void, GitHubError, Repo>
    /**
     * Data-first: the environment and the variable's name.
     *
     * **Example** (Remove an environment variable)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { RepositoryVariableShape } from "@beep/github/RepositoryVariable"
     * import { RepositoryVariable } from "@beep/github/RepositoryVariable"
     *
     * const program = Effect.gen(function* () {
     *   const variables: RepositoryVariableShape = yield* RepositoryVariable
     *   return yield* variables.deleteForEnvironment("production", "DEPLOY_REGION")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, name: string): Effect.Effect<void, GitHubError, Repo>
  }
  /** The repository's variables, with their values. */
  readonly list: Effect.Effect<ReadonlyArray<VariableInfo>, GitHubError, Repo>
  /** One environment's variables, with their values. */
  readonly listForEnvironment: (environment: string) => Effect.Effect<ReadonlyArray<VariableInfo>, GitHubError, Repo>
  /** Remove one repository variable. */
  readonly remove: (name: string) => Effect.Effect<void, GitHubError, Repo>
  /**
   * Create or update one repository variable.
   *
   * **Details**
   *
   * Data-first `set(name, value)`; data-last `set(value)(name)`.
   *
   * GitHub has no upsert for variables: creating uses `POST` on the collection and updating uses `PATCH` on the item,
   * and each fails if used for the other case. So this reads first and branches: one extra request per write, and the
   * reason it is not optional.
   *
   * The read is by name, not a listing: GitHub answers 404 for an absent variable, its documented contract, so the
   * check is constant cost rather than growing with a repository that has nothing to do with the variable being
   * written. Only `NotFound` selects the create branch: a successful read selects the update branch, and any other
   * failure (a 403 from a mis-scoped token) propagates rather than being guessed at.
   *
   * **Gotchas**
   *
   * If GitHub ever answers something other than 404 for an absent variable, the write does not silently take the
   * wrong branch: it either `PATCH`es a variable that is not there, or fails with the error GitHub actually sent. Read
   * either as evidence about this assumption rather than about the caller.
   */
  readonly set: {
    /**
     * Data-last: the value first, then the variable's name.
     *
     * **Example** (Write a variable, name given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { RepositoryVariableShape } from "@beep/github/RepositoryVariable"
     * import { RepositoryVariable } from "@beep/github/RepositoryVariable"
     *
     * const program = Effect.gen(function* () {
     *   const variables: RepositoryVariableShape = yield* RepositoryVariable
     *   const writeRegion = variables.set("eu-west-1")
     *   return yield* writeRegion("DEPLOY_REGION")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (value: string): (self: string) => Effect.Effect<void, GitHubError, Repo>
    /**
     * Data-first: the variable's name and its value.
     *
     * **Example** (Write a variable)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { RepositoryVariableShape } from "@beep/github/RepositoryVariable"
     * import { RepositoryVariable } from "@beep/github/RepositoryVariable"
     *
     * const program = Effect.gen(function* () {
     *   const variables: RepositoryVariableShape = yield* RepositoryVariable
     *   return yield* variables.set("DEPLOY_REGION", "eu-west-1")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, value: string): Effect.Effect<void, GitHubError, Repo>
  }
  /**
   * Create or update one environment variable, branching the same way as `set`.
   *
   * **Details**
   *
   * Data-first `setForEnvironment(environment, name, value)`; data-last `setForEnvironment(name, value)(environment)`.
   */
  readonly setForEnvironment: {
    /**
     * Data-last: the variable's name and value first, then the environment.
     *
     * **Example** (Write an environment variable, environment given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { RepositoryVariableShape } from "@beep/github/RepositoryVariable"
     * import { RepositoryVariable } from "@beep/github/RepositoryVariable"
     *
     * const program = Effect.gen(function* () {
     *   const variables: RepositoryVariableShape = yield* RepositoryVariable
     *   const writeRegion = variables.setForEnvironment("DEPLOY_REGION", "eu-west-1")
     *   return yield* writeRegion("production")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (name: string, value: string): (self: string) => Effect.Effect<void, GitHubError, Repo>
    /**
     * Data-first: the environment, the variable's name and its value.
     *
     * **Example** (Write an environment variable)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { RepositoryVariableShape } from "@beep/github/RepositoryVariable"
     * import { RepositoryVariable } from "@beep/github/RepositoryVariable"
     *
     * const program = Effect.gen(function* () {
     *   const variables: RepositoryVariableShape = yield* RepositoryVariable
     *   return yield* variables.setForEnvironment("production", "DEPLOY_REGION", "eu-west-1")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, name: string, value: string): Effect.Effect<void, GitHubError, Repo>
  }
}

const unstubbed = unstubbedFor(UnstubbedTarget.make({ service: "RepositoryVariable" }))

/**
 * Create or update, list and remove Actions variables on a repository and on its environments.
 *
 * **Details**
 *
 * No encryption and no public key, unlike secrets, but also no upsert, which is the asymmetry worth knowing: every
 * write costs a read first, because the create and update routes are different endpoints with different verbs and
 * neither tolerates the other's case.
 *
 * Provide it with {@link RepositoryVariable.layer}, which needs a `GitHubClient`; each member also needs a `Repo`.
 *
 * **Example** (Set an Actions variable and list repository variables)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { RepositoryVariable } from "@beep/github/RepositoryVariable"
 *
 * const program = Effect.gen(function* () {
 *   const variables = yield* RepositoryVariable
 *   yield* variables.set("DEPLOY_REGION", "eu-west-1")
 *   return yield* variables.list
 * })
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category services
 */
export class RepositoryVariable extends Context.Service<RepositoryVariable, RepositoryVariableShape>()(
  $I.id("RepositoryVariable")
) {
  /**
   * The live service, built over a `GitHubClient`.
   *
   * **Gotchas**
   *
   * `(client) => make(client)` rather than `make`: a static initializer runs while the module body is still
   * evaluating, so naming a `const` declared further down fails at import time with a clean type-check.
   *
   * **Example** (Construct the live service layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { RepositoryVariable } from "@beep/github/RepositoryVariable"
   *
   * Layer.isLayer(RepositoryVariable.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<RepositoryVariable, never, GitHubClient> = Layer.effect(
    this,
    Effect.map(GitHubClient, (client) => make(client))
  )

  /**
   * An in-memory double: stub the members a test exercises, and every other member dies naming itself when it runs.
   *
   * **Example** (Stub one service member)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { dual } from "effect/Function"
   *
   * import { RepositoryVariable } from "@beep/github/RepositoryVariable"
   *
   * const service = RepositoryVariable.makeTest({ set: dual(2, (_self: string, _value: string) => Effect.void) })
   * Effect.isEffect(service.set("REGION", "eu-west-1")) // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<RepositoryVariableShape>): RepositoryVariableShape => {
    const given: Partial<RepositoryVariableShape> = P.isUndefined(overrides) ? {} : overrides
    const deleteForEnvironment: RepositoryVariableShape["deleteForEnvironment"] = P.isUndefined(
      given.deleteForEnvironment
    )
      ? dual(2, (_self: string, _name: string) => Effect.die(unstubbed("deleteForEnvironment")))
      : given.deleteForEnvironment
    const list: RepositoryVariableShape["list"] = P.isUndefined(given.list) ? Effect.die(unstubbed("list")) : given.list
    const listForEnvironment: RepositoryVariableShape["listForEnvironment"] = P.isUndefined(given.listForEnvironment)
      ? () => Effect.die(unstubbed("listForEnvironment"))
      : given.listForEnvironment
    const remove: RepositoryVariableShape["remove"] = P.isUndefined(given.remove)
      ? () => Effect.die(unstubbed("remove"))
      : given.remove
    const set: RepositoryVariableShape["set"] = P.isUndefined(given.set)
      ? dual(2, (_self: string, _value: string) => Effect.die(unstubbed("set")))
      : given.set
    const setForEnvironment: RepositoryVariableShape["setForEnvironment"] = P.isUndefined(given.setForEnvironment)
      ? dual(3, (_self: string, _name: string, _value: string) => Effect.die(unstubbed("setForEnvironment")))
      : given.setForEnvironment
    return { deleteForEnvironment, list, listForEnvironment, remove, set, setForEnvironment }
  }

  /**
   * {@link RepositoryVariable.makeTest} behind a `Layer`.
   *
   * **Example** (Construct a test service layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { RepositoryVariable } from "@beep/github/RepositoryVariable"
   *
   * Layer.isLayer(RepositoryVariable.layerTest()) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<RepositoryVariableShape>): Layer.Layer<RepositoryVariable> =>
    Layer.sync(RepositoryVariable, () => {
      const double = RepositoryVariable.makeTest(overrides)
      const deleteForEnvironment: RepositoryVariableShape["deleteForEnvironment"] = double.deleteForEnvironment
      const list: RepositoryVariableShape["list"] = double.list
      const listForEnvironment: RepositoryVariableShape["listForEnvironment"] = double.listForEnvironment
      const remove: RepositoryVariableShape["remove"] = double.remove
      const set: RepositoryVariableShape["set"] = double.set
      const setForEnvironment: RepositoryVariableShape["setForEnvironment"] = double.setForEnvironment
      return RepositoryVariable.of({ deleteForEnvironment, list, listForEnvironment, remove, set, setForEnvironment })
    })
}

const UNEXPECTED_VARIABLE = "GitHub returned an unexpected variable"

const make = (client: GitHubClientShape): RepositoryVariableShape => {
  const set: RepositoryVariableShape["set"] = dual(
    2,
    Effect.fn("RepositoryVariable.set")(function* (
      self: string,
      value: string
    ): Effect.fn.Return<void, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      const present = yield* found(
        client.request("GET /repos/{owner}/{repo}/actions/variables/{name}", { owner, repo, name: self })
      )
      yield* present
        ? client.request("PATCH /repos/{owner}/{repo}/actions/variables/{name}", { owner, repo, name: self, value })
        : client.request("POST /repos/{owner}/{repo}/actions/variables", { owner, repo, name: self, value })
    })
  )

  const list: RepositoryVariableShape["list"] = Effect.suspend(
    Effect.fn("RepositoryVariable.list")(function* (): Effect.fn.Return<
      ReadonlyArray<VariableInfo>,
      GitHubError,
      Repo
    > {
      const { owner, repo } = yield* Repo
      const variables = yield* client.paginate(
        "GET /repos/{owner}/{repo}/actions/variables",
        { owner, repo },
        PageOptions.all
      )
      return yield* decodeListing(variables, {
        schema: VariableInfo,
        operation: "RepositoryVariable.list",
        reason: UNEXPECTED_VARIABLE
      })
    })
  )

  const remove: RepositoryVariableShape["remove"] = Effect.fn("RepositoryVariable.remove")(function* (
    name: string
  ): Effect.fn.Return<void, GitHubError, Repo> {
    const { owner, repo } = yield* Repo
    yield* client.request("DELETE /repos/{owner}/{repo}/actions/variables/{name}", { owner, repo, name })
  })

  const setForEnvironment: RepositoryVariableShape["setForEnvironment"] = dual(
    3,
    Effect.fn("RepositoryVariable.setForEnvironment")(function* (
      self: string,
      name: string,
      value: string
    ): Effect.fn.Return<void, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      const present = yield* found(
        client.request("GET /repos/{owner}/{repo}/environments/{environment_name}/variables/{name}", {
          owner,
          repo,
          environment_name: self,
          name
        })
      )
      yield* present
        ? client.request("PATCH /repos/{owner}/{repo}/environments/{environment_name}/variables/{name}", {
            owner,
            repo,
            environment_name: self,
            name,
            value
          })
        : client.request("POST /repos/{owner}/{repo}/environments/{environment_name}/variables", {
            owner,
            repo,
            environment_name: self,
            name,
            value
          })
    })
  )

  const listForEnvironment: RepositoryVariableShape["listForEnvironment"] = Effect.fn(
    "RepositoryVariable.listForEnvironment"
  )(function* (environment: string): Effect.fn.Return<ReadonlyArray<VariableInfo>, GitHubError, Repo> {
    const { owner, repo } = yield* Repo
    const variables = yield* client.paginate(
      "GET /repos/{owner}/{repo}/environments/{environment_name}/variables",
      { owner, repo, environment_name: environment },
      PageOptions.all
    )
    return yield* decodeListing(variables, {
      schema: VariableInfo,
      operation: "RepositoryVariable.listForEnvironment",
      reason: UNEXPECTED_VARIABLE
    })
  })

  const deleteForEnvironment: RepositoryVariableShape["deleteForEnvironment"] = dual(
    2,
    Effect.fn("RepositoryVariable.deleteForEnvironment")(function* (
      self: string,
      name: string
    ): Effect.fn.Return<void, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      yield* client.request("DELETE /repos/{owner}/{repo}/environments/{environment_name}/variables/{name}", {
        owner,
        repo,
        environment_name: self,
        name
      })
    })
  )

  return { deleteForEnvironment, list, listForEnvironment, remove, set, setForEnvironment }
}
