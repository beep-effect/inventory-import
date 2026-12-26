/**
 * The private list of sessions that one store erased for good. Every machine that captures into the store or rebuilds
 * from it reads the list, so that a session's next lines do not bring it back.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { StoredHarness } from "@beep/agent-record-model/Common"
import { EvidenceSender } from "@beep/agent-record-model/Evidence"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * A session's id as an erase and the list take it
 *
 * **Details**
 *
 * The harness's own id, and never the path or the name of the file that holds the session. A name such as
 * `sample.jsonl` would match no session, and the list would refuse nothing by it.
 *
 * @see {@link BareSessionId.Encoded} for the id as text
 * @category models
 */
export const BareSessionId = S.String.check(
  S.isPattern(/^(?!\.{1,2}$)(?!.*\.jsonl?$)[^/\\\s]+$/, {
    expected: "a session identifier without a path or a file ending"
  })
).pipe(
  $I.annotate("BareSessionId", { description: "A session's id as an erase and the list take it" }),
  withStatics((schema) => ({ is: S.is(schema) }))
)
export type BareSessionId = typeof BareSessionId.Type
export declare namespace BareSessionId {
  /**
   * The id as text.
   *
   * @see {@link BareSessionId} for the schema that checks its form
   * @category models
   */
  export type Encoded = string
}

/**
 * One session that a store refuses
 *
 * **Details**
 *
 * A session that an erase removed, with the person and machine it was erased from.
 *
 * @see {@link RefusedSession.Encoded} for fields such as `harness` and `sessionId`
 * @category models
 */
export class RefusedSession extends S.Opaque<RefusedSession, { readonly brand: unique symbol }>()(
  S.Struct({
    harness: StoredHarness.pipe(S.annotateKey({ description: "The harness of the session" })),
    sender: EvidenceSender.pipe(S.annotateKey({ description: "The person and machine the session was erased from" })),
    sessionId: BareSessionId.pipe(S.annotateKey({ description: "The harness's own id of the session" })),
    refusedAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the erase refused it" }))
  }).pipe($I.annotate("RefusedSession", { description: "One session that a store refuses" }))
) {}

export declare namespace RefusedSession {
  /**
   * One refused session as the list's JSON holds it.
   *
   * @see {@link RefusedSession} for the schema that checks fields such as `harness` and `sessionId`
   * @category models
   */
  export interface Encoded {
    readonly harness: StoredHarness.Encoded
    readonly sender: EvidenceSender.Encoded
    readonly sessionId: BareSessionId.Encoded
    readonly refusedAt: string
  }
}

/**
 * An erase that asks every machine to wait
 *
 * **Details**
 *
 * An erase at work. A machine with the list begins no other run once it has read the hold, which takes it two minutes at
 * most, and finishes one that is under way. The hold of an erase that was killed stops counting at its own time.
 *
 * @see {@link RefusalHold.Encoded} for the `id` and `until` fields
 * @category models
 */
export class RefusalHold extends S.Opaque<RefusalHold, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.NonEmptyString.pipe(S.annotateKey({ description: "The erase that holds, so that it lifts only its own" })),
    until: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the hold ends if nobody lifts it" }))
  }).pipe($I.annotate("RefusalHold", { description: "An erase that asks every machine to wait" }))
) {}

export declare namespace RefusalHold {
  /**
   * One hold as the list's JSON holds it.
   *
   * @see {@link RefusalHold} for the schema that checks the `id` and `until` fields
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly until: string
  }
}

/**
 * The sessions a store refuses
 *
 * **Details**
 *
 * Everything one store refuses, and the erases at work on it now. `writtenAt` is for people to read. No copy is chosen
 * by it, because the clocks of two machines can differ.
 *
 * @see {@link RefusedSessions.Encoded} for the `writtenAt`, `holds` and `entries` fields
 * @category models
 */
export class RefusedSessions extends S.Opaque<RefusedSessions, { readonly brand: unique symbol }>()(
  S.Struct({
    writtenAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the list was last written" })),
    holds: S.Array(RefusalHold).pipe(S.annotateKey({ description: "The erases at work" })),
    entries: S.Array(RefusedSession).pipe(S.annotateKey({ description: "The sessions refused" }))
  }).pipe($I.annotate("RefusedSessions", { description: "The sessions a store refuses" }))
) {
  /** The list as the text of its 1Password field. */
  static readonly FromJson = S.fromJsonString(RefusedSessions).pipe(
    $I.annotate("RefusedSessionsFromJson", { description: "The list of refused sessions as text" }),
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      encodeEffect: S.encodeEffect(schema)
    }))
  )
}

export declare namespace RefusedSessions {
  /**
   * The list's JSON, with its times as text.
   *
   * @see {@link RefusedSessions} for the schema that checks the `writtenAt`, `holds` and `entries` fields
   * @category models
   */
  export interface Encoded {
    readonly writtenAt: string
    readonly holds: ReadonlyArray<RefusalHold.Encoded>
    readonly entries: ReadonlyArray<RefusedSession.Encoded>
  }
}

/**
 * Where a 1Password field is
 *
 * **Details**
 *
 * An `op://` reference to one field of an item, with or without its section.
 *
 * @see {@link SecretReference.Encoded} for the reference as text
 * @category models
 */
export const SecretReference = S.String.check(
  S.isPattern(/^op:\/\/[^/]+(?:\/[^/]+){2,3}$/, { expected: "an op://vault/item/field reference" })
).pipe($I.annotate("SecretReference", { description: "Where a 1Password field is" }))
export type SecretReference = typeof SecretReference.Type
export declare namespace SecretReference {
  /**
   * The reference as text.
   *
   * @see {@link SecretReference} for the schema that checks its form
   * @category models
   */
  export type Encoded = string
}

/**
 * One store's list as this machine last read it
 *
 * **Details**
 *
 * The machine's own copy of a store's list, beside the place to read it again.
 *
 * @see {@link RefusedCopy.Encoded} for the `reference` and `list` fields
 * @category models
 */
export class RefusedCopy extends S.Opaque<RefusedCopy, { readonly brand: unique symbol }>()(
  S.Struct({
    reference: SecretReference.pipe(S.annotateKey({ description: "Where every machine reads the list" })),
    list: RefusedSessions.pipe(S.annotateKey({ description: "The list as last read" }))
  }).pipe($I.annotate("RefusedCopy", { description: "One store's list as this machine last read it" }))
) {
  /** The copy as its file holds it. */
  static readonly FromJson = S.fromJsonString(RefusedCopy).pipe(
    $I.annotate("RefusedCopyFromJson", { description: "The machine's copy of the list as text" }),
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      encodeEffect: S.encodeEffect(schema)
    }))
  )
}

export declare namespace RefusedCopy {
  /**
   * The copy's JSON on this machine.
   *
   * @see {@link RefusedCopy} for the schema that checks the `reference` and `list` fields
   * @category models
   */
  export interface Encoded {
    readonly reference: string
    readonly list: RefusedSessions.Encoded
  }
}
