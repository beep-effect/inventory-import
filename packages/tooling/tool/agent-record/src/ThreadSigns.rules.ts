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
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { ClientName, Owner, OwnerList } from "@beep/agent-record-model/Owner"
import { Doubt, OwnerSigns } from "@beep/agent-record-model/Placement"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { UnknownValue } from "@beep/schema/Wire"

import { $I } from "./internal/identity.ts"

const flag = S.Boolean.pipe(S.withDecodingDefaultTypeKey(Effect.succeed(false)))
const text = S.OptionFromOptionalKey(S.String)

// literal-case: Claude Code writes these transcript record types.
const LineKind = LiteralKit(["user", "assistant", "system", "progress", "attachment", "derived-from", "continued-in"])

/** A session this one was made from, and how. */
class SessionLink extends S.Opaque<SessionLink, { readonly brand: unique symbol }>()(
  S.Struct({ id: S.NonEmptyString, via: S.String }).pipe(
    $I.annotate("SessionLink", { description: "A session this one was made from, and how" })
  )
) {}

/** The ways in which a new session holds what the other one said. Every other way starts a thread of its own. */
// literal-case: Claude Code writes these words for how a session was made from another.
const SameThread = LiteralKit(["fork", "branch", "compact", "resume"])

/** One block of a message: words, or the use of a tool. */
class MessageBlock extends S.Opaque<MessageBlock, { readonly brand: unique symbol }>()(
  S.Struct({ type: text, text, name: text, input: S.OptionFromOptionalKey(S.Unknown) }).pipe(
    $I.annotate("MessageBlock", { description: "One block of a message: words, or the use of a tool" })
  )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(MessageBlock)

  /** The blocks of a message, whose content may be one plain text. */
  static readonly allIn = (content: unknown): ReadonlyArray<MessageBlock> =>
    P.isString(content)
      ? [MessageBlock.make({ type: O.some("text"), text: O.some(content), name: O.none(), input: O.none() })]
      : A.isArray(content)
        ? A.filterMap(content, Filter.fromPredicateOption(MessageBlock.decodeUnknownOption))
        : []

  static readonly isToolUse = (self: MessageBlock): boolean => O.exists(self.type, Str.endsWith("tool_use"))
}

/** The beginnings of what the harness or another agent wrote where a person's words would stand. */
const machineWords = [
  "[T3 Code:",
  "<system-reminder>",
  "<task-notification>",
  "<local-command-",
  "Delegated task node:",
  "Context handoff ("
]

/** The keys of one transcript line that show whose thread it is. */
class SignLine extends S.Opaque<SignLine, { readonly brand: unique symbol }>()(
  S.Struct({
    type: LineKind,
    cwd: text,
    isMeta: flag,
    isCompactSummary: flag,
    isSidechain: flag,
    forkedFrom: S.OptionFromOptionalKey(S.Struct({ sessionId: S.NonEmptyString })),
    sessions: SessionLink.pipe(S.Array, S.withDecodingDefaultTypeKey(Effect.succeed([]))),
    continuedInSessionId: S.OptionFromOptionalKey(S.NonEmptyString),
    message: S.OptionFromOptionalKey(S.Struct({ content: S.OptionFromOptionalKey(S.Unknown) })),
    attachment: S.OptionFromOptionalKey(
      S.Struct({ type: text, commandMode: text, isMeta: flag, prompt: S.OptionFromOptionalKey(S.Unknown) })
    )
  }).pipe($I.annotate("SignLine", { description: "The keys of a transcript line that show whose thread it is" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(SignLine)

  /** The blocks of its message. */
  static readonly blocks = ({ message }: SignLine): ReadonlyArray<MessageBlock> =>
    O.match(
      O.flatMap(message, ({ content }) => content),
      { onNone: () => [], onSome: MessageBlock.allIn }
    )

  /** The words that a person typed, as far as the line itself tells. */
  static readonly typed = (self: SignLine): ReadonlyArray<string> => {
    if (self.isMeta || self.isCompactSummary || self.isSidechain) return []
    const queued = pipe(
      self.attachment,
      O.filter(
        ({ type, commandMode, isMeta }) =>
          O.contains(type, "queued_command") && O.contains(commandMode, "prompt") && !isMeta
      ),
      O.flatMap(({ prompt }) => prompt),
      O.match({ onNone: () => [], onSome: MessageBlock.allIn })
    )
    return pipe(
      LineKind.is.user(self.type) ? SignLine.blocks(self) : queued,
      A.filterMap(Filter.fromPredicateOption(({ text }) => text)),
      A.filter((words) => !A.some(machineWords, (start) => Str.startsWith(start)(Str.trimStart(words))))
    )
  }
}

/** Whether a line is of a kind that can show anything. */
const isJudged = (value: unknown): boolean => P.hasProperty(value, "type") && LineKind.is(value.type)

/** How the harness's own request records begin. They repeat what other lines hold, and most of a file is them. */
const repeats = [`{"type":"api-request`, `{"type":"data-flow`, `{"type":"call-started"`]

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
      S.annotateKey({ description: "The clients whose files or servers a tool was given" })
    ),
    doubts: S.Array(Doubt).pipe(S.annotateKey({ description: "What makes its owner uncertain" })),
    sameThreadAs: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Sessions it is a copy or the continuation of" })
    ),
    startedBy: S.Array(S.NonEmptyString).pipe(S.annotateKey({ description: "Sessions that started it" })),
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
      doubts: A.dedupe(A.flatMap(several, ({ doubts }) => doubts)),
      sameThreadAs: A.dedupe(A.flatMap(several, ({ sameThreadAs }) => sameThreadAs)),
      startedBy: A.dedupe(A.flatMap(several, ({ startedBy }) => startedBy)),
      unread: Num.sumAll(A.map(several, ({ unread }) => unread))
    })

  /** Nothing but the doubt, for a file that could not be read. */
  static readonly unread: Shown = Shown.make({
    ran: [],
    clients: [],
    doubts: [Doubt.Enum.PartUnread],
    sameThreadAs: [],
    startedBy: [],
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
    readonly doubts: ReadonlyArray<Doubt.Encoded>
    readonly sameThreadAs: ReadonlyArray<string>
    readonly startedBy: ReadonlyArray<string>
    readonly unread: number
  }
}

