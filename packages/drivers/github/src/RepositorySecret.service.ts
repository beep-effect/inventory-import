/**
 * Repository and environment secrets through GitHub's REST API.
 *
 * **Details**
 *
 * Encrypts and writes, lists and removes Actions, Dependabot and Codespaces secrets on a repository, and Actions
 * secrets on its environments. Values are sealed with the store's public key before they leave the process.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { GitHubClientShape } from "./GitHubClient.service.ts"
import { GitHubClient } from "./GitHubClient.service.ts"
import { GitHubError } from "./GitHubError.rules.ts"
import { Repo } from "./Repo.service.ts"
import { PageOptions } from "./Rest.schema.ts"
import { encryptSecret } from "./internal/crypto.ts"
import { $I } from "./internal/identity.ts"
import { decodeListing } from "./internal/responses.ts"
import { UnstubbedTarget, unstubbedFor } from "./internal/testDouble.ts"

/**
 * Which of a repository's three secret stores an operation acts on.
 *
 * **Details**
 *
 * Three separate stores on the same repository, each with its own public key, which is why a key fetch cannot be
 * cached across scopes.
 *
 * **Example** (Validate a secret store)
 *
 * ```ts
 * import { SecretScope } from "@beep/github/RepositorySecret"
 *
 * SecretScope.is.dependabot("dependabot") // => true
 * ```
 *
 * @category models
 */
// literal-case: GitHub's own path segments for the three secret stores
export const SecretScope = LiteralKit(["actions", "dependabot", "codespaces"]).pipe(
  $I.annotate("SecretScope", { description: "Which of a repository's three secret stores an operation acts on." })
)

export type SecretScope = typeof SecretScope.Type

export declare namespace SecretScope {
  /**
   * {@link SecretScope} as it is encoded.
   *
   * @category models
   */
  export type Encoded = "actions" | "dependabot" | "codespaces"
}

/**
 * A secret name returned by repository or environment listings.
 *
 * **Details**
 *
 * The name only. GitHub never returns a secret's value from any endpoint, which is the point of a secret store, so
 * there is nothing else to carry, and a consumer comparing desired against live can detect a deleted secret but never
 * an edited one.
 *
 * **Example** (Name a listed secret)
 *
 * ```ts
 * import { SecretInfo } from "@beep/github/RepositorySecret"
 *
 * SecretInfo.make({ name: "NPM_TOKEN" }).name // => "NPM_TOKEN"
 * ```
 *
 * @category models
 */
