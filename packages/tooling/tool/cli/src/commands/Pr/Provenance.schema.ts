/**
 * The provenance footer of a pull request, version 1 of this repository's own shape: the workspace, the branch, the packets its diff touches and the sessions that opened or
 * pushed it, newest first.
 *
 * **Details**
 *
 * The footer is public text. What may enter it is decided here, at the schema's edge: a title is one line with no
 * control characters, trimmed and at most 80 characters, ellipsis included; an id, a model and an entrypoint are
 * slugs, so a transcript or a tool's answer can put nothing else there.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * The most characters a title has on a pull request, the ellipsis of a cut one counted.
 *
 * @category constants
 */
export const TITLE_LIMIT = 80

/** Control characters, line and paragraph separators, and the bidirectional overrides that can reorder a line. */
const unprintable = /[\p{Cc}\u2028\u2029\u202A-\u202E\u2066-\u2069]/gu
const breaks = /[\t\n\r\v\f\u0085\u2028\u2029]/gu
const spaces = /\s+/gu

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" })

/** How many code points a text has. */
const codePoints = (text: string): number => A.length(A.fromIterable(text))

/**
 * A title made fit for one line of a public page: every line break is a space, every other control character and
 * bidirectional override is removed, runs of white space are one space, the ends are trimmed, and a title longer
 * than {@link TITLE_LIMIT} is cut at a whole character (an emoji is never split) and ends with "…".
 */
const sanitised = (raw: string): string => {
  const line = pipe(raw, Str.replace(breaks, " "), Str.replace(unprintable, ""), Str.replace(spaces, " "), Str.trim)
  if (codePoints(line) <= TITLE_LIMIT) return line
  const kept = A.reduce(A.fromIterable(segmenter.segment(line)), { text: "", full: false }, (acc, part) =>
    acc.full || codePoints(acc.text) + codePoints(part.segment) > TITLE_LIMIT - 1
      ? { text: acc.text, full: true }
      : { text: acc.text + part.segment, full: false }
  )
  return `${Str.trimEnd(kept.text)}…`
}

/**
 * A session's title as a pull request may show it
 *
 * **Details**
 *
 * A title as it may be published: one line, printable, trimmed, its words parted by one plain space, 1 to 80
 * characters.
 *
 * @see {@link TitleText.Encoded} for the title text supplied as a string
 * @see {@link Title} for how raw session titles become printable text
 * @category models
 */
