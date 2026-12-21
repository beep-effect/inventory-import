/**
 * A {@link Scope} limits one connection to a folder. Each {@link Page} records what the reader observed.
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
 * @see {@link Scope.Encoded} for the connection, delegated user and folder IDs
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
   * @see {@link Scope} for the check on the Drive folder ID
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
 * @see {@link Tab.Encoded} for the tab ID and text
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
   * @see {@link Tab} for the schema that requires a nonempty tab ID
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
 * @see {@link Permission.Encoded} for the permission ID, role and grantee type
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
   * @see {@link Permission} for the fields required as evidence of access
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
 * @see {@link Revision.Encoded} for the document link and tabs as received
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
   * @see {@link Revision} for the schema that decodes the link into a URL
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
 * @see {@link Scan.Encoded} for the folder cursor and remaining IDs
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
   * @see {@link Scan} for the schema that checks a listing in progress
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
 * @see {@link Progress.Encoded} for the checkpoint to retain between reads
 * @see {@link Scan} for a folder listing still in progress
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
   * @see {@link Progress} for the schema that checks the checkpoint and its scope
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
 * @see {@link Page.Encoded} for the observations and continuation returned together
 * @see {@link Progress} for the next position to acknowledge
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
   * @see {@link Page} for the page to apply before accepting the continuation
   * @category models
   */
  export interface Encoded {
    readonly documents: ReadonlyArray<Revision.Encoded>
    readonly unavailable: ReadonlyArray<string>
    readonly next: O.Option<Redacted.Redacted<Progress.Encoded>>
  }
}
