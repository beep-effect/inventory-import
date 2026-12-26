/**
 * The footer's rules, pure: how a footer is rendered, found in a body, read back from its JSON twin, spliced in and
 * merged with the session stamping it.
 *
 * **Details**
 *
 * Must not break: the footer sits after the body and its attribution line, between two markers on lines of their
 * own; text another tool adds after the end marker (CodeRabbit's summary) is kept; nothing in a title can close the
 * hidden comment, start a mention or a cross-reference, or break the list; and a stamp with nothing new changes not
 * one character, so the command makes no write.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual, identity, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import {
  Footer,
  Harness,
  NamedPlace,
  Packet,
  PacketFromPath,
  PrNumber,
  Role,
  Session,
  SessionFacts,
  SessionHelper,
  footerWord
} from "./Provenance.schema.ts"

/**
 * The line that opens the footer.
 *
 * @category constants
 */
export const START_MARKER = "<!-- pr-provenance:start -->"
/**
 * The line that closes the footer.
 *
 * @category constants
 */
export const END_MARKER = "<!-- pr-provenance:end -->"
const TWIN_OPEN = "<!-- pr-provenance\n"
const TWIN_CLOSE = "\n-->"
const RULE = "---\n\n"

/**
 * How many sessions the visible list shows; the rest are counted, and all stay in the twin.
 *
 * @category constants
 */
export const VISIBLE_SESSIONS = 6

/** The twin's JSON with `<`, `>` and `&` as unicode escapes, so no text inside it can close the comment. */
const commentSafe = (json: string): string =>
  pipe(json, Str.replace(/&/g, "\\u0026"), Str.replace(/</g, "\\u003c"), Str.replace(/>/g, "\\u003e"))

/**
 * The footer's JSON twin as it sits in the comment: JSON laid out two spaces deep, written with `<`, `>` and `&` as
 * unicode escapes, which JSON reads back as the characters.
 */
const FooterTwin = S.String.pipe(
  S.decodeTo(S.String, SchemaTransformation.transform({ decode: identity, encode: commentSafe })),
  S.decodeTo(S.fromJsonString(Footer, { space: 2 })),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)

/**
 * A body as GitHub may hand it back after an edit in the browser: one kind of line ending.
 *
 * @category converting
 */
export const normalised = (body: string): string => Str.replace(/\r\n?/g, "\n")(body)

const entities: R.ReadonlyRecord<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
  "`": "&#96;",
  "\\": "&#92;",
  "*": "&#42;",
  _: "&#95;",
  "[": "&#91;",
  "]": "&#93;",
  "|": "&#124;",
  "~": "&#126;",
  // An empty comment after `@` and `#` keeps GitHub from reading a mention or an issue reference in a title.
  "@": "@<!-- -->",
  "#": "#<!-- -->"
}

/** Each character `table` names replaced by its entity, the rest kept. */
const escapedWith =
  (table: R.ReadonlyRecord<string, string>) =>
  (text: string): string =>
    A.join(
      A.map(A.fromIterable(text), (character) => O.getOrElse(R.get(table, character), () => character)),
      ""
    )

/**
 * A title as text inside the visible list: every character that HTML or Markdown would read as markup is an entity,
 * and `@` and `#` cannot start a mention or a reference.
 *
 * @category formatting
 */
export const inlineText = (text: string): string => escapedWith(entities)(text)

/** A name in code: backticks, or `<code>` with its text escaped when the name holds a backtick. */
const code = (text: string): string =>
  Str.includes("`")(text)
    ? `<code>${escapedWith(R.filter(entities, (_, key) => Str.includes(key)("&<>\"'`")))(text)}</code>`
    : `\`${text}\``

const entrypoints: R.ReadonlyRecord<string, string> = {
  "t3-code": "t3",
  "claude-desktop": "desktop",
  "claude-vscode": "vscode",
  "codex-tui": "tui",
  "codex-exec": "exec",
  "codex-app": "app"
}

