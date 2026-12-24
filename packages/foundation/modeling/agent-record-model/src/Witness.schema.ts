/**
 * The Witness layer: a session as one harness saw it, and what happened in it (turns, model calls with their usage,
 * tool calls, skill uses, sub-agent spawns, waits on a person, compactions), each row with the version of the parser
 * that wrote it. A file no parser could read is an "unread" row. Rebuilt from evidence, never edited.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { jsonCollection, withJsonText } from "@beep/schema/Wire"

import { SessionBriefingReads } from "./Briefing.schema.ts"
import { FlagSetting, Harness, RepositoryName, Sha256, TextSetting, Writer } from "./Common.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * A parser's name and version
 *
 * **Details**
 *
 * A parser's version, written on every row it produces so a rebuild by a newer one can be told apart.
 *
 * @see {@link ParserVersion.Encoded} for the parser version supplied as a string
 * @category models
 */
export const ParserVersion = S.String.check(
  S.isPattern(/^[a-z0-9-]+@[0-9]+$/, { expected: "a parser version as name@number" })
).pipe(S.brand("ParserVersion"), $I.annotate("ParserVersion", { description: "A parser's name and version" }))
export type ParserVersion = typeof ParserVersion.Type
export declare namespace ParserVersion {
  /**
   * The encoded form accepted by the `ParserVersion` schema.
   *
   * @see {@link ParserVersion} for the schema that checks the parser version supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A session as one harness names it
 *
 * **Details**
 *
 * A session as one harness names it: the harness, its own id, and the machine it ran on. Two harnesses' records of
 * one run have two keys; that they are one run is a claim.
 *
 * @see {@link SessionKey.Encoded} for the `harness` and `sessionId` fields
 * @category models
 */
export class SessionKey extends S.Opaque<SessionKey, { readonly brand: unique symbol }>()(
  S.Struct({
    harness: Harness.pipe(S.annotateKey({ description: "The harness that recorded the session" })),
    sessionId: S.NonEmptyString.pipe(S.annotateKey({ description: "The harness's own id of the session" }))
  }).pipe($I.annotate("SessionKey", { description: "A session as one harness names it" }))
) {}

export declare namespace SessionKey {
  /**
   * `SessionKey` on the wire.
   *
   * @see {@link SessionKey} for the schema that checks the `harness` and `sessionId` fields
   * @category models
   */
  export interface Encoded {
    readonly harness: Harness.Encoded
    readonly sessionId: string
  }
}

/**
 * A run's settings, each recorded or unknown
 *
 * **Details**
 *
 * A run's settings. Each one the harness did not record is "Unknown", and decoding refuses a missing one: none has a
 * default.
 *
 * @see {@link RunSettings.Encoded} for fields such as `modelAsked` and `modelAnswered`
 * @category models
 */
export class RunSettings extends S.Opaque<RunSettings, { readonly brand: unique symbol }>()(
  S.Struct({
    modelAsked: TextSetting.pipe(S.annotateKey({ description: "The model the session asked for" })),
    modelAnswered: TextSetting.pipe(S.annotateKey({ description: "The model the harness says answered" })),
    effort: TextSetting.pipe(S.annotateKey({ description: "The reasoning effort" })),
    ultracode: FlagSetting.pipe(S.annotateKey({ description: "Whether ultracode was on" })),
    fastMode: FlagSetting.pipe(S.annotateKey({ description: "Whether fast mode was on" })),
    harnessVersion: TextSetting.pipe(S.annotateKey({ description: "The harness's version" })),
    route: TextSetting.pipe(S.annotateKey({ description: "How requests reached the model: direct, a proxy" }))
  }).pipe($I.annotate("RunSettings", { description: "A run's settings, each recorded or unknown" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(RunSettings)
}

export declare namespace RunSettings {
  /**
   * `RunSettings` on the wire.
   *
   * @see {@link RunSettings} for the schema that checks fields such as `modelAsked` and `modelAnswered`
   * @category models
   */
  export interface Encoded {
    readonly modelAsked: TextSetting.Encoded
    readonly modelAnswered: TextSetting.Encoded
    readonly effort: TextSetting.Encoded
    readonly ultracode: FlagSetting.Encoded
    readonly fastMode: FlagSetting.Encoded
    readonly harnessVersion: TextSetting.Encoded
    readonly route: TextSetting.Encoded
  }
}

const parsedBy = ParserVersion.pipe(S.annotateKey({ description: "The parser that wrote the row" }))
const session = SessionKey.pipe(S.annotateKey({ description: "The session the row belongs to" }))
const at = S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When, as the harness recorded it" }))
const turn = S.Natural.pipe(S.annotateKey({ description: "The turn, counted from 0" }))
const evidence = S.NonEmptyArray(Sha256).pipe(S.annotateKey({ description: "The segments the row was read from" }))

/**
 * Which Witness table a row belongs to
 *
 * **Details**
 *
 * The Witness tables, one for each kind of row; a row's kind names its table.
 *
 * @see {@link WitnessTable.Encoded} for the accepted witness table values
 * @category models
 */
// literal-case: each kind names its Witness table
export const WitnessTable = LiteralKit([
  "session",
  "turn",
  "modelCall",
  "toolCall",
  "skillUse",
  "spawn",
  "wait",
  "compaction",
  "unread"
]).pipe($I.annotate("WitnessTable", { description: "Which Witness table a row belongs to" }))
export type WitnessTable = typeof WitnessTable.Type
export declare namespace WitnessTable {
  /**
   * The encoded form accepted by the `WitnessTable` schema.
   *
   * @see {@link WitnessTable} for the schema that checks the accepted witness table values
   * @category models
   */
  export type Encoded = WitnessTable
}

/**
 * A session as one harness saw it
 *
 * **Details**
 *
 * A session as one harness saw it: who ran it where, and its settings.
 *
 * @see {@link WitnessSession.Encoded} for fields such as `kind` and `session`
 * @see {@link RunSettings} for the settings recorded for this session
 * @category models
 */
export class WitnessSession extends S.Opaque<WitnessSession, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(WitnessTable.Enum.session),
    session,
    writer: Writer.pipe(S.annotateKey({ description: "The person, machine and account" })),
    repository: RepositoryName.pipe(S.annotateKey({ description: "The repository it worked in" })),
    root: S.optionalKey(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The source root, present on rebuilt file observations" })
    ),
    file: S.optionalKey(S.NonEmptyString).pipe(S.annotateKey({ description: "The source-relative transcript path" })),
    worktree: TextSetting.pipe(S.annotateKey({ description: "The working directory, when recorded" })),
    branch: TextSetting.pipe(S.annotateKey({ description: "The git branch, when recorded" })),
    briefingReads: SessionBriefingReads.pipe(
      S.annotateKey({ description: "Briefing subjects and coverage when the harness's tool evidence was read" }),
      S.OptionFromOptionalNullOr,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    settings: RunSettings.pipe(S.annotateKey({ description: "The run's settings" })),
    startedAt: at,
    parsedBy,
    evidence
  }).pipe($I.annotate("WitnessSession", { description: "A session as one harness saw it" }))
) {
  static readonly FromJson = S.fromJsonString(WitnessSession).pipe(
    withStatics((codec) => ({
      decodeUnknownEffect: S.decodeUnknownEffect(codec)
    }))
  )

  static readonly Collection = jsonCollection(WitnessSession)
}

export declare namespace WitnessSession {
  /**
   * `WitnessSession` on the wire.
   *
   * @see {@link WitnessSession} for the schema that checks fields such as `kind` and `session`
   * @category models
   */
  export interface Encoded {
    readonly kind: "session"
    readonly session: SessionKey.Encoded
    readonly writer: Writer.Encoded
    readonly repository: string
    readonly root?: string
    readonly file?: string
    readonly worktree: TextSetting.Encoded
    readonly branch: TextSetting.Encoded
    readonly briefingReads?: SessionBriefingReads.Encoded | null | undefined
    readonly settings: RunSettings.Encoded
    readonly startedAt: string
    readonly parsedBy: string
    readonly evidence: A.NonEmptyReadonlyArray<string>
  }
}

const Role = LiteralKit(["Person", "Agent", "System"]).pipe($I.annotate("Role", { description: "Who spoke in a turn" }))

/**
 * One turn of a session
 *
 * @see {@link WitnessTurn.Encoded} for fields such as `kind` and `session`
 * @category models
 */
export class WitnessTurn extends S.Opaque<WitnessTurn, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(WitnessTable.Enum.turn),
    session,
    turn,
    role: Role.pipe(S.annotateKey({ description: "Who spoke" })),
    at,
    parsedBy,
    evidence
  }).pipe($I.annotate("WitnessTurn", { description: "One turn of a session" }))
) {}

