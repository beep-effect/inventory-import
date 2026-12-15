/**
 * Repository names, immutable Git object names and draft refs.
 *
 * @packageDocumentation
 */
import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * One app within an Artifacts namespace.
 *
 * @category models
 */
export const AppId = S.String.check(S.isPattern(/^[a-z0-9][a-z0-9-]{1,62}$/)).pipe(
  S.brand("AppId"),
  $I.annotate("AppId", { description: "The app's repository name" })
)
export type AppId = typeof AppId.Type
export declare namespace AppId {
  /** The repository name on the wire. */
  export type Encoded = string
}

/**
 * A full Git commit id.
 *
 * @category models
 */
export const AppVersion = S.String.check(S.isPattern(/^[0-9a-f]{40}$/)).pipe(
  S.brand("AppVersion"),
  $I.annotate("AppVersion", { description: "The commit serving one app version" })
)
export type AppVersion = typeof AppVersion.Type
export declare namespace AppVersion {
  /** The hexadecimal object name. */
  export type Encoded = string
}

/**
 * The published branch or a named draft.
 *
 * @category models
 */
export const AppBranch = S.String.check(S.isPattern(/^(main|draft\/[a-z0-9][a-z0-9-]{0,62})$/)).pipe(
  S.brand("AppBranch"),
  $I.annotate("AppBranch", { description: "The published ref or one isolated draft" })
)
export type AppBranch = typeof AppBranch.Type
export declare namespace AppBranch {
  /** The short Git branch name. */
  export type Encoded = string
}

/**
 * A repository operation failed. Provider credentials never appear in this error.
 *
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
) {}
export declare namespace HistoryUnavailable {
  /** The failed app lookup. */
  export interface Encoded {
    readonly _tag: "HistoryUnavailable"
    readonly app: AppId.Encoded
  }
}
