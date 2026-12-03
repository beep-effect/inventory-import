/**
 * What `docs/map.md` is written from and what `docs map` finds (goals/reference-grade, step 10): a row for each module
 * kind, each standard and each goal and exploration folder, and the findings of the page against them.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"

const $I = $RepoCliId.create("commands/Docs/Map.schema")

/**
 * One kind's row: its ending with its extension, what it declares, the layers that hold it, the file to copy and the
 * laws that hold it.
 *
 * @category schemas
 */
export class KindRow extends S.Opaque<KindRow, { readonly brand: unique symbol }>()(
  S.Struct({
    ending: S.NonEmptyString.pipe(S.annotateKey({ description: "The kind's ending, as a file name ends: .view.ts" })),
    declares: S.String.pipe(S.annotateKey({ description: "What a file of the kind declares, the registry's words" })),
    layers: S.Array(S.String).pipe(S.annotateKey({ description: "The layers whose packages may hold a file of it" })),
    copy: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The one file to copy, from the repository's root" }),
      S.OptionFromOptionalKey
    ),
    laws: S.Array(S.String).pipe(S.annotateKey({ description: "The laws that hold a file of it" }))
  }).pipe($I.annoteSchema("KindRow", { description: "One module kind's row of docs/map.md" }))
) {}

/** The encoded value of `KindRow`, written out. */
export declare namespace KindRow {
  export interface Encoded {
    readonly ending: string
    readonly declares: string
    readonly layers: ReadonlyArray<string>
    readonly copy?: string
    readonly laws: ReadonlyArray<string>
  }
}

/**
 * One document's row: the file, from the repository's root, its title and description, and the status its
 * frontmatter gives, when it gives one.
 *
 * @category schemas
 */
export class DocumentRow extends S.Opaque<DocumentRow, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The document, from the repository's root" })),
    title: S.String.pipe(S.annotateKey({ description: "Its frontmatter's title; the file's name when it has none" })),
    description: S.String.pipe(S.annotateKey({ description: "Its frontmatter's description; empty for none" })),
    status: S.String.pipe(S.annotateKey({ description: "Its frontmatter's status; empty for none" }))
  }).pipe($I.annoteSchema("DocumentRow", { description: "One standard, goal or exploration on docs/map.md" }))
) {}

/** The encoded value of `DocumentRow`, written out. */
export declare namespace DocumentRow {
  export interface Encoded {
    readonly file: string
    readonly title: string
    readonly description: string
    readonly status: string
  }
}

/**
 * One standard's row: its document's row, and how many numbered rules it holds, with how many end with a `Check:` and
 * how many with a `Judged:`.
 *
 * @category schemas
 */
export class StandardRow extends S.Opaque<StandardRow, { readonly brand: unique symbol }>()(
  S.Struct({
    document: DocumentRow.pipe(S.annotateKey({ description: "The standard's file, title and description" })),
    rules: S.Int.pipe(S.annotateKey({ description: "How many numbered rules (## XX-N.) it holds" })),
    checked: S.Int.pipe(S.annotateKey({ description: "How many of them end with a Check: line" })),
    judged: S.Int.pipe(S.annotateKey({ description: "How many of them end with a Judged: line" }))
  }).pipe($I.annoteSchema("StandardRow", { description: "One standard on docs/map.md, with its rules counted" }))
) {}

/** The encoded value of `StandardRow`, written out. */
export declare namespace StandardRow {
  export interface Encoded {
    readonly document: DocumentRow.Encoded
    readonly rules: number
    readonly checked: number
    readonly judged: number
  }
}

/**
 * The status of a goal or exploration that makes its folder archive: a goal done or dropped, an exploration graduated
 * or dropped. Its research and decisions stay where they are and stay binding; no work is taken from it.
 *
 * @category schemas
 */
