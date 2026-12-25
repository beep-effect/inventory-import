/**
 * What the lines of a Claude Code session show about whose thread it is: the folders it ran in, the files its tools were
 * given, the servers it asked, a listed name that a person typed, and the sessions it comes from.
 *
 * **Details**
 *
 * The one thing not to break: a line that cannot be read is counted and makes the owner uncertain, never passed over.
 * What a tool answered shows nothing: a search through many folders names files nobody opened.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { ListedOwner } from "@beep/agent-record-model/Owner"
import { ClientName, Owner, OwnerList } from "@beep/agent-record-model/Owner"
import { Doubt, OwnerSigns } from "@beep/agent-record-model/Placement"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

import { makeWrittenPaths } from "./WrittenPaths.rules.ts"
import { $I } from "./internal/identity.ts"

const flag = S.Boolean.pipe(S.withDecodingDefaultTypeKey(Effect.succeed(false)))
const text = S.OptionFromOptionalKey(S.String)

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

/** The ways in which a new session holds what the other one said. Every other way starts a thread of its own. */
// literal-case: Claude Code writes these words for how a session was made from another.
const SameThread = LiteralKit(["fork", "branch", "compact", "resume"])

/** How the harness links the empty session that a person cleared the screen for. It holds nothing of the other one. */
const cleared = "clear"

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
      O.filter((words) => O.contains(is_error, true) && Str.startsWith("The user doesn't want to")(words)),
      O.flatMapNullishOr((words) => /the user said:([\s\S]+)$/.exec(words)?.[1])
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

/**
 * How what the harness, T3 Code or another agent wrote begins, where a person's words would stand. Each is as much of
 * the fixed wording as there is, because a person can begin a message with the first few words of it.
 */
const machineWords = [
  /^\[T3 Code: (?:the agent in T3 thread|scheduled task|this message came through) [^\]]*\]/,
  /^<(?:task-notification|bash-stdout|local-command-[a-z]+)>/,
  /^Delegated task (?:".*" )?\[[\w-]+\]/,
  /^Delegated task \S+ (?:reached a terminal state|asked a question and is still|is blocked on a question)/,
  /^Delegated tasks? finished\. (?:Read the result with|Call) task_status /,
  /^The thread you launched, .*, ended: /,
  /^Note: (?:the T3 server restarted|the agent runtime process exited), and this background work was cancelled /,
  /^Update on pull request #\d+ \([^)]*\), which T3 Code is watching for you:/,
  /^Context handoff \([^)]*\)(?::\s|\. \d+ handoff records;)/
]

/** A command that a person ran from the prompt. It stands among their words. */
const ranByPerson = /<bash-input>([\s\S]*?)<\/bash-input>/g

/** What the harness writes before the words of a message. */
const reminders = /^\s*(?:<system-reminder>[\s\S]*?<\/system-reminder>\s*)+/

/** The same, with what T3 Code brings from another service. That can name a client, so only the opening leaves it out. */
const putBefore =
  /^\s*(?:(?:<system-reminder>[\s\S]*?<\/system-reminder>|<(external_[\w.-]+)(?:\s[^>]*)?>[\s\S]*?<\/\1>)\s*)+/

/** How T3 Code sets a person's words apart from what it or an agent wrote before them in the same message. */
const personSays = "\n\nUser message:\n"

/** What a person said in a message: all of it, or what follows a machine's words in it, or nothing. */
const saidByPerson = (message: string): O.Option<string> => {
  const words = pipe(message, Str.replace(reminders, ""), Str.trimStart)
  return A.some(machineWords, (form) => form.test(words))
    ? pipe(
        words,
        Str.indexOf(personSays),
        O.flatMap((at) => saidByPerson(Str.slice(at + personSays.length)(words)))
      )
    : O.some(words)
}