/** The keys of a tool's input that hold what is written or asked, where a path is a word and not a file opened. */
const prose = HashSet.make(
  "body",
  "content",
  "description",
  "goal",
  "html",
  "instructions",
  "markdown",
  "message",
  "new_source",
  "new_str",
  "new_string",
  "old_str",
  "old_string",
  "plan",
  "prompt",
  "script",
  "summary",
  "text",
  "title"
)

/** The strings of a tool's input, wherever they stand in it, without its prose. */
const given = (input: unknown): ReadonlyArray<string> => {
  if (P.isString(input)) return [input]
  if (A.isArray(input)) return A.flatMap(input, given)
  return P.isObject(input)
    ? A.flatMap(R.toEntries(input), ([key, value]) => (HashSet.has(prose, key) ? [] : given(value)))
    : []
}

const pathInText = /(?<=^|[\s"'`=:([{,<>|;&@])(?:~|\$HOME|\$\{HOME\}|\.{1,2})?\/[^\s"'`<>|;&(){}[\],*?$\\:!#]+/g
const wholePath = /^(?:~|\/)[^\n]*$/

/** The paths a string holds. One that is a path from end to end is taken whole too, for a folder with a space. */
const pathsIn = (words: string): ReadonlyArray<string> =>
  Str.includes("/")(words)
    ? A.appendAll(
        A.map(A.fromIterable(Str.matchAll(pathInText)(words)), ([path]) => path),
        wholePath.test(words) ? [words] : []
      )
    : []

/** A text as its words alone, in lower case with one space around each, so a name is found whole or not at all. */
const inWords = (words: string): string =>
  ` ${pipe(words, Str.toLowerCase, Str.replace(/[^\p{L}\p{N}]+/gu, " "), Str.trim)} `

/** The server a tool's name begins with, as `mcp__<server>__<tool>` holds it. */
const serverOf = (tool: string): O.Option<string> => O.fromNullishOr(/^mcp__(.+?)__/.exec(tool)?.[1])

/** A connector known by a number alone. It changes when the connector is added again, so no list can keep up with it. */
const numbered = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/

const clientOf: (owner: Owner) => O.Option<ClientName> = Owner.match({
  Mine: () => O.none(),
  Client: ({ name }) => O.some(name),
  Private: () => O.none()
})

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
  const ofPath = OwnerList.ofPath(list)
  const ofServer = OwnerList.ofServer(list)
  const names = A.map(
    A.flatMap(list.listed, (entry) => entry.names),
    inWords
  )
  const isNamed = (words: string): boolean => {
    const text = inWords(words)
    return A.some(names, (name) => Str.includes(name)(text))
  }
  const inHome = Str.replace(/^(?:~|\$HOME|\$\{HOME\})(?=\/|$)/, home)

  const clientsGiven =
    (from: string) =>
    (tool: MessageBlock): ReadonlyArray<ClientName> =>
      pipe(
        O.match(tool.input, { onNone: () => [], onSome: given }),
        A.flatMap(pathsIn),
        A.map((written) => ofPath(path.resolve(from, inHome(written)))),
        A.append(tool.name.pipe(O.flatMap(serverOf), O.flatMap(ofServer))),
        A.filterMap(Filter.fromPredicateOption(O.flatMap(clientOf)))
      )
  const isShared = (tool: MessageBlock): boolean =>
    O.exists(
      tool.name.pipe(O.flatMap(serverOf)),
      (server) => A.contains(list.sharedServers, server) || (numbered.test(server) && O.isNone(ofServer(server)))
    )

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
    const uses = A.map(read, (line) => ({ line, tools: A.filter(SignLine.blocks(line), MessageBlock.isToolUse) }))
    const folders = A.filterMap(
      read,
      Filter.fromPredicateOption(({ cwd }) => cwd)
    )
    const links = A.flatMap(read, ({ sessions }) => sessions)
    const same = A.filter(links, ({ via }) => SameThread.is(via))
    return Shown.make({
      ran: A.map(R.toEntries(A.groupBy(folders, (folder) => folder)), ([folder, ran]) => ({
        folder,
        lines: ran.length
      })),
      clients: A.dedupe(
        A.flatMap(uses, ({ line, tools }) => A.flatMap(tools, clientsGiven(O.getOrElse(line.cwd, () => "/"))))
      ),
      doubts: A.getSomes([
        A.some(uses, ({ tools }) => A.some(tools, isShared)) ? O.some(Doubt.Enum.SharedServer) : O.none(),
        isMain && A.some(read, (line) => A.some(SignLine.typed(line), isNamed))
          ? O.some(Doubt.Enum.ClientNamed)
          : O.none()
      ]),
      sameThreadAs: A.dedupe(
        A.appendAll(
          A.map(same, ({ id }) => id),
          A.getSomes(
            A.flatMap(read, ({ forkedFrom, continuedInSessionId }) => [
              O.map(forkedFrom, ({ sessionId }) => sessionId),
              continuedInSessionId
            ])
          )
        )
      ),
      startedBy: A.dedupe(
        A.map(
          A.filter(links, ({ via }) => !SameThread.is(via)),
          ({ id }) => id
        )
      ),
      unread: judged.length - read.length
    })
  }
})

