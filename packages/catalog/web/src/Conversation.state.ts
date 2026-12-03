/**
 * The assistant's conversation for one table, kept in this browser so a hard refresh brings it back: each request,
 * who answered, and the changes it made with what takes each back. It is keyed like the import's saved progress
 * (`progressKey`: per person, organization and screen) and decoded on the way back: a version 1 conversation is
 * converted, so its Undo buttons and the columns it left come back; any other shape is dropped.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { browserStorage, storageText } from "@beep/browser/Storage.browser"

import { AiProvider } from "@inventory/catalog-contract/Answer/values/AiProvider.value"
import { ViewChange } from "@inventory/catalog-contract/Assistant/values/ViewChange.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import type { ProgressScope } from "@inventory/review/SavedProgress/SavedProgress.rules"
import { progressKey } from "@inventory/review/SavedProgress/SavedProgress.rules"

import { overtaken, takeBack } from "./Assistant/ViewPatch.rules.ts"
import { Patch } from "./Assistant/values/Patch.value.ts"
import type { ViewState } from "./Assistant/values/ViewState.value.ts"

/** One change a request made, what it says, what takes it back, and whether the person removed it. */
export class Applied extends S.Opaque<Applied, { readonly brand: unique symbol }>()(
  S.Struct({
    change: ViewChange,
    label: S.String,
    patch: Patch.annotateKey({ description: "The table state needed to undo this change" }),
    removed: S.Boolean.pipe(S.withConstructorDefault(Effect.succeed(false)))
  }).annotate({ description: "An assistant change with its label and inverse patch" })
) {}
export declare namespace Applied {
  export interface Encoded {
    readonly change: ViewChange.Encoded
    readonly label: string
    readonly patch: Patch.Encoded
    readonly removed: boolean
  }
}

/** One request and what came of it. */
export class Entry extends S.Opaque<Entry, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String,
    prompt: S.String,
    outcome: S.Literals(["applied", "refused", "failed"]),
    // Who answered, kept as its case: the rules are told from a model by the case, never by a name a model could have.
    answeredBy: S.OptionFromNullOr(AnsweredBy),
    note: S.OptionFromNullOr(S.String),
    reason: S.OptionFromNullOr(S.String),
    applied: S.Array(Applied).pipe(S.withConstructorDefault(Effect.succeed([]))),
    undone: S.Boolean.pipe(S.withConstructorDefault(Effect.succeed(false)))
  }).annotate({ description: "A request and its recorded outcome" })
) {
  /** Take back a request's changes while keeping any later changes still in force. */
  static undo(input: {
    readonly entry: Entry
    readonly now: ViewState
    readonly before: ReadonlyArray<Applied>
    readonly after: ReadonlyArray<ViewChange>
  }): { readonly entry: Entry; readonly next: ViewState } {
    const { entry, now, before, after } = input
    const next = A.reduceRight(entry.applied, now, (view, one, index) =>
      one.removed || overtaken(one.change, after)
        ? view
        : takeBack(view, one, [...before, ...A.take(entry.applied, index)])
    )
    const applied = A.map(entry.applied, (one) => (one.removed ? one : Applied.make({ ...one, removed: true })))
    return { entry: Entry.make({ ...entry, undone: true, applied }), next }
  }
}
export declare namespace Entry {
  export interface Encoded {
    readonly id: string
    readonly prompt: string
    readonly outcome: "applied" | "refused" | "failed"
    readonly answeredBy: AnsweredBy.Encoded | null
    readonly note: string | null
    readonly reason: string | null
    readonly applied: ReadonlyArray<Applied.Encoded>
    readonly undone: boolean
  }
}

// Version 2 keeps who answered as its case.
/** Everything kept for one table, including the columns as the assistant left them. */
export class Conversation extends S.Opaque<Conversation, { readonly brand: unique symbol }>()(
  S.Struct({
    version: S.tag(2),
    entries: S.Array(Entry).pipe(S.withConstructorDefault(Effect.succeed([]))),
    visibility: S.Record(S.String, S.Boolean).pipe(S.withConstructorDefault(Effect.succeed({})))
  }).annotate({ description: "The saved conversation and current column visibility" })
) {}
export declare namespace Conversation {
  export interface Encoded {
    readonly version: 2
    readonly entries: ReadonlyArray<Entry.Encoded>
    readonly visibility: Readonly<Record<string, boolean>>
  }
}