/** What the harness put beside a message: a file named with `@`, words typed while it worked, or a note of its own. */
class Attachment extends S.Opaque<Attachment, { readonly brand: unique symbol }>()(
  S.Struct({
    type: text,
    commandMode: text,
    isMeta: flag,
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

/** T3 Code's name for itself, and the one of any program on the Agent SDK, which it had before. */
const isOfT3 = (entrypoint: string): boolean => entrypoint === "t3-code" || entrypoint === "sdk-ts"

/** The keys of one transcript line that show whose thread it is. */
class SignLine extends S.Opaque<SignLine, { readonly brand: unique symbol }>()(
  S.Struct({
    type: LineKind,
    subtype: text,
    uuid: text,
    timestamp: text,
    entrypoint: text,
    cwd: text,
    sessionId: text,
    requestSessionId: text,
    isMeta: flag,
    isCompactSummary: flag,
    isSidechain: flag,
    content: S.OptionFromOptionalKey(S.Unknown),
    forkedFrom: S.OptionFromOptionalKey(S.Struct({ sessionId: S.NonEmptyString })),
    sessions: SessionLink.pipe(S.Array, S.withDecodingDefaultTypeKey(Effect.succeed([]))),
    continuedInSessionId: S.OptionFromOptionalKey(S.NonEmptyString),
    message: S.OptionFromOptionalKey(S.Struct({ content: S.OptionFromOptionalKey(Content) })),
    attachment: S.OptionFromOptionalKey(Attachment)
  }).pipe($I.annotate("SignLine", { description: "The keys of a transcript line that show whose thread it is" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(SignLine)

  /** The blocks of its message. */
  static readonly blocks = ({ message }: SignLine): ReadonlyArray<MessageBlock> =>
    O.match(
      O.flatMap(message, ({ content }) => content),
      { onNone: () => [], onSome: Content.blocks }
    )

  /** A command that a person gave the harness, as `/name and more`, where it is no message to the model. */
  static readonly commanded = ({ subtype, content }: SignLine): ReadonlyArray<MessageBlock> =>
    O.contains(subtype, "local_command")
      ? pipe(content, O.filter(P.isString), O.map(MessageBlock.ofWords), O.toArray)
      : []

  /** The words that a person typed, as far as the line itself tells. */
  static readonly typed = (self: SignLine): ReadonlyArray<string> => {
    if (self.isMeta || self.isCompactSummary || self.isSidechain) return []
    const queued = O.match(self.attachment, { onNone: () => [], onSome: Attachment.typed })
    return pipe(
      LineKind.is.user(self.type) ? SignLine.blocks(self) : [...queued, ...SignLine.commanded(self)],
      A.filterMap(Filter.fromPredicateOption((block) => O.orElse(block.text, () => MessageBlock.refusal(block)))),
      A.filterMap(Filter.fromPredicateOption(saidByPerson))
    )
  }

  /** What opened files in it: each tool's input, a file the harness put in, and a command that a person ran. */
  static readonly opening = (self: SignLine): ReadonlyArray<unknown> => {
    const blocks = SignLine.blocks(self)
    const commands = pipe(
      LineKind.is.user(self.type) ? blocks : [],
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
    if (!LineKind.is.user(self.type) || self.isMeta || self.isCompactSummary || self.isSidechain) return O.none()
    const words = pipe(
      SignLine.blocks(self),
      A.filterMap(Filter.fromPredicateOption(({ text }) => text)),
      A.join("\n"),
      Str.replace(putBefore, ""),
      onOneLine
    )
    return Str.isNonEmpty(words)
      ? O.some({ words, at: SignLine.writtenAt(self), isInT3: O.exists(self.entrypoint, isOfT3) })
      : O.none()
  }

  /** The beginning of a transcript, where this line is one: the harness's summary, or a message that opens a thread. */
  static readonly beginning = (self: SignLine): O.Option<Beginning> =>
    SignLine.isCompaction(self)
      ? O.some({
          at: SignLine.writtenAt(self),
          isLaterHalf: true,
          compaction: SignLine.compaction(self),
          opening: O.none()
        })
      : O.map(SignLine.opens(self), (opening) => ({
          at: opening.at,
          isLaterHalf: false,
          compaction: O.none(),
          opening: O.some(opening)
        }))
}

/**
 * The first words said in a session, on one line, with when, and whether T3 Code ran it or may have
 *
 * @category models
 */
export interface Opening {
  readonly words: string
  readonly at: O.Option<DateTime.Utc>
  readonly isInT3: boolean
}

/** Whether a line is of a kind that can show anything. */
const isJudged = (value: unknown): boolean => P.hasProperty(value, "type") && LineKind.is(value.type)

/** How the harness's own request records begin. They repeat what other lines hold, and most of a file is them. */
const repeats = [`{"type":"api-request`, `{"type":"data-flow`, `{"type":"call-started"`]

/** Each text once. A session opens thousands of files, too many to compare each with every other. */
const distinct = (texts: ReadonlyArray<string>): ReadonlyArray<string> => A.fromIterable(HashSet.fromIterable(texts))

const Lines = S.Natural.pipe(S.annotateKey({ description: "How many lines" }))

/**
 * What files of one session show about whose thread it is
 *
 * **Details**
 *
 * Its folders are not looked up yet, because the repository in one is asked of git once for all sessions.
 *
 * @see {@link Shown.Encoded} for fields such as `ran` and `clients`
 * @category models
 */
export class Shown extends S.Opaque<Shown, { readonly brand: unique symbol }>()(
  S.Struct({
    ran: S.Array(S.Struct({ folder: S.String, lines: Lines })).pipe(
      S.annotateKey({ description: "The folders its lines ran in" })
    ),
    clients: S.Array(ClientName).pipe(
      S.annotateKey({ description: "The clients whose listed files or servers a tool was given" })
    ),
    opened: S.Array(S.String).pipe(
      S.annotateKey({ description: "The files and folders it was given, without those of shared tools" })
    ),
    named: S.Array(S.String).pipe(S.annotateKey({ description: "The files and folders that a person typed" })),
    doubts: S.Array(Doubt).pipe(S.annotateKey({ description: "What makes its owner uncertain" })),
    sameThreadAs: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Sessions it is a copy or the continuation of" })
    ),
    goesOnIn: S.Array(S.NonEmptyString).pipe(S.annotateKey({ description: "Sessions that the thread goes on in" })),
    startedBy: S.Array(S.NonEmptyString).pipe(S.annotateKey({ description: "Sessions that started it" })),
    compactions: S.Array(S.String).pipe(
      S.annotateKey({ description: "The marks of its compactions, which every file with the same place holds" })
    ),
    told: S.Array(S.Struct({ words: S.String, at: S.Option(S.DateTimeUtc) })).pipe(
      S.annotateKey({ description: "The words it started other threads with, on one line, and when" })
    ),
    unread: Lines.pipe(S.annotateKey({ description: "Lines that could not be read" }))
  }).pipe($I.annotate("Shown", { description: "What files of one session show about whose thread it is" }))
) {
  /** What several files, or several pieces of one, show together. */
  static readonly sum = (several: ReadonlyArray<Shown>): Shown =>
    Shown.make({
      ran: pipe(
        A.groupBy(
          A.flatMap(several, ({ ran }) => ran),
          ({ folder }) => folder
        ),
        R.toEntries,
        A.map(([folder, ran]) => ({ folder, lines: Num.sumAll(A.map(ran, ({ lines }) => lines)) }))
      ),
      clients: A.dedupe(A.flatMap(several, ({ clients }) => clients)),
      opened: distinct(A.flatMap(several, ({ opened }) => opened)),
      named: distinct(A.flatMap(several, ({ named }) => named)),
      doubts: A.dedupe(A.flatMap(several, ({ doubts }) => doubts)),
      sameThreadAs: A.dedupe(A.flatMap(several, ({ sameThreadAs }) => sameThreadAs)),
      goesOnIn: A.dedupe(A.flatMap(several, ({ goesOnIn }) => goesOnIn)),
      startedBy: A.dedupe(A.flatMap(several, ({ startedBy }) => startedBy)),
      compactions: distinct(A.flatMap(several, ({ compactions }) => compactions)),
      told: A.flatMap(several, ({ told }) => told),
      unread: Num.sumAll(A.map(several, ({ unread }) => unread))
    })

  /** Nothing but the doubt, for a file that could not be read. */
  static readonly unread: Shown = Shown.make({
    ran: [],
    clients: [],
    opened: [],
    named: [],
    doubts: [Doubt.Enum.PartUnread],
    sameThreadAs: [],
    goesOnIn: [],
    startedBy: [],
    compactions: [],
    told: [],
    unread: 0
  })
}

export declare namespace Shown {
  /**
   * What files of one session show, as plain data.
   *
   * @see {@link Shown} for the schema that checks fields such as `ran` and `clients`
   * @category models
   */
  export interface Encoded {
    readonly ran: ReadonlyArray<{ readonly folder: string; readonly lines: number }>
    readonly clients: ReadonlyArray<ClientName.Encoded>
    readonly opened: ReadonlyArray<string>
    readonly named: ReadonlyArray<string>
    readonly doubts: ReadonlyArray<Doubt.Encoded>
    readonly sameThreadAs: ReadonlyArray<string>
    readonly goesOnIn: ReadonlyArray<string>
    readonly startedBy: ReadonlyArray<string>
    readonly compactions: ReadonlyArray<string>
    readonly told: ReadonlyArray<{ readonly words: string; readonly at: O.Option<DateTime.Utc> }>
    readonly unread: number
  }
}

/** A text as its words alone, in lower case with one space around each, so a name is found whole or not at all. */
const inWords = (words: string): string =>
  ` ${pipe(words, Str.toLowerCase, Str.replace(/[^\p{L}\p{N}]+/gu, " "), Str.trim)} `

/** A connector known by a number alone. It changes when the connector is added again, so no list can keep up with it. */
const numbered = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/

/** The kinds of line that hold what was said, and how the harness writes them. */
const Spoken = LineKind.pick(["user", "assistant", "system"])
const spoken = A.map(Spoken.literals, (kind) => `"type":"${kind}"`)

/** The folder that the paths of a line start from. */
const folderOf = ({ cwd }: SignLine): string => O.getOrElse(cwd, () => "/")

const idsOf = (links: ReadonlyArray<SessionLink>): ReadonlyArray<string> =>
  A.filterMap(
    links,
    Filter.fromPredicateOption(({ id }) => id)
  )

const clientOf: (owner: Owner) => O.Option<ClientName> = Owner.match({
  Mine: () => O.none(),
  Client: ({ name }) => O.some(name),
  Private: () => O.none()
})

/** A question on a path that keeps each answer. The same few paths come up in every command, and the list is long. */
const remembered = <Answer>(ask: (at: string) => Answer): ((at: string) => Answer) => {
  const answers = MutableHashMap.empty<string, Answer>()
  return (at) =>
    MutableHashMap.get(answers, at).pipe(
      O.getOrElse(() => {
        const answer = ask(at)
        MutableHashMap.set(answers, at, answer)
        return answer
      })
    )
}

/**
 * Make the reader of a session's lines for one list of owners.
 *
 * **Details**
 *
 * It takes whole lines of one file, and whether the file is the session's own transcript. Only there does a person type:
 * a sub-agent's file begins with what an agent asked of it.
 *
 * @see {@link signsOf} for what is made of its answer
 * @category constructors
 */
export const makeShownIn = Effect.fn("makeShownIn")(function* (input: {
  readonly list: OwnerList
  readonly home: string
}): Effect.fn.Return<(part: { readonly lines: string; readonly isMain: boolean }) => Shown, never, Path.Path> {
  const path = yield* Path.Path
  const { list, home } = input
  const ofPath = remembered(OwnerList.ofPath(list))
  const ofServer = OwnerList.ofServer(list)
  const names = A.map(
    A.flatMap(list.listed, (entry) => entry.names),
    inWords
  )
  const isNamed = (words: string): boolean => {
    const text = inWords(words)
    return A.some(names, (name) => Str.includes(name)(text))
  }
  const isOfClient = (at: string): boolean => ofPath(at).pipe(O.flatMap(clientOf), O.isSome)
  const isSharedTool = remembered(OwnerList.isSharedTool(list))
  const foldersOf = A.flatMap(({ folders }: ListedOwner) => folders)
  const written = makeWrittenPaths({
    path,
    home,
    folders: [...foldersOf(list.listed), ...list.sharedTools],
    clients: foldersOf(A.filter(list.listed, ({ owner }) => O.isSome(clientOf(owner)))),
    isListed: (at) => O.isSome(ofPath(at)) || isSharedTool(at),
    isClients: isOfClient
  })
  const isSharedServer = OwnerList.isSharedServer(list)
  const isShared = (server: string): boolean =>
    isSharedServer(server) || (numbered.test(server) && O.isNone(ofServer(server)))
  /** What a person typed in a line: whether it names a client for certain or perhaps, and the paths in it. */
  const typedIn = (line: SignLine) =>
    A.map(SignLine.typed(line), (words) => {
      const { paths, isUnclear } = written.inText({ text: words, from: folderOf(line) })
      return { paths, namesClient: isNamed(words) || isUnclear || A.some(paths, isOfClient) }
    })

  return ({ lines, isMain }) => {
    const values = pipe(
      Str.split(lines, "\n"),
      A.filter((line) => Str.isNonEmpty(Str.trim(line)) && !A.some(repeats, (start) => Str.startsWith(start)(line))),
      A.map((line) => UnknownValue.FromJson.decodeUnknownOption(line))
    )
    // A record of another kind shows nothing. One of a known kind that does not decode is unread, as broken JSON is.
    const judged = A.map(
      A.filter(values, (value) => O.isNone(value) || isJudged(value.value)),
      O.flatMap(SignLine.decodeUnknownOption)
    )
    const read = A.getSomes(judged)
    const folders = A.filterMap(
      read,
      Filter.fromPredicateOption(({ cwd }) => cwd)
    )
    const given = A.flatMap(read, (line) =>
      A.map(SignLine.opening(line), (value) => written.inInput({ value, from: folderOf(line) }))
    )
    const paths = distinct(A.flatMap(given, (one) => one.paths))
    const typed = isMain ? A.flatMap(read, typedIn) : []
    const servers = A.dedupe(A.flatMap(read, SignLine.servers))
    const links = A.filter(
      A.flatMap(read, ({ sessions }) => sessions),
      ({ via }) => via !== cleared
    )
    const same = A.filter(links, ({ via }) => SameThread.is(via))
    const started = A.filter(links, ({ via }) => !SameThread.is(via))
    return Shown.make({
      ran: A.map(R.toEntries(A.groupBy(folders, (folder) => folder)), ([folder, ran]) => ({
        folder,
        lines: ran.length
      })),
      clients: A.dedupe(
        A.filterMap(
          A.appendAll(A.map(paths, ofPath), A.map(servers, ofServer)),
          Filter.fromPredicateOption(O.flatMap(clientOf))
        )
      ),
      opened: A.filter(paths, (one) => !isSharedTool(one)),
      named: A.filter(distinct(A.flatMap(typed, ({ paths }) => paths)), (one) => !isSharedTool(one)),
      doubts: A.getSomes([
        A.some(started, ({ id }) => O.isNone(id)) ? O.some(Doubt.Enum.StarterUnknown) : O.none(),
        A.some(same, ({ id }) => O.isNone(id)) ? O.some(Doubt.Enum.HalfMissing) : O.none(),
        A.some(servers, isShared) ? O.some(Doubt.Enum.SharedServer) : O.none(),
        A.some(given, ({ isUnclear }) => isUnclear) ? O.some(Doubt.Enum.FolderUnclear) : O.none(),
        A.some(typed, ({ namesClient }) => namesClient) ? O.some(Doubt.Enum.ClientNamed) : O.none()
      ]),
      sameThreadAs: A.dedupe([...idsOf(same), ...A.flatMap(read, SignLine.copyOf)]),
      goesOnIn: A.dedupe(
        A.filterMap(
          read,
          Filter.fromPredicateOption(({ continuedInSessionId }) => continuedInSessionId)
        )
      ),
      startedBy: A.dedupe(idsOf(started)),
      // A sub-agent's file can be summarized too, and its marks say nothing about its parent's.
      compactions: A.filter(A.filterMap(read, Filter.fromPredicateOption(SignLine.compaction)), () => isMain),
      told: A.flatMap(read, SignLine.told),
      unread: judged.length - read.length
    })
  }
})

/** A transcript's line, where it holds what was said. */
const spokenLine = (line: string): O.Option<SignLine> =>
  A.some(spoken, (kind) => Str.includes(kind)(line))
    ? pipe(
        UnknownValue.FromJson.decodeUnknownOption(line),
        O.flatMap(SignLine.decodeUnknownOption),
        O.filter(({ type }) => Spoken.is(type))
      )
    : O.none()

/**
 * How a session's own transcript begins
 *
 * @see {@link beginningOf} for the lines it is read from
 * @category models
 */
export interface Beginning {
  /** When its first message was written, or the summary that a later half begins with. */
  readonly at: O.Option<DateTime.Utc>
  /** Whether the harness's summary stands before any message, so that what came before is in another file. */
  readonly isLaterHalf: boolean
  /** The mark of the compaction it begins at. */
  readonly compaction: O.Option<string>
  /** Nothing for a later half. The first message in one stands in the middle of its thread. */
  readonly opening: O.Option<Opening>
}

/**
 * Read how a transcript begins, or nothing where these lines hold no message.
 *
 * **Details**
 *
 * One in which the harness's summary stands before any message is a later half. Without the file that holds the first
 * one, nobody knows whose files the thread opened. Any other begins with the words that started the thread. What the
 * harness or an agent wrote before them does not show how it began.
 *
 * @category getters
 */
export const beginningOf = (lines: string): O.Option<Beginning> =>
  A.findFirst(Str.split(lines, "\n"), (line) => O.flatMap(spokenLine(line), SignLine.beginning))

/**
 * Whose a folder is, by the list and by the remotes of its repository, and the repositories that could not be read
 *
 * @category models
 */
export interface FolderOwners {
  readonly owners: ReadonlyArray<Owner>
  readonly unread: ReadonlyArray<string>
}

/** Lines that ran in a folder, by whose it is. A folder that is private by any sign is private. */
const ranIn = ({ owners, lines }: { readonly owners: ReadonlyArray<Owner>; readonly lines: number }) => {
  const none = { mine: 0, listedPrivate: 0, elsewhere: 0 }
  if (A.some(owners, Owner.guards.Private)) return { ...none, listedPrivate: lines }
  if (A.some(owners, Owner.guards.Mine)) return { ...none, mine: lines }
  return A.isReadonlyArrayEmpty(owners) ? { ...none, elsewhere: lines } : none
}

/**
 * What a session shows about its owner, once each folder it ran in and each file it was given is looked up.
 *
 * **Details**
 *
 * A folder can have several owners: the one it is listed for, and those of its repository's remotes. A client among them
 * is a sign of that client. A file it was given is a sign of a client only, never of the person or of what is private. A
 * path that a person typed only makes the owner uncertain, because nobody opened it.
 *
 * @see {@link OwnerSigns} for what a thread is placed by
 * @category converting
 */
export const signsOf =
  (look: (at: string) => FolderOwners) =>
  (shown: Shown): OwnerSigns => {
    const ran = A.map(shown.ran, ({ folder, lines }) => ({ ...look(folder), lines }))
    const seen: ReadonlyArray<FolderOwners> = [...ran, ...A.map(shown.opened, look)]
    const typed = A.map(shown.named, look)
    const isWhole =
      shown.unread === 0 && A.every(A.appendAll(seen, typed), ({ unread }) => A.isReadonlyArrayEmpty(unread))
    const clientsAmong = (found: ReadonlyArray<FolderOwners>) =>
      A.filterMap(
        A.flatMap(found, ({ owners }) => owners),
        Filter.fromPredicateOption(clientOf)
      )
    return OwnerSigns.sum([
      OwnerSigns.make({
        clients: A.dedupe([...shown.clients, ...clientsAmong(seen)]),
        doubts: [
          ...shown.doubts,
          ...(A.isReadonlyArrayNonEmpty(clientsAmong(typed)) ? [Doubt.Enum.ClientNamed] : []),
          ...(isWhole ? [] : [Doubt.Enum.PartUnread])
        ]
      }),
      ...A.map(ran, (one) => OwnerSigns.make({ ran: ranIn(one) }))
    ])
  }

/**
 * A remote's address as the list of owners writes it, `host/owner/name` in lower case.
 *
 * **Example** (Reading the two ways one repository is written)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { remoteName } from "./ThreadSigns.rules.ts"
 *
 * remoteName("git@git.example:Owner/Name.git") // => O.some("git.example/owner/name")
 * remoteName("https://git.example/owner/name") // => O.some("git.example/owner/name")
 * ```
 *
 * @category converting
 */
export const remoteName = (address: string): O.Option<string> =>
  pipe(
    O.fromNullishOr(/^(?:[a-z+]+:\/\/)?(?:[^@/]+@)?([^:/]+)(?::\d+(?=\/))?[:/]+(.+?)(?:\.git)?\/*$/i.exec(address)),
    O.map(([, host, name]) => Str.toLowerCase(`${host}/${name}`))
  )
