/**
 * One author's words in one line of a transcript, with what says who wrote them and where the line is stored.
 *
 * **Details**
 *
 * The one thing not to break: words are a person's only where a sign says so. Whatever no sign explains has an unknown
 * author, because a rule learned from words that no person wrote is worse than one not learned.
 *
 * @see {@link Message} for the row
 * @see {@link MessageAuthor} for who can have written one
 * @packageDocumentation
 */

import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { jsonCollection } from "@beep/schema/Wire"

import { RepositoryName, Sha256, Writer } from "./Common.schema.ts"
import { ParserVersion, SessionKey } from "./Witness.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Who can have written a message
 *
 * **Details**
 *
 * The person, the agent they talked to, another agent that gave this one its task, the harness or T3 Code, or somebody
 * the transcript does not name.
 *
 * @see {@link AuthorKind.Encoded} for the accepted values
 * @see {@link MessageAuthor} for the author with the sign that shows it
 * @category models
 */
export const AuthorKind = LiteralKit(["Person", "Agent", "OtherAgent", "Harness", "Unknown"]).pipe(
  $I.annotate("AuthorKind", { description: "Who can have written a message" })
)
export type AuthorKind = typeof AuthorKind.Type
export declare namespace AuthorKind {
  /**
   * The encoded form accepted by the `AuthorKind` schema.
   *
   * @see {@link AuthorKind} for the schema that checks it
   * @category models
   */
  export type Encoded = AuthorKind
}

// literal-case: these are this record's own signs.
const PersonSign = LiteralKit([
  "TypedAtPrompt",
  "SuggestionAccepted",
  "UnmarkedInT3",
  "SetApartInT3",
  "AnsweredInT3"
]).pipe($I.annotate("PersonSign", { description: "What shows that the person wrote it" }))

/**
 * The person wrote it, as far as the sign can show
 *
 * **Details**
 *
 * `TypedAtPrompt` is the strong sign: nothing marks the words as anybody else's, and only people type into the program
 * that recorded them. The others are weaker. With `SuggestionAccepted` the harness worded the message and the person
 * sent it, so it shows what they agreed to and never how they say a thing. With `UnmarkedInT3` the words came through
 * T3 Code, which marks what agents and schedules send. With `SetApartInT3` its words for a person's message stand
 * before them. With `AnsweredInT3` they came with a refusal there, and T3 Code has no mark for who refused.
 *
 * **Gotchas**
 *
 * T3 Code puts no mark on what it tells the agents of a workflow, nor on a suggestion that a person took over in it. An
 * agent that runs `claude -p` in one of its threads leaves no mark either. All of these read as `UnmarkedInT3`. An
 * agent that quotes T3 Code's words for a person's message gives `SetApartInT3`. Neither proves alone that a person
 * wrote the words.
 *
 * @see {@link ByPerson.Encoded} for the `kind` and `sign` fields
 * @category models
 */
export class ByPerson extends S.Opaque<ByPerson, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(AuthorKind.Enum.Person),
    sign: PersonSign.pipe(S.annotateKey({ description: "What shows it" }))
  }).pipe($I.annotate("ByPerson", { description: "The person wrote it, as far as the sign can show" }))
) {}

export declare namespace ByPerson {
  /**
   * `ByPerson` on the wire.
   *
   * @see {@link ByPerson} for the schema that checks the `kind` and `sign` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Person"
    readonly sign: "TypedAtPrompt" | "SuggestionAccepted" | "UnmarkedInT3" | "SetApartInT3" | "AnsweredInT3"
  }
}

/**
 * The agent of the session wrote it
 *
 * @see {@link ByAgent.Encoded} for the `kind` and `sign` fields
 * @category models
 */
export class ByAgent extends S.Opaque<ByAgent, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag(AuthorKind.Enum.Agent), sign: S.tag("Answer") }).pipe(
    $I.annotate("ByAgent", { description: "The agent of the session wrote it" })
  )
) {}

export declare namespace ByAgent {
  /**
   * `ByAgent` on the wire.
   *
   * @see {@link ByAgent} for the schema that checks the `kind` and `sign` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Agent"
    readonly sign: "Answer"
  }
}

const OtherAgentSign = LiteralKit(["SubAgentTask", "SentByThread", "Plan"]).pipe(
  $I.annotate("OtherAgentSign", { description: "What shows that another agent wrote it" })
)

/**
 * Another agent wrote it, to give this one its task
 *
 * **Details**
 *
 * The words stand where a person's would: in a sub-agent's transcript, under T3 Code's mark that the agent of another
 * thread sent them, or as the plan of an earlier session, which a person approved and an agent wrote.
 *
 * @see {@link ByOtherAgent.Encoded} for the `kind` and `sign` fields
 * @category models
 */
export class ByOtherAgent extends S.Opaque<ByOtherAgent, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(AuthorKind.Enum.OtherAgent),
    sign: OtherAgentSign.pipe(S.annotateKey({ description: "What shows it" }))
  }).pipe($I.annotate("ByOtherAgent", { description: "Another agent wrote it, to give this one its task" }))
) {}

