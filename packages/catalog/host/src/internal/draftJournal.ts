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

export const JournalKind = LiteralKit(["fact", "act"])
export type JournalKind = typeof JournalKind.Type
export declare namespace JournalKind {
  export type Encoded = "fact" | "act"
}
export const JournalEntry = JournalKind.mapMembers(() =>
  Tuple.make(
    S.Struct({ kind: S.tag(JournalKind.Enum.fact), payload: S.fromJsonString(DraftFact) }),
    S.Struct({ kind: S.tag(JournalKind.Enum.act), payload: S.fromJsonString(HistoryRow) })
  )
).pipe(S.toTaggedUnion("kind"))

export type JournalEntry = typeof JournalEntry.Type
export declare namespace JournalEntry {
  export type Fact = Extract<JournalEntry, { readonly kind: "fact" }>
  export namespace Fact {
    export interface Encoded {
      readonly kind: "fact"
      readonly payload: string
    }
  }
  export type Act = Extract<JournalEntry, { readonly kind: "act" }>
  export namespace Act {
    export interface Encoded {
      readonly kind: "act"
      readonly payload: string
    }
  }
  export type Encoded = Fact.Encoded | Act.Encoded
}
