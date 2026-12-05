/**
 * The provenance footer of a pull request, version 1 of this repository's own shape (DECISIONS, 2026-11-29, "pull
 * request provenance"): the workspace, the branch, the packets its diff touches and the sessions that opened or
 * pushed it, newest first.
 *
 * The footer is public text. What may enter it is decided here, at the schema's edge: a title is one line with no
 * control characters, trimmed and at most 80 characters, ellipsis included; an id, a model and an entrypoint are
 * slugs, so a transcript or a tool's answer can put nothing else there.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/** The most characters a title has on a pull request, the ellipsis of a cut one counted. */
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
 * A title as it may be published: one line, printable, trimmed, its words parted by one plain space, 1 to 80
 * characters.
 *
 * @category schemas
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

/**
 * The decoded value of `TitleText`.
 *
 * @category models
 */
export type TitleText = typeof TitleText.Type

/**
 * `TitleText` as it is written.
 *
 * @category models
 */
export declare namespace TitleText {
  export type Encoded = string
}

/**
 * A session's title from any source, sanitised as it is decoded: a title that is empty once cleaned does not decode.
 *
 * @category schemas
 */
export const Title = S.String.pipe(
  S.decodeTo(TitleText, SchemaTransformation.transform({ decode: sanitised, encode: (title: string) => title })),
  $I.annotate("Title", { description: "A session's title, made one printable line of at most 80 characters" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema),
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

/**
 * The decoded value of `Title`.
 *
 * @category models
 */
export type Title = typeof Title.Type

/**
 * `Title` as it is written.
 *
 * @category models
 */
export declare namespace Title {
  export type Encoded = string
}

/**
 * A session's or a thread's id: letters, digits, `-` and `_`, as T3, Claude Code and Codex write them.
 *
 * @category schemas
 */
export const SessionKey = S.String.check(S.isPattern(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/)).pipe(
  $I.annotate("SessionKey", { description: "A T3 thread's or a harness session's id" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeOption: S.decodeOption(schema)
  }))
)

/**
 * The decoded value of `SessionKey`.
 *
 * @category models
 */
export type SessionKey = typeof SessionKey.Type

/**
 * `SessionKey` as it is written.
 *
 * @category models
 */
export declare namespace SessionKey {
  export type Encoded = string
}

/** The word the footer writes for a branch, a workspace, an entrypoint or a model it does not know. */
const UNKNOWN = "unknown"

/**
 * A footer word read for what it says: `unknown` is none, any other text is itself. The one rule of the word, which
 * `KnownPlace` and `KnownSlug` decode with.
 *
 * @category rules
 */
export const knownWord = (text: string): O.Option<string> => (Str.Equivalence(text, UNKNOWN) ? O.none() : O.some(text))

/**
 * A footer word as it is written: none is `unknown`. The encode side of `KnownPlace` and `KnownSlug`, and what the
 * visible list prints.
 *
 * @category rules
 */
export const footerWord = (word: O.Option<string>): string => O.getOrElse(word, () => UNKNOWN)

const unknownAsNone = SchemaTransformation.transform({ decode: knownWord, encode: footerWord })

const named = S.makeFilter((text: string) => !Str.Equivalence(text, UNKNOWN), {
  description: "a name other than the word unknown, which the footer writes for one it does not know"
})

/**
 * A model's or an entrypoint's name: a short slug, or `unknown`.
 *
 * @category schemas
 */
export const Slug = S.String.check(S.isPattern(/^[A-Za-z0-9][A-Za-z0-9._:()[\]/-]{0,63}$/)).pipe(
  $I.annotate("Slug", { description: "A model's or an entrypoint's name, as a harness reports it" })
)

/**
 * The decoded value of `Slug`.
 *
 * @category models
 */
export type Slug = typeof Slug.Type

/**
 * `Slug` as it is written.
 *
 * @category models
 */
export declare namespace Slug {
  export type Encoded = string
}

/**
 * A model or an entrypoint the footer knows: a `Slug` other than `unknown`.
 *
 * @category schemas
 */
export const NamedSlug = Slug.check(named).pipe(
  $I.annotate("NamedSlug", { description: "A model's or an entrypoint's name other than unknown" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/**
 * The decoded value of `NamedSlug`.
 *
 * @category models
 */
export type NamedSlug = typeof NamedSlug.Type

/**
 * `NamedSlug` as it is written.
 *
 * @category models
 */
export declare namespace NamedSlug {
  export type Encoded = string
}

/**
 * A model or an entrypoint as the footer writes it: its name, or `unknown`, read as none.
 *
 * @category schemas
 */
export const KnownSlug = S.String.pipe(
  S.decodeTo(S.Option(NamedSlug), unknownAsNone),
  $I.annotate("KnownSlug", { description: "A model's or an entrypoint's name, or unknown read as none" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema),
    encodeOption: S.encodeOption(schema)
  }))
)

/**
 * The decoded value of `KnownSlug`.
 *
 * @category models
 */
export type KnownSlug = typeof KnownSlug.Type

/**
 * `KnownSlug` as it is written.
 *
 * @category models
 */
export declare namespace KnownSlug {
  export type Encoded = string
}

/**
 * A branch or a workspace as the footer names it: one printable line.
 *
 * @category schemas
 */
export const Place = S.String.check(
  S.isBetweenCodePoints(1, 200),
  S.isPattern(/^[^\p{Cc}\u2028\u2029\u202A-\u202E\u2066-\u2069]*$/u)
).pipe($I.annotate("Place", { description: "A branch or a workspace name, one printable line" }))

/**
 * The decoded value of `Place`.
 *
 * @category models
 */
export type Place = typeof Place.Type

/**
 * `Place` as it is written.
 *
 * @category models
 */
export declare namespace Place {
  export type Encoded = string
}

/**
 * A branch or a workspace the footer knows: a `Place` other than `unknown`.
 *
 * @category schemas
 */
export const NamedPlace = Place.check(named).pipe(
  $I.annotate("NamedPlace", { description: "A branch or a workspace name other than unknown" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/**
 * The decoded value of `NamedPlace`.
 *
 * @category models
 */
export type NamedPlace = typeof NamedPlace.Type

/**
 * `NamedPlace` as it is written.
 *
 * @category models
 */
export declare namespace NamedPlace {
  export type Encoded = string
}

/**
 * A branch or a workspace as the footer writes it: its name, or `unknown`, read as none.
 *
 * @category schemas
 */
export const KnownPlace = S.String.pipe(
  S.decodeTo(S.Option(NamedPlace), unknownAsNone),
  $I.annotate("KnownPlace", { description: "A branch or a workspace name, or unknown read as none" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema),
    encodeOption: S.encodeOption(schema)
  }))
)

/**
 * The decoded value of `KnownPlace`.
 *
 * @category models
 */
export type KnownPlace = typeof KnownPlace.Type

/**
 * `KnownPlace` as it is written.
 *
 * @category models
 */
export declare namespace KnownPlace {
  export type Encoded = string
}

/**
 * A pull request's number.
 *
 * @category schemas
 */
export const PrNumber = S.Int.check(S.isBetween({ minimum: 1, maximum: 1_000_000_000 })).pipe(
  $I.annotate("PrNumber", { description: "A pull request's number" })
)

/**
 * The decoded value of `PrNumber`.
 *
 * @category models
 */
export type PrNumber = typeof PrNumber.Type

/**
 * `PrNumber` as it is written.
 *
 * @category models
 */
export declare namespace PrNumber {
  export type Encoded = number
}

/**
 * Which tool ran the session: Claude Code, Codex, or one this version does not read.
 *
 * @category schemas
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

/**
 * The decoded value of `Harness`.
 *
 * @category models
 */
export type Harness = typeof Harness.Type

/**
 * `Harness` as it is written.
 *
 * @category models
 */
export declare namespace Harness {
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
 * A session's part in the pull request: it opened it, or it pushed to it (or replaced its body) after.
 *
 * @category schemas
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

/**
 * The decoded value of `Role`.
 *
 * @category models
 */
export type Role = typeof Role.Type

/**
 * `Role` as it is written.
 *
 * @category models
 */
export declare namespace Role {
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
 * The folder a packet lives in.
 *
 * @category schemas
 */
// literal-case: the names of the goals and explorations folders
export const PacketRoot = LiteralKit(["goals", "explorations"]).pipe(
  $I.annotate("PacketRoot", { description: "goals or explorations" })
)

/**
 * The decoded value of `PacketRoot`.
 *
 * @category models
 */
export type PacketRoot = typeof PacketRoot.Type

/**
 * `PacketRoot` as it is written.
 *
 * @category models
 */
export declare namespace PacketRoot {
  export type Encoded = "goals" | "explorations"
}

/**
 * A packet the branch's diff touches: `goals/<slug>` or `explorations/<slug>`.
 *
 * @category schemas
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

/**
 * `Packet` as it is written.
 *
 * @category models
 */
export declare namespace Packet {
  export interface Encoded {
    readonly root: PacketRoot.Encoded
    readonly slug: string
  }
}

/** The first two folders of a path, as a packet is named by them: `goals` and `x` of `goals/x/PLAN.md`. */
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
 * A changed path read for the packet it is in: `goals/<slug>/…` or `explorations/<slug>/…`, with something under the
 * packet's folder. Read one way: a packet is not written back as a path.
 *
 * @example S.decodeOption(PacketFromPath)("goals/x/PLAN.md") // Some(Packet { root: "goals", slug: "x" })
 * @category schemas
 */
export const PacketFromPath = S.String.check(
  S.isPattern(/^[^/]+\/[^/]+\/./, { expected: "a path inside a folder's folder" })
).pipe(
  S.decodeTo(PathHead, {
    decode: SchemaGetter.transform((path: string) => {
      const [root = "", slug = ""] = Str.split("/")(path)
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

/** The decoded value of `PacketFromPath`. */
export type PacketFromPath = typeof PacketFromPath.Type

/** The encoded value of `PacketFromPath`, written out. */
export declare namespace PacketFromPath {
  export type Encoded = string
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
  sessionName: Title.pipe(
    S.annotateKey({ description: "The harness's own name for the session" }),
    S.OptionFromOptionalKey
  ),
  harness: HarnessRead.pipe(S.annotateKey({ description: "The tool that ran the session" })),
  entrypoint: KnownSlug.pipe(S.annotateKey({ description: "How the session was started (t3-code, cli, codex-exec…)" })),
  model: KnownSlug.pipe(S.annotateKey({ description: "The model the session ran last, or unknown" }))
}

/**
 * What detection finds about the session running the command: the owning session, never a sub-agent.
 *
 * @category schemas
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

/**
 * `SessionFacts` as it is written.
 *
 * @category models
 */
export declare namespace SessionFacts {
  export interface Encoded {
    readonly threadId?: string
    readonly sessionId?: string
    readonly threadTitle?: string
    readonly sessionName?: string
    readonly harness: Harness.Encoded | HarnessWritten
    readonly entrypoint: string
    readonly model: string
  }
}

/**
 * One session's line: the owning session that opened or pushed the pull request, never a sub-agent.
 *
 * @category schemas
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

/**
 * `Session` as it is written.
 *
 * @category models
 */
export declare namespace Session {
  export interface Encoded {
    readonly threadId?: string
    readonly sessionId?: string
    readonly threadTitle?: string
    readonly sessionName?: string
    readonly harness: Harness.Encoded | HarnessWritten
    readonly entrypoint: string
    readonly model: string
    readonly role: Role.Encoded | RoleWritten
    readonly stampedAt: string
  }
}

/**
 * The footer's value: what its visible list says, and what its hidden JSON twin holds whole.
 *
 * @category schemas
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

/**
 * `Footer` as it is written.
 *
 * @category models
 */
export declare namespace Footer {
  export interface Encoded {
    readonly schemaVersion: 1
    readonly pr?: number
    readonly branch: string
    readonly workspace: string
    readonly packets: ReadonlyArray<Packet.Encoded>
    readonly sessions: ReadonlyArray<Session.Encoded>
  }
}
