/**
 * The kind and JSON payload stored in the draft journal.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { DraftFact } from "@inventory/catalog-domain/Draft/values/DraftFact.value"
import { HistoryRow } from "@inventory/catalog-domain/Draft/values/HistoryRow.value"

import { $I } from "./identity.ts"

/**
 * Whether a stored journal entry holds a draft fact or a review act.
 *
 * @category models
 */
export const JournalKind = LiteralKit(["Fact", "Act"]).pipe(
  $I.annotate("JournalKind", { description: "Whether a stored journal entry holds a draft fact or a review act." })
)
export type JournalKind = typeof JournalKind.Type
export declare namespace JournalKind {
  export type Encoded = "Fact" | "Act"
}
/**
 * A stored draft fact or review act as JSON.
 *
 * @category models
 */
export const JournalEntry = JournalKind.mapMembers(() =>
  Tuple.make(
    S.Struct({ kind: S.tag(JournalKind.Enum.Fact), payload: S.fromJsonString(DraftFact) }),
    S.Struct({ kind: S.tag(JournalKind.Enum.Act), payload: S.fromJsonString(HistoryRow) })
  )
).pipe(
  $I.annotate("JournalEntry", { description: "A stored draft fact or review act as JSON." }),
  S.toTaggedUnion("kind")
)

export type JournalEntry = typeof JournalEntry.Type
export declare namespace JournalEntry {
  export type Fact = Extract<JournalEntry, { readonly kind: "Fact" }>
  export namespace Fact {
    export interface Encoded {
      readonly kind: "Fact"
      readonly payload: string
    }
  }
  export type Act = Extract<JournalEntry, { readonly kind: "Act" }>
  export namespace Act {
    export interface Encoded {
      readonly kind: "Act"
      readonly payload: string
    }
  }
  export type Encoded = Fact.Encoded | Act.Encoded
}