export declare namespace WitnessTurn {
  /**
   * `WitnessTurn` on the wire.
   *
   * @see {@link WitnessTurn} for the schema that checks fields such as `kind` and `session`
   * @category models
   */
  export interface Encoded {
    readonly kind: "turn"
    readonly session: SessionKey.Encoded
    readonly turn: number
    readonly role: "Person" | "Agent" | "System"
    readonly at: string
    readonly parsedBy: string
    readonly evidence: A.NonEmptyReadonlyArray<string>
  }
}

/**
 * The tokens one model call used
 *
 * **Details**
 *
 * The tokens one model call used, as the harness counted them.
 *
 * @see {@link Usage.Encoded} for fields such as `input` and `output`
 * @category models
 */
export class Usage extends S.Opaque<Usage, { readonly brand: unique symbol }>()(
  S.Struct({
    input: S.Natural.pipe(S.annotateKey({ description: "Input tokens" })),
    output: S.Natural.pipe(S.annotateKey({ description: "Output tokens" })),
    cacheRead: S.Natural.pipe(S.annotateKey({ description: "Tokens read from the prompt cache" })),
    cacheWrite: S.Natural.pipe(S.annotateKey({ description: "Tokens written to the prompt cache" }))
  }).pipe($I.annotate("Usage", { description: "The tokens one model call used" }))
) {}