export class SecretInfo extends S.Opaque<SecretInfo, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The secret's name; its value is never returned by GitHub." }))
  }).pipe($I.annotate("SecretInfo", { description: "A secret name returned by repository or environment listings." }))
) {
  static readonly is = S.is(this)
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace SecretInfo {
  /**
   * {@link SecretInfo} as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly name: string
  }
}

/**
 * Write, list and remove Actions, Dependabot and Codespaces secrets on a repository, and Actions secrets on its
 * environments.
 *
 * @category services
 */
export interface RepositorySecretShape {
  /**
   * Remove one environment secret.
   *
   * **Details**
   *
   * Data-first `deleteForEnvironment(environment, name)`; data-last `deleteForEnvironment(name)(environment)`.
   */
  readonly deleteForEnvironment: {
    /**
     * Data-last: the secret's name first, then the environment.
     *
     * **Example** (Remove an environment secret, environment given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { RepositorySecretShape } from "@beep/github/RepositorySecret"
     * import { RepositorySecret } from "@beep/github/RepositorySecret"
     *
     * const program = Effect.gen(function* () {
     *   const secrets: RepositorySecretShape = yield* RepositorySecret
     *   const removeToken = secrets.deleteForEnvironment("NPM_TOKEN")
     *   return yield* removeToken("production")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (name: string): (self: string) => Effect.Effect<void, GitHubError, Repo>
    /**
     * Data-first: the environment and the secret's name.
     *
     * **Example** (Remove an environment secret)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { RepositorySecretShape } from "@beep/github/RepositorySecret"
     * import { RepositorySecret } from "@beep/github/RepositorySecret"
     *
     * const program = Effect.gen(function* () {
     *   const secrets: RepositorySecretShape = yield* RepositorySecret
     *   return yield* secrets.deleteForEnvironment("production", "NPM_TOKEN")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, name: string): Effect.Effect<void, GitHubError, Repo>
  }
  /** The names of the repository's secrets in the given store. */
  readonly list: (scope: SecretScope) => Effect.Effect<ReadonlyArray<SecretInfo>, GitHubError, Repo>
  /** The names of one environment's secrets. */
  readonly listForEnvironment: (environment: string) => Effect.Effect<ReadonlyArray<SecretInfo>, GitHubError, Repo>
  /**
   * Remove one repository secret from the given store.
   *
   * **Details**
   *
   * Data-first `remove(name, scope)`; data-last `remove(scope)(name)`.
   */
  readonly remove: {
    /**
     * Data-last: the store first, then the secret's name.
     *
     * **Example** (Remove an Actions secret, name given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { RepositorySecretShape } from "@beep/github/RepositorySecret"
     * import { RepositorySecret } from "@beep/github/RepositorySecret"
     *
     * const program = Effect.gen(function* () {
     *   const secrets: RepositorySecretShape = yield* RepositorySecret
     *   const removeFromActions = secrets.remove("actions")
     *   return yield* removeFromActions("NPM_TOKEN")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (scope: SecretScope): (self: string) => Effect.Effect<void, GitHubError, Repo>
    /**
     * Data-first: the secret's name and its store.
     *
     * **Example** (Remove an Actions secret)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import type { RepositorySecretShape } from "@beep/github/RepositorySecret"
     * import { RepositorySecret } from "@beep/github/RepositorySecret"
     *
     * const program = Effect.gen(function* () {
     *   const secrets: RepositorySecretShape = yield* RepositorySecret
     *   return yield* secrets.remove("NPM_TOKEN", "actions")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, scope: SecretScope): Effect.Effect<void, GitHubError, Repo>
  }
  /**
   * Encrypt and write one repository secret in the given store.
   *
   * **Details**
   *
   * Data-first `set(name, value, scope)`; data-last `set(value, scope)(name)`.
   */
  readonly set: {
    /**
     * Data-last: the value and the store first, then the secret's name.
     *
     * **Example** (Write an Actions secret, name given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as Redacted from "effect/Redacted"
     *
     * import type { RepositorySecretShape } from "@beep/github/RepositorySecret"
     * import { RepositorySecret } from "@beep/github/RepositorySecret"
     *
     * const program = Effect.gen(function* () {
     *   const secrets: RepositorySecretShape = yield* RepositorySecret
     *   const writeToken = secrets.set(Redacted.make("npm_example"), "actions")
     *   return yield* writeToken("NPM_TOKEN")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (value: Redacted.Redacted<string>, scope: SecretScope): (self: string) => Effect.Effect<void, GitHubError, Repo>
    /**
     * Data-first: the secret's name, its value and its store.
     *
     * **Example** (Write an Actions secret)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as Redacted from "effect/Redacted"
     *
     * import type { RepositorySecretShape } from "@beep/github/RepositorySecret"
     * import { RepositorySecret } from "@beep/github/RepositorySecret"
     *
     * const program = Effect.gen(function* () {
     *   const secrets: RepositorySecretShape = yield* RepositorySecret
     *   return yield* secrets.set("NPM_TOKEN", Redacted.make("npm_example"), "actions")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, value: Redacted.Redacted<string>, scope: SecretScope): Effect.Effect<void, GitHubError, Repo>
  }
  /**
   * Encrypt and write one environment secret.
   *
   * **Details**
   *
   * Data-first `setForEnvironment(environment, name, value)`; data-last `setForEnvironment(name, value)(environment)`.
   */
  readonly setForEnvironment: {
    /**
     * Data-last: the secret's name and value first, then the environment.
     *
     * **Example** (Write an environment secret, environment given last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as Redacted from "effect/Redacted"
     *
     * import type { RepositorySecretShape } from "@beep/github/RepositorySecret"
     * import { RepositorySecret } from "@beep/github/RepositorySecret"
     *
     * const program = Effect.gen(function* () {
     *   const secrets: RepositorySecretShape = yield* RepositorySecret
     *   const writeToken = secrets.setForEnvironment("NPM_TOKEN", Redacted.make("npm_example"))
     *   return yield* writeToken("production")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (name: string, value: Redacted.Redacted<string>): (self: string) => Effect.Effect<void, GitHubError, Repo>
    /**
     * Data-first: the environment, the secret's name and its value.
     *
     * **Example** (Write an environment secret)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as Redacted from "effect/Redacted"
     *
     * import type { RepositorySecretShape } from "@beep/github/RepositorySecret"
     * import { RepositorySecret } from "@beep/github/RepositorySecret"
     *
     * const program = Effect.gen(function* () {
     *   const secrets: RepositorySecretShape = yield* RepositorySecret
     *   return yield* secrets.setForEnvironment("production", "NPM_TOKEN", Redacted.make("npm_example"))
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (self: string, name: string, value: Redacted.Redacted<string>): Effect.Effect<void, GitHubError, Repo>
  }
}

const ROUTES = {
  actions: {
    publicKey: "GET /repos/{owner}/{repo}/actions/secrets/public-key",
    put: "PUT /repos/{owner}/{repo}/actions/secrets/{secret_name}",
    list: "GET /repos/{owner}/{repo}/actions/secrets",
    remove: "DELETE /repos/{owner}/{repo}/actions/secrets/{secret_name}"
  },
  dependabot: {
    publicKey: "GET /repos/{owner}/{repo}/dependabot/secrets/public-key",
    put: "PUT /repos/{owner}/{repo}/dependabot/secrets/{secret_name}",
    list: "GET /repos/{owner}/{repo}/dependabot/secrets",
    remove: "DELETE /repos/{owner}/{repo}/dependabot/secrets/{secret_name}"
  },
  codespaces: {
    publicKey: "GET /repos/{owner}/{repo}/codespaces/secrets/public-key",
    put: "PUT /repos/{owner}/{repo}/codespaces/secrets/{secret_name}",
    list: "GET /repos/{owner}/{repo}/codespaces/secrets",
    remove: "DELETE /repos/{owner}/{repo}/codespaces/secrets/{secret_name}"
  }
} as const

const ENVIRONMENT_PUBLIC_KEY = "GET /repos/{owner}/{repo}/environments/{environment_name}/secrets/public-key"

const unstubbed = unstubbedFor(UnstubbedTarget.make({ service: "RepositorySecret" }))

/**
 * Write, list and remove repository and environment secrets, encrypted client-side before they leave the process.
 *
 * **Details**
 *
 * Every write is a two-step: fetch the store's public key, then `PUT` a libsodium sealed box. The plaintext never
 * crosses the wire, and the key fetch cannot be cached across stores because each has its own key.
 *
 * The value is `Redacted`, and not as decoration. A plaintext secret in a `string` is one interpolation, one
 * serialized params object, or one logged error away from a transcript, and the log line that leaks it usually looks
 * like a diagnostic someone added to debug an unrelated failure. `Redacted` closes those paths at the type; this module
 * unwraps it once, at the moment of encryption, and the sealed box is what continues.
 *
 * Provide it with {@link RepositorySecret.layer}, which needs a `GitHubClient`; each member also needs a `Repo`.
 *
 * **Example** (Set an encrypted Actions secret and list secret names)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Redacted from "effect/Redacted"
 *
 * import { RepositorySecret } from "@beep/github/RepositorySecret"
 *
 * const program = Effect.gen(function* () {
 *   const secrets = yield* RepositorySecret
 *   yield* secrets.set("NPM_TOKEN", Redacted.make("npm_example"), "actions")
 *   return yield* secrets.list("actions")
 * })
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category services
 */
export class RepositorySecret extends Context.Service<RepositorySecret, RepositorySecretShape>()(
  $I.id("RepositorySecret")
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
   * import { RepositorySecret } from "@beep/github/RepositorySecret"
   *
   * Layer.isLayer(RepositorySecret.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<RepositorySecret, never, GitHubClient> = Layer.effect(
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
   *
   * import { RepositorySecret, SecretInfo } from "@beep/github/RepositorySecret"
   *
   * const service = RepositorySecret.makeTest({ list: () => Effect.succeed([SecretInfo.make({ name: "NPM_TOKEN" })]) })
   * Effect.isEffect(service.list("actions")) // => true
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<RepositorySecretShape>): RepositorySecretShape => {
    const given: Partial<RepositorySecretShape> = P.isUndefined(overrides) ? {} : overrides
    const deleteForEnvironment: RepositorySecretShape["deleteForEnvironment"] = P.isUndefined(
      given.deleteForEnvironment
    )
      ? dual(2, (_self: string, _name: string) => Effect.die(unstubbed("deleteForEnvironment")))
      : given.deleteForEnvironment
    const list: RepositorySecretShape["list"] = P.isUndefined(given.list)
      ? () => Effect.die(unstubbed("list"))
      : given.list
    const listForEnvironment: RepositorySecretShape["listForEnvironment"] = P.isUndefined(given.listForEnvironment)
      ? () => Effect.die(unstubbed("listForEnvironment"))
      : given.listForEnvironment
    const remove: RepositorySecretShape["remove"] = P.isUndefined(given.remove)
      ? dual(2, (_self: string, _scope: SecretScope) => Effect.die(unstubbed("remove")))
      : given.remove
    const set: RepositorySecretShape["set"] = P.isUndefined(given.set)
      ? dual(3, (_self: string, _value: Redacted.Redacted<string>, _scope: SecretScope) => Effect.die(unstubbed("set")))
      : given.set
    const setForEnvironment: RepositorySecretShape["setForEnvironment"] = P.isUndefined(given.setForEnvironment)
      ? dual(3, (_self: string, _name: string, _value: Redacted.Redacted<string>) =>
          Effect.die(unstubbed("setForEnvironment"))
        )
      : given.setForEnvironment
    return { deleteForEnvironment, list, listForEnvironment, remove, set, setForEnvironment }
  }

  /**
   * {@link RepositorySecret.makeTest} behind a `Layer`.
   *
   * **Example** (Construct a test service layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { RepositorySecret } from "@beep/github/RepositorySecret"
   *
   * Layer.isLayer(RepositorySecret.layerTest()) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<RepositorySecretShape>): Layer.Layer<RepositorySecret> =>
    Layer.sync(RepositorySecret, () => {
      const shape = RepositorySecret.makeTest(overrides)
      const deleteForEnvironment: RepositorySecretShape["deleteForEnvironment"] = shape.deleteForEnvironment
      const list: RepositorySecretShape["list"] = shape.list
      const listForEnvironment: RepositorySecretShape["listForEnvironment"] = shape.listForEnvironment
      const remove: RepositorySecretShape["remove"] = shape.remove
      const set: RepositorySecretShape["set"] = shape.set
      const setForEnvironment: RepositorySecretShape["setForEnvironment"] = shape.setForEnvironment
      return RepositorySecret.of({ deleteForEnvironment, list, listForEnvironment, remove, set, setForEnvironment })
    })
}

const seal: {
  (publicKey: string, value: Redacted.Redacted<string>): (route: string) => Effect.Effect<string, GitHubError>
  (route: string, publicKey: string, value: Redacted.Redacted<string>): Effect.Effect<string, GitHubError>
} = dual(
  3,
  (route: string, publicKey: string, value: Redacted.Redacted<string>): Effect.Effect<string, GitHubError> => {
    const plaintext = Redacted.value(value)
    return encryptSecret(publicKey, plaintext).pipe(
      Result.match({
        onSuccess: (sealed): Effect.Effect<string, GitHubError> => Effect.succeed(sealed),
        onFailure: (): Effect.Effect<string, GitHubError> =>
          Effect.fail(
            GitHubError.decode(route, {
              reason: "the secrets public key was not valid base64 encoding of a 32-byte key"
            })
          )
      })
    )
  }
)

const make = (client: GitHubClientShape): RepositorySecretShape => {
  const set: RepositorySecretShape["set"] = dual(
    3,
    Effect.fn("RepositorySecret.set")(function* (
      self: string,
      value: Redacted.Redacted<string>,
      scope: SecretScope
    ): Effect.fn.Return<void, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      const routes = ROUTES[scope]
      const publicKey = yield* client.request(routes.publicKey, { owner, repo })
      const encrypted = yield* seal(routes.publicKey, publicKey.key, value)
      yield* client.request(routes.put, {
        owner,
        repo,
        secret_name: self,
        encrypted_value: encrypted,
        key_id: publicKey.key_id
      })
    })
  )

  const list: RepositorySecretShape["list"] = Effect.fn("RepositorySecret.list")(function* (
    scope: SecretScope
  ): Effect.fn.Return<ReadonlyArray<SecretInfo>, GitHubError, Repo> {
    const { owner, repo } = yield* Repo
    const secrets = yield* client.paginate(ROUTES[scope].list, { owner, repo }, PageOptions.all)
    return yield* decodeListing(secrets, {
      schema: SecretInfo,
      operation: "RepositorySecret.list",
      reason: "GitHub returned an unexpected secret"
    })
  })

  const remove: RepositorySecretShape["remove"] = dual(
    2,
    Effect.fn("RepositorySecret.remove")(function* (
      self: string,
      scope: SecretScope
    ): Effect.fn.Return<void, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      yield* client.request(ROUTES[scope].remove, { owner, repo, secret_name: self })
    })
  )

  const setForEnvironment: RepositorySecretShape["setForEnvironment"] = dual(
    3,
    Effect.fn("RepositorySecret.setForEnvironment")(function* (
      self: string,
      name: string,
      value: Redacted.Redacted<string>
    ): Effect.fn.Return<void, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      const publicKey = yield* client.request(ENVIRONMENT_PUBLIC_KEY, { owner, repo, environment_name: self })
      const encrypted = yield* seal(ENVIRONMENT_PUBLIC_KEY, publicKey.key, value)
      yield* client.request("PUT /repos/{owner}/{repo}/environments/{environment_name}/secrets/{secret_name}", {
        owner,
        repo,
        environment_name: self,
        secret_name: name,
        encrypted_value: encrypted,
        key_id: publicKey.key_id
      })
    })
  )

  const listForEnvironment: RepositorySecretShape["listForEnvironment"] = Effect.fn(
    "RepositorySecret.listForEnvironment"
  )(function* (environment: string): Effect.fn.Return<ReadonlyArray<SecretInfo>, GitHubError, Repo> {
    const { owner, repo } = yield* Repo
    const secrets = yield* client.paginate(
      "GET /repos/{owner}/{repo}/environments/{environment_name}/secrets",
      { owner, repo, environment_name: environment },
      PageOptions.all
    )
    return yield* decodeListing(secrets, {
      schema: SecretInfo,
      operation: "RepositorySecret.listForEnvironment",
      reason: "GitHub returned an unexpected secret"
    })
  })

  const deleteForEnvironment: RepositorySecretShape["deleteForEnvironment"] = dual(
    2,
    Effect.fn("RepositorySecret.deleteForEnvironment")(function* (
      self: string,
      name: string
    ): Effect.fn.Return<void, GitHubError, Repo> {
      const { owner, repo } = yield* Repo
      yield* client.request("DELETE /repos/{owner}/{repo}/environments/{environment_name}/secrets/{secret_name}", {
        owner,
        repo,
        environment_name: self,
        secret_name: name
      })
    })
  )

  return { deleteForEnvironment, list, listForEnvironment, remove, set, setForEnvironment }
}
