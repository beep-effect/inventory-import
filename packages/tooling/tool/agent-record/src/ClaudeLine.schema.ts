/**
 * One line of a Claude Code transcript, with the keys that show whose thread it is and who wrote its words.
 *
 * **Details**
 *
 * The one thing not to break: a line of a known kind that does not decode is unread, and its reader says so. So a key
 * that only helps takes any value.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

import { blockOf, saidByPerson } from "./HarnessWords.rules.ts"
import { $I } from "./internal/identity.ts"

const flag = S.Boolean.pipe(S.withDecodingDefaultTypeKey(Effect.succeed(false)))
const text = S.OptionFromOptionalKey(S.String)
/** Who sent a message. A value of another shape says nothing, and does not make the line unread. */
const origin = S.OptionFromOptionalKey(S.Unknown)

// literal-case: Claude Code writes these transcript record types.
const LineKind = LiteralKit(["user", "assistant", "system", "progress", "attachment", "derived-from", "continued-in"])

/** A session this one was made from, and how. */
class SessionLink extends S.Opaque<SessionLink, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.OptionFromNullOr(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The other session, or null where the harness did not know it" })
    ),
    via: S.String
  }).pipe($I.annotate("SessionLink", { description: "A session this one was made from, and how" }))
) {}

/** Words on one line with one space between them, so that two ways of breaking a message into lines are the same. */
const onOneLine = (words: string): string => Str.trim(Str.replace(/\s+/g, " ")(words))

/** The tools of T3 Code that start another thread. */
const startsThread = /__(?:delegate_task|t3_thread_launch|create_threads)$/

/** The words that each of those tools is given for the thread it starts. */
const asksThread = S.decodeUnknownOption(
  S.Struct({
    task: text,
    message: text,
    threads: S.Struct({ prompt: text }).pipe(S.Array, S.withDecodingDefaultTypeKey(Effect.succeed([])))
  })
)

