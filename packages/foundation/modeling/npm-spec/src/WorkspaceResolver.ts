/**
 * The `WorkspaceResolver` service contract for resolving pnpm `workspace:` specifiers and the shared
 * `DependencyResolutionError`.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * Raised when a `catalog:` or `workspace:` specifier cannot be resolved because the resolution mechanism failed or a
 * known workspace member declares no version.
 *
 * **Details**
 *
 * `"Mechanism"` (the default) indicates a mechanism failure with `cause`; `"NoVersion"` indicates a known workspace
 * member whose manifest declares no `version`.
 *
 * **Example** (Handle workspace members without a version)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { DependencyResolutionError, WorkspaceResolver } from "@beep/npm-spec/WorkspaceResolver"
 *
 * const program = Effect.gen(function* () {
 *   const resolver = yield* WorkspaceResolver
 *   return yield* resolver.versionOf("@x/private-tool")
 * }).pipe(
 *   Effect.catchTag("DependencyResolutionError", (error: DependencyResolutionError) =>
 *     error.reason === "NoVersion" ? Effect.undefined : Effect.fail(error)
 *   )
 * )
 * void program
 * ```
 *
 * @see {@link DependencyResolutionError.Encoded} for fields such as `_tag` and `specifier`
 * @category errors
 */
export class DependencyResolutionError extends S.TaggedError<
  DependencyResolutionError,
  { readonly brand: unique symbol }
>($I.id("DependencyResolutionError"))(
  "DependencyResolutionError",
  {
    specifier: S.String.pipe(
      S.annotateKey({
        description: "The dependency specifier that could not be resolved"
      })
    ),
    /**
     * Why the specifier could not be resolved (`"Mechanism"` or `"NoVersion"`).
     */
    reason: S.Literals(["Mechanism", "NoVersion"]).pipe(
      S.annotateKey({ description: "Why the specifier could not be resolved." }),
      S.withDecodingDefaultKey(Effect.succeed("Mechanism" as const)),
      S.withConstructorDefault(Effect.succeed("Mechanism" as const))
    ),
    cause: S.Defect({ includeStack: true }).pipe(
      S.annotateKey({
        description:
          "The originating resolution failure, preserved structurally; absent when a known workspace member declares no version"
      })
    )
  },
  {
    description:
      "Raised when a `catalog:` or `workspace:` specifier cannot be resolved because the resolution mechanism failed or a known workspace member declares no version."
  }
) {
  /**
   * Decodes a {@link DependencyResolutionError} from its wire form in `Effect`.
   *
   * **Example** (Access the Effect decoder)
   *
   * ```ts
   * import { DependencyResolutionError } from "@beep/npm-spec/WorkspaceResolver"
   *
   * void DependencyResolutionError.decodeEffect
   * ```
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(DependencyResolutionError)

  /**
   * Decodes a {@link DependencyResolutionError} from its wire form into a `Result`.
   *
   * **Example** (Access the sync Result decoder)
   *
   * ```ts
   * import { DependencyResolutionError } from "@beep/npm-spec/WorkspaceResolver"
   *
   * void DependencyResolutionError.decodeResult
   * ```
   *
   * @category converting
   */
  static readonly decodeResult = S.decodeResult(DependencyResolutionError)

  /**
   * Decodes an unknown value into a {@link DependencyResolutionError} `Result`.
   *
   * **Example** (Decode an unknown failure value)
   *
   * ```ts
   * import { DependencyResolutionError } from "@beep/npm-spec/WorkspaceResolver"
   *
   * DependencyResolutionError.decodeUnknownResult({})
   * ```
   *
   * @category converting
   */
  static readonly decodeUnknownResult = S.decodeUnknownResult(DependencyResolutionError)

  /**
   * Encodes a {@link DependencyResolutionError} into its wire form in `Effect`.
   *
   * **Example** (Encode a dependency resolution error)
   *
   * ```ts
   * import { DependencyResolutionError } from "@beep/npm-spec/WorkspaceResolver"
   *
   * void DependencyResolutionError.encodeEffect(
   *   DependencyResolutionError.make({ specifier: "workspace:*", cause: "missing" })
   * )
   * ```
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(DependencyResolutionError)

  /**
   * Structural equivalence over two {@link DependencyResolutionError} values.
   *
   * **Example** (Compare two errors)
   *
   * ```ts
   * import { DependencyResolutionError } from "@beep/npm-spec/WorkspaceResolver"
   *
   * const a = DependencyResolutionError.make({ specifier: "workspace:*", cause: "missing" })
   * DependencyResolutionError.equivalence(a, a)
   * ```
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(DependencyResolutionError)

  /**
   * Renders `specifier` and `reason` into a one-line failure message.
   *
   * **Example** (Render a missing-version failure)
   *
   * ```ts
   * import { DependencyResolutionError } from "@beep/npm-spec/WorkspaceResolver"
   *
   * const error = DependencyResolutionError.make({
   *   specifier: "workspace:*",
   *   reason: "NoVersion",
   *   cause: undefined
   * })
   * void error.message
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return this.reason === "NoVersion"
      ? `Failed to resolve dependency specifier "${this.specifier}": the workspace member declares no version`
      : `Failed to resolve dependency specifier "${this.specifier}"`
  }
}

export declare namespace DependencyResolutionError {
  /**
   * `DependencyResolutionError` as it is encoded.
   *
   * @see {@link DependencyResolutionError} for the schema that checks fields such as `_tag` and `specifier`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DependencyResolutionError"
    readonly specifier: string
    readonly reason?: "Mechanism" | "NoVersion"
    readonly cause: S.Json
  }
}

/**
 * The service shape of {@link WorkspaceResolver}.
 *
 * @category services
 */
export interface WorkspaceResolverShape {
  /**
   * Resolve a workspace package name to its concrete version, or `Option.none()` when it is not a workspace member.
   */
  readonly versionOf: (packageName: string) => Effect.Effect<O.Option<string>, DependencyResolutionError>
}

/**
 * Contract for resolving pnpm `workspace:` dependency specifiers to concrete versions.
 *
 * **Details**
 *
 * `versionOf` succeeds with `Option.some(version)` for a versioned workspace member, `Option.none()` when the package
 * is not a workspace member, or fails with {@link DependencyResolutionError}.
 *
 * **Example** (Resolve a workspace version with the no-op resolver)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { WorkspaceResolver } from "@beep/npm-spec/WorkspaceResolver"
 *
 * const program = Effect.gen(function* () {
 *   const resolver = yield* WorkspaceResolver
 *   return yield* resolver.versionOf("@beep/semver")
 * })
 * void program
 * ```
 *
 * @category services
 */
export class WorkspaceResolver extends Context.Service<WorkspaceResolver, WorkspaceResolverShape>()(
  $I.id("WorkspaceResolver")
) {
  /**
   * No-op default layer whose `versionOf` always succeeds with `Option.none()`.
   *
   * **Example** (Provide the no-op workspace layer)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { WorkspaceResolver } from "@beep/npm-spec/WorkspaceResolver"
   *
   * const program = Effect.gen(function* () {
   *   const resolver = yield* WorkspaceResolver
   *   return yield* resolver.versionOf("@scope/pkg")
   * })
   * void [program, WorkspaceResolver.noop]
   * ```
   *
   * @category layers
   */
  static readonly noop: Layer.Layer<WorkspaceResolver> = Layer.sync(WorkspaceResolver, () => {
    const versionOf: WorkspaceResolverShape["versionOf"] = () =>
      Effect.succeedNone.pipe(Effect.withSpan("WorkspaceResolver.versionOf"))
    return WorkspaceResolver.of({ versionOf })
  })
}
