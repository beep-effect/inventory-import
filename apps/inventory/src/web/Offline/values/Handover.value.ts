/**
 * What the offline page and the online Review tell each other about a shared draft, through the browser's index.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"

import { $I } from "../../../internal/identity.ts"

/**
 * How a shared draft stands with its import, for this browser's other pages
 *
 * **Details**
 *
 * It holds counts and marks only. No value, product code or name from the file is in it.
 *
 * @see {@link Handover.Encoded} for the durable record
 * @category models
 */
export class Handover extends S.Opaque<Handover, { readonly brand: unique symbol }>()(
  S.Struct({
    importId: ImportId.annotateKey({ description: "The import the draft was shared as" }),
    opening: S.Natural.annotateKey({
      description: "How often the import had been confirmed when it was last read here"
    }),
    omitted: S.Natural.annotateKey({ description: "Choices or undos of this device that the import does not have" }),
    offered: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(true)),
      S.withDecodingDefaultTypeKey(Effect.succeed(true)),
      S.annotateKey({
        description: "Sharing was on when the offline page last checked. While it is off nothing is sent"
      })
    ),
    removed: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.annotateKey({
        description: "The server said that the import is gone. The copy on this device is then the only one"
      })
    ),
    resultRead: S.Boolean.annotateKey({ description: "The stored Result was on screen, with no choice left to name" })
  }).pipe(
    $I.annotate("Handover", {
      description: "How a shared draft stands with its import, for this browser's other pages"
    })
  )
) {}
export declare namespace Handover {
  /**
   * The counts and marks as the index keeps them.
   *
   * @see {@link Handover} for the schema that checks the record
   * @category models
   */
  export interface Encoded {
    readonly importId: ImportId.Encoded
    readonly opening: number
    readonly omitted: number
    readonly offered?: boolean
    readonly removed?: boolean
    readonly resultRead: boolean
  }
}