export declare namespace ByOtherAgent {
  /**
   * `ByOtherAgent` on the wire.
   *
   * @see {@link ByOtherAgent} for the schema that checks the `kind` and `sign` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "OtherAgent"
    readonly sign: "SubAgentTask" | "SentByThread" | "Plan"
  }
}

const HarnessSign = LiteralKit(["Summary", "Note", "Reminder", "External", "Attached", "Notice", "CommandOutput"]).pipe(
  $I.annotate("HarnessSign", { description: "What shows that the harness or T3 Code wrote it" })
)

/**
 * The harness or T3 Code wrote it
 *
 * **Details**
 *
 * A summary of what was said before, a note or a reminder that the harness put in, what T3 Code brought from another
 * service, what the person attached or answered to, a notice of finished work, or what a command printed.
 *
 * @see {@link ByHarness.Encoded} for the `kind` and `sign` fields
 * @category models
 */
export class ByHarness extends S.Opaque<ByHarness, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(AuthorKind.Enum.Harness),
    sign: HarnessSign.pipe(S.annotateKey({ description: "What shows it" }))
  }).pipe($I.annotate("ByHarness", { description: "The harness or T3 Code wrote it" }))
) {}

export declare namespace ByHarness {
  /**
   * `ByHarness` on the wire.
   *
   * @see {@link ByHarness} for the schema that checks the `kind` and `sign` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Harness"
    readonly sign: "Summary" | "Note" | "Reminder" | "External" | "Attached" | "Notice" | "CommandOutput"
  }
}

const UnknownSign = LiteralKit([
  "Scheduled",
  "ThroughTools",
  "NotUserInput",
  "PerhapsPlan",
  "OtherProgram",
  "NoProgram"
]).pipe($I.annotate("UnknownSign", { description: "Why nobody can tell who wrote it" }))

/**
 * The transcript does not say who wrote it
 *
 * **Details**
 *
 * T3 Code marked it as sent by a schedule or through its tools, which a person or an agent can have set up. Or a mark
 * says that no user typed it, and not who did (`NotUserInput`). Or it opens as the harness's own message for an
 * approved plan does, and nothing else shows such a plan. Or nothing marks it, and it did not come from the prompt of a
 * program that only a person types into, or no program is named.
 *
 * @see {@link ByUnknown.Encoded} for the `kind` and `sign` fields
 * @category models
 */
export class ByUnknown extends S.Opaque<ByUnknown, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(AuthorKind.Enum.Unknown),
    sign: UnknownSign.pipe(S.annotateKey({ description: "Why nobody can tell" }))
  }).pipe($I.annotate("ByUnknown", { description: "The transcript does not say who wrote it" }))
) {}

export declare namespace ByUnknown {
  /**
   * `ByUnknown` on the wire.
   *
   * @see {@link ByUnknown} for the schema that checks the `kind` and `sign` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Unknown"
    readonly sign: "Scheduled" | "ThroughTools" | "NotUserInput" | "PerhapsPlan" | "OtherProgram" | "NoProgram"
  }
}

/**
 * Who wrote a message, and the sign that shows it
 *
 * @see {@link MessageAuthor.Encoded} for the input alternatives including `ByPerson.Encoded` and `ByHarness.Encoded`
 * @category models
 */
export const MessageAuthor = AuthorKind.mapMembers(() =>
  Tuple.make(ByPerson, ByAgent, ByOtherAgent, ByHarness, ByUnknown)
).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("MessageAuthor", { description: "Who wrote a message, and the sign that shows it" })
)
export type MessageAuthor = typeof MessageAuthor.Type
export declare namespace MessageAuthor {
  /**
   * The encoded form accepted by the `MessageAuthor` schema.
   *
   * @see {@link MessageAuthor} for the schema that distinguishes the cases including `ByPerson.Encoded` and `ByHarness.Encoded`
   * @category models
   */
  export type Encoded =
    | ByPerson.Encoded
    | ByAgent.Encoded
    | ByOtherAgent.Encoded
    | ByHarness.Encoded
    | ByUnknown.Encoded
}

const nul = "\0"

/**
 * Words that a table can hold
 *
 * **Details**
 *
 * At least one character, no NUL and no half of a character that takes two.
 *
 * @see {@link MessageText.Encoded} for the words supplied as a string
 * @category models
 */
