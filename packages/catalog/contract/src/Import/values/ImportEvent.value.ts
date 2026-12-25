/**
 * One thing that happened to a confirmed import, for its history: a confirm, or the take-back of one. The one thing
 * not to break: every number is read from what the confirm and the take-back stored.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { Instant } from "@inventory/kernel/Text"

import { personName } from "../../internal/described.ts"
import { $I } from "../../internal/identity.ts"
import { ConfirmId } from "../../values/ConfirmId.id.ts"

/**
 * What one confirm stored: the items it created and replaced, and the rows it found already there or left out
 *
 * **Details**
 *
 * The four counts a confirm's line of the history carries, wherever the line is read from.
 *
 * @see {@link ConfirmCounts.Encoded} for fields such as `created` and `updated`
 * @see {@link ImportEvent} for the history entry that carries these counts
 * @category models
 */
export class ConfirmCounts extends S.Opaque<ConfirmCounts, { readonly brand: unique symbol }>()(
  S.Struct({
    created: S.Natural.annotateKey({ description: "Items this confirm created" }),
    updated: S.Natural.annotateKey({ description: "Stored items this confirm replaced, as the person chose" }),
    already: S.Natural.annotateKey({ description: "Rows it found already there" }),
    notImported: S.Natural.annotateKey({ description: "Rows it left out" })
  }).pipe(
    $I.annotate("ConfirmCounts", {
      description:
        "What one confirm stored: the items it created and replaced, and the rows it found already there or left out"
    })
  )
) {}
export declare namespace ConfirmCounts {
  /**
   * The `ConfirmCounts` shape as it is encoded.
   *
   * @see {@link ConfirmCounts} for the schema that checks fields such as `created` and `updated`
   * @category models
   */
  export interface Encoded {
    readonly created: number
    readonly updated: number
    readonly already: number
    readonly notImported: number
  }
}

/**
 * A confirm of an import, or the take-back of one
 *
 * **Details**
 *
 * One thing that happened to a confirmed import, for its history: a confirm, with what it did, or the take-back of
 * one, with how many of its items it removed, how many items it had replaced it put back as they were, and how many
 * it kept because they had changed since. Every number is
 * read from what the confirm and the take-back stored. A take-back whose request was cut off between the catalog's
 * model and D1, and that the server finished later, says so (`finishedLate`), so the Result step can tell the person.
 * So does a confirm the server finished more than a minute after it was pressed.
 *
 * One thing that happened to a confirmed import, for its history.
 *
 * @see {@link ImportEvent.Encoded} for the input alternatives `Confirmed.Encoded` and `TakenBack.Encoded`
 * @category models
 */
export const ImportEvent = S.TaggedUnion({
  Confirmed: {
    batchId: ConfirmId.annotateKey({ description: "The confirm's id: what a take-back names in `confirms`" }),
    by: personName("Who confirmed"),
    at: Instant.pipe(S.annotateKey({ description: "When" })),
    ...ConfirmCounts.fields,
    finishedLate: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.annotateKey({
        description:
          "The confirm's request was cut off after the catalog's model took it, and the server finished it more than a minute after the press; false when it was finished in time"
      })
    )
  },
  TakenBack: {
    batchId: ConfirmId.annotateKey({
      description: "The first confirm the take-back reversed; one take-back of several confirms is one event"
    }),
    by: personName("Who took it back"),
    at: Instant.pipe(S.annotateKey({ description: "When" })),
    removed: S.Natural.annotateKey({
      description: "Every item the take-back removed, across all the confirms it reversed"
    }),
    restored: S.Natural.annotateKey({
      description:
        "Every stored item those confirms had replaced that the take-back put back to its values from before the replace"
    }),
    kept: S.Natural.annotateKey({
      description:
        "Every item it kept because someone had changed it since (one it created, or one it replaced), across all the confirms it reversed"
    }),
    finishedLate: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.annotateKey({
        description:
          "The take-back's request was cut off after the catalog's model took the import back, and the server finished D1's take-back later, on a read or a reopen; false when the press finished it"
      })
    )
  }
}).pipe(
  $I.annotate("ImportEvent", { description: "A confirm of an import, or the take-back of one" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)
export type ImportEvent = typeof ImportEvent.Type
export declare namespace ImportEvent {
  /**
   * A confirm, with what it did.
   *
   * @category models
   */
  export type Confirmed = Extract<ImportEvent, { readonly _tag: "Confirmed" }>
  /**
   * A take-back of one or more confirms.
   *
   * @category models
   */
  export type TakenBack = Extract<ImportEvent, { readonly _tag: "TakenBack" }>
  /**
   * The encoded form accepted by the `ImportEvent` schema.
   *
   * @see {@link ImportEvent} for the schema that distinguishes the cases `Confirmed.Encoded` and `TakenBack.Encoded`
   * @category models
   */
  export type Encoded = Confirmed.Encoded | TakenBack.Encoded
  /**
   * The recorded counts for a confirmed batch. See `Encoded` for the serialized fields.
   *
   * @category models
   */
  export namespace Confirmed {
    /**
     * The `Confirmed` case of `ImportEvent` in its serialized form.
     *
     * @category models
     */
    export interface Encoded extends ConfirmCounts.Encoded {
      readonly _tag: "Confirmed"
      readonly batchId: string
      readonly by: string
      readonly at: string
      readonly finishedLate: boolean
    }
  }
  /**
   * The counts of removed, restored, and retained items after a take-back. See `Encoded` for the serialized fields.
   *
   * @category models
   */
  export namespace TakenBack {
    /**
     * The `TakenBack` case of `ImportEvent` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "TakenBack"
      readonly batchId: string
      readonly by: string
      readonly at: string
      readonly removed: number
      readonly restored: number
      readonly kept: number
      readonly finishedLate: boolean
    }
  }
}