export const TitleText = S.String.check(
  S.isTrimmed(),
  S.isBetweenCodePoints(1, TITLE_LIMIT),
  // Exactly what sanitising leaves, so a title read back from a twin is the title that was written: no run of white
  // space, and no white space but a plain space between words.
  S.isPattern(
    /^[^\p{Cc}\s\u2028\u2029\u202A-\u202E\u2066-\u2069]+(?: [^\p{Cc}\s\u2028\u2029\u202A-\u202E\u2066-\u2069]+)*$/u
  )
).pipe(
  $I.annotate("TitleText", { description: "A session's title as a pull request may show it" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type TitleText = typeof TitleText.Type

export declare namespace TitleText {
  /**
   * The encoded form accepted by the `TitleText` schema.
   *
   * @see {@link TitleText} for the schema that checks the title text supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A session's title, made one printable line of at most 80 characters
 *
 * **Details**
 *
 * A session's title from any source, sanitised as it is decoded: a title that is empty once cleaned does not decode.
 *
 * @see {@link Title.Encoded} for the title supplied as a string
 * @see {@link TitleText} for the constraints on the resulting line
 * @category models
 */
export const Title = S.String.pipe(
  S.decodeTo(TitleText, SchemaTransformation.transform({ decode: sanitised, encode: (title: string) => title })),
  $I.annotate("Title", { description: "A session's title, made one printable line of at most 80 characters" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema),
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

export type Title = typeof Title.Type

export declare namespace Title {
  /**
   * The encoded form accepted by the `Title` schema.
   *
   * @see {@link Title} for how the schema turns a string into one printable line
   * @category models
   */
  export type Encoded = string
}

/**
 * A T3 thread's or a harness session's id
 *
 * **Details**
 *
 * A session's or a thread's id: a letter or digit, then letters, digits, `-`, `_`, `:`, `%` and `.`, as T3, Claude Code
 * and Codex write them; T3 names a thread an agent made `mcp:launch:<hex>` and a delegated child
 * `thread:delegated-task:<percent-encoded>`. Never a quote, a space or a backtick.
 *
 * @see {@link SessionKey.Encoded} for the session key supplied as a string
 * @category models
 */
export const SessionKey = S.String.check(S.isPattern(/^[A-Za-z0-9][A-Za-z0-9_:%.-]{0,255}$/)).pipe(
  $I.annotate("SessionKey", { description: "A T3 thread's or a harness session's id" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeOption: S.decodeOption(schema)
  }))
)

export type SessionKey = typeof SessionKey.Type

export declare namespace SessionKey {
  /**
   * The encoded form accepted by the `SessionKey` schema.
   *
   * @see {@link SessionKey} for the schema that checks the session key supplied as a string
   * @category models
   */
  export type Encoded = string
}

/** The word the footer writes for a branch, a workspace, an entrypoint or a model it does not know. */
const UNKNOWN = "unknown"

/**
 * A footer word read for what it says: `unknown` is none, any other text is itself. The one rule of the word, which
 * `KnownPlace` and `KnownSlug` decode with.
 *
 * @category converting
 */
export const knownWord = (text: string): O.Option<string> => (Str.Equivalence(text, UNKNOWN) ? O.none() : O.some(text))

/**
 * A footer word as it is written: none is `unknown`. The encode side of `KnownPlace` and `KnownSlug`, and what the
 * visible list prints.
 *
 * @category converting
 */
export const footerWord = (word: O.Option<string>): string => O.getOrElse(word, () => UNKNOWN)

const unknownAsNone = SchemaTransformation.transform({ decode: knownWord, encode: footerWord })

const named = S.makeFilter((text: string) => !Str.Equivalence(text, UNKNOWN), {
  description: "a name other than the word unknown, which the footer writes for one it does not know"
})

/**
 * A model's or an entrypoint's name, as a harness reports it
 *
 * **Details**
 *
 * A model's or an entrypoint's name: a short slug, or `unknown`.
 *
 * @see {@link Slug.Encoded} for the slug supplied as a string
 * @category models
 */
export const Slug = S.String.check(S.isPattern(/^[A-Za-z0-9][A-Za-z0-9._:()[\]/-]{0,63}$/)).pipe(
  $I.annotate("Slug", { description: "A model's or an entrypoint's name, as a harness reports it" })
)

export type Slug = typeof Slug.Type

export declare namespace Slug {
  /**
   * The encoded form accepted by the `Slug` schema.
   *
   * @see {@link Slug} for the schema that checks the slug supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A model's or an entrypoint's name other than unknown
 *
 * **Details**
 *
 * A model or an entrypoint the footer knows: a {@link Slug} other than `unknown`.
 *
 * @see {@link NamedSlug.Encoded} for the named slug supplied as a string
 * @category models
 */
export const NamedSlug = Slug.check(named).pipe(
  $I.annotate("NamedSlug", { description: "A model's or an entrypoint's name other than unknown" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type NamedSlug = typeof NamedSlug.Type

export declare namespace NamedSlug {
  /**
   * The encoded form accepted by the `NamedSlug` schema.
   *
   * @see {@link NamedSlug} for the schema that checks the named slug supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A model's or an entrypoint's name, or unknown read as none
 *
 * **Details**
 *
 * A model or an entrypoint as the footer writes it: its name, or `unknown`, read as none.
 *
 * @see {@link KnownSlug.Encoded} for the known slug supplied as a string
 * @see {@link NamedSlug} for the value returned when the name is known
 * @category models
 */
export const KnownSlug = S.String.pipe(
  S.decodeTo(S.Option(NamedSlug), unknownAsNone),
  $I.annotate("KnownSlug", { description: "A model's or an entrypoint's name, or unknown read as none" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema),
    encodeOption: S.encodeOption(schema)
  }))
)

export type KnownSlug = typeof KnownSlug.Type

export declare namespace KnownSlug {
  /**
   * The encoded form accepted by the `KnownSlug` schema.
   *
   * @see {@link KnownSlug} for how the schema reads `unknown` as none and other names as optional values
   * @category models
   */
  export type Encoded = string
}

/**
 * A branch or a workspace name, one printable line
 *
 * **Details**
 *
 * A branch or a workspace as the footer names it: one printable line.
 *
 * @see {@link Place.Encoded} for the place supplied as a string
 * @category models
 */
export const Place = S.String.check(
  S.isBetweenCodePoints(1, 200),
  S.isPattern(/^[^\p{Cc}\u2028\u2029\u202A-\u202E\u2066-\u2069]*$/u)
).pipe($I.annotate("Place", { description: "A branch or a workspace name, one printable line" }))

export type Place = typeof Place.Type

export declare namespace Place {
  /**
   * The encoded form accepted by the `Place` schema.
   *
   * @see {@link Place} for the schema that checks the place supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A branch or a workspace name other than unknown
 *
 * **Details**
 *
 * A branch or a workspace the footer knows: a {@link Place} other than `unknown`.
 *
 * @see {@link NamedPlace.Encoded} for the named place supplied as a string
 * @category models
 */
export const NamedPlace = Place.check(named).pipe(
  $I.annotate("NamedPlace", { description: "A branch or a workspace name other than unknown" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type NamedPlace = typeof NamedPlace.Type

export declare namespace NamedPlace {
  /**
   * The encoded form accepted by the `NamedPlace` schema.
   *
   * @see {@link NamedPlace} for the schema that checks the named place supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A branch or a workspace name, or unknown read as none
 *
 * **Details**
 *
 * A branch or a workspace as the footer writes it: its name, or `unknown`, read as none.
 *
 * @see {@link KnownPlace.Encoded} for the known place supplied as a string
 * @see {@link NamedPlace} for the value returned when the name is known
 * @category models
 */
export const KnownPlace = S.String.pipe(
  S.decodeTo(S.Option(NamedPlace), unknownAsNone),
  $I.annotate("KnownPlace", { description: "A branch or a workspace name, or unknown read as none" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema),
    encodeOption: S.encodeOption(schema)
  }))
)

export type KnownPlace = typeof KnownPlace.Type

export declare namespace KnownPlace {
  /**
   * The encoded form accepted by the `KnownPlace` schema.
   *
   * @see {@link KnownPlace} for how the schema reads `unknown` as none and other names as optional values
   * @category models
   */
  export type Encoded = string
}

/**
 * A pull request's number
 *
 * @see {@link PrNumber.Encoded} for the pr number supplied as a number
 * @category models
 */
export const PrNumber = S.Int.check(S.isBetween({ minimum: 1, maximum: 1_000_000_000 })).pipe(
  $I.annotate("PrNumber", { description: "A pull request's number" })
)

export type PrNumber = typeof PrNumber.Type

export declare namespace PrNumber {
  /**
   * The encoded form accepted by the `PrNumber` schema.
   *
   * @see {@link PrNumber} for the schema that checks the pr number supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * The tool that ran a session
 *
 * **Details**
 *
 * Which tool ran the session: Claude Code, Codex, or one this version does not read.
 *
 * @see {@link Harness.Encoded} for the input alternatives including `"ClaudeCode"` and `"Codex"`
 * @category models
 */
export const Harness = LiteralKit(["ClaudeCode", "Codex", "Unknown"]).pipe(
  $I.annotate("Harness", { description: "The tool that ran a session" }),
  withStatics((schema) => ({
    /**
     * What a footer line says for a harness.
     *
     * @category models
     */
    harnessWords: schema.match({
      ClaudeCode: () => "claude-code",
      Codex: () => "codex",
      Unknown: () => "unknown"
    }),
    /**
     * What a harness calls its own session, in a footer line.
     *
     * @category models
     */
    harnessOwnName: schema.match({
      ClaudeCode: () => "Claude session",
      Codex: () => "Codex thread",
      Unknown: () => "Session"
    })
  }))
)

export type Harness = typeof Harness.Type

export declare namespace Harness {
  /**
   * `Harness` encodes as `"ClaudeCode"`, `"Codex"`, or `"Unknown"`.
   *
   * @see {@link Harness} for the schema that distinguishes the cases including `"ClaudeCode"` and `"Codex"`
   * @category models
   */
  export type Encoded = "ClaudeCode" | "Codex" | "Unknown"
}

/** The words a footer twin written before the members were PascalCase holds for a harness. */
// literal-case: the words of footer twins already in pull request bodies on GitHub, read back as the members
const HarnessWritten = LiteralKit(["claude-code", "codex", "unknown"])
type HarnessWritten = typeof HarnessWritten.Type

/** A harness as a footer twin holds it: the member, or the word an older footer wrote, read as the member. */
const HarnessRead = S.Union([
  Harness,
  HarnessWritten.pipe(
    S.decodeTo(Harness, {
      decode: SchemaGetter.transform(
        HarnessWritten.match({
          "claude-code": (): Harness => "ClaudeCode",
          codex: (): Harness => "Codex",
          unknown: (): Harness => "Unknown"
        })
      ),
      encode: SchemaGetter.transform(
        Harness.match({
          ClaudeCode: (): HarnessWritten => "claude-code",
          Codex: (): HarnessWritten => "codex",
          Unknown: (): HarnessWritten => "unknown"
        })
      )
    })
  )
])

/**
 * Whether a session opened the pull request or pushed to it after
 *
 * **Details**
 *
 * A later session can also replace the pull request body.
 *
 * @see {@link Role.Encoded} for the input alternatives `"Opened"` and `"Pushed"`
 * @category models
 */
export const Role = LiteralKit(["Opened", "Pushed"]).pipe(
  $I.annotate("SessionRole", { description: "Whether a session opened the pull request or pushed to it after" }),
  withStatics((schema) => ({
    /**
     * What a footer line says for a session's part.
     *
     * @category models
     */
    roleWords: schema.match({ Opened: () => "opened", Pushed: () => "pushed" })
  }))
)

export type Role = typeof Role.Type

export declare namespace Role {
  /**
   * `Role` encodes as `"Opened"` or `"Pushed"`.
   *
   * @see {@link Role} for the schema that distinguishes the cases `"Opened"` and `"Pushed"`
   * @category models
   */
  export type Encoded = "Opened" | "Pushed"
}

/** The words a footer twin written before the members were PascalCase holds for a session's part. */
// literal-case: the words of footer twins already in pull request bodies on GitHub, read back as the members
const RoleWritten = LiteralKit(["opened", "pushed"])
type RoleWritten = typeof RoleWritten.Type

/** A session's part as a footer twin holds it: the member, or the word an older footer wrote, read as the member. */
const RoleRead = S.Union([
  Role,
  RoleWritten.pipe(
    S.decodeTo(Role, {
      decode: SchemaGetter.transform(RoleWritten.match({ opened: (): Role => "Opened", pushed: (): Role => "Pushed" })),
      encode: SchemaGetter.transform(
        Role.match({
          Opened: (): RoleWritten => "opened",
          Pushed: (): RoleWritten => "pushed"
        })
      )
    })
  )
])

/**
 * goals or explorations
 *
 * **Details**
 *
 * The folder a packet lives in.
 *
 * @see {@link PacketRoot.Encoded} for the input alternatives `"goals"` and `"explorations"`
 * @category models
 */
// literal-case: the names of the goals and explorations folders
export const PacketRoot = LiteralKit(["goals", "explorations"]).pipe(
  $I.annotate("PacketRoot", { description: "goals or explorations" })
)

export type PacketRoot = typeof PacketRoot.Type

export declare namespace PacketRoot {
  /**
   * `PacketRoot` encodes as `"goals"` or `"explorations"`.
   *
   * @see {@link PacketRoot} for the schema that distinguishes the cases `"goals"` and `"explorations"`
   * @category models
   */
  export type Encoded = "goals" | "explorations"
}

/**
 * A goal or an exploration the branch's diff touches
 *
 * **Details**
 *
 * A packet the branch's diff touches: a goal's folder or an exploration's, as its root and its slug.
 *
 * @see {@link Packet.Encoded} for the `root` and `slug` fields
 * @category models
 */
export class Packet extends S.Opaque<Packet, { readonly brand: unique symbol }>()(
  S.Struct({
    root: PacketRoot.pipe(S.annotateKey({ description: "goals or explorations" })),
    slug: S.String.check(S.isPattern(/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/)).pipe(
      S.annotateKey({ description: "The packet's folder under its root" })
    )
  }).pipe($I.annotate("Packet", { description: "A goal or an exploration the branch's diff touches" }))
) {
  static readonly equivalence = S.toEquivalence(Packet)
}

export declare namespace Packet {
  /**
   * The encoded form accepted by the `Packet` schema, with `root`, `slug`.
   *
   * @see {@link Packet} for the schema that checks the `root` and `slug` fields
   * @category models
   */
  export interface Encoded {
    readonly root: PacketRoot.Encoded
    readonly slug: string
  }
}

/** The first two folders of a path, as a packet is named by them: `goals` and `x` of goal x's plan. */
class PathHead extends S.Opaque<PathHead, { readonly brand: unique symbol }>()(
  S.Struct({
    root: S.String.pipe(S.annotateKey({ description: "The path's first folder" })),
    slug: S.String.pipe(S.annotateKey({ description: "The folder under it" }))
  }).pipe($I.annotate("PathHead", { description: "The first two folders of a path inside a folder" }))
) {}

/** The encoded value of `PathHead`, written out. */
declare namespace PathHead {
  export interface Encoded {
    readonly root: string
    readonly slug: string
  }
}

/**
 * A changed path, read for the goal or exploration it is in
 *
 * **Details**
 *
 * A changed path read for the packet it is in: a path under a goal's folder or an exploration's, with something under
 * the packet's folder. Read one way: a packet is not written back as a path.
 *
 * **Example** (Finding the goal that owns a changed plan)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import * as S from "effect/Schema"
 * import { PacketFromPath } from "./Provenance.schema.ts"
 *
 * const packet = Result.getOrThrow(S.decodeResult(PacketFromPath)("goals/x/PLAN.md"))
 * packet.root // => "goals"
 * packet.slug // => "x"
 * ```
 *
 * @see {@link PacketFromPath.Encoded} for the file path before decoding
 * @see {@link Packet} for the packet identified by the path
 * @category models
 */
export const PacketFromPath = S.String.check(
  S.isPattern(/^[^/]+\/[^/]+\/./, { expected: "a path inside a folder's folder" })
).pipe(
  S.decodeTo(PathHead, {
    decode: SchemaGetter.transform((path: string) => {
      const [root, slug = ""] = Str.split("/")(path)
      return { root, slug }
    }),
    encode: SchemaGetter.forbidden(() => "a packet is not written back as a path")
  }),
  S.decodeTo(Packet, {
    decode: SchemaGetter.passthrough({ strict: false }),
    encode: SchemaGetter.passthrough({ strict: false })
  }),
  $I.annotate("PacketFromPath", { description: "A changed path, read for the goal or exploration it is in" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type PacketFromPath = typeof PacketFromPath.Type

export declare namespace PacketFromPath {
  /**
   * The encoded value of `PacketFromPath`, written out.
   *
   * @see {@link PacketFromPath} for how the schema identifies a packet from a file path
   * @category models
   */
  export type Encoded = string
}

/**
 * The T3 thread that did a session's work, when it is not the root
 *
 * **Details**
 *
 * An orchestrator hands work to a child thread, and that child opens the pull request. The session is still named by
 * its root thread, which owns the pull request; the helper is where a question about the work is answered.
 *
 * @see {@link SessionHelper.Encoded} for its `threadId` and `title`
 * @category models
 */
export class SessionHelper extends S.Opaque<SessionHelper, { readonly brand: unique symbol }>()(
  S.Struct({
    threadId: SessionKey.pipe(S.annotateKey({ description: "The T3 thread that did the work" })),
    title: Title.pipe(S.annotateKey({ description: "That thread's title" }), S.OptionFromOptionalKey)
  }).pipe(
    $I.annotate("SessionHelper", { description: "The T3 thread that did a session's work, when it is not the root" })
  )
) {}

export declare namespace SessionHelper {
  /**
   * The encoded form accepted by the `SessionHelper` schema.
   *
   * @see {@link SessionHelper} for the schema that checks its `threadId` and `title`
   * @category models
   */
  export interface Encoded {
    readonly threadId: string
    readonly title?: string
  }
}

const sessionFacts = {
  threadId: SessionKey.pipe(
    S.annotateKey({ description: "The T3 thread at the root of the session, when it runs under T3" }),
    S.OptionFromOptionalKey
  ),
  sessionId: SessionKey.pipe(
    S.annotateKey({ description: "The harness's own session or thread id, at the root of its spawn chain" }),
    S.OptionFromOptionalKey
  ),
  threadTitle: Title.pipe(S.annotateKey({ description: "The root T3 thread's title" }), S.OptionFromOptionalKey),
  helper: S.OptionFromOptionalKey(SessionHelper).pipe(
    S.annotateKey({ description: "The T3 thread that did the work, when it is not the root" }),
    S.withConstructorDefault(Effect.succeedNone)
  ),
  sessionName: Title.pipe(
    S.annotateKey({ description: "The harness's own name for the session" }),
    S.OptionFromOptionalKey
  ),
  harness: HarnessRead.pipe(S.annotateKey({ description: "The tool that ran the session" })),
  entrypoint: KnownSlug.pipe(S.annotateKey({ description: "How the session was started (t3-code, cli, codex-exec…)" })),
  model: KnownSlug.pipe(S.annotateKey({ description: "The model the session ran last, or unknown" }))
}

/**
 * The owning session's ids, titles, harness and model
 *
 * **Details**
 *
 * What detection finds about the session running the command: the owning session, and the helper thread it runs in,
 * when that is not the root.
 *
 * @see {@link SessionFacts.Encoded} for fields such as `threadId` and `sessionId`
 * @category models
 */
export class SessionFacts extends S.Opaque<SessionFacts, { readonly brand: unique symbol }>()(
  S.Struct(sessionFacts).pipe(
    $I.annotate("SessionFacts", { description: "The owning session's ids, titles, harness and model" })
  )
) {
  static readonly FromJson = S.fromJsonString(SessionFacts).pipe(
    withStatics((codec) => ({
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

export declare namespace SessionFacts {
  /**
   * The encoded form accepted by the `SessionFacts` schema.
   *
   * @see {@link SessionFacts} for the schema that checks fields such as `threadId` and `sessionId`
   * @category models
   */
  export interface Encoded {
    readonly threadId?: string
    readonly sessionId?: string
    readonly threadTitle?: string
    readonly helper?: SessionHelper.Encoded
    readonly sessionName?: string
    readonly harness: Harness.Encoded | HarnessWritten
    readonly entrypoint: string
    readonly model: string
  }
}

/**
 * One session that opened or pushed the pull request
 *
 * **Details**
 *
 * One session's line: the owning session that opened or pushed the pull request, and the helper thread that did it.
 *
 * @see {@link Session.Encoded} for fields such as `threadId` and `sessionId`
 * @category models
 */
export class Session extends S.Opaque<Session, { readonly brand: unique symbol }>()(
  S.Struct({
    ...sessionFacts,
    role: RoleRead.pipe(S.annotateKey({ description: "Whether the session opened the pull request or pushed to it" })),
    stampedAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When this line last changed" }))
  }).pipe($I.annotate("Session", { description: "One session that opened or pushed the pull request" }))
) {
  static readonly equivalence = S.toEquivalence(Session)
}

export declare namespace Session {
  /**
   * The encoded form accepted by the `Session` schema.
   *
   * @see {@link Session} for the schema that checks fields such as `threadId` and `sessionId`
   * @category models
   */
  export interface Encoded {
    readonly threadId?: string
    readonly sessionId?: string
    readonly threadTitle?: string
    readonly helper?: SessionHelper.Encoded
    readonly sessionName?: string
    readonly harness: Harness.Encoded | HarnessWritten
    readonly entrypoint: string
    readonly model: string
    readonly role: Role.Encoded | RoleWritten
    readonly stampedAt: string
  }
}

/**
 * A pull request's provenance footer, version 1
 *
 * **Details**
 *
 * The footer's value: what its visible list says, and what its hidden JSON twin holds whole.
 *
 * @see {@link Footer.Encoded} for fields such as `schemaVersion` and `pr`
 * @category models
 */
export class Footer extends S.Opaque<Footer, { readonly brand: unique symbol }>()(
  S.Struct({
    schemaVersion: S.tag(1).pipe(S.annotateKey({ description: "Version 1 of this repository's footer" })),
    pr: PrNumber.pipe(S.annotateKey({ description: "The pull request it is on" }), S.OptionFromOptionalKey),
    branch: KnownPlace.pipe(S.annotateKey({ description: "The pull request's branch" })),
    workspace: KnownPlace.pipe(S.annotateKey({ description: "The clone the work was done in, by its folder's name" })),
    packets: S.Array(Packet).pipe(S.annotateKey({ description: "Every goal and exploration the diff touches" })),
    sessions: S.Array(Session).pipe(S.annotateKey({ description: "The sessions that opened or pushed, newest first" }))
  }).pipe($I.annotate("Footer", { description: "A pull request's provenance footer, version 1" }))
) {
  static readonly equivalence = S.toEquivalence(Footer)

  static readonly FromJson = S.fromJsonString(Footer).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec),
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

export declare namespace Footer {
  /**
   * The encoded form accepted by the `Footer` schema.
   *
   * @see {@link Footer} for the schema that checks fields such as `schemaVersion` and `pr`
   * @category models
   */
  export interface Encoded {
    readonly schemaVersion: 1
    readonly pr?: number
    readonly branch: string
    readonly workspace: string
    readonly packets: ReadonlyArray<Packet.Encoded>
    readonly sessions: ReadonlyArray<Session.Encoded>
  }
}
