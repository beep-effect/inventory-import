/**
 * One connection's read boundary and immutable page receipts
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * Identity of one delegated connection and its approved folder
 *
 * @category models
 */
export class Scope extends S.Opaque<Scope, { readonly brand: unique symbol }>()(
  S.Struct({
    connection: S.NonEmptyString.pipe(S.annotateKey({ description: "Stable connection ID" })),
    principal: S.NonEmptyString.pipe(S.annotateKey({ description: "Delegated user ID" })),
    folder: S.NonEmptyString.check(S.isPattern(/^[A-Za-z0-9_-]+$/, { expected: "a Drive folder ID" })).pipe(
      S.annotateKey({ description: "Direct parent required for every document" })
    )
  }).pipe($I.annotate("Scope", { description: "Identity of one delegated connection and its approved folder" }))
) {
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace Scope {
  /** Identity of one delegated connection and its approved folder on the encoded side.
   * @category models
   */
  export interface Encoded {
    readonly connection: string
    readonly principal: string
    readonly folder: string
  }
}

/**
 * Text from a single document tab
 *
 * @category models
 */
export class Tab extends S.Opaque<Tab, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.NonEmptyString.pipe(S.annotateKey({ description: "Stable tab locator" })),
    text: S.String.pipe(S.annotateKey({ description: "Paragraph text in reading order" }))
  }).pipe($I.annotate("Tab", { description: "Text from a single document tab" }))
) {}

export declare namespace Tab {
  /** Text from a single document tab on the encoded side.
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly text: string
  }
}

/**
 * Observed permission evidence, never a grant by this driver
 *
 * @category models
 */
export class Permission extends S.Opaque<Permission, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.NonEmptyString.pipe(S.annotateKey({ description: "Provider permission ID" })),
    role: S.NonEmptyString.pipe(S.annotateKey({ description: "Role reported by Drive" })),
    type: S.NonEmptyString.pipe(S.annotateKey({ description: "Kind of grantee" }))
  }).pipe($I.annotate("Permission", { description: "Observed permission evidence, never a grant by this driver" }))
) {}

export declare namespace Permission {
  /** Observed permission evidence, never a grant by this driver on the encoded side.
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly role: string
    readonly type: string
  }
}

/**
 * A consistent Google Doc snapshot identified by file ID and Drive version
 *
 * @category models
 */
export class Revision extends S.Opaque<Revision, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.NonEmptyString.pipe(S.annotateKey({ description: "Drive file ID" })),
    version: S.NonEmptyString.pipe(S.annotateKey({ description: "Monotonic Drive version as decimal text" })),
    link: S.URLFromString.pipe(S.annotateKey({ description: "Provider link" })),
    tabs: S.NonEmptyArray(Tab).pipe(S.annotateKey({ description: "Root and child tabs in reading order" })),
    permissions: Permission.pipe(
      S.Array,
      S.Option,
      S.annotateKey({ description: "None when the permission list is unknown" })
    )
  }).pipe(
    $I.annotate("Revision", { description: "A consistent Google Doc snapshot identified by file ID and Drive version" })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace Revision {
  /** A consistent Google Doc snapshot identified by file ID and Drive version on the encoded side.
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly version: string
    readonly link: string
    readonly tabs: readonly [Tab.Encoded, ...ReadonlyArray<Tab.Encoded>]
    readonly permissions: O.Option<ReadonlyArray<Permission.Encoded>>
  }
}

/**
 * Progress through a folder listing
 *
 * @category models
 */
export class Scan extends S.Opaque<Scan, { readonly brand: unique symbol }>()(
  S.Struct({
    page: S.Redacted(S.NonEmptyString).pipe(S.annotateKey({ description: "Next listing cursor" })),
    unseen: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Previously eligible IDs still awaiting reconciliation" })
    )
  }).pipe($I.annotate("Scan", { description: "Progress through a folder listing" }))
) {}

export declare namespace Scan {
  /** Progress through a folder listing on the encoded side.
   * @category models
   */
  export interface Encoded {
    readonly page: Redacted.Redacted<string>
    readonly unseen: ReadonlyArray<string>
  }
}

/**
 * Position after acknowledging a whole page
 *
 * @category models
 */
export class Progress extends S.Opaque<Progress, { readonly brand: unique symbol }>()(
  S.Struct({
    scope: Scope.pipe(S.annotateKey({ description: "Only this scope may resume" })),
    watermark: S.Redacted(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Change feed position captured before listing or advanced by polling" })
    ),
    known: S.Array(S.NonEmptyString).pipe(S.annotateKey({ description: "All IDs currently held by the caller" })),
    scan: S.Option(Scan).pipe(S.annotateKey({ description: "Pending scan or none for incremental reads" }))
  }).pipe($I.annotate("Progress", { description: "Position after acknowledging a whole page" }))
) {}

export declare namespace Progress {
  /** Position after acknowledging a whole page on the encoded side.
   * @category models
   */
  export interface Encoded {
    readonly scope: Scope.Encoded
    readonly watermark: Redacted.Redacted<string>
    readonly known: ReadonlyArray<string>
    readonly scan: O.Option<Scan.Encoded>
  }
}

/**
 * Apply all observations before acknowledging the continuation
 *
 * @category models
 */
export class Page extends S.Opaque<Page, { readonly brand: unique symbol }>()(
  S.Struct({
    documents: S.Array(Revision).pipe(S.annotateKey({ description: "Upsert by file ID and version" })),
    unavailable: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Withdraw these IDs without inferring deletion" })
    ),
    next: Progress.pipe(
      S.Redacted,
      S.Option,
      S.annotateKey({ description: "Absent on loss of folder access. Start again after access returns." })
    )
  }).pipe($I.annotate("Page", { description: "Apply all observations before acknowledging the continuation" }))
) {}

export declare namespace Page {
  /** Apply all observations before acknowledging the continuation on the encoded side.
   * @category models
   */
  export interface Encoded {
    readonly documents: ReadonlyArray<Revision.Encoded>
    readonly unavailable: ReadonlyArray<string>
    readonly next: O.Option<Redacted.Redacted<Progress.Encoded>>
  }
}
