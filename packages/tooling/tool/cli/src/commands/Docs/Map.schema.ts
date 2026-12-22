/**
 * What the map page is written from and what `docs map` finds: a row for each module kind, each law and each standard,
 * and the findings of the page against them.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Reach } from "../Laws/Reach.schema.ts"

/**
 * One module kind's row in the repository map
 *
 * **Details**
 *
 * One kind's row: its ending with its extension, what it declares, the layers that hold it, the file to copy and the
 * laws that hold it.
 *
 * @see {@link KindRow.Encoded} for fields such as `ending` and `declares`
 * @category models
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
  }).pipe($I.annotate("KindRow", { description: "One module kind's row in the repository map" }))
) {}

export declare namespace KindRow {
  /**
   * The encoded value of `KindRow`, written out.
   *
   * @see {@link KindRow} for the schema that checks fields such as `ending` and `declares`
   * @category models
   */
  export interface Encoded {
    readonly ending: string
    readonly declares: string
    readonly layers: ReadonlyArray<string>
    readonly copy?: string
    readonly laws: ReadonlyArray<string>
  }
}

/**
 * One law's row in the repository map
 *
 * **Details**
 *
 * One law's row: its name, what it checks and its reach, none when its command carries no `LawReach`.
 *
 * @see {@link LawRow.Encoded} for fields such as `name` and `checks`
 * @category models
 */
export class LawRow extends S.Opaque<LawRow, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.NonEmptyString.pipe(S.annotateKey({ description: "The law's name, as bun run beep laws <name> runs it" })),
    checks: S.String.pipe(
      S.annotateKey({ description: "What it checks: its command's short description, or its description" })
    ),
    reach: Reach.pipe(S.annotateKey({ description: "What another project can take of it" }), S.OptionFromOptionalKey)
  }).pipe($I.annotate("LawRow", { description: "One law's row in the repository map" }))
) {}

export declare namespace LawRow {
  /**
   * The encoded value of `LawRow`, written out.
   *
   * @see {@link LawRow} for the schema that checks fields such as `name` and `checks`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly checks: string
    readonly reach?: Reach.Encoded
  }
}

/**
 * One standard's document on the repository map
 *
 * **Details**
 *
 * One document's row: the file, from the repository's root, and its title and description.
 *
 * @see {@link DocumentRow.Encoded} for fields such as `file` and `title`
 * @category models
 */
export class DocumentRow extends S.Opaque<DocumentRow, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The document, from the repository's root" })),
    title: S.String.pipe(S.annotateKey({ description: "Its frontmatter's title; the file's name when it has none" })),
    description: S.String.pipe(S.annotateKey({ description: "Its frontmatter's description; empty for none" }))
  }).pipe($I.annotate("DocumentRow", { description: "One standard's document on the repository map" }))
) {}

export declare namespace DocumentRow {
  /**
   * The encoded value of `DocumentRow`, written out.
   *
   * @see {@link DocumentRow} for the schema that checks fields such as `file` and `title`
   * @category models
   */
  export interface Encoded {
    readonly file: string
    readonly title: string
    readonly description: string
  }
}

/**
 * One standard on the repository map, with its rules counted
 *
 * **Details**
 *
 * One standard's row: its document's row, its reach (none when its frontmatter names none of the four), and how many
 * numbered rules it holds, with how many end with a `Check:` and how many with a `Judged:`.
 *
 * @see {@link StandardRow.Encoded} for fields such as `document` and `reach`
 * @see {@link Reach} for the four values a standard can declare in its header
 * @see {@link DocumentRow} for the document described by this row
 * @category models
 */
export class StandardRow extends S.Opaque<StandardRow, { readonly brand: unique symbol }>()(
  S.Struct({
    document: DocumentRow.pipe(S.annotateKey({ description: "The standard's file, title and description" })),
    reach: Reach.pipe(S.annotateKey({ description: "Its frontmatter's reach:" }), S.OptionFromOptionalKey),
    rules: S.Int.pipe(S.annotateKey({ description: "How many numbered rules (## XX-N.) it holds" })),
    checked: S.Int.pipe(S.annotateKey({ description: "How many of them end with a Check: line" })),
    judged: S.Int.pipe(S.annotateKey({ description: "How many of them end with a Judged: line" }))
  }).pipe($I.annotate("StandardRow", { description: "One standard on the repository map, with its rules counted" }))
) {}

export declare namespace StandardRow {
  /**
   * The encoded value of `StandardRow`, written out.
   *
   * @see {@link StandardRow} for the schema that checks fields such as `document` and `reach`
   * @category models
   */
  export interface Encoded {
    readonly document: DocumentRow.Encoded
    readonly reach?: Reach.Encoded
    readonly rules: number
    readonly checked: number
    readonly judged: number
  }
}