const entrypointText = (entrypoint: string): string => O.getOrElse(R.get(entrypoints, entrypoint), () => entrypoint)

/**
 * The bold title of a line: the T3 thread's, else the harness's own name, else "untitled".
 *
 * @category getters
 */
export const headline = (session: Pick<SessionFacts, "threadTitle" | "sessionName">): string =>
  session.threadTitle.pipe(
    O.orElse(() => session.sessionName),
    O.getOrElse(() => "untitled")
  )

/** The helper as a line names it: its title, else that it is a T3 thread. */
const helperText = (helper: SessionHelper): string =>
  O.match(helper.title, { onNone: () => "helper T3 thread", onSome: (title) => `helper "${inlineText(title)}"` })

/** A session's two lines in the visible list: the title in bold, then what ran it and its part. */
const sessionItem = (session: Session): ReadonlyArray<string> => {
  const title = headline(session)
  const parts = A.getSomes([
    O.map(session.threadId, () => "T3 thread"),
    O.map(session.helper, helperText),
    pipe(
      session.sessionName,
      O.filter((name) => name !== title),
      O.map((name) => `${Harness.harnessOwnName(session.harness)} "${inlineText(name)}"`)
    ),
    O.some(
      `${code(Harness.harnessWords(session.harness))} (${session.entrypoint.pipe(footerWord, entrypointText, inlineText)})`
    ),
    O.some(session.model.pipe(footerWord, code)),
    O.some(Role.roleWords(session.role))
  ])
  // The backslash is a hard line break: GitHub shows the second line under the title, inside the same item.
  return [`  - **${inlineText(title)}**\\`, `    ${A.join(parts, " · ")}`]
}

const packetText = (packet: Packet): string => `${packet.root}/${packet.slug}`

/**
 * The footer's visible part, from `## Provenance` to the last session, without the twin.
 *
 * @category formatting
 */
export const visibleLines = (footer: Footer): ReadonlyArray<string> => {
  const shown = A.take(footer.sessions, VISIBLE_SESSIONS)
  const hidden = A.length(footer.sessions) - A.length(shown)
  return [
    "## Provenance",
    "",
    `- Workspace: ${footer.workspace.pipe(footerWord, code)}`,
    `- Branch: ${footer.branch.pipe(footerWord, code)}`,
    ...(A.isReadonlyArrayNonEmpty(footer.packets)
      ? [
          `- Packets: ${A.join(
            A.map(footer.packets, (packet) => code(packetText(packet))),
            ", "
          )}`
        ]
      : []),
    "- Sessions (newest first):",
    ...A.flatMap(shown, sessionItem),
    ...(hidden > 0 ? [`  - and ${hidden} more`] : [])
  ]
}

/**
 * The whole footer: a rule, the start marker, the visible list, the JSON twin in a comment and the end marker, ending
 * with a line break.
 *
 * @category formatting
 */
export const renderFooter = Effect.fn("Provenance.renderFooter")(function* (
  footer: Footer
): Effect.fn.Return<string, S.SchemaError> {
  const twin = yield* FooterTwin.encodeEffect(footer)
  return `${RULE}${START_MARKER}\n${A.join(visibleLines(footer), "\n")}\n\n${TWIN_OPEN}${twin}${TWIN_CLOSE}\n${END_MARKER}\n`
})

/** Where a footer sits in a body: the text before it, its twin's text, and the text after its end marker. */
class FooterPlace extends S.Opaque<FooterPlace, { readonly brand: unique symbol }>()(
  S.Struct({
    before: S.String.pipe(S.annotateKey({ description: "Body text before the start marker" })),
    twin: S.Option(S.String).pipe(S.annotateKey({ description: "The JSON twin when found" })),
    after: S.String.pipe(S.annotateKey({ description: "Body text after the end marker" }))
  }).pipe($I.annotate("FooterPlace", { description: "The parts of a pull request body around its footer" }))
) {}

