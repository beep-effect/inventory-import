/**
 * A publication names a commit. Only the host chooses execution budgets.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { AppId, AppVersion } from "./AppHistory.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * An app pinned to a published commit
 *
 * @see {@link PublishedApp.Encoded} for the `app` and `version` fields
 * @category models
 */
export class PublishedApp extends S.Opaque<PublishedApp, { readonly brand: unique symbol }>()(
  S.Struct({
    app: AppId.pipe(S.annotateKey({ description: "The owning repository" })),
    version: AppVersion.pipe(S.annotateKey({ description: "The published Git commit" }))
  }).pipe($I.annotate("PublishedApp", { description: "An app pinned to a published commit" }))
) {}
export declare namespace PublishedApp {
  /**
   * The publication on the wire.
   *
   * @see {@link PublishedApp} for the schema that checks the `app` and `version` fields
   * @category models
   */
  export interface Encoded {
    readonly app: AppId.Encoded
    readonly version: AppVersion.Encoded
  }
}

const budget = (maximum: number) => S.Int.check(S.isBetween({ minimum: 1, maximum }))

/**
 * Execution budgets for a Dynamic Worker
 *
 * @see {@link SandboxLimits.Encoded} for fields such as `cpuMs` and `subRequests`
 * @category models
 */
export class SandboxLimits extends S.Opaque<SandboxLimits, { readonly brand: unique symbol }>()(
  S.Struct({
    cpuMs: budget(100).pipe(S.annotateKey({ description: "Guest CPU milliseconds" })),
    subRequests: budget(10).pipe(S.annotateKey({ description: "Calls made by the guest" })),
    timeMs: budget(10000).pipe(S.annotateKey({ description: "Elapsed milliseconds before cancellation" }))
  }).pipe($I.annotate("SandboxLimits", { description: "Execution budgets for a Dynamic Worker" }))
) {}
export declare namespace SandboxLimits {
  /**
   * The invocation budgets on the wire.
   *
   * @see {@link SandboxLimits} for the schema that checks fields such as `cpuMs` and `subRequests`
   * @category models
   */
  export interface Encoded {
    readonly cpuMs: number
    readonly subRequests: number
    readonly timeMs: number
  }
}

/**
 * The sandbox could not return a result
 *
 * **Details**
 *
 * The failure omits guest code, provider messages and credentials.
 *
 * @see {@link SandboxRefused.Encoded} for the `_tag` field
 * @category errors
 */
export class SandboxRefused extends S.TaggedError<SandboxRefused, { readonly brand: unique symbol }>(
  $I.id("SandboxRefused")
)("SandboxRefused", {}, { description: "The sandbox could not return a result" }) {
  static readonly is = S.is(this)
}
export declare namespace SandboxRefused {
  /**
   * The public failure.
   *
   * @see {@link SandboxRefused} for the schema that checks the `_tag` field
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SandboxRefused"
  }
}