/** How the harness and T3 Code write down what a person said when they refused a tool's use. */
const refusal =
  /^(?:The user doesn't want to[\s\S]*?the user said:|Permission for this tool use was denied\.[^\n]*? The user said:|The user declined this tool call and said:\n)([\s\S]+)$/

const asksServer = S.decodeUnknownOption(S.Struct({ server: S.NonEmptyString }))

/** One block of a message: words, or the use of a tool. */
class MessageBlock extends S.Opaque<MessageBlock, { readonly brand: unique symbol }>()(
  S.Struct({
    type: text,
    text,
    name: text,
    input: S.OptionFromOptionalKey(S.Unknown),
    content: S.OptionFromOptionalKey(S.Unknown),
    is_error: S.OptionFromOptionalKey(S.Unknown)
  }).pipe($I.annotate("MessageBlock", { description: "One block of a message: words, or the use of a tool" }))
) {
  /** Plain words as the block that they are short for. */
  static readonly ofWords = (words: string): MessageBlock =>
    MessageBlock.make({
      type: O.some("text"),
      text: O.some(words),
      name: O.none(),
      input: O.none(),
      content: O.none(),
      is_error: O.none()
    })

  /** What a person said when they refused a tool's use. The harness writes it as what the tool answered. */
  static readonly refusal = ({ content, is_error }: MessageBlock): O.Option<string> =>
    pipe(
      content,
      O.filter(P.isString),
      O.filter(() => O.contains(is_error, true)),
      O.flatMapNullishOr((words) => refusal.exec(words)?.[1])
    )

  static readonly isToolUse = (self: MessageBlock): boolean => O.exists(self.type, Str.endsWith("tool_use"))

  /**
   * The server it asks, when it uses a tool of one. The tool's name holds it, as `mcp__<server>__<tool>`. The harness's
   * own tools for the resources of a server are given it.
   */
  static readonly server = ({ name, input }: MessageBlock): O.Option<string> =>
    O.flatMap(name, (tool) =>
      Str.includes("McpResource")(tool)
        ? input.pipe(
            O.flatMap(asksServer),
            O.map(({ server }) => server)
          )
        : O.fromNullishOr(/^mcp__(.+?)__/.exec(tool)?.[1])
    )

  /** The words that it starts other threads with, when it uses a tool of T3 Code that does so. */
  static readonly told = ({ name, input }: MessageBlock): ReadonlyArray<string> =>
    pipe(
      O.exists(name, (tool) => startsThread.test(tool)) ? input : O.none(),
      O.flatMap(asksThread),
      O.match({
        onNone: () => [],
        onSome: ({ task, message, threads }) => A.getSomes([task, message, ...A.map(threads, ({ prompt }) => prompt)])
      })
    )
}

/** What a message holds: one plain text, or blocks. A block that is neither makes its line unread. */
const Content = S.Union([S.String, S.Array(MessageBlock)]).pipe(
  $I.annotate("Content", { description: "What a message holds: one plain text, or blocks" }),
  withStatics(() => ({
    blocks: (content: string | ReadonlyArray<MessageBlock>): ReadonlyArray<MessageBlock> =>
      P.isString(content) ? [MessageBlock.ofWords(content)] : content
  }))
)

/** A command that a person ran from the prompt. It stands among their words. */
const ranByPerson = /<bash-input>([\s\S]*?)<\/bash-input>/g

/** What stands before the words that open a thread. What T3 Code brings from another service can name a client. */
const putBefore = new RegExp(String.raw`^\s*(?:${blockOf(String.raw`system-reminder|external_[\w.-]+`)}\s*)+`)

/** What the harness put beside a message: a file named with `@`, words typed while it worked, or a note of its own. */
class Attachment extends S.Opaque<Attachment, { readonly brand: unique symbol }>()(
  S.Struct({
    type: text,
    commandMode: text,
    isMeta: flag,
    origin,
    server: text,
    prompt: S.OptionFromOptionalKey(Content),
    filename: S.OptionFromOptionalKey(S.Unknown),
    path: S.OptionFromOptionalKey(S.Unknown),
    paths: S.OptionFromOptionalKey(S.Unknown),
    mentions: S.OptionFromOptionalKey(S.Unknown)
  }).pipe($I.annotate("Attachment", { description: "What the harness put beside a message" }))
) {
  /** The words a person typed while the agent worked. */
  static readonly typed = ({ type, commandMode, isMeta, prompt }: Attachment): ReadonlyArray<MessageBlock> =>
    O.contains(type, "queued_command") && O.contains(commandMode, "prompt") && !isMeta
      ? O.match(prompt, { onNone: () => [], onSome: Content.blocks })
      : []

  /** The files and folders it put into the thread, as a tool's input would name them. */
  static readonly opened = ({ filename, path, paths, mentions }: Attachment): ReadonlyArray<unknown> =>
    A.map(A.getSomes([filename, path, paths, mentions]), (named) => ({ path: named }))
}

/** A block of a message, as the harness writes it. */
interface BlockWritten {
  readonly type?: string
  readonly text?: string
  readonly name?: string
  readonly input?: unknown
  readonly content?: unknown
  readonly is_error?: unknown
}

/** What stands beside a message, as the harness writes it. */
interface AttachmentWritten {
  readonly type?: string
  readonly commandMode?: string
  readonly isMeta?: boolean
  readonly origin?: unknown
  readonly server?: string
  readonly prompt?: string | ReadonlyArray<BlockWritten>
  readonly filename?: unknown
  readonly path?: unknown
  readonly paths?: unknown
  readonly mentions?: unknown
}

/** T3 Code's name for itself, and the one of any program on the Agent SDK, which it had before. */
const isOfT3 = (entrypoint: string): boolean => entrypoint === "t3-code" || entrypoint === "sdk-ts"

/** How the harness's own request records begin. They repeat what other lines hold, and most of a file is them. */
const requests = [`{"type":"api-request`, `{"type":"data-flow`, `{"type":"call-started"`]

/** The ways in which a new session holds what the other one said. Every other way starts a thread of its own. */
// literal-case: Claude Code writes these words for how a session was made from another.
const SameThread = LiteralKit(["fork", "branch", "compact", "resume"])

/** How the harness links the empty session that a person cleared the screen for. It holds nothing of the other one. */
const cleared = "clear"

/** The kinds of line that hold what was said, and how the harness writes them. */
const Spoken = LineKind.pick(["user", "assistant", "system"])
const spoken = A.map(Spoken.literals, (kind) => `"type":"${kind}"`)

const kindOf = S.decodeUnknownOption(S.Struct({ kind: S.String }))

/** The name that the harness gives as the model of an answer that it wrote itself. */
const noModel = "<synthetic>"

/**
 * The keys of a transcript line that show whose thread it is and who wrote it
 *
 * @see {@link SignLine.Encoded} for fields such as `type` and `message`
 * @category models
 */
export class SignLine extends S.Opaque<SignLine, { readonly brand: unique symbol }>()(
  S.Struct({
    type: LineKind.pipe(S.annotateKey({ description: "The kind of record" })),
    subtype: text.pipe(S.annotateKey({ description: "What the harness notes with a system line" })),
    uuid: text.pipe(S.annotateKey({ description: "The harness's own id of the line" })),
    timestamp: text.pipe(S.annotateKey({ description: "When it was written" })),
    entrypoint: text.pipe(S.annotateKey({ description: "The program that ran the harness" })),
    cwd: text.pipe(S.annotateKey({ description: "The folder the session stood in" })),
    sessionId: text.pipe(S.annotateKey({ description: "The session it says it was written in" })),
    requestSessionId: text.pipe(S.annotateKey({ description: "The session that asked for an answer" })),
    isMeta: flag.pipe(S.annotateKey({ description: "Whether the harness wrote a note where a message stands" })),
    isCompactSummary: flag.pipe(
      S.annotateKey({ description: "Whether it is the harness's summary of what was said before" })
    ),
    isSidechain: flag.pipe(S.annotateKey({ description: "Whether it belongs to a sub-agent" })),
    origin: origin.pipe(S.annotateKey({ description: "Who sent a message, where the harness says so" })),
    promptSource: S.OptionFromOptionalKey(S.Unknown).pipe(S.annotateKey({ description: "What a prompt came through" })),
    content: S.OptionFromOptionalKey(S.Unknown).pipe(S.annotateKey({ description: "The words of a system line" })),
    planContent: S.OptionFromOptionalKey(S.Unknown).pipe(
      S.annotateKey({ description: "The approved plan that the message holds" })
    ),
    planFeedback: S.OptionFromOptionalKey(S.Unknown).pipe(
      S.annotateKey({ description: "What a person said when they approved the plan that the message holds" })
    ),
    forkedFrom: S.OptionFromOptionalKey(S.Struct({ sessionId: S.NonEmptyString })).pipe(
      S.annotateKey({ description: "The session it was copied from" })
    ),
    sessions: SessionLink.pipe(
      S.Array,
      S.withDecodingDefaultTypeKey(Effect.succeed([])),
      S.annotateKey({ description: "The sessions this one was made from" })
    ),
    continuedInSessionId: S.OptionFromOptionalKey(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The session that goes on from this one" })
    ),
    message: S.OptionFromOptionalKey(
      S.Struct({ model: S.OptionFromOptionalKey(S.Unknown), content: S.OptionFromOptionalKey(Content) })
    ).pipe(S.annotateKey({ description: "The message, with the model that answered" })),
    attachment: S.OptionFromOptionalKey(Attachment).pipe(
      S.annotateKey({ description: "What the harness put beside a message" })
    )
  }).pipe(
    $I.annotate("SignLine", {
      description: "The keys of a transcript line that show whose thread it is and who wrote it"
    })
  )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(SignLine)

  /** Whether a record is of a kind that can show anything. */
  static readonly isJudged = (value: unknown): boolean => P.hasProperty(value, "type") && LineKind.is(value.type)

  /** Whether a written line only repeats what others hold. */
  static readonly repeats = (line: string): boolean => A.some(requests, (start) => Str.startsWith(start)(line))

  /** A written line, where it holds what was said. */
  static readonly spoken = (line: string): O.Option<SignLine> =>
    A.some(spoken, (kind) => Str.includes(kind)(line))
      ? pipe(
          UnknownValue.FromJson.decodeUnknownOption(line),
          O.flatMap(SignLine.decodeUnknownOption),
          O.filter(({ type }) => Spoken.is(type))
        )
      : O.none()

  static readonly isUser = ({ type }: SignLine): boolean => LineKind.is.user(type)
  static readonly isAnswer = ({ type }: SignLine): boolean => LineKind.is.assistant(type)

  /** Whether the harness wrote an answer itself, in the place of a model's. */
  static readonly isMadeUp = ({ message }: SignLine): boolean =>
    O.exists(message, ({ model }) => O.contains(model, noModel))

  /** Whether T3 Code ran the harness, or may have. */
  static readonly isInT3 = ({ entrypoint }: SignLine): boolean => O.exists(entrypoint, isOfT3)

  /** Whether the harness says that it wrote the message, to tell the agent of something. */
  static readonly isNotice = (self: SignLine): boolean =>
    O.contains(SignLine.sentBy(self), "task-notification") || O.contains(self.promptSource, "system")

  /** Who sent it, as the harness names them, where it does. */
  static readonly sentBy = ({ origin: sender, attachment }: SignLine): O.Option<string> =>
    pipe(
      sender,
      O.orElse(() => O.flatMap(attachment, (beside) => beside.origin)),
      O.flatMap(kindOf),
      O.map(({ kind }) => kind)
    )

  /** The words that the harness or a program wrote for the person, and those a person typed while the agent worked. */
  static readonly beside = (self: SignLine): ReadonlyArray<MessageBlock> => [
    ...O.match(self.attachment, { onNone: () => [], onSome: Attachment.typed }),
    ...SignLine.commanded(self)
  ]

  /** The blocks of its message. */
  static readonly blocks = ({ message }: SignLine): ReadonlyArray<MessageBlock> =>
    O.match(
      O.flatMap(message, ({ content }) => content),
      { onNone: () => [], onSome: Content.blocks }
    )

  /** The words it holds, in their order: a message's, or those beside one. */
  static readonly said = (self: SignLine): ReadonlyArray<Wording> => {
    const blocks = SignLine.isUser(self) || SignLine.isAnswer(self) ? SignLine.blocks(self) : SignLine.beside(self)
    const reply = O.map((words: string): Wording => ({ words, isReply: true }))
    const inBlock = (block: MessageBlock): ReadonlyArray<Wording> =>
      A.getSomes([O.map(block.text, (words) => ({ words, isReply: false })), reply(MessageBlock.refusal(block))])
    return [...A.flatMap(blocks, inBlock), ...self.planFeedback.pipe(O.filter(P.isString), reply, O.toArray)]
  }

  /** A command that a person gave the harness, as `/name and more`, where it is no message to the model. */
  static readonly commanded = ({ subtype, content }: SignLine): ReadonlyArray<MessageBlock> =>
    O.contains(subtype, "local_command")
      ? pipe(content, O.filter(P.isString), O.map(MessageBlock.ofWords), O.toArray)
      : []

  /** The words that a person typed, as far as the line itself tells. */
  static readonly typed = (self: SignLine): ReadonlyArray<string> => {
    if (self.isMeta || self.isCompactSummary || self.isSidechain) return []
    return pipe(
      SignLine.isUser(self) ? SignLine.blocks(self) : SignLine.beside(self),
      A.filterMap(Filter.fromPredicateOption((block) => O.orElse(block.text, () => MessageBlock.refusal(block)))),
      A.filterMap(Filter.fromPredicateOption(saidByPerson))
    )
  }

  /** What opened files in it: each tool's input, a file the harness put in, and a command that a person ran. */
  static readonly opening = (self: SignLine): ReadonlyArray<unknown> => {
    const blocks = SignLine.blocks(self)
    const commands = pipe(
      SignLine.isUser(self) ? blocks : [],
      A.filterMap(Filter.fromPredicateOption(({ text }) => text)),
      A.flatMap((words) => A.fromIterable(Str.matchAll(ranByPerson)(words))),
      A.map(([, command]) => ({ command }))
    )
    const inputs = A.filterMap(
      A.filter(blocks, MessageBlock.isToolUse),
      Filter.fromPredicateOption(({ input }) => input)
    )
    return [...inputs, ...pipe(self.attachment, O.match({ onNone: () => [], onSome: Attachment.opened })), ...commands]
  }

  /** The servers it asked, by a tool's use or for what the harness put in. */
  static readonly servers = (self: SignLine): ReadonlyArray<string> => [
    ...A.filterMap(
      A.filter(SignLine.blocks(self), MessageBlock.isToolUse),
      Filter.fromPredicateOption(MessageBlock.server)
    ),
    ...pipe(
      self.attachment,
      O.flatMap(({ server }) => server),
      O.toArray
    )
  ]

  /** The links to the sessions whose words this one holds, as a copy or as what came before. */
  static readonly sameThread = ({ sessions }: SignLine): SignLine["sessions"] =>
    A.filter(sessions, ({ via }) => SameThread.is(via))

  /** Whether it says that this session holds the words of another one, and not which. */
  static readonly hidesSource = (self: SignLine): boolean => A.some(SignLine.sameThread(self), ({ id }) => O.isNone(id))

  /** The links to the sessions that started this one, each with a thread of its own. */
  static readonly starters = ({ sessions }: SignLine): SignLine["sessions"] =>
    A.filter(sessions, ({ via }) => via !== cleared && !SameThread.is(via))

  /** Every session whose words the line says are in this one, as a copy or as what came before, its own among them. */
  static readonly holds = (self: SignLine): ReadonlyArray<string> => [
    ...A.filterMap(
      SignLine.sameThread(self),
      Filter.fromPredicateOption(({ id }) => id)
    ),
    ...SignLine.copyOf(self)
  ]

  /** Every session that the line says is in one thread with this one. */
  static readonly joins = (self: SignLine): ReadonlyArray<string> => [
    ...SignLine.holds(self),
    ...O.toArray(self.continuedInSessionId)
  ]

  /** The sessions that it says it was written in, its own among them. */
  static readonly copyOf = (self: SignLine): ReadonlyArray<string> =>
    A.getSomes([
      O.map(self.forkedFrom, ({ sessionId }) => sessionId),
      // A copied answer keeps the session that asked for it. A copied line can keep its own, and a sub-agent's line
      // holds its parent's.
      self.requestSessionId,
      self.sessionId
    ])

  /** Whether the harness put a summary here in the place of what was said before. */
  static readonly isCompaction = ({ subtype, isCompactSummary }: SignLine): boolean =>
    isCompactSummary || O.contains(subtype, "compact_boundary")

  /** The mark of the compaction made here. Each file that holds this place of the thread has the same one. */
  static readonly compaction = ({ subtype, uuid }: SignLine): O.Option<string> =>
    O.contains(subtype, "compact_boundary") ? O.filter(uuid, Str.isNonEmpty) : O.none()

  static readonly writtenAt = ({ timestamp }: SignLine): O.Option<DateTime.Utc> =>
    pipe(
      timestamp,
      O.flatMap((written) => DateTime.make(written)),
      O.map(DateTime.toUtc)
    )

  /** The words that it starts other threads with, and when. */
  static readonly told = (
    self: SignLine
  ): ReadonlyArray<{ readonly words: string; readonly at: O.Option<DateTime.Utc> }> =>
    pipe(
      A.filter(SignLine.blocks(self), MessageBlock.isToolUse),
      A.flatMap(MessageBlock.told),
      A.map((words) => ({ words: onOneLine(words), at: SignLine.writtenAt(self) }))
    )

  /** The message that opens a thread, where this line can be one: words that a person or another agent gave it. */
  static readonly opens = (self: SignLine): O.Option<Opening> => {
    if (!SignLine.isUser(self) || self.isMeta || self.isCompactSummary || self.isSidechain) return O.none()
    const words = pipe(
      SignLine.blocks(self),
      A.filterMap(Filter.fromPredicateOption(({ text }) => text)),
      A.join("\n"),
      Str.replace(putBefore, ""),
      onOneLine
    )
    return Str.isNonEmpty(words)
      ? O.some(Opening.make({ words, at: SignLine.writtenAt(self), isInT3: SignLine.isInT3(self) }))
      : O.none()
  }

  /** The beginning of a transcript, where this line is one: the harness's summary, or a message that opens a thread. */
  static readonly beginning = (self: SignLine): O.Option<Beginning> =>
    SignLine.isCompaction(self)
      ? O.some(
          Beginning.make({
            at: SignLine.writtenAt(self),
            isLaterHalf: true,
            compaction: SignLine.compaction(self),
            line: O.none(),
            opening: O.none()
          })
        )
      : O.map(SignLine.opens(self), (opening) =>
          Beginning.make({
            at: opening.at,
            isLaterHalf: false,
            compaction: O.none(),
            line: O.filter(self.uuid, Str.isNonEmpty),
            opening: O.some(opening)
          })
        )
}

export declare namespace SignLine {
  /**
   * `SignLine` on the wire.
   *
   * @see {@link SignLine} for the schema that checks fields such as `type` and `message`
   * @category models
   */
  export interface Encoded {
    readonly type: "user" | "assistant" | "system" | "progress" | "attachment" | "derived-from" | "continued-in"
    readonly subtype?: string
    readonly uuid?: string
    readonly timestamp?: string
    readonly entrypoint?: string
    readonly cwd?: string
    readonly sessionId?: string
    readonly requestSessionId?: string
    readonly isMeta?: boolean
    readonly isCompactSummary?: boolean
    readonly isSidechain?: boolean
    readonly origin?: unknown
    readonly promptSource?: unknown
    readonly content?: unknown
    readonly planContent?: unknown
    readonly planFeedback?: unknown
    readonly forkedFrom?: { readonly sessionId: string }
    readonly sessions?: ReadonlyArray<{ readonly id: string | null; readonly via: string }>
    readonly continuedInSessionId?: string
    readonly message?: { readonly model?: unknown; readonly content?: string | ReadonlyArray<BlockWritten> }
    readonly attachment?: AttachmentWritten
  }
}

/**
 * Words in a line, and whether they are what a person answered when the agent asked for leave
 *
 * @see {@link SignLine.said} for the line they are read from
 * @category models
 */
export interface Wording {
  readonly words: string
  /** Such words are a person's wherever they stand, also in a sub-agent's transcript. */
  readonly isReply: boolean
}

const writtenAt = S.OptionFromNullOr(S.DateTimeUtcFromString)

/**
 * The first words said in a session, on one line, with when, and whether T3 Code ran it or may have
 *
 * @see {@link Opening.Encoded} for fields such as `words` and `at`
 * @category models
 */
export class Opening extends S.Opaque<Opening, { readonly brand: unique symbol }>()(
  S.Struct({
    words: S.String.pipe(S.annotateKey({ description: "The words, on one line" })),
    at: writtenAt.pipe(S.annotateKey({ description: "When they were written, or null where the line does not say" })),
    isInT3: S.Boolean.pipe(S.annotateKey({ description: "Whether T3 Code ran the session or may have" }))
  }).pipe(
    $I.annotate("Opening", {
      description: "The first words said in a session, on one line, with when, and whether T3 Code ran it or may have"
    })
  )
) {}

export declare namespace Opening {
  /**
   * The first words of a session, with the time as text.
   *
   * @see {@link Opening} for the schema that checks fields such as `words` and `at`
   * @category models
   */
  export interface Encoded {
    readonly words: string
    readonly at: string | null
    readonly isInT3: boolean
  }
}

/**
 * How a session's own transcript begins
 *
 * @see {@link SignLine.beginning} for the line it is read from
 * @see {@link Beginning.Encoded} for fields such as `at` and `opening`
 * @category models
 */
export class Beginning extends S.Opaque<Beginning, { readonly brand: unique symbol }>()(
  S.Struct({
    at: writtenAt.pipe(
      S.annotateKey({
        description: "When its first message was written, or the summary that a later half begins with"
      })
    ),
    isLaterHalf: S.Boolean.pipe(
      S.annotateKey({
        description: "Whether the harness's summary stands before any message, so what came before is in another file"
      })
    ),
    compaction: S.String.pipe(
      S.OptionFromNullOr,
      S.annotateKey({ description: "The mark of the compaction it begins at" })
    ),
    line: S.NonEmptyString.pipe(
      S.OptionFromNullOr,
      S.annotateKey({ description: "The harness's own id of its first message, which a copy keeps" })
    ),
    opening: Opening.pipe(
      S.OptionFromNullOr,
      S.annotateKey({
        description: "Its first message, or null for a later half, where the first stands in the middle of its thread"
      })
    )
  }).pipe($I.annotate("Beginning", { description: "How a session's own transcript begins" }))
) {}

export declare namespace Beginning {
  /**
   * How a transcript begins, with the time as text and an {@link Opening.Encoded}.
   *
   * @see {@link Beginning} for the schema that checks fields such as `at` and `opening`
   * @category models
   */
  export interface Encoded {
    readonly at: string | null
    readonly isLaterHalf: boolean
    readonly compaction: string | null
    readonly line: string | null
    readonly opening: Opening.Encoded | null
  }
}
