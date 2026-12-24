/**
 * Repository names, immutable Git object names and draft refs.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * The app's repository name
 *
 * @see {@link AppId.Encoded} for the app id supplied as a string
 * @category models
 */
export const AppId = S.String.check(S.isPattern(/^[a-z0-9][a-z0-9-]{1,62}$/)).pipe(
  S.brand("AppId"),
  $I.annotate("AppId", { description: "The app's repository name" })
)
export type AppId = typeof AppId.Type
export declare namespace AppId {
  /**
   * The repository name on the wire.
   *
   * @see {@link AppId} for the schema that checks the app id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The commit serving one app version
 *
 * @see {@link AppVersion.Encoded} for the app version supplied as a string
 * @category models
 */
export const AppVersion = S.String.check(S.isPattern(/^[0-9a-f]{40}$/)).pipe(
  S.brand("AppVersion"),
  $I.annotate("AppVersion", { description: "The commit serving one app version" })
)
export type AppVersion = typeof AppVersion.Type
export declare namespace AppVersion {
  /**
   * The hexadecimal object name.
   *
   * @see {@link AppVersion} for the schema that checks the app version supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The published ref or one isolated draft
 *
 * @see {@link AppBranch.Encoded} for the app branch supplied as a string
 * @category models
 */
export const AppBranch = S.String.check(S.isPattern(/^(main|draft\/[a-z0-9][a-z0-9-]{0,62})$/)).pipe(
  S.brand("AppBranch"),
  $I.annotate("AppBranch", { description: "The published ref or one isolated draft" })
)
export type AppBranch = typeof AppBranch.Type
export declare namespace AppBranch {
  /**
   * The short Git branch name.
   *
   * @see {@link AppBranch} for the schema that checks the app branch supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The requested history could not be read or updated
 *
 * **Details**
 *
 * Provider credentials never appear in this error.
 *
 * @see {@link HistoryUnavailable.Encoded} for the `_tag` and `app` fields
 * @category errors
 */
export class HistoryUnavailable extends S.TaggedError<HistoryUnavailable, { readonly brand: unique symbol }>(
  $I.id("HistoryUnavailable")
)(
  "HistoryUnavailable",
  {
    app: AppId.pipe(S.annotateKey({ description: "The repository being accessed" }))
  },
  { description: "The requested history could not be read or updated" }
) {
  static readonly is = S.is(this)
}
export declare namespace HistoryUnavailable {
  /**
   * The failed app lookup.
   *
   * @see {@link HistoryUnavailable} for the schema that checks the `_tag` and `app` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "HistoryUnavailable"
    readonly app: AppId.Encoded
  }
}