export declare namespace Usage {
  /**
   * `Usage` on the wire.
   *
   * @see {@link Usage} for the schema that checks fields such as `input` and `output`
   * @category models
   */
  export interface Encoded {
    readonly input: number
    readonly output: number
    readonly cacheRead: number
    readonly cacheWrite: number
  }
}

/**
 * One call to a model
 *
 * **Details**
 *
 * One call to a model, with the model the harness named and its usage.
 *
 * @see {@link WitnessModelCall.Encoded} for fields such as `kind` and `session`
 * @see {@link Usage} for the token counts recorded for this call
 * @category models
 */
export class WitnessModelCall extends S.Opaque<WitnessModelCall, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(WitnessTable.Enum.modelCall),
    session,
    turn,
    model: TextSetting.pipe(S.annotateKey({ description: "The model the harness says answered" })),
    effort: TextSetting.pipe(S.annotateKey({ description: "The reasoning effort of this call" })),
    usage: Usage.pipe(S.annotateKey({ description: "The tokens it used" })),
    at,
    parsedBy,
    evidence
  }).pipe($I.annotate("WitnessModelCall", { description: "One call to a model" }))
) {}

export declare namespace WitnessModelCall {
  /**
   * `WitnessModelCall` on the wire.
   *
   * @see {@link WitnessModelCall} for the schema that checks fields such as `kind` and `session`
   * @category models
   */
  export interface Encoded {
    readonly kind: "modelCall"
    readonly session: SessionKey.Encoded
    readonly turn: number
    readonly model: TextSetting.Encoded
    readonly effort: TextSetting.Encoded
    readonly usage: Usage.Encoded
    readonly at: string
    readonly parsedBy: string
    readonly evidence: A.NonEmptyReadonlyArray<string>
  }
}

/**
 * One call to a tool
 *
 * **Details**
 *
 * One call to a tool, and whether the harness recorded it as failed.
 *
 * @see {@link WitnessToolCall.Encoded} for fields such as `kind` and `session`
 * @category models
 */
