/**
 * The assistant's conversation for one table, as this browser keeps it: each request, who answered, and the changes it
 * made with what takes each back, and the columns as the assistant left them. Written as version 2; a version 1 one is
 * read through `ConversationFromV1.value.ts`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { Entry } from "./Entry.value.ts"

// Version 2 keeps who answered as its case.
/**
 * The saved conversation and current column visibility
 *
 * **Details**
 *
 * Everything kept for one table, including the columns as the assistant left them.
 *
 * @see {@link Conversation.Encoded} for fields such as `version` and `entries`
 * @category models
 */
export class Conversation extends S.Opaque<Conversation, { readonly brand: unique symbol }>()(
  S.Struct({
    version: S.tag(2),
    entries: S.Array(Entry).pipe(S.withConstructorDefault(Effect.succeed([]))),
    visibility: S.Record(S.String, S.Boolean).pipe(S.withConstructorDefault(Effect.succeed(R.empty<string, boolean>())))
  }).pipe($I.annotate("Conversation", { description: "The saved conversation and current column visibility" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)

  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((schema) => ({ encodeOption: S.encodeOption(schema) }))
  )

  /** A conversation before anything was asked. */
  static readonly empty = this.make({})
}
export declare namespace Conversation {
  /**
   * The encoded form accepted by the `Conversation` schema, with `version`, `entries`, `visibility`.
   *
   * @see {@link Conversation} for the schema that checks fields such as `version` and `entries`
   * @category models
   */
  export interface Encoded {
    readonly version: 2
    readonly entries: ReadonlyArray<Entry.Encoded>
    readonly visibility: R.ReadonlyRecord<string, boolean>
  }
}

/**
 * A conversation before anything was asked.
 *
 * @category constants
 */
export const emptyConversation: Conversation = Conversation.empty