/**
 * Findings from the repository map and the module kind guides
 *
 * **Details**
 *
 * What `docs map` finds: a kind's file to copy that is not there or is of another kind, a law name `bun run beep laws`
 * does not have, a law or a standard with no reach, then the page stale, written or current.
 *
 * @see {@link MapFinding.Encoded} for the input alternatives including `CopyMissing.Encoded` and `CopyOtherKind.Encoded`
 * @category models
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
  LawReachMissing: {
    law: S.NonEmptyString.pipe(S.annotateKey({ description: "The law whose command carries no LawReach" }))
  },
  StandardReachMissing: {
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The standard, from the repository's root" }))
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
}).pipe($I.annotate("MapFinding", { description: "Findings from the repository map and the module kind guides" }))

export type MapFinding = typeof MapFinding.Type

export declare namespace MapFinding {
  /**
   * Narrows `MapFinding` to records whose `_tag` is `"CopyMissing"`.
   *
   * @category models
   */
  export type CopyMissing = Extract<MapFinding, { readonly _tag: "CopyMissing" }>
  /**
   * The wire representation of the `CopyMissing` case of `MapFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace CopyMissing {
    /**
     * The `CopyMissing` case of `MapFinding` in its serialized form, with `file`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CopyMissing"
      readonly kind: string
      readonly file: string
    }
  }
  /**
   * Narrows `MapFinding` to records whose `_tag` is `"CopyOtherKind"`.
   *
   * @category models
   */
  export type CopyOtherKind = Extract<MapFinding, { readonly _tag: "CopyOtherKind" }>
  /**
   * The wire representation of the `CopyOtherKind` case of `MapFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace CopyOtherKind {
    /**
     * The `CopyOtherKind` case of `MapFinding` in its serialized form, with `file`, `ending`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CopyOtherKind"
      readonly kind: string
      readonly file: string
      readonly ending: string
    }
  }
  /**
   * Narrows `MapFinding` to records whose `_tag` is `"LawUnknown"`.
   *
   * @category models
   */
  export type LawUnknown = Extract<MapFinding, { readonly _tag: "LawUnknown" }>
  /**
   * The wire representation of the `LawUnknown` case of `MapFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace LawUnknown {
    /**
     * The `LawUnknown` case of `MapFinding` in its serialized form, with `law`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "LawUnknown"
      readonly kind: string
      readonly law: string
    }
  }
  /**
   * Narrows `MapFinding` to records whose `_tag` is `"LawReachMissing"`. Read the decoded payload from `law`.
   *
   * @category models
   */
  export type LawReachMissing = Extract<MapFinding, { readonly _tag: "LawReachMissing" }>
  /**
   * The wire representation of the `LawReachMissing` case of `MapFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace LawReachMissing {
    /**
     * The `LawReachMissing` case of `MapFinding` in its serialized form, with `law`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "LawReachMissing"
      readonly law: string
    }
  }
  /**
   * Narrows `MapFinding` to records whose `_tag` is `"StandardReachMissing"`. Read the decoded payload from `file`.
   *
   * @category models
   */
  export type StandardReachMissing = Extract<MapFinding, { readonly _tag: "StandardReachMissing" }>
  /**
   * The wire representation of the `StandardReachMissing` case of `MapFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace StandardReachMissing {
    /**
     * The `StandardReachMissing` case of `MapFinding` in its serialized form, with `file`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "StandardReachMissing"
      readonly file: string
    }
  }
  /**
   * Narrows `MapFinding` to records whose `_tag` is `"Stale"`.
   *
   * @category models
   */
  export type Stale = Extract<MapFinding, { readonly _tag: "Stale" }>
  /**
   * The wire representation of the `Stale` case of `MapFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Stale {
    /**
     * The `Stale` case of `MapFinding` in its serialized form, with `file`, `line`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Stale"
      readonly file: string
      readonly line: number
    }
  }
  /**
   * Narrows `MapFinding` to records whose `_tag` is `"Written"`.
   *
   * @category models
   */
  export type Written = Extract<MapFinding, { readonly _tag: "Written" }>
  /**
   * The wire representation of the `Written` case of `MapFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Written {
    /**
     * The `Written` case of `MapFinding` in its serialized form, with `file`, `kinds`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Written"
      readonly file: string
      readonly kinds: number
    }
  }
  /**
   * Narrows `MapFinding` to records whose `_tag` is `"Current"`.
   *
   * @category models
   */
  export type Current = Extract<MapFinding, { readonly _tag: "Current" }>
  /**
   * The wire representation of the `Current` case of `MapFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Current {
    /**
     * The `Current` case of `MapFinding` in its serialized form, with `file`, `kinds`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Current"
      readonly file: string
      readonly kinds: number
    }
  }
  /**
   * The encoded form accepted by the `MapFinding` schema.
   *
   * @see {@link MapFinding} for the schema that distinguishes the cases including `CopyMissing.Encoded` and `CopyOtherKind.Encoded`
   * @category models
   */
  export type Encoded =
    | CopyMissing.Encoded
    | CopyOtherKind.Encoded
    | LawUnknown.Encoded
    | LawReachMissing.Encoded
    | StandardReachMissing.Encoded
    | Stale.Encoded
    | Written.Encoded
    | Current.Encoded
}
