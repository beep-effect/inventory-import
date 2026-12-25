/**
 * What a press of Confirm, Take back or Remove names besides the import: the last change of the import its screen had
 * received (`seen`), for Confirm the digest of what every row becomes as the screen was shown it (`shown`), and an id
 * made once for the press. The server's handler reads what is stored, then sends the matching command to the
 * catalog's model under that id, so a press sent again after a lost answer is answered as the first one was. The one
 * thing not to break: the id is the press's, made once on the screen and kept across a retry; a new press makes a new
 * one.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"

import { SourceHash } from "@beep/locale/Entry"
import { LocaleTag } from "@beep/locale/LocaleTag"

import { $I } from "../internal/identity.ts"
import { Uuid } from "../values/Uuid.value.ts"

/**
 * The number of the import's last change the screen had received: `ImportView.press.seen`
 *
 * **Details**
 *
 * The number of an import's change, as its model numbers them: 0 before any change. Never negative.
 *
 * @see {@link SeenChange.Encoded} for the seen change supplied as a number
 * @category models
 */
export const SeenChange = S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
  $I.annotate("SeenChange", {
    description: "The number of the import's last change the screen had received: `ImportView.press.seen`",
    examples: [3]
  })
)
export type SeenChange = typeof SeenChange.Type
export declare namespace SeenChange {
  /**
   * `SeenChange` on the wire.
   *
   * @see {@link SeenChange} for the schema that checks the seen change supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * What every row becomes at the confirm, as one digest the server made when it read the import
 *
 * **Details**
 *
 * The digest of what every row of a confirm becomes, as the screen had it: `ImportView.press.shown`.
 *
 * @see {@link ShownDigest.Encoded} for the shown digest supplied as a string
 * @category models
 */
export const ShownDigest = S.String.check(S.isMaxLength(200)).pipe(
  $I.annotate("ShownDigest", {
    description: "What every row becomes at the confirm, as one digest the server made when it read the import",
    examples: ["9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08"]
  })
)
export type ShownDigest = typeof ShownDigest.Type
export declare namespace ShownDigest {
  /**
   * `ShownDigest` on the wire.
   *
   * @see {@link ShownDigest} for the schema that checks the shown digest supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The import's last change as its stored rows had it, and what a confirm would do now, as one digest
 *
 * **Details**
 *
 * What a press names, as the server read it with the import: the last change its stored rows had reached, and the
 * digest of what a confirm would do now. A screen sends both back with Confirm, and `seen` with Take back and Remove.
 *
 * {@link SeenChange} identifies the last change and {@link ShownDigest} captures the preview.
 * {@link TakeBackRequest} and {@link RemoveRequest} send only the change back from this pair.
 *
 * @see {@link PressPicture.Encoded} for the `seen` and `shown` fields
 * @category models
 */
export class PressPicture extends S.Opaque<PressPicture, { readonly brand: unique symbol }>()(
  S.Struct({
    seen: SeenChange,
    shown: ShownDigest
  }).pipe(
    $I.annotate("PressPicture", {
      description: "The import's last change as its stored rows had it, and what a confirm would do now, as one digest"
    })
  )
) {}
export declare namespace PressPicture {
  /**
   * `PressPicture` on the wire.
   *
   * @see {@link PressPicture} for the schema that checks the `seen` and `shown` fields
   * @category models
   */
  export interface Encoded {
    readonly seen: number
    readonly shown: string
  }
}

/**
 * What a screen sends with a press when its view named none (a server that runs without the catalog's model): the
 * import before any change, and no digest. Such a server reads neither; one with the model refuses it as moved on.
 */
const unnamed = PressPicture.make({ seen: 0, shown: "" })

/**
 * What a press sends, from the view the screen holds: the view's own, or `unnamed` when it named none.
 *
 * @category getters
 */
export const pressOf = (press: O.Option<PressPicture>): PressPicture =>
  O.match(press, { onNone: () => unnamed, onSome: (named) => named })

/** The id of one press, made once on the screen and kept across a retry of the same press. */
const pressId = Uuid.annotateKey({
  description:
    "An id made once for this press and sent again with a retry of it: a press sent twice is answered as the first one was",
  messageMissingKey: "Send `commandId`: an id made once for this press."
})

/**
 * The result shown when the reader asked for its left-out rows
 *
 * **Details**
 *
 * The change and revision of the displayed result, and the id of one download press.
 *
 * @see {@link DownloadRequest.Encoded} for fields such as `commandId` and `change`
 * @category models
 */
export class DownloadRequest extends S.Opaque<DownloadRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    commandId: pressId,
    change: S.Natural.annotateKey({
      description: "The import's last change as the screen had it (`ImportView.change`)"
    }),
    revision: S.Natural.annotateKey({ description: "The import's revision as the screen had it" })
  }).pipe(
    $I.annotate("DownloadRequest", {
      description: "The result shown when the reader asked for its left-out rows"
    })
  )
) {}
export declare namespace DownloadRequest {
  /**
   * The command ID, and the import's change and revision, sent when a reader requests the CSV.
   *
   * @see {@link DownloadRequest} for the schema that checks fields such as `commandId` and `change`
   * @category models
   */
  export interface Encoded {
    readonly commandId: string
    readonly change: number
    readonly revision: number
  }
}

