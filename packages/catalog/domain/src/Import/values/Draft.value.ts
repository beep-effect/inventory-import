/**
 * An import as stored, without its rows: what both stores read back and the handlers work from.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Instant } from "@inventory/kernel/Text"

import { DraftStatus } from "./DraftStatus.value.ts"

/** An import as stored, without its rows. */
export class Draft extends S.Opaque<Draft, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ImportId,
    fileName: S.String,
    headJson: S.String,
    rowCount: S.Int,
    status: DraftStatus,
    actorName: S.String,
    createdAt: Instant,
    importedBy: S.OptionFromNullOr(S.String),
    importedAt: S.OptionFromNullOr(Instant),
    revision: S.Int,
    needsAtStart: S.Int,
    choicesJson: S.String,
    movesJson: S.String.annotateKey({
      description: "Every field that began to read another column at a match, oldest first: `ColumnMove`s as JSON"
    }),
    takenBackJson: S.String.annotateKey({
      description:
        "What each match of the open import took back from the stored decisions, oldest first: `MatchTakeBack`s as JSON; '[]' once it is confirmed"
    }),
    takenBackFrom: S.Int.annotateKey({
      description:
        "The revision from which `takenBackJson` holds what every match took back: 0 for an import created since it was kept, the confirm's revision after a confirm let them go. A match at or before it took back what no entry says"
    })
  }).annotate({ description: "An import as stored, without its rows" })
) {}
/** `Draft` on the wire: an import as stored, without its rows. */
export declare namespace Draft {
  export interface Encoded {
    readonly id: string
    readonly fileName: string
    readonly headJson: string
    readonly rowCount: number
    readonly status: DraftStatus.Encoded
    readonly actorName: string
    readonly createdAt: Instant.Encoded
    readonly importedBy: string | null
    readonly importedAt: Instant.Encoded | null
    readonly revision: number
    readonly needsAtStart: number
    readonly choicesJson: string
    readonly movesJson: string
    readonly takenBackJson: string
    readonly takenBackFrom: number
  }
}