export const ArchiveStatus = LiteralKit(["done", "dropped", "graduated"]).pipe(
  $I.annoteSchema("ArchiveStatus", { description: "A status that makes a goal's or an exploration's folder archive" })
)

/** The decoded value of `ArchiveStatus`. */
export type ArchiveStatus = typeof ArchiveStatus.Type

/** The encoded value of `ArchiveStatus`, written out. */
export declare namespace ArchiveStatus {
  export type Encoded = "done" | "dropped" | "graduated"
}

/**
 * What `docs map` finds: a kind's file to copy that is not there or is of another kind, a law name `bun run beep laws`
 * does not have, then the page stale, written or current.
 *
 * @category schemas
 */
export const MapFinding = S.TaggedUnion({
  CopyMissing: {
    kind: S.NonEmptyString.pipe(S.annotateKey({ description: "The kind whose guide names the file" })),
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The file named, from the repository's root" }))
  },
  CopyOtherKind: {
    kind: S.NonEmptyString.pipe(S.annotateKey({ description: "The kind whose guide names the file" })),
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The file named, from the repository's root" })),
    ending: S.String.pipe(S.annotateKey({ description: "The file's own ending; empty when it has none" }))
  },
  LawUnknown: {
    kind: S.NonEmptyString.pipe(S.annotateKey({ description: "The kind whose guide names the law" })),
    law: S.NonEmptyString.pipe(S.annotateKey({ description: "The name no command of bun run beep laws has" }))
  },
  Stale: {
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The page, from the repository's root" })),
    line: S.Int.pipe(S.annotateKey({ description: "The first line, counted from 1, where it differs" }))
  },
  Written: {
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The page, from the repository's root" })),
    kinds: S.Int.pipe(S.annotateKey({ description: "How many kinds it names" }))
  },
  Current: {
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The page, from the repository's root" })),
    kinds: S.Int.pipe(S.annotateKey({ description: "How many kinds it names" }))
  }
}).pipe($I.annoteSchema("MapFinding", { description: "What docs map finds of docs/map.md and the kinds' guides" }))

/** The decoded value of `MapFinding`. */
export type MapFinding = typeof MapFinding.Type

/** Each case of `MapFinding`, and the encoded values written out. */
export declare namespace MapFinding {
  export type CopyMissing = Extract<MapFinding, { readonly _tag: "CopyMissing" }>
  export namespace CopyMissing {
    export interface Encoded {
      readonly _tag: "CopyMissing"
      readonly kind: string
      readonly file: string
    }
  }
  export type CopyOtherKind = Extract<MapFinding, { readonly _tag: "CopyOtherKind" }>
  export namespace CopyOtherKind {
    export interface Encoded {
      readonly _tag: "CopyOtherKind"
      readonly kind: string
      readonly file: string
      readonly ending: string
    }
  }
  export type LawUnknown = Extract<MapFinding, { readonly _tag: "LawUnknown" }>
  export namespace LawUnknown {
    export interface Encoded {
      readonly _tag: "LawUnknown"
      readonly kind: string
      readonly law: string
    }
  }
  export type Stale = Extract<MapFinding, { readonly _tag: "Stale" }>
  export namespace Stale {
    export interface Encoded {
      readonly _tag: "Stale"
      readonly file: string
      readonly line: number
    }
  }
  export type Written = Extract<MapFinding, { readonly _tag: "Written" }>
  export namespace Written {
    export interface Encoded {
      readonly _tag: "Written"
      readonly file: string
      readonly kinds: number
    }
  }
  export type Current = Extract<MapFinding, { readonly _tag: "Current" }>
  export namespace Current {
    export interface Encoded {
      readonly _tag: "Current"
      readonly file: string
      readonly kinds: number
    }
  }
  export type Encoded =
    | CopyMissing.Encoded
    | CopyOtherKind.Encoded
    | LawUnknown.Encoded
    | Stale.Encoded
    | Written.Encoded
    | Current.Encoded
}