// Version 1 kept who answered as a name: "Rules", or the model's id. Everything else is the same shape.
class EntryV1 extends S.Opaque<EntryV1, { readonly brand: unique symbol }>()(
  S.Struct({ ...Entry.fields, answeredBy: S.OptionFromNullOr(S.String) }).annotate({
    description: "One request and its answer as version 1 kept it, who answered as a name"
  })
) {}
class ConversationV1 extends S.Opaque<ConversationV1, { readonly brand: unique symbol }>()(
  S.Struct({
    version: S.tag(1),
    entries: S.Array(EntryV1),
    visibility: S.Record(S.String, S.Boolean)
  }).annotate({ description: "The saved conversation as version 1 kept it" })
) {}

/** The full Rules attribution kept by a legacy entry, with its unchanged missing-note value on its field. */
class LegacyRules extends S.Opaque<LegacyRules, { readonly brand: unique symbol }>()(
  S.Struct({
    ...AnsweredBy.cases.Rules.fields,
    reason: AnsweredBy.cases.Rules.fields.reason.pipe(S.withConstructorDefault(Effect.succeed("")))
  }).annotate({ description: "Rules attribution recovered from a version 1 conversation" })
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
    : AnsweredBy.cases.Model.make({ provider: AiProvider.Enum.openrouter, model: name, fallback: false })
)

/** A version 1 conversation as version 2: each entry's answerer turned into its case, the rest kept as it was. */
const fromV1 = (old: ConversationV1): Conversation =>
  Conversation.make({
    entries: A.map(old.entries, (entry) =>
      Entry.make({
        ...entry,
        answeredBy: O.map(entry.answeredBy, (name) => answeredByV1(name, entry.note))
      })
    ),
    visibility: old.visibility
  })

/** The name an entry's "Answered by" line gives: "Rules", or the model's own name. */
export const answererName: (answeredBy: AnsweredBy) => string = AnsweredBy.match({
  Rules: () => "Rules",
  Model: (by) => by.model
})

/**
 * True when the rules answered the conversation's last request, told by the case: a model whose name were "Rules" is
 * still a model, and the line on what the rules read is not shown under it.
 */
export const lastAnsweredByRules = (entries: ReadonlyArray<Entry>): boolean =>
  O.exists(
    O.flatMap(A.last(entries), (entry) => entry.answeredBy),
    AnsweredBy.guards.Rules
  )

/** A conversation before anything was asked. */
export const emptyConversation: Conversation = Conversation.make({})

/** A version 1 conversation read as version 2. Only ever read: a conversation is written as version 2. */
const ConversationFromV1 = ConversationV1.pipe(
  S.decodeTo(S.toType(Conversation), {
    decode: SchemaGetter.transform(fromV1),
    encode: SchemaGetter.forbidden(() => "A conversation is written as version 2, never as version 1")
  })
)

const decodeV2 = S.decodeUnknownOption(S.fromJsonString(Conversation))
const decodeV1 = S.decodeUnknownOption(S.fromJsonString(ConversationFromV1))
// Version 2 first, then version 1 converted: both read as version 2, so no union of the two can tell them apart.
const decode = (text: string): O.Option<Conversation> => O.orElse(decodeV2(text), () => decodeV1(text))
const encode = S.encodeOption(S.fromJsonString(Conversation))

/** The storage key of one table's conversation for one person. */
export const conversationKey: {
  (table: string): (scope: Omit<ProgressScope, "screen">) => string
  (scope: Omit<ProgressScope, "screen">, table: string): string
} = dual(2, (scope: Omit<ProgressScope, "screen">, table: string): string =>
  progressKey({ ...scope, screen: `assistant:${table}` })
)

// The global `localStorage`, as this module has always read it (the same storage as `window.localStorage`).
const conversations = browserStorage(() => localStorage)

/** Reads the conversation, converting a version 1 one and dropping one that decodes as neither. */
export const readConversation = (key: string): Conversation =>
  // A private window or a refused store: the conversation starts empty, and the table still works.
  O.match(
    O.flatten(
      conversations.attempt((storage) => {
        const text = storageText(key)(storage)
        if (O.isNone(text)) return O.none()
        const found = decode(text.value)
        if (O.isNone(found)) storage.removeItem(key)
        return found
      })
    ),
    { onNone: () => emptyConversation, onSome: identity }
  )

/** Writes the conversation. A refusal (a private window, a full disk) is ignored: only the refresh loses it. */
export const writeConversation: {
  (key: string, conversation: Conversation): void
  (conversation: Conversation): (key: string) => void
} = dual(2, (key: string, conversation: Conversation): void => {
  const text = encode(conversation)
  if (O.isNone(text)) return
  // Refused: kept in memory only.
  conversations.write(key, text.value)
})