export class WitnessToolCall extends S.Opaque<WitnessToolCall, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(WitnessTable.Enum.toolCall),
    session,
    turn,
    tool: S.NonEmptyString.pipe(S.annotateKey({ description: "The tool's name" })),
    failed: FlagSetting.pipe(S.annotateKey({ description: "Whether the call failed, when recorded" })),
    at,
    parsedBy,
    evidence
  }).pipe($I.annotate("WitnessToolCall", { description: "One call to a tool" }))
) {}

export declare namespace WitnessToolCall {
  /**
   * `WitnessToolCall` on the wire.
   *
   * @see {@link WitnessToolCall} for the schema that checks fields such as `kind` and `session`
   * @category models
   */
  export interface Encoded {
    readonly kind: "toolCall"
    readonly session: SessionKey.Encoded
    readonly turn: number
    readonly tool: string
    readonly failed: FlagSetting.Encoded
    readonly at: string
    readonly parsedBy: string
    readonly evidence: A.NonEmptyReadonlyArray<string>
  }
}

/**
 * One use of a skill
 *
 * @see {@link WitnessSkillUse.Encoded} for fields such as `kind` and `session`
 * @category models
 */
export class WitnessSkillUse extends S.Opaque<WitnessSkillUse, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(WitnessTable.Enum.skillUse),
    session,
    turn,
    skill: S.NonEmptyString.pipe(S.annotateKey({ description: "The skill's name" })),
    at,
    parsedBy,
    evidence
  }).pipe($I.annotate("WitnessSkillUse", { description: "One use of a skill" }))
) {}

export declare namespace WitnessSkillUse {
  /**
   * `WitnessSkillUse` on the wire.
   *
   * @see {@link WitnessSkillUse} for the schema that checks fields such as `kind` and `session`
   * @category models
   */
  export interface Encoded {
    readonly kind: "skillUse"
    readonly session: SessionKey.Encoded
    readonly turn: number
    readonly skill: string
    readonly at: string
    readonly parsedBy: string
    readonly evidence: A.NonEmptyReadonlyArray<string>
  }
}

/**
 * A sub-agent or workflow child the session started
 *
 * **Details**
 *
 * A sub-agent or workflow child the session started, by the id the harness gave it.
 *
 * @see {@link WitnessSpawn.Encoded} for fields such as `kind` and `session`
 * @category models
 */
export class WitnessSpawn extends S.Opaque<WitnessSpawn, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(WitnessTable.Enum.spawn),
    session,
    turn,
    child: S.NonEmptyString.pipe(S.annotateKey({ description: "The id the harness gave the child" })),
    agentType: TextSetting.pipe(S.annotateKey({ description: "The kind of agent started, when recorded" })),
    at,
    parsedBy,
    evidence
  }).pipe($I.annotate("WitnessSpawn", { description: "A sub-agent or workflow child the session started" }))
) {}

export declare namespace WitnessSpawn {
  /**
   * `WitnessSpawn` on the wire.
   *
   * @see {@link WitnessSpawn} for the schema that checks fields such as `kind` and `session`
   * @category models
   */
  export interface Encoded {
    readonly kind: "spawn"
    readonly session: SessionKey.Encoded
    readonly turn: number
    readonly child: string
    readonly agentType: TextSetting.Encoded
    readonly at: string
    readonly parsedBy: string
    readonly evidence: A.NonEmptyReadonlyArray<string>
  }
}

/**
 * A wait on a person
 *
 * **Details**
 *
 * A wait on a person: the agent asked and the session stood until an answer came.
 *
 * @see {@link WitnessWait.Encoded} for fields such as `kind` and `session`
 * @category models
 */
export class WitnessWait extends S.Opaque<WitnessWait, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(WitnessTable.Enum.wait),
    session,
    turn,
    at,
    waited: S.DurationFromMillis.pipe(S.annotateKey({ description: "How long the session stood" })),
    parsedBy,
    evidence
  }).pipe($I.annotate("WitnessWait", { description: "A wait on a person" }))
) {}

