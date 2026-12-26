/**
 * The port that finds messages by their words, and what it says about its own limits: when its table was built and what
 * that build could not read. Which engine searches is the implementation's; the model names none.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { MessagesUnreadable } from "./AgentRecord.errors.ts"
import { AuthorKind, Message } from "./Message.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * One word or phrase to find
 *
 * **Details**
 *
 * One of only spaces and accents is refused, since the search leaves accents out and nearly every message holds a space.
 *
 * @see {@link SearchPhrase.Encoded} for the word or phrase supplied as a string
 * @see {@link MessageQuery} for the search it is part of
 * @category models
 */
export const SearchPhrase = S.NonEmptyString.check(
  S.makeFilter((phrase: string) =>
    /[^\s\p{M}]/u.test(phrase) ? undefined : "Expected a word or phrase that is not blank."
  )
).pipe($I.annotate("SearchPhrase", { description: "One word or phrase to find" }))

export type SearchPhrase = typeof SearchPhrase.Type
export declare namespace SearchPhrase {
  /**
   * The encoded form accepted by the `SearchPhrase` schema.
   *
   * @see {@link SearchPhrase} for the schema that checks it
   * @category models
   */
  export type Encoded = string
}

/**
 * The words to find, and which messages to look in
 *
 * **Details**
 *
 * A message is found when it holds every one of the words, in any order, whatever their case and accents. A word may be
 * a phrase.
 *
 * @see {@link MessageQuery.Encoded} for fields such as `words` and `by`
 * @category models
 */
export class MessageQuery extends S.Opaque<MessageQuery, { readonly brand: unique symbol }>()(
  S.Struct({
    words: S.NonEmptyArray(SearchPhrase).pipe(
      S.annotateKey({ description: "The words or phrases that a message must hold, every one" })
    ),
    by: AuthorKind.pipe(
      S.annotateKey({ description: "Only messages of this kind of author" }),
      S.OptionFromOptionalKey
    ),
    session: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Only messages of the session with this id of the harness" }),
      S.OptionFromOptionalKey
    ),
    since: S.DateTimeUtcFromString.pipe(
      S.annotateKey({ description: "Only messages written at this time or later, which leaves out undated ones" }),
      S.OptionFromOptionalKey
    ),
    limit: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "The most messages to give, the newest first" })
    )
  }).pipe($I.annotate("MessageQuery", { description: "The words to find, and which messages to look in" }))
) {}

export declare namespace MessageQuery {
  /**
   * `MessageQuery` on the wire.
   *
   * @see {@link MessageQuery} for the schema that checks fields such as `words` and `by`
   * @category models
   */
  export interface Encoded {
    readonly words: A.NonEmptyReadonlyArray<string>
    readonly by?: AuthorKind.Encoded
    readonly session?: string
    readonly since?: string
    readonly limit: number
  }
}

/**
 * A message, and the thread it is in
 *
 * **Details**
 *
 * A thread is one conversation, which can go on in several sessions. It is named by one of them.
 *
 * @see {@link FoundMessage.Encoded} for the `thread` and `message` fields
 * @category models
 */
export class FoundMessage extends S.Opaque<FoundMessage, { readonly brand: unique symbol }>()(
  S.Struct({
    thread: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The harness's own id of the session that names the thread" })
    ),
    message: Message.pipe(S.annotateKey({ description: "The message" }))
  }).pipe($I.annotate("FoundMessage", { description: "A message, and the thread it is in" }))
) {
  static readonly FromJson = S.fromJsonString(FoundMessage).pipe(
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema)
    }))
  )
}

export declare namespace FoundMessage {
  /**
   * `FoundMessage` on the wire.
   *
   * @see {@link FoundMessage} for the schema that checks the `thread` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly thread: string
    readonly message: Message.Encoded
  }
}

/**
 * When the searched messages were gathered, and what is missing from them
 *
 * @see {@link MessageCoverage.Encoded} for fields such as `builtAt` and `unreadLines`
 * @category models
 */
export class MessageCoverage extends S.Opaque<MessageCoverage, { readonly brand: unique symbol }>()(
  S.Struct({
    builtAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the messages were gathered" })),
    unreadLines: S.Natural.pipe(S.annotateKey({ description: "Lines of a transcript that could not be read" })),
    unresolvedCopies: S.Natural.pipe(
      S.annotateKey({ description: "Copied lines whose own line the evidence does not hold, each kept once" })
    ),
    copiesOfErased: S.Natural.pipe(
      S.annotateKey({ description: "Lines left out because they were copied from an erased session" })
    )
  }).pipe(
    $I.annotate("MessageCoverage", {
      description: "When the searched messages were gathered, and what is missing from them"
    })
  )
) {
  static readonly FromJson = S.fromJsonString(MessageCoverage).pipe(
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      encodeEffect: S.encodeEffect(schema)
    }))
  )
}

export declare namespace MessageCoverage {
  /**
   * `MessageCoverage` on the wire.
   *
   * @see {@link MessageCoverage} for the schema that checks fields such as `builtAt` and `unreadLines`
   * @category models
   */
  export interface Encoded {
    readonly builtAt: string
    readonly unreadLines: number
    readonly unresolvedCopies: number
    readonly copiesOfErased: number
  }
}

/**
 * What a search found
 *
 * **Details**
 *
 * The total counts every message that matches, also those beyond the limit.
 *
 * @see {@link MessagesFound.Encoded} for fields such as `total` and `messages`
 * @category models
 */
export class MessagesFound extends S.Opaque<MessagesFound, { readonly brand: unique symbol }>()(
  S.Struct({
    total: S.Natural.pipe(S.annotateKey({ description: "How many messages match" })),
    messages: S.Array(FoundMessage).pipe(S.annotateKey({ description: "The newest of them, up to the limit" })),
    coverage: MessageCoverage.pipe(S.annotateKey({ description: "How complete the searched messages are" }))
  }).pipe($I.annotate("MessagesFound", { description: "What a search found" }))
) {}

export declare namespace MessagesFound {
  /**
   * `MessagesFound` on the wire.
   *
   * @see {@link MessagesFound} for the schema that checks fields such as `total` and `messages`
   * @category models
   */
  export interface Encoded {
    readonly total: number
    readonly messages: ReadonlyArray<FoundMessage.Encoded>
    readonly coverage: MessageCoverage.Encoded
  }
}

/**
 * What a search of the messages does.
 *
 * @category services
 */
export interface MessageSearchShape {
  /** The messages that hold every word asked for, the newest first, never one of an erased session. */
  readonly find: (query: MessageQuery) => Effect.Effect<MessagesFound, MessagesUnreadable>
}

/**
 * The search of the messages.
 *
 * @category services
 */
export class MessageSearch extends Context.Service<MessageSearch, MessageSearchShape>()($I.id("MessageSearch")) {}