/**
 * Receipt metadata for a browser-generated Review CSV
 *
 * @see {@link ReviewDownloadRequest.Encoded} for fields such as `locale` and `catalogHash`
 * @see {@link DownloadRequest} for the shared command id, change and revision
 * @category models
 */
export class ReviewDownloadRequest extends S.Opaque<ReviewDownloadRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    ...DownloadRequest.fields,
    locale: LocaleTag.annotateKey({ description: "The display language of the browser-generated file" }),
    catalogHash: SourceHash.annotateKey({ description: "The catalog edition used in the browser-generated file" }),
    csvHash: SourceHash.annotateKey({ description: "SHA-256 of the UTF-8 bytes the browser prepared for download" }),
    rows: S.Natural.annotateKey({ description: "The number of CSV data rows, as counted by the browser" })
  }).pipe(
    $I.annotate("ReviewDownloadRequest", {
      description: "Receipt metadata for a browser-generated Review CSV"
    })
  )
) {}
export declare namespace ReviewDownloadRequest {
  /**
   * The change, revision, display language, catalog edition, digest and row count sent by the browser.
   *
   * @see {@link ReviewDownloadRequest} for the schema that checks fields such as `locale` and `catalogHash`
   * @see {@link DownloadRequest.Encoded} for the inherited command id, change and revision fields
   * @category models
   */
  export interface Encoded extends DownloadRequest.Encoded {
    readonly locale: LocaleTag.Encoded
    readonly catalogHash: SourceHash.Encoded
    readonly csvHash: SourceHash.Encoded
    readonly rows: number
  }
}

/**
 * A take-back of everything the import has in force, naming the last change its screen received
 *
 * **Details**
 *
 * A take-back: the last change the Result step had received, and the press's own id.
 *
 * @see {@link TakeBackRequest.Encoded} for the `commandId` and `seen` fields
 * @see {@link PressPicture} for the state the caller saw
 * @see {@link SeenChange} for the last change received by the screen
 * @category models
 */
export class TakeBackRequest extends S.Opaque<TakeBackRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    commandId: pressId,
    seen: SeenChange.annotateKey({
      description: "The import's last change as the Result step had it (`ImportView.press.seen`)",
      messageMissingKey: "Send `seen`: the import's last change as this screen last read it."
    })
  }).pipe(
    $I.annotate("TakeBackRequest", {
      description: "A take-back of everything the import has in force, naming the last change its screen received"
    })
  )
) {}
export declare namespace TakeBackRequest {
  /**
   * `TakeBackRequest` on the wire.
   *
   * @see {@link TakeBackRequest} for the schema that checks the `commandId` and `seen` fields
   * @category models
   */
  export interface Encoded {
    readonly commandId: string
    readonly seen: number
  }
}

/**
 * The removal of an open import with nothing in force, naming the last change its screen received
 *
 * **Details**
 *
 * A removal: the last change the screen had received, and the press's own id.
 *
 * @see {@link RemoveRequest.Encoded} for the `commandId` and `seen` fields
 * @see {@link PressPicture} for the state the caller saw
 * @see {@link SeenChange} for the last change received by the screen
 * @category models
 */
export class RemoveRequest extends S.Opaque<RemoveRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    commandId: pressId,
    seen: SeenChange.annotateKey({
      description: "The import's last change as the screen had it (`ImportView.press.seen`)",
      messageMissingKey: "Send `seen`: the import's last change as this screen last read it."
    })
  }).pipe(
    $I.annotate("RemoveRequest", {
      description: "The removal of an open import with nothing in force, naming the last change its screen received"
    })
  )
) {}
export declare namespace RemoveRequest {
  /**
   * `RemoveRequest` on the wire.
   *
   * @see {@link RemoveRequest} for the schema that checks the `commandId` and `seen` fields
   * @category models
   */
  export interface Encoded {
    readonly commandId: string
    readonly seen: number
  }
}
