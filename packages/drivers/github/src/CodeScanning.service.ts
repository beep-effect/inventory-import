/**
 * CodeQL default setup through GitHub's REST API.
 *
 * **Details**
 *
 * Applies a partial default-setup configuration, sending only the keys the caller set, and reads the languages GitHub
 * detects in a repository.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import * as O from "@beep/utils/Option"

import type { GitHubClientShape } from "./GitHubClient.service.ts"
import { GitHubClient } from "./GitHubClient.service.ts"
import type { GitHubError } from "./GitHubError.rules.ts"
import { Repo } from "./Repo.service.ts"
import { $I } from "./internal/identity.ts"
import { UnstubbedTarget, unstubbedFor } from "./internal/testDouble.ts"

// literal-case: GitHub's code-scanning default-setup state values
const CodeScanningSetupState = LiteralKit(["configured", "not-configured"]).pipe(
  $I.annotate("CodeScanningSetupState", { description: "Whether default setup is configured or not-configured." })
)

/**
 * A partial CodeQL default-setup configuration preserving omitted fields.
 *
 * **Gotchas**
 *
 * Every field is optional and an omitted field means "leave it alone", which is why this is a partial rather than a
 * full configuration: sending `undefined` for a key the caller never mentioned would clear a setting they did not ask
 * to change.
 *
 * **Example** (Describe a partial CodeQL configuration)
 *
 * ```ts
 * import { CodeScanningSetup } from "@beep/github/CodeScanning"
 *
 * CodeScanningSetup.make({ state: "configured" }).state // => "configured"
 * ```
 *
 * @see {@link CodeScanningSetup.Encoded} for fields such as `state` and `languages`
 * @category models
 */