/** Every offset at which `marker` stands alone on its line. */
const markerLines: {
  (marker: string): (body: string) => ReadonlyArray<number>
  (body: string, marker: string): ReadonlyArray<number>
} = dual(2, (body: string, marker: string): ReadonlyArray<number> =>
  A.filterMap(
    A.fromIterable(Str.matchAll(new RegExp(`(^|\\n)${marker}(?=\\n|$)`, "g"))(body)),
    Filter.fromPredicateOption((found) =>
      O.map(O.fromUndefinedOr(found.index), (index) => index + Str.length(`${found[1]}`))
    )
  )
)

/**
 * The footer in a body, if it has one: the last start marker on a line of its own and the first end marker after it.
 * A marker quoted inside a sentence or a code span is not on its own line and is not read.
 *
 * @category getters
 */
export const findFooter = (raw: string): O.Option<FooterPlace> => {
  const body = normalised(raw)
  return O.flatMap(A.last(markerLines(body, START_MARKER)), (start) =>
    O.map(
      A.findFirst(markerLines(body, END_MARKER), (end) => end > start),
      (end): FooterPlace => {
        const prefix = Str.slice(0, start)(body)
        const before = Str.endsWith(RULE)(prefix) ? Str.slice(0, start - Str.length(RULE))(body) : prefix
        const afterMarker = Str.slice(end + Str.length(END_MARKER))(body)
        const inside = Str.slice(start, end)(body)
        const twin = O.flatMap(Str.indexOf(TWIN_OPEN)(inside), (open) => {
          const rest = Str.slice(open + Str.length(TWIN_OPEN))(inside)
          return O.map(Str.lastIndexOf(TWIN_CLOSE)(rest), (close) => Str.slice(0, close)(rest))
        })
        return FooterPlace.make({
          before,
          twin,
          after: Str.startsWith("\n")(afterMarker) ? Str.slice(1)(afterMarker) : afterMarker
        })
      }
    )
  )
}

/**
 * The footer's value from its JSON twin; none when there is no footer, no twin, or a twin that does not decode.
 *
 * @category converting
 */
export const readTwin = (place: FooterPlace): O.Option<Footer> => O.flatMap(place.twin, FooterTwin.decodeUnknownOption)

/**
 * A body with its footer taken out: the text before it, then whatever followed the end marker.
 *
 * @category combinators
 */
export const withoutFooter = (raw: string): string =>
  O.match(findFooter(raw), {
    onNone: () => Str.trimEnd(normalised(raw)),
    onSome: (place) =>
      `${Str.trimEnd(place.before)}${Str.isEmpty(Str.trim(place.after)) ? "" : `\n\n${Str.trimStart(place.after)}`}`
  })

/** The body's text, a blank line, the footer, then the text that followed the old footer's end marker. */
const assembled: {
  (rendered: string, after: string): (text: string) => string
  (text: string, rendered: string, after: string): string
} = dual(
  3,
  (text: string, rendered: string, after: string): string =>
    `${Str.isEmpty(Str.trimEnd(text)) ? "" : `${Str.trimEnd(text)}\n\n`}${rendered}${after}`
)

/**
 * `rendered` in place of the body's footer, or after the body when it has none. The text after an existing end marker
 * is kept as it was.
 *
 * @category combinators
 */
export const spliceFooter: {
  /**
   * Data-last. Writing a receipt into an empty body.
   *
   * **Example** (Writing a receipt into an empty body)
   *
   * ```ts
   * import { spliceFooter } from "./Provenance.rules.ts"
   *
   * spliceFooter("Session receipt")("") // => "Session receipt"
   * ```
   */
  (rendered: string): (self: string) => string
  /**
   * Data-first. Separating provenance from the pull request body.
   *
   * **Example** (Separating provenance from the pull request body)
   *
   * ```ts
   * import { spliceFooter } from "./Provenance.rules.ts"
   *
   * spliceFooter("Change summary", "Session receipt") // => "Change summary\n\nSession receipt"
   * ```
   */
  (self: string, rendered: string): string
} = dual(2, (self: string, rendered: string): string =>
  O.match(findFooter(self), {
    onNone: () => assembled(normalised(self), rendered, ""),
    onSome: (place) => assembled(place.before, rendered, place.after)
  })
)