export const MessageText = S.NonEmptyString.check(
  S.makeFilter((words: string) => Str.isWellFormed(words) && !Str.includes(nul)(words), {
    title: "storable words",
    description: "Words with no NUL and no half character",
    expected: "words with no NUL and no half character"
  })
).pipe(
  S.brand("MessageText"),
  $I.annotate("MessageText", { description: "Words that a table can hold" }),
  withStatics((schema) => ({
    /** The words, with U+FFFD in place of each character that no table can hold, or nothing where they are blank. */
    ofWords: (words: string) =>
      pipe(
        Str.toWellFormed(words),
        Str.replaceAll(nul, "\uFFFD"),
        O.liftPredicate(Str.hasNonWhitespace),
        O.map((storable) => schema.make(storable))
      )
  }))
)
export type MessageText = typeof MessageText.Type
export declare namespace MessageText {
  /**
   * The encoded form accepted by the `MessageText` schema.
   *
   * @see {@link MessageText} for the schema that checks the words supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Where a line stands in its stored segment
 *
 * **Details**
 *
 * The place in the segment as it is once opened, so after the redaction. It is not the place in the harness's own file,
 * because a redaction can move what follows it. The line break is left out.
 *
 * @see {@link LineBytes.Encoded} for the `from` and `length` fields
 * @category models
 */
export class LineBytes extends S.Opaque<LineBytes, { readonly brand: unique symbol }>()(
  S.Struct({
    from: S.Natural.pipe(S.annotateKey({ description: "The line's first byte in the opened segment, counted from 0" })),
    length: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "How many bytes it has, without the line break" })
    )
  }).pipe($I.annotate("LineBytes", { description: "Where a line stands in its stored segment" }))
) {}

export declare namespace LineBytes {
  /**
   * `LineBytes` on the wire.
   *
   * @see {@link LineBytes} for the schema that checks the `from` and `length` fields
   * @category models
   */
  export interface Encoded {
    readonly from: number
    readonly length: number
  }
}

/**
 * The line of another session that a line is a copy of
 *
 * @see {@link CopiedLine.Encoded} for the `session` and `line` fields
 * @category models
 */
export class CopiedLine extends S.Opaque<CopiedLine, { readonly brand: unique symbol }>()(
  S.Struct({
    session: S.NonEmptyString.pipe(S.annotateKey({ description: "The harness's own id of the other session" })),
    line: S.NonEmptyString.pipe(S.annotateKey({ description: "The harness's own id of the line there" }))
  }).pipe($I.annotate("CopiedLine", { description: "The line of another session that a line is a copy of" }))
) {}

export declare namespace CopiedLine {
  /**
   * `CopiedLine` on the wire.
   *
   * @see {@link CopiedLine} for the schema that checks the `session` and `line` fields
   * @category models
   */
  export interface Encoded {
    readonly session: string
    readonly line: string
  }
}

/**
 * One author's words in one line of a transcript
 *
 * **Details**
 *
 * One line can hold the words of several authors, such as a reminder of the harness before what a person typed. Each has
 * a row, and they share the line. The session is the one that the file belongs to by its name, which for a sub-agent's
 * file is its parent's, so an erase and a search mean the same session. A row keeps every other session behind it too,
 * so that a search can leave it out once one of those is erased.
 *
 * @see {@link Message.Encoded} for fields such as `session` and `author`
 * @see {@link MessageAuthor} for who wrote it
 * @category models
 */
export class Message extends S.Opaque<Message, { readonly brand: unique symbol }>()(
  S.Struct({
    session: SessionKey.pipe(S.annotateKey({ description: "The session that the file belongs to by its name" })),
    writer: Writer.pipe(S.annotateKey({ description: "The person, machine and account that captured it" })),
    repository: RepositoryName.pipe(S.annotateKey({ description: "The repository the session worked in" })),
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The transcript, relative to its source's root" })),
    place: S.Natural.pipe(S.annotateKey({ description: "Its place among the messages of the file, counted from 0" })),
    at: S.DateTimeUtcFromString.pipe(
      S.annotateKey({ description: "When, where the line says so" }),
      S.OptionFromOptionalNullOr
    ),
    author: MessageAuthor.pipe(S.annotateKey({ description: "Who wrote it, and the sign that shows it" })),
    text: MessageText.pipe(S.annotateKey({ description: "The words, after the redaction" })),
    segment: Sha256.pipe(S.annotateKey({ description: "The stored segment that holds the line" })),
    bytes: LineBytes.pipe(S.annotateKey({ description: "Where the line stands in that segment once opened" })),
    line: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The harness's own id of the line, where it has one" }),
      S.OptionFromOptionalNullOr
    ),
    copiedFrom: CopiedLine.pipe(
      S.annotateKey({ description: "The line it is a copy of, where the evidence does not hold that one" }),
      S.OptionFromOptionalNullOr
    ),
    behind: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({
        description: "The harness's own ids of the other sessions that the line names or came through on its way here"
      })
    ),
    parsedBy: ParserVersion.pipe(S.annotateKey({ description: "The parser that wrote the row" }))
  }).pipe($I.annotate("Message", { description: "One author's words in one line of a transcript" }))
) {
  static readonly Collection = jsonCollection(Message)
}

export declare namespace Message {
  /**
   * `Message` on the wire.
   *
   * @see {@link Message} for the schema that checks fields such as `session` and `author`
   * @category models
   */
  export interface Encoded {
    readonly session: SessionKey.Encoded
    readonly writer: Writer.Encoded
    readonly repository: string
    readonly file: string
    readonly place: number
    readonly at?: string | null | undefined
    readonly author: MessageAuthor.Encoded
    readonly text: string
    readonly segment: string
    readonly bytes: LineBytes.Encoded
    readonly line?: string | null | undefined
    readonly copiedFrom?: CopiedLine.Encoded | null | undefined
    readonly behind: ReadonlyArray<string>
    readonly parsedBy: string
  }
}
