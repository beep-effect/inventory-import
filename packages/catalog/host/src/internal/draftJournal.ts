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
 * @see {@link JournalKind.Encoded} for the input alternatives `"Fact"` and `"Act"`
 * @category models
 */
export const JournalKind = LiteralKit(["Fact", "Act"]).pipe(
  $I.annotate("JournalKind", { description: "Whether a stored journal entry holds a draft fact or a review act." })
)
export type JournalKind = typeof JournalKind.Type
export declare namespace JournalKind {
  /**
   * The discriminator that tells the journal reader how to decode its JSON payload.
   *
   * @see {@link JournalKind} for the schema that distinguishes the cases `"Fact"` and `"Act"`
   * @category models
   */
  export type Encoded = "Fact" | "Act"
}
/**
 * A stored draft fact or review act as JSON.
 *
 * @see {@link JournalEntry.Encoded} for the input alternatives `Fact.Encoded` and `Act.Encoded`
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
  /**
   * A decoded draft fact from the journal.
   *
   * @category models
   */
  export type Fact = Extract<JournalEntry, { readonly kind: "Fact" }>
  /**
   * The persisted representation of a journal fact.
   *
   * @category models
   */
  export namespace Fact {
    /**
     * The fact discriminator and its JSON payload as stored in the journal.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Fact"
      readonly payload: string
    }
  }
  /**
   * A decoded review act from the journal.
   *
   * @category models
   */
  export type Act = Extract<JournalEntry, { readonly kind: "Act" }>
  /**
   * The persisted representation of a journal act.
   *
   * @category models
   */
  export namespace Act {
    /**
     * The act discriminator and its JSON payload as stored in the journal.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Act"
      readonly payload: string
    }
  }
  /**
   * A tagged fact or act with its payload stored as JSON text.
   *
   * @see {@link JournalEntry} for the schema that distinguishes the cases `Fact.Encoded` and `Act.Encoded`
   * @category models
   */
  export type Encoded = Fact.Encoded | Act.Encoded
}