/**
 * The packets a branch's changed paths touch: each goal's or exploration's folder a path falls under, once, in order.
 *
 * @category getters
 */
export const packetsOf = (paths: ReadonlyArray<string>): ReadonlyArray<Packet> =>
  pipe(
    A.filterMap(
      paths,
      Filter.fromPredicateOption((path) => PacketFromPath.decodeOption(path))
    ),
    A.dedupeWith(Packet.equivalence),
    A.sort(Order.mapInput(Order.String, packetText))
  )

/** The key a line is found by: its T3 thread, else its harness's session; a session with neither has none. */
const keyOf = (facts: { readonly threadId: O.Option<string>; readonly sessionId: O.Option<string> }) =>
  facts.threadId.pipe(
    O.map((id) => `t3:${id}`),
    O.orElse(() => O.map(facts.sessionId, (id) => `session:${id}`))
  )

/** What a stamp knows besides the live body. */
class StampContext extends S.Opaque<StampContext, { readonly brand: unique symbol }>()(
  S.Struct({
    pr: S.Option(PrNumber).pipe(S.annotateKey({ description: "The pull request number when known" })),
    branch: S.Option(NamedPlace).pipe(S.annotateKey({ description: "The working branch, when it has a name" })),
    workspace: S.Option(NamedPlace).pipe(
      S.annotateKey({ description: "The workspace being stamped, when it has a name" })
    ),
    packets: Packet.pipe(
      S.Array,
      S.Option,
      S.annotateKey({ description: "Packets read from the diff, absent if unreadable" })
    ),
    facts: SessionFacts,
    role: Role.pipe(S.annotateKey({ description: "The acting session’s role" })),
    titles: S.Boolean.pipe(S.annotateKey({ description: "Whether titles are published" })),
    now: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the stamp was made" }))
  }).pipe($I.annotate("StampContext", { description: "The session and branch context of a provenance stamp" }))
) {}

/** A line with its titles taken out, for a clone that publishes none. */
const untitled = (session: Session): Session =>
  Session.make(
    Struct.assign(session, {
      threadTitle: O.none(),
      sessionName: O.none(),
      helper: O.map(session.helper, (helper) => SessionHelper.make({ threadId: helper.threadId, title: O.none() }))
    })
  )

/** Whether a line named by its thread alone is the helper of the other: a stamp that could not look its root up. */
const isHelperOf = (pair: {
  readonly alone: Pick<Session, "threadId" | "helper">
  readonly helped: Pick<Session, "threadId" | "helper">
}): boolean =>
  O.isNone(pair.alone.helper) &&
  O.exists(pair.helped.helper, (helper) => O.contains(pair.alone.threadId, helper.threadId))

/** The helper after a stamp: this stamp's, with the title already known for the same thread, else the one before. */
const helperAfter = (stamp: {
  readonly found: O.Option<SessionHelper>
  readonly old: O.Option<SessionHelper>
}): O.Option<SessionHelper> =>
  O.match(stamp.found, {
    onNone: () => stamp.old,
    onSome: (found) => {
      const known = O.filter(stamp.old, (old) => old.threadId === found.threadId)
      return O.some(
        SessionHelper.make({
          threadId: found.threadId,
          title: O.orElse(found.title, () => O.flatMap(known, (old) => old.title))
        })
      )
    }
  })

/**
 * The footer after a stamp: the existing one's sessions with the current session added newest first, or its line
 * refreshed (titles, name, model and entrypoint where this stamp found them; `opened` is never turned back into
 * `pushed`). A stamp from the root thread itself keeps the helper already named. A helper whose root one stamp could not
 * look up is one line with the stamp that knew it, and the line keeps the root. A line that did not change keeps its
 * place and its time, so a stamp with nothing new changes nothing.
 *
 * @category constructors
 */
