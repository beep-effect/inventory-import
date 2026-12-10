/**
 * What every layer of the record names: a content hash, a harness, a repository, the person, machine and account
 * behind a record, and a setting a harness may not have recorded. Nothing here names one repository's own things: a
 * repository is a field, never a constant.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"
import { storedTag } from "./internal/storedTag.ts"

/**
 * A SHA-256 digest as 64 lower-case hex digits
 *
 * **Details**
 *
 * A SHA-256 digest as 64 lower-case hex digits: the name of a segment's bytes, and the fingerprint of an erased
 * secret.
 *
 * @category models
 */
export const Sha256 = S.String.check(
  S.isPattern(/^[0-9a-f]{64}$/, { expected: "a SHA-256 digest as 64 lower-case hex digits" })
).pipe(
  S.brand("Sha256"),
  $I.annotate("Sha256", { description: "A SHA-256 digest as 64 lower-case hex digits" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeOption: S.decodeOption(schema)
  }))
)
export type Sha256 = typeof Sha256.Type
export declare namespace Sha256 {
  /**
   * The encoded form accepted by the `Sha256` schema.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * A coding-agent harness whose own files the record holds
 *
 * **Details**
 *
 * The coding-agent harnesses whose own files the record can hold. Only Claude Code is read at first; the others are
 * named so a source of theirs can be declared before its reader exists.
 *
 * @category models
 */
export const Harness = LiteralKit([
  "ClaudeCode",
  "Codex",
  "Grok",
  "T3Code",
  "Junie",
  "Cursor",
  "Antigravity",
  "OpenCode"
]).pipe($I.annotate("Harness", { description: "A coding-agent harness whose own files the record holds" }))
export type Harness = typeof Harness.Type
export declare namespace Harness {
  /**
   * The encoded form accepted by the `Harness` schema.
   *
   * @category models
   */
  export type Encoded = Harness
}

/**
 * The names printed in notices and used in their storage keys.
 *
 * @category constants
 */
export const harnessNames = {
  ClaudeCode: "claude-code",
  Codex: "codex",
  Grok: "grok",
  T3Code: "t3-code",
  Junie: "junie",
  Cursor: "cursor",
  Antigravity: "antigravity",
  OpenCode: "opencode"
} as const satisfies Record<Harness, string>

const earlierHarnessWords = [
  harnessNames.ClaudeCode,
  harnessNames.Codex,
  harnessNames.Grok,
  harnessNames.T3Code,
  harnessNames.Junie,
  harnessNames.Cursor,
  harnessNames.Antigravity,
  harnessNames.OpenCode
] as const
// literal-case: harness values recorded in immutable manifests and receipts before the rename
const EarlierHarness = S.Literals(earlierHarnessWords).transform([
  "ClaudeCode",
  "Codex",
  "Grok",
  "T3Code",
  "Junie",
  "Cursor",
  "Antigravity",
  "OpenCode"
])
/**
 * A harness name from a current or earlier record.
 *
 * @category models
 */
export const StoredHarness = S.Union([Harness, EarlierHarness]).pipe(
  $I.annotate("StoredHarness", { description: "A harness name from a current or earlier record." })
)
export type StoredHarness = typeof StoredHarness.Type
export declare namespace StoredHarness {
  /**
   * The encoded form accepted by the `StoredHarness` schema.
   *
   * @category models
   */
  export type Encoded = Harness | (typeof earlierHarnessWords)[number]
}

/**
 * A repository as owner/name
 *
 * **Details**
 *
 * A repository as `owner/name` on its forge, the field that scopes every record: a machine sends only the sessions
 * of the repositories it enrolled.
 *
 * @category models
 */
export const RepositoryName = S.String.check(
  S.isPattern(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/, { expected: "a repository as owner/name" })
).pipe(
  S.brand("RepositoryName"),
  $I.annotate("RepositoryName", { description: "A repository as owner/name" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)
export type RepositoryName = typeof RepositoryName.Type
export declare namespace RepositoryName {
  /**
   * The encoded form accepted by the `RepositoryName` schema.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * A person, as their GitHub login
 *
 * **Details**
 *
 * A person, as their GitHub login: bound to the ingest token the Worker issued, and stamped by the Worker.
 *
 * @category models
 */
export const GitHubLogin = S.String.check(
  S.isPattern(/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/, { expected: "a GitHub login" })
).pipe(S.brand("GitHubLogin"), $I.annotate("GitHubLogin", { description: "A person, as their GitHub login" }))
export type GitHubLogin = typeof GitHubLogin.Type
export declare namespace GitHubLogin {
  /**
   * The encoded form accepted by the `GitHubLogin` schema.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * A machine, as it enrolled
 *
 * **Details**
 *
 * A machine, as the name it enrolled under.
 *
 * @category models
 */
export const MachineName = S.String.check(
  S.isPattern(/^[a-z0-9][a-z0-9-]{0,62}$/, { expected: "a machine name of small letters, digits and hyphens" })
).pipe(S.brand("MachineName"), $I.annotate("MachineName", { description: "A machine, as it enrolled" }))
export type MachineName = typeof MachineName.Type
export declare namespace MachineName {
  /**
   * The encoded form accepted by the `MachineName` schema.
   *
   * @category models
   */
  export type Encoded = string
}

const SettingKind = LiteralKit(["Known", "Unknown"]).pipe(
  $I.annotate("SettingKind", { description: "Whether the harness recorded the setting" })
)

/**
 * A setting the harness did not record
 *
 * **Details**
 *
 * A setting the harness did not record. It is never filled with a default.
 *
 * @category models
 */
export class UnknownSetting extends S.Opaque<UnknownSetting, { readonly brand: unique symbol }>()(
  S.Struct({ kind: storedTag(SettingKind.Enum.Unknown)("unknown") }).pipe(
    $I.annotate("UnknownSetting", { description: "A setting the harness did not record" })
  )
) {}

export declare namespace UnknownSetting {
  /**
   * `UnknownSetting` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Unknown" | "unknown"
  }
}

/**
 * A text setting the harness recorded
 *
 * **Details**
 *
 * A text setting the harness recorded, as it recorded it: a model name, an effort, a version, a route.
 *
 * @category models
 */
export class KnownText extends S.Opaque<KnownText, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: storedTag(SettingKind.Enum.Known)("known"),
    value: S.NonEmptyString.pipe(S.annotateKey({ description: "The value, as the harness wrote it" }))
  }).pipe($I.annotate("KnownText", { description: "A text setting the harness recorded" }))
) {}

export declare namespace KnownText {
  /**
   * `KnownText` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Known" | "known"
    readonly value: string
  }
}

/**
 * A text setting, recorded or unknown
 *
 * **Details**
 *
 * A text setting, recorded or unknown. Decoding refuses a missing one: "Unknown" is written, never assumed.
 *
 * @category models
 */
export const TextSetting = SettingKind.mapMembers(() => Tuple.make(KnownText, UnknownSetting)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("TextSetting", { description: "A text setting, recorded or unknown" })
)
export type TextSetting = typeof TextSetting.Type
export declare namespace TextSetting {
  /**
   * The encoded form accepted by the `TextSetting` schema.
   *
   * @category models
   */
  export type Encoded = KnownText.Encoded | UnknownSetting.Encoded
}

/**
 * An on-or-off setting the harness recorded
 *
 * **Details**
 *
 * An on-or-off setting the harness recorded: ultracode, fast mode.
 *
 * @category models
 */
export class KnownFlag extends S.Opaque<KnownFlag, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: storedTag(SettingKind.Enum.Known)("known"),
    value: S.Boolean.pipe(S.annotateKey({ description: "Whether it was on" }))
  }).pipe($I.annotate("KnownFlag", { description: "An on-or-off setting the harness recorded" }))
) {}

export declare namespace KnownFlag {
  /**
   * `KnownFlag` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Known" | "known"
    readonly value: boolean
  }
}

/**
 * An on-or-off setting, recorded or unknown
 *
 * **Details**
 *
 * An on-or-off setting, recorded or unknown. An unrecorded flag is unknown, never off.
 *
 * @category models
 */
export const FlagSetting = SettingKind.mapMembers(() => Tuple.make(KnownFlag, UnknownSetting)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("FlagSetting", { description: "An on-or-off setting, recorded or unknown" })
)
export type FlagSetting = typeof FlagSetting.Type
export declare namespace FlagSetting {
  /**
   * The encoded form accepted by the `FlagSetting` schema.
   *
   * @category models
   */
  export type Encoded = KnownFlag.Encoded | UnknownSetting.Encoded
}

/**
 * The person, machine and account behind a record
 *
 * **Details**
 *
 * Who wrote a record: the person (stamped by the Worker from the token), the machine and the harness account. An
 * account the harness did not record is unknown.
 *
 * @category models
 */
export class Writer extends S.Opaque<Writer, { readonly brand: unique symbol }>()(
  S.Struct({
    person: GitHubLogin.pipe(S.annotateKey({ description: "The person, as the ingest token names them" })),
    machine: MachineName.pipe(S.annotateKey({ description: "The machine the record came from" })),
    account: TextSetting.pipe(S.annotateKey({ description: "The harness account, when the harness records it" }))
  }).pipe($I.annotate("Writer", { description: "The person, machine and account behind a record" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(Writer)
}

export declare namespace Writer {
  /**
   * `Writer` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly person: string
    readonly machine: string
    readonly account: TextSetting.Encoded
  }
}
