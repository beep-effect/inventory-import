/**
 * Typed failure of workspace catalog assembly, shared by `CatalogResolver` and manifest resolution.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

const nonBlankCauseMessage = (cause: unknown): O.Option<string> => {
  const text = cause instanceof Error ? O.some(cause.message) : P.isString(cause) ? O.some(cause) : O.none()
  return O.filter(text, (value) => /\S/.test(value))
}

const CatalogAssemblySource = LiteralKit(["Manifest", "Catalog", "Hooks"]).pipe(
  $I.annotate("CatalogAssemblySource", { description: "The inputs that can fail catalog assembly." })
)

const CatalogHooksReason = LiteralKit([
  "NotInstalled",
  "Ambiguous",
  "FetchFailed",
  "IntegrityMismatch",
  "IntegrityUnavailable"
]).pipe(
  $I.annotate("CatalogHooksReason", {
    description: "Why a config dependency could not be resolved."
  })
)

const catalogAssemblyErrorFields = {
  source: CatalogAssemblySource.pipe(
    S.annotateKey({
      description:
        "Which input failed: `Manifest` for a file-level shape problem, `Catalog` for a malformed catalog block, `Hooks` for a config-dependency load or replay failure."
    })
  ),
  path: S.String.pipe(
    S.annotateKey({
      description: "The file, the catalog name, or the config dependency name."
    })
  ),
  cause: S.Defect({ includeStack: true }).pipe(S.annotateKey({ description: "The originating failure." })),
  reason: S.optionalKey(CatalogHooksReason).pipe(
    S.annotateKey({
      description: "Why a `Hooks`-source failure could not resolve a config dependency at its declared version."
    })
  )
}

type CatalogAssemblyFailureValue =
  | { readonly source: "Manifest"; readonly path: string; readonly cause: unknown }
  | { readonly source: "Catalog"; readonly path: string; readonly cause: unknown }
  | {
      readonly source: "Hooks"
      readonly path: string
      readonly cause: unknown
      readonly reason?: "NotInstalled" | "Ambiguous" | "FetchFailed" | "IntegrityMismatch" | "IntegrityUnavailable"
    }

/**
 * Raised when a workspace's catalogs cannot be assembled.
 *
 * **Details**
 *
 * A missing `pnpm-workspace.yaml` or absent `workspaces` field is not an error; assembly yields the empty set.
 * Unreadable or malformed catalog declarations fail hard with this error so snapshot diffing never treats missing
 * catalogs as empty.
 *
 * **Example** (Report an unreadable catalog source)
 *
 * ```ts
 * import { CatalogAssemblyError } from "@beep/npm-spec/CatalogAssemblyError"
 *
 * const error = CatalogAssemblyError.make({
 *   source: "Manifest",
 *   path: "pnpm-workspace.yaml",
 *   cause: "invalid YAML"
 * })
 * void error.message
 * ```
 *
 * @see {@link CatalogAssemblyError.Encoded} for fields such as `_tag` and `source`
 * @category errors
 */
export class CatalogAssemblyError extends S.TaggedError<CatalogAssemblyError, { readonly brand: unique symbol }>(
  $I.id("CatalogAssemblyError")
)("CatalogAssemblyError", catalogAssemblyErrorFields, {
  description: "Raised when a workspace's catalogs cannot be assembled."
}) {
  /**
   * Guards whether an unknown value is a {@link CatalogAssemblyError}.
   *
   * **Example** (Guard a catalog assembly error)
   *
   * ```ts
   * import { CatalogAssemblyError } from "@beep/npm-spec/CatalogAssemblyError"
   *
   * CatalogAssemblyError.is(
   *   CatalogAssemblyError.make({ source: "Manifest", path: "pnpm-workspace.yaml", cause: "bad" })
   * )
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(CatalogAssemblyError)

  /**
   * Decodes an encoded {@link CatalogAssemblyError} in `Effect`.
   *
   * **Example** (Decode a catalog assembly error)
   *
   * ```ts
   * import { CatalogAssemblyError } from "@beep/npm-spec/CatalogAssemblyError"
   *
   * void CatalogAssemblyError.decodeEffect
   * ```
   *
   * @category converting
   */
  static readonly decodeEffect = S.decodeEffect(CatalogAssemblyError)

  /**
   * Encodes a {@link CatalogAssemblyError} into its wire form in `Effect`.
   *
   * **Example** (Encode a catalog assembly error)
   *
   * ```ts
   * import { CatalogAssemblyError } from "@beep/npm-spec/CatalogAssemblyError"
   *
   * void CatalogAssemblyError.encodeEffect(
   *   CatalogAssemblyError.make({ source: "Manifest", path: "pnpm-workspace.yaml", cause: "bad" })
   * )
   * ```
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(CatalogAssemblyError)

  /**
   * Projects the compatible public fields into the source-specific internal failure.
   *
   * **Details**
   *
   * Manifest and catalog failures omit hooks-only reasons while preserving `cause`.
   *
   * **Example** (Normalize a manifest failure)
   *
   * ```ts
   * import { CatalogAssemblyError } from "@beep/npm-spec/CatalogAssemblyError"
   *
   * const error = CatalogAssemblyError.make({
   *   source: "Manifest",
   *   path: "pnpm-workspace.yaml",
   *   cause: "invalid YAML",
   *   reason: "FetchFailed"
   * })
   * void error.failure.source
   * ```
   *
   * @category getters
   */
  get failure(): CatalogAssemblyFailureValue {
    return CatalogAssemblySource.match(this.source, {
      Manifest: (): CatalogAssemblyFailureValue => ({ source: "Manifest", path: this.path, cause: this.cause }),
      Catalog: (): CatalogAssemblyFailureValue => ({ source: "Catalog", path: this.path, cause: this.cause }),
      Hooks: (): CatalogAssemblyFailureValue =>
        P.isUndefined(this.reason)
          ? { source: "Hooks", path: this.path, cause: this.cause }
          : { source: "Hooks", path: this.path, cause: this.cause, reason: this.reason }
    })
  }

  /**
   * Renders the failing source into a one-line summary, followed by the cause's message when present.
   *
   * **Details**
   *
   * A nested `CatalogAssemblyError` cause already renders its own summary and is returned as-is.
   *
   * **Example** (Render the originating failure)
   *
   * ```ts
   * import { CatalogAssemblyError } from "@beep/npm-spec/CatalogAssemblyError"
   *
   * const error = CatalogAssemblyError.make({
   *   source: "Manifest",
   *   path: "pnpm-workspace.yaml",
   *   cause: "invalid YAML"
   * })
   * void error.message
   * ```
   *
   * @category getters
   */
  override get message(): string {
    const failure = this.failure
    if (CatalogAssemblyError.is(failure.cause)) return failure.cause.message
    const summary = `Failed to assemble catalogs from ${failure.source} ${failure.path}`
    return O.match(nonBlankCauseMessage(failure.cause), {
      onNone: () => summary,
      onSome: (detail) => `${summary}: ${detail}`
    })
  }
}

export declare namespace CatalogAssemblyError {
  /**
   * `CatalogAssemblyError` as it is encoded.
   *
   * @see {@link CatalogAssemblyError} for the schema that checks fields such as `_tag` and `source`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CatalogAssemblyError"
    readonly source: "Manifest" | "Catalog" | "Hooks"
    readonly path: string
    readonly cause: S.Json
    readonly reason?: "NotInstalled" | "Ambiguous" | "FetchFailed" | "IntegrityMismatch" | "IntegrityUnavailable"
  }
}