export class CodeScanningSetup extends S.Opaque<CodeScanningSetup, { readonly brand: unique symbol }>()(
  S.Struct({
    /** Whether default setup is `configured` or `not-configured`. */
    state: S.optionalKey(CodeScanningSetupState).pipe(
      S.annotateKey({ description: "Whether default setup is configured or not-configured." })
    ),
    /** The CodeQL languages to analyse. */
    languages: S.String.pipe(
      S.Array,
      S.optionalKey,
      S.annotateKey({ description: "The CodeQL languages to analyse." })
    ),
    /** `default` or `extended`. */
    query_suite: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The query suite; accepts GitHub's evolving string vocabulary." })
    ),
    /** `remote` or `remote_and_local`. */
    threat_model: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The threat model; accepts GitHub's evolving string vocabulary." })
    ),
    /** `standard` or `labeled`. */
    runner_type: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The runner type; accepts GitHub's evolving string vocabulary." })
    ),
    /** The runner label, when `runner_type` is `labeled`. */
    runner_label: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The runner label, when runner_type is labeled." })
    )
  }).pipe(
    $I.annotate("CodeScanningSetup", {
      description: "A partial CodeQL default-setup configuration preserving omitted fields."
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace CodeScanningSetup {
  /**
   * The plain, unbranded configuration accepted by `CodeScanningShape.configure`.
   *
   * **Details**
   *
   * The service takes this structural shape rather than the branded decoded type, so a caller can pass an object
   * literal without decoding it first. A decoded {@link CodeScanningSetup} is assignable to it.
   *
   * @see {@link CodeScanningSetup} for the schema that checks fields such as `state` and `languages`
   * @category models
   */
  export interface Encoded {
    readonly state?: "configured" | "not-configured"
    readonly languages?: ReadonlyArray<string>
    readonly query_suite?: string
    readonly threat_model?: string
    readonly runner_type?: string
    readonly runner_label?: string
  }
}

/**
 * CodeQL default setup, and the language detection that gates it.
 *
 * @category services
 */
export interface CodeScanningShape {
  /**
   * Apply a default-setup configuration.
   *
   * **Gotchas**
   *
   * The endpoint answers 202 Accepted and configures asynchronously. Nothing here polls: a successful call means
   * GitHub accepted the request, not that scanning is running.
   *
   * Only the keys `setup` sets are sent: an omitted key leaves that setting as it is rather than clearing it.
   *
   * Turning it back off does not undo everything it did. Setting `state` to `not-configured` stops default setup, but
   * the synthetic CodeQL workflow GitHub created when it was enabled survives: it remains listed among the
   * repository's workflows afterwards. A caller that treats "default setup is off" as "no CodeQL workflow exists" will
   * be wrong, and one that counts workflows to decide whether a repository has any CI will count that one. Observed
   * against a real organization, not inferred from the API description.
   *
   * **Example** (Configure default setup)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { CodeScanningShape } from "@beep/github/CodeScanning"
   * import { CodeScanning } from "@beep/github/CodeScanning"
   *
   * const program = Effect.gen(function* () {
   *   const scanning: CodeScanningShape = yield* CodeScanning
   *   return yield* scanning.configure({ state: "configured" })
   * })
   * Effect.isEffect(program) // => true
   * ```
   */
  readonly configure: (setup: CodeScanningSetup.Encoded) => Effect.Effect<void, GitHubError, Repo>

  /**
   * The languages GitHub detects in the repository.
   *
   * **Details**
   *
   * The response maps language name to bytes; only the names are returned, in GitHub's own order (most bytes first).
   * Use it to filter a configured language list down to what the repository actually contains: GitHub rejects a
   * default-setup call naming a language it does not detect.
   *
   * **Example** (Read the detected languages)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { CodeScanningShape } from "@beep/github/CodeScanning"
   * import { CodeScanning } from "@beep/github/CodeScanning"
   *
   * const program = Effect.gen(function* () {
   *   const scanning: CodeScanningShape = yield* CodeScanning
   *   return yield* scanning.languages
   * })
   * Effect.isEffect(program) // => true
   * ```
   */
  readonly languages: Effect.Effect<ReadonlyArray<string>, GitHubError, Repo>
}

const unstubbed = unstubbedFor(UnstubbedTarget.make({ service: "CodeScanning" }))

/**
 * Configure CodeQL default setup and read the languages GitHub detects in a repository.
 *
 * **Details**
 *
 * Provide it with {@link CodeScanning.layer}, which needs a `GitHubClient`; each method also needs a `Repo` in `R`.
 *
 * **Example** (Construct a CodeQL configuration program)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { CodeScanning } from "@beep/github/CodeScanning"
 *
 * const program = Effect.gen(function* () {
 *   const scanning = yield* CodeScanning
 *   yield* scanning.configure({ state: "configured" })
 * })
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category services
 */
export class CodeScanning extends Context.Service<CodeScanning, CodeScanningShape>()($I.id("CodeScanning")) {
  /**
   * The live service, built over a `GitHubClient`.
   *
   * **Gotchas**
   *
   * The callback is written `(client) => make(client)` rather than passed as `make` directly, and that is
   * load-bearing: a static initializer runs while the module body is still evaluating, so naming a `const` declared
   * further down throws at import time with a clean typecheck.
   *
   * **Example** (Inspect the live service layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { CodeScanning } from "@beep/github/CodeScanning"
   *
   * Layer.isLayer(CodeScanning.layer) // => true
   * ```
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<CodeScanning, never, GitHubClient> = Layer.effect(
    this,
    GitHubClient.pipe(Effect.map((client) => make(client)))
  )

  /**
   * An in-memory double: stub the members a test exercises, and every other member dies naming itself when it runs.
   *
   * **Example** (Stub the detected languages)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { CodeScanning } from "@beep/github/CodeScanning"
   * import { Repo, RepoRef } from "@beep/github/Repo"
   *
   * const service = CodeScanning.makeTest({ languages: Effect.succeed(["TypeScript"]) })
   * const repo = RepoRef.make({ owner: "acme", repo: "app" })
   * service.languages.pipe(Effect.provideService(Repo, repo), Effect.runSync) // => ["TypeScript"]
   * ```
   *
   * @category constructors
   */
  static readonly makeTest = (overrides?: Partial<CodeScanningShape>): CodeScanningShape => {
    const configure: CodeScanningShape["configure"] = P.isUndefined(overrides?.configure)
      ? () => Effect.die(unstubbed("configure"))
      : overrides.configure
    const languages: CodeScanningShape["languages"] = P.isUndefined(overrides?.languages)
      ? Effect.die(unstubbed("languages"))
      : overrides.languages
    return { configure, languages }
  }

  /**
   * {@link CodeScanning.makeTest} behind a `Layer`.
   *
   * **Example** (Construct a test service layer)
   *
   * ```ts
   * import * as Layer from "effect/Layer"
   *
   * import { CodeScanning } from "@beep/github/CodeScanning"
   *
   * Layer.isLayer(CodeScanning.layerTest()) // => true
   * ```
   *
   * @category layers
   */
  static readonly layerTest = (overrides?: Partial<CodeScanningShape>): Layer.Layer<CodeScanning> =>
    Layer.sync(CodeScanning, () => {
      const shape = CodeScanning.makeTest(overrides)
      const configure: CodeScanningShape["configure"] = shape.configure
      const languages: CodeScanningShape["languages"] = shape.languages
      return CodeScanning.of({ configure, languages })
    })
}

const bodyOf = (setup: CodeScanningSetup.Encoded): R.ReadonlyRecord<string, unknown> =>
  O.getSomesStruct({
    state: O.fromUndefinedOr(setup.state),
    languages: O.fromUndefinedOr(setup.languages).pipe(O.map((languages) => A.copy(languages))),
    query_suite: O.fromUndefinedOr(setup.query_suite),
    threat_model: O.fromUndefinedOr(setup.threat_model),
    runner_type: O.fromUndefinedOr(setup.runner_type),
    runner_label: O.fromUndefinedOr(setup.runner_label)
  } satisfies { readonly [Key in keyof CodeScanningSetup.Encoded]-?: O.Option<unknown> })

const make = (client: GitHubClientShape): CodeScanningShape => {
  const configure: CodeScanningShape["configure"] = Effect.fn("CodeScanning.configure")(function* (
    setup: CodeScanningSetup.Encoded
  ): Effect.fn.Return<void, GitHubError, Repo> {
    const { owner, repo } = yield* Repo
    const body = bodyOf(setup)
    yield* client.request("PATCH /repos/{owner}/{repo}/code-scanning/default-setup", { owner, repo, ...body })
  })

  const languages: CodeScanningShape["languages"] = Effect.gen(function* () {
    const { owner, repo } = yield* Repo
    const detected = yield* client.request("GET /repos/{owner}/{repo}/languages", { owner, repo })
    return R.keys(detected)
  }).pipe(Effect.withSpan("CodeScanning.languages"))

  return { configure, languages }
}