export const merged: {
  /**
   * Data-last. Recording the first session to open the pull request.
   *
   * **Example** (Recording the first session to open the pull request)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   * import { merged, stampContext } from "./Provenance.rules.ts"
   * import { SessionFacts } from "./Provenance.schema.ts"
   *
   * const facts = SessionFacts.make({
   *   threadId: O.some("review"), sessionId: O.none(), threadTitle: O.none(), sessionName: O.none(),
   *   harness: "ClaudeCode", entrypoint: O.none(), model: O.none()
   * })
   * const opened = stampContext({
   *   facts, pr: O.some(7), branch: O.none(), workspace: O.none(), packets: O.none(),
   *   role: "Opened", titles: true, now: DateTime.makeUnsafe(0)
   * })
   * const footer = merged(opened)(O.none())
   * A.map(footer.sessions, (session) => session.role) // => ["Opened"]
   * ```
   */
  (context: StampContext): (self: O.Option<Footer>) => Footer
  /**
   * Data-first. Keeping an opening session when it pushes again.
   *
   * **Example** (Keeping an opening session when it pushes again)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   * import { merged, stampContext } from "./Provenance.rules.ts"
   * import { SessionFacts } from "./Provenance.schema.ts"
   *
   * const facts = SessionFacts.make({
   *   threadId: O.some("review"), sessionId: O.none(), threadTitle: O.none(), sessionName: O.none(),
   *   harness: "ClaudeCode", entrypoint: O.none(), model: O.none()
   * })
   * const opened = stampContext({
   *   facts, pr: O.some(7), branch: O.none(), workspace: O.none(), packets: O.none(),
   *   role: "Opened", titles: true, now: DateTime.makeUnsafe(0)
   * })
   * const first = merged(O.none(), opened)
   * const pushed = merged(O.some(first), stampContext({ ...opened, role: "Pushed", now: DateTime.makeUnsafe(1000) }))
   * A.map(pushed.sessions, (session) => session.role) // => ["Opened"]
   * ```
   */
  (self: O.Option<Footer>, context: StampContext): Footer
} = dual(2, (self: O.Option<Footer>, context: StampContext): Footer => {
  const existing = O.match(self, { onNone: () => A.empty<Session>(), onSome: (footer) => footer.sessions })
  const key = keyOf(context.facts)
  const { facts } = context
  const sameKey = (session: Session) => O.makeEquivalence(Str.Equivalence)(keyOf(session), key)
  const sameHelper = (session: Session) =>
    isHelperOf({ alone: session, helped: facts }) || isHelperOf({ alone: facts, helped: session })
  const fresh = Session.make(Struct.assign(context.facts, { role: context.role, stampedAt: context.now }))
  const found = A.findFirstIndex(existing, sameKey).pipe(
    O.orElse(() => A.findFirstIndex(existing, sameHelper)),
    O.flatMap((index) => O.map(A.get(existing, index), (old) => ({ index, old })))
  )
  const sessions = O.match(found, {
    onNone: () => A.prepend(existing, fresh),
    onSome: ({ index, old }) => {
      const refreshed = Session.make({
        threadId: isHelperOf({ alone: facts, helped: old }) ? old.threadId : facts.threadId,
        sessionId: context.facts.sessionId,
        threadTitle: O.orElse(context.facts.threadTitle, () => old.threadTitle),
        helper: helperAfter({ found: context.facts.helper, old: old.helper }),
        sessionName: O.orElse(context.facts.sessionName, () => old.sessionName),
        harness: context.facts.harness,
        entrypoint: O.orElse(context.facts.entrypoint, () => old.entrypoint),
        model: O.orElse(context.facts.model, () => old.model),
        role: old.role === "Opened" ? "Opened" : context.role,
        stampedAt: old.stampedAt
      })
      return Session.equivalence(refreshed, old)
        ? existing
        : A.prepend(A.remove(existing, index), Session.make(Struct.assign(refreshed, { stampedAt: context.now })))
    }
  })
  return Footer.make({
    pr: context.pr,
    branch: context.branch,
    workspace: context.workspace,
    packets: O.getOrElse(context.packets, () =>
      O.match(self, { onNone: () => A.empty<Packet>(), onSome: (footer) => footer.packets })
    ),
    sessions: context.titles ? sessions : A.map(sessions, untitled)
  })
})

