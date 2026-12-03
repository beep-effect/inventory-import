/**
 * The reader language and the edition of the import catalogs used for a recorded action.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { catalogEditionOf } from "@beep/locale/Catalog"
import { SourceHash } from "@beep/locale/Entry"
import { LocaleTag } from "@beep/locale/LocaleTag"

import { activityBooks } from "@inventory/kernel/ActivityCatalog"

import { modelTroubles } from "../../Answer/AiUnavailable.rejection.ts"
import { proposalEvidenceBooks } from "../ProposalEvidence.catalog.ts"
import { reviewFailureBooks } from "../ReviewFailure.catalog.ts"
import { reviewNotices } from "../ReviewNotice.catalog.ts"
import { rowReasonBooks } from "../RowReason.catalog.ts"
import { suggestionAnswer, suggestionFallback, suggestionLine } from "../Suggestion.catalog.ts"
import { changeHowBook } from "./Change.value.ts"

export class CatalogStamp extends S.Opaque<CatalogStamp, { readonly brand: unique symbol }>()(
  S.Struct({
    locale: LocaleTag.pipe(S.annotateKey({ description: "The full language tag the reader used" })),
    catalogHash: SourceHash.pipe(
      S.annotateKey({ description: "SHA-256 of the named messages in the shipped import catalogs" })
    )
  }).annotate({ identifier: "CatalogStamp", description: "The language and messages of a Confirm or a download" })
) {}
export declare namespace CatalogStamp {
  export interface Encoded {
    readonly locale: LocaleTag.Encoded
    readonly catalogHash: SourceHash.Encoded
  }
}

const catalogHash = catalogEditionOf({
  activity: activityBooks,
  row: rowReasonBooks,
  proposal: proposalEvidenceBooks,
  failure: reviewFailureBooks,
  review: { reviewNotices, modelTroubles, suggestionFallback, suggestionAnswer, suggestionLine, changeHowBook }
})

export const stampFor = (locale: LocaleTag): CatalogStamp => CatalogStamp.make({ locale, catalogHash })