/**
 * What a session shows about its owner, once each folder it ran in is looked up.
 *
 * **Details**
 *
 * A folder can have several owners: the one it is listed for, and those of its repository's remotes. A client among them
 * is a sign of that client. Otherwise the first one says whose folder its lines ran in.
 *
 * @see {@link OwnerSigns} for what a thread is placed by
 * @category converting
 */
export const signsOf =
  (ownersOf: (folder: string) => ReadonlyArray<Owner>) =>
  (shown: Shown): OwnerSigns =>
    OwnerSigns.sum(
      A.prepend(
        A.map(shown.ran, ({ folder, lines }) => {
          const owners = ownersOf(folder)
          const ran = { mine: 0, listedPrivate: 0, elsewhere: 0 }
          return OwnerSigns.make({
            clients: A.getSomes(A.map(owners, clientOf)),
            ran: O.match(A.head(owners), {
              onNone: () => ({ ...ran, elsewhere: lines }),
              onSome: Owner.match({
                Mine: () => ({ ...ran, mine: lines }),
                Client: () => ran,
                Private: () => ({ ...ran, listedPrivate: lines })
              })
            })
          })
        }),
        OwnerSigns.make({
          clients: shown.clients,
          doubts: shown.unread > 0 ? A.append(shown.doubts, Doubt.Enum.PartUnread) : shown.doubts
        })
      )
    )

/**
 * A remote's address as the list of owners writes it, `host/owner/name` in lower case.
 *
 * **Example** (Reading the two ways one repository is written)
 *
 * ```ts
 * import { remoteName } from "./ThreadSigns.rules.ts"
 *
 * remoteName("git@git.example:Owner/Name.git") // => Option.some("git.example/owner/name")
 * remoteName("https://git.example/owner/name") // => Option.some("git.example/owner/name")
 * ```
 *
 * @category converting
 */
export const remoteName = (address: string): O.Option<string> =>
  pipe(
    O.fromNullishOr(/^(?:[a-z+]+:\/\/)?(?:[^@/]+@)?([^:/]+)(?::\d+(?=\/))?[:/]+(.+?)(?:\.git)?\/*$/i.exec(address)),
    O.map(([, host, name]) => Str.toLowerCase(`${host}/${name}`))
  )
