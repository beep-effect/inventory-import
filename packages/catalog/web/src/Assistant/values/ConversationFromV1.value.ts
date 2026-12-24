/**
 * A conversation version 1 kept, read as version 2: version 1 kept who answered as a name, version 2 as its case. It is
 * only ever read; a conversation is written as version 2.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Struct from "effect/Struct"
import type * as Types from "effect/Types"

import { withStatics } from "@beep/schema/SchemaUtils"

import { AiProvider } from "@inventory/catalog-contract/Answer/values/AiProvider.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"

import { $I } from "../../internal/identity.ts"
import { Conversation } from "./Conversation.value.ts"
import { Entry } from "./Entry.value.ts"

// Version 1 kept who answered as a name: "Rules", or the model's id. Everything else is the same shape.
class EntryV1 extends S.Opaque<EntryV1, { readonly brand: unique symbol }>()(
  S.Struct({ ...Entry.fields, answeredBy: S.OptionFromNullOr(S.String) }).pipe(
    $I.annotate("EntryV1", {
      description: "One request and its answer as version 1 kept it, who answered as a name"
    })
  )
) {}
class ConversationV1 extends S.Opaque<ConversationV1, { readonly brand: unique symbol }>()(
  S.Struct({
    version: S.tag(1),
    entries: S.Array(EntryV1),
    visibility: S.Record(S.String, S.Boolean)
  }).pipe($I.annotate("ConversationV1", { description: "The saved conversation as version 1 kept it" }))
) {}

/** The full Rules attribution kept by a legacy entry, with its unchanged missing-note value on its field. */
class LegacyRules extends S.Opaque<LegacyRules, { readonly brand: unique symbol }>()(
  S.Struct({
    ...AnsweredBy.cases.Rules.fields,
    reason: AnsweredBy.cases.Rules.fields.reason.pipe(S.withConstructorDefault(Effect.succeed("")))
  }).pipe($I.annotate("LegacyRules", { description: "Rules attribution recovered from a version 1 conversation" }))
) {}

/**
 * Who answered a version 1 request, as its case: the name "Rules" is the rules, with the line kept under it (what
 * the rules read) as the reason; any other name is the model of that id, asked through OpenRouter, the only provider
 * version 1 knew, as its first choice.
 */
const answeredByV1: {
  (name: string, note: O.Option<string>): AnsweredBy
  (note: O.Option<string>): (name: string) => AnsweredBy
} = dual(2, (name: string, note: O.Option<string>): AnsweredBy =>
  name === "Rules"
    ? O.match(note, { onNone: () => LegacyRules.make({}), onSome: (reason) => AnsweredBy.cases.Rules.make({ reason }) })
    : AnsweredBy.cases.Model.make({ provider: AiProvider.Enum.OpenRouter, model: name, fallback: false })
)

/** A version 1 conversation as version 2: each entry's answerer turned into its case, the rest kept as it was. */
const fromV1 = (old: ConversationV1): Conversation =>
  Conversation.make({
    entries: A.map(old.entries, (entry) =>
      Entry.make(
        Struct.assign(entry, {
          answeredBy: O.map(entry.answeredBy, answeredByV1(entry.note))
        })
      )
    ),
    visibility: old.visibility
  })

/**
 * A saved version 1 conversation read as version 2
 *
 * **Details**
 *
 * The browser writes the decoded {@link Conversation} in version 2.
 *
 * @see {@link ConversationFromV1.Encoded} for fields such as `version` and `entries`
 * @category models
 */
export const ConversationFromV1 = ConversationV1.pipe(
  S.decodeTo(S.toType(Conversation), {
    decode: SchemaGetter.transform(fromV1),
    encode: SchemaGetter.forbidden(() => "A conversation is written as version 2, never as version 1")
  }),
  $I.annotate("ConversationFromV1", { description: "A saved version 1 conversation read as version 2" }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

export type ConversationFromV1 = typeof ConversationFromV1.Type

export declare namespace ConversationFromV1 {
  /**
   * The version 1 conversation as saved before answer attribution had cases.
   *
   * @see {@link ConversationFromV1} for the schema that checks fields such as `version` and `entries`
   * @category models
   */
  export interface Encoded {
    readonly version: 1
    readonly entries: ReadonlyArray<Types.MergeRight<Entry.Encoded, { readonly answeredBy: string | null }>>
    readonly visibility: R.ReadonlyRecord<string, boolean>
  }
}