/** What the live body's footer was when a stamp read it. */
const TwinState = LiteralKit(["None", "Read", "Unreadable"]).pipe(
  $I.annotate("TwinState", { description: "Whether the old body had a readable footer twin" })
)
type TwinState = typeof TwinState.Type
/**
 * The parts of a pull request body around its footer
 *
 * @category models
 */
export type { FooterPlace }

/**
 * The session and branch context of a provenance stamp
 *
 * @category models
 */
export type { StampContext }

/**
 * The body and context for one stamp
 *
 * @category models
 */
export type { StampInput }

/**
 * The result of applying a provenance stamp
 *
 * @category models
 */
export type { Stamped }

/**
 * Whether the old body had a readable footer twin
 *
 * @category models
 */
export type { TwinState }

/**
 * The literal domain shared by provenance stamping and PR reporting.
 *
 * @category constants
 */
export const twinState = { schema: TwinState }

/**
 * Constructs the session and branch context of one stamp.
 *
 * @category constructors
 */
export const stampContext = (input: Pick<StampContext, Exclude<keyof StampContext, "brand">>) =>
  StampContext.make(input)

/** What a stamp reads: the live body, the text that replaces it (none keeps the live text), and its context. */
class StampInput extends S.Opaque<StampInput, { readonly brand: unique symbol }>()(
  S.Struct({
    live: S.String.pipe(S.annotateKey({ description: "The body as it currently stands" })),
    replacement: S.Option(S.String).pipe(S.annotateKey({ description: "New body text, when replacing it" })),
    context: StampContext
  }).pipe($I.annotate("StampInput", { description: "The body and context for one stamp" }))
) {}

/** A stamp's result: the body to write, whether it differs from the live one, and what the old footer was. */
class Stamped extends S.Opaque<Stamped, { readonly brand: unique symbol }>()(
  S.Struct({
    body: S.String.pipe(S.annotateKey({ description: "The resulting pull request body" })),
    footer: Footer,
    changed: S.Boolean.pipe(S.annotateKey({ description: "Whether the result differs from the live body" })),
    twin: TwinState.pipe(S.annotateKey({ description: "The state of the previous footer twin" }))
  }).pipe($I.annotate("Stamped", { description: "The result of applying a provenance stamp" }))
) {}

/**
 * The live body stamped for the current session: its footer's twin decoded, the session merged in, the footer
 * rendered and spliced, onto the live text or onto the replacement (a footer pasted into a replacement is dropped;
 * what followed the live footer's end marker is kept). `changed` is false when the result is the live body as it
 * stands.
 *
 * @category programs
 */
export const stamp = Effect.fn("Provenance.stamp")(function* (
  request: Pick<StampInput, "live" | "replacement" | "context">
): Effect.fn.Return<Stamped, S.SchemaError> {
  const input = StampInput.make(request)
  const place = findFooter(input.live)
  const previous = O.flatMap(place, readTwin)
  const twin: TwinState = O.isNone(place) ? "None" : O.isSome(previous) ? "Read" : "Unreadable"
  const footer = merged(previous, input.context)
  const rendered = yield* renderFooter(footer)
  const body = O.match(input.replacement, {
    onNone: () => spliceFooter(input.live, rendered),
    onSome: (next) =>
      assembled(withoutFooter(next), rendered, O.match(place, { onNone: () => "", onSome: (found) => found.after }))
  })
  return Stamped.make({ body, footer, changed: Str.trimEnd(body) !== Str.trimEnd(normalised(input.live)), twin })
})
