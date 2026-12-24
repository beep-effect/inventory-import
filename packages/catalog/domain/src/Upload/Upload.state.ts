/**
 * What one upload holds while its file is on its way: nothing yet, the upload in flight, or how it ended. Read as a
 * namespace named `UploadState`: `UploadState.State`, `UploadState.Uploading`, `UploadState.guards.Uploading`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"

/**
 * Whose an upload is: the organization it was begun in and the member who began it. Every state past `Unbegun` keeps
 * both, so a rule can compare them after the upload has ended.
 *
 * @category models
 */
export const owner = {
  organizationId: S.String.pipe(
    $I.annotate("UploadOrganizationId", { description: "The organization the upload was begun in" }),
    S.annotateKey({ description: "The organization the upload was begun in" })
  ),
  by: S.String.pipe(
    $I.annotate("UploadBy", { description: "The member who began the upload" }),
    S.annotateKey({ description: "The member who began the upload" })
  )
}

/**
 * An upload nobody began
 *
 * @see {@link Unbegun.Encoded} for the `status` field
 * @category models
 */
export class Unbegun extends S.Opaque<Unbegun, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("Unbegun")
  }).pipe($I.annotate("Unbegun", { description: "An upload nobody began" }))
) {}
export declare namespace Unbegun {
  /**
   * The `Unbegun` shape as it is encoded.
   *
   * @see {@link Unbegun} for the schema that checks the `status` field
   * @category models
   */
  export interface Encoded {
    readonly status: "Unbegun"
  }
}

/**
 * An upload whose file is on its way
 *
 * **Details**
 *
 * `rows` and `pieces` are what the browser announced when it began: how many rows the file has and in how many pieces
 * they travel. The pieces themselves are rows of a table, never state.
 *
 * **Example** (An upload in flight)
 *
 * ```ts
 * import * as UploadState from "@inventory/catalog-domain/Upload/Upload.state"
 *
 * const uploading = UploadState.Uploading.make({ organizationId: "org-1", by: "ana", rows: 120, pieces: 2 })
 *
 * uploading.status // => "Uploading"
 * UploadState.guards.Uploading(uploading) // => true
 * ```
 *
 * @see {@link Uploading.Encoded} for fields such as `status` and `organizationId`
 * @category models
 */
export class Uploading extends S.Opaque<Uploading, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("Uploading"),
    ...owner,
    rows: S.Natural.pipe(S.annotateKey({ description: "How many rows the browser said the file has" })),
    pieces: S.Natural.pipe(S.annotateKey({ description: "In how many pieces the rows travel" }))
  }).pipe($I.annotate("Uploading", { description: "An upload whose file is on its way" }))
) {}
export declare namespace Uploading {
  /**
   * The `Uploading` shape as it is encoded.
   *
   * @see {@link Uploading} for the schema that checks fields such as `status` and `organizationId`
   * @category models
   */
  export interface Encoded {
    readonly status: "Uploading"
    readonly organizationId: string
    readonly by: string
    readonly rows: number
    readonly pieces: number
  }
}

/**
 * An upload that became an import
 *
 * @see {@link Finished.Encoded} for fields such as `status` and `organizationId`
 * @category models
 */
export class Finished extends S.Opaque<Finished, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("Finished"),
    ...owner
  }).pipe($I.annotate("Finished", { description: "An upload that became an import" }))
) {}
export declare namespace Finished {
  /**
   * The `Finished` shape as it is encoded.
   *
   * @see {@link Finished} for the schema that checks fields such as `status` and `organizationId`
   * @category models
   */
  export interface Encoded {
    readonly status: "Finished"
    readonly organizationId: string
    readonly by: string
  }
}

/**
 * An upload its starter cancelled
 *
 * @see {@link Discarded.Encoded} for fields such as `status` and `organizationId`
 * @category models
 */
export class Discarded extends S.Opaque<Discarded, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("Discarded"),
    ...owner
  }).pipe($I.annotate("Discarded", { description: "An upload its starter cancelled" }))
) {}
export declare namespace Discarded {
  /**
   * The `Discarded` shape as it is encoded.
   *
   * @see {@link Discarded} for the schema that checks fields such as `status` and `organizationId`
   * @category models
   */
  export interface Encoded {
    readonly status: "Discarded"
    readonly organizationId: string
    readonly by: string
  }
}

/**
 * An upload that was never finished and ended at its deadline
 *
 * @see {@link Expired.Encoded} for fields such as `status` and `organizationId`
 * @category models
 */
export class Expired extends S.Opaque<Expired, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.tag("Expired"),
    ...owner
  }).pipe($I.annotate("Expired", { description: "An upload that was never finished and ended at its deadline" }))
) {}
export declare namespace Expired {
  /**
   * The `Expired` shape as it is encoded.
   *
   * @see {@link Expired} for the schema that checks fields such as `status` and `organizationId`
   * @category models
   */
  export interface Encoded {
    readonly status: "Expired"
    readonly organizationId: string
    readonly by: string
  }
}

/**
 * What one upload holds
 *
 * **Details**
 *
 * An upload holds nothing yet, is on its way, or ended one of three ways: it became an import, its starter cancelled
 * it, or its deadline passed. An ended upload never changes again.
 *
 * @see {@link State.Encoded} for the input alternatives including `Unbegun.Encoded` and `Uploading.Encoded`
 * @category models
 */
export const State = S.Union([Unbegun, Uploading, Finished, Discarded, Expired]).pipe(
  $I.annotate("UploadState", { description: "What one upload holds" }),
  S.toTaggedUnion("status"),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type State = typeof State.Type
export declare namespace State {
  /**
   * The `State` shape as it is encoded.
   *
   * @see {@link State} for the schema that distinguishes the cases including `Unbegun.Encoded` and `Uploading.Encoded`
   * @category models
   */
  export type Encoded = Unbegun.Encoded | Uploading.Encoded | Finished.Encoded | Discarded.Encoded | Expired.Encoded
}
/**
 * The guards of `State`, one per case: the file read as a namespace reads as the state does.
 *
 * @category predicates
 */
export const guards = State.guards
/**
 * The schemas of `State`'s cases, by status.
 *
 * @category models
 */
export const cases = State.cases
/**
 * Whether a state is any of the cases named.
 *
 * @category predicates
 */
export const isAnyOf = State.isAnyOf