export declare namespace WitnessWait {
  /**
   * `WitnessWait` on the wire.
   *
   * @see {@link WitnessWait} for the schema that checks fields such as `kind` and `session`
   * @category models
   */
  export interface Encoded {
    readonly kind: "wait"
    readonly session: SessionKey.Encoded
    readonly turn: number
    readonly at: string
    readonly waited: number
    readonly parsedBy: string
    readonly evidence: A.NonEmptyReadonlyArray<string>
  }
}

/**
 * A compaction of the session's context
 *
 * @see {@link WitnessCompaction.Encoded} for fields such as `kind` and `session`
 * @category models
 */
export class WitnessCompaction extends S.Opaque<WitnessCompaction, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag(WitnessTable.Enum.compaction), session, turn, at, parsedBy, evidence }).pipe(
    $I.annotate("WitnessCompaction", { description: "A compaction of the session's context" })
  )
) {}

export declare namespace WitnessCompaction {
  /**
   * `WitnessCompaction` on the wire.
   *
   * @see {@link WitnessCompaction} for the schema that checks fields such as `kind` and `session`
   * @category models
   */
  export interface Encoded {
    readonly kind: "compaction"
    readonly session: SessionKey.Encoded
    readonly turn: number
    readonly at: string
    readonly parsedBy: string
    readonly evidence: A.NonEmptyReadonlyArray<string>
  }
}

/**
 * A captured file no parser could read
 *
 * **Details**
 *
 * A captured file no parser could read, counted so a gap shows beside every number.
 *
 * @see {@link WitnessUnread.Encoded} for fields such as `kind` and `harness`
 * @category models
 */
export class WitnessUnread extends S.Opaque<WitnessUnread, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(WitnessTable.Enum.unread),
    harness: Harness.pipe(S.annotateKey({ description: "The harness whose file it is" })),
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The file, relative to its source's root" })),
    reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Why the parser could not read it" })),
    parsedBy,
    evidence: S.Array(Sha256).pipe(
      S.annotateKey({ description: "Available evidence digests, empty when the file itself could not be read" })
    )
  }).pipe($I.annotate("WitnessUnread", { description: "A captured file no parser could read" }))
) {}

export declare namespace WitnessUnread {
  /**
   * `WitnessUnread` on the wire.
   *
   * @see {@link WitnessUnread} for the schema that checks fields such as `kind` and `harness`
   * @category models
   */
  export interface Encoded {
    readonly kind: "unread"
    readonly harness: Harness.Encoded
    readonly file: string
    readonly reason: string
    readonly parsedBy: string
    readonly evidence: ReadonlyArray<string>
  }
}

/**
 * A row of the Witness tables
 *
 * **Details**
 *
 * A row of the Witness tables; its kind names the table.
 *
 * @see {@link WitnessRow.Encoded} for the input alternatives including `WitnessSession.Encoded` and `WitnessTurn.Encoded`
 * @see {@link WitnessTable} for the table names used as row kinds
 * @category models
 */
export const WitnessRow = WitnessTable.mapMembers(() =>
  Tuple.make(
    WitnessSession,
    WitnessTurn,
    WitnessModelCall,
    WitnessToolCall,
    WitnessSkillUse,
    WitnessSpawn,
    WitnessWait,
    WitnessCompaction,
    WitnessUnread
  )
).pipe(S.toTaggedUnion("kind"), $I.annotate("WitnessRow", { description: "A row of the Witness tables" }), withJsonText)
export type WitnessRow = typeof WitnessRow.Type
export declare namespace WitnessRow {
  /**
   * The encoded form accepted by the `WitnessRow` schema.
   *
   * @see {@link WitnessRow} for the schema that distinguishes the cases including `WitnessSession.Encoded` and `WitnessTurn.Encoded`
   * @category models
   */
  export type Encoded =
    | WitnessSession.Encoded
    | WitnessTurn.Encoded
    | WitnessModelCall.Encoded
    | WitnessToolCall.Encoded
    | WitnessSkillUse.Encoded
    | WitnessSpawn.Encoded
    | WitnessWait.Encoded
    | WitnessCompaction.Encoded
    | WitnessUnread.Encoded
}
