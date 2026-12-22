/**
 * A replay candidate: a failing case the agent loop cut from one session that an outcome marks as failed, kept on the
 * loop's own prefix of the private bucket and never in a repository. The failure is a merge the session is linked to
 * whose lines were rewritten within thirty days, or which a later commit reverted. A session the loop could not cut is
 * a reason, never a silent skip.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"
import * as Base64Url from "effect/encoding/Base64Url"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { RepositoryName, Sha256, harnessNames } from "./Common.schema.ts"
import { ObjectKey } from "./Evidence.schema.ts"
import { CommitId } from "./Outcome.schema.ts"
import { ParserVersion, SessionKey } from "./Witness.schema.ts"
import { $I } from "./internal/identity.ts"

const FailureKind = LiteralKit(["Reworked", "Reverted"]).pipe(
  $I.annotate("FailureKind", { description: "Which outcome marks a merge as failed" })
)

/**
 * A merge whose lines were rewritten within thirty days
 *
 * @see {@link Reworked.Encoded} for fields such as `kind` and `by`
 * @category models
 */
export class Reworked extends S.Opaque<Reworked, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(FailureKind.Enum.Reworked),
    by: S.NonEmptyArray(CommitId).pipe(S.annotateKey({ description: "The commits that rewrote them" })),
    lines: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "How many of the merge's lines were rewritten" })
    )
  }).pipe($I.annotate("Reworked", { description: "A merge whose lines were rewritten within thirty days" }))
) {}

export declare namespace Reworked {
  /**
   * A reworked failure, as stored.
   *
   * @see {@link Reworked} for the schema that checks fields such as `kind` and `by`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Reworked"
    readonly by: A.NonEmptyReadonlyArray<string>
    readonly lines: number
  }
}

/**
 * A merge a later commit reverted
 *
 * @see {@link Reverted.Encoded} for the `kind` and `by` fields
 * @category models
 */
export class Reverted extends S.Opaque<Reverted, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag(FailureKind.Enum.Reverted),
    by: CommitId.pipe(S.annotateKey({ description: "The commit that reverted it" }))
  }).pipe($I.annotate("Reverted", { description: "A merge a later commit reverted" }))
) {}

export declare namespace Reverted {
  /**
   * A reverted failure, as stored.
   *
   * @see {@link Reverted} for the schema that checks the `kind` and `by` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Reverted"
    readonly by: string
  }
}

/**
 * Why a merge counts as failed
 *
 * @see {@link Failure.Encoded} for the input alternatives {@link Reworked.Encoded} and {@link Reverted.Encoded}
 * @category models
 */
export const Failure = FailureKind.mapMembers(() => Tuple.make(Reworked, Reverted)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("Failure", { description: "Why a merge counts as failed" })
)
export type Failure = typeof Failure.Type
export declare namespace Failure {
  /**
   * A failure, as stored.
   *
   * @see {@link Failure} for the schema that distinguishes the cases {@link Reworked.Encoded} and {@link Reverted.Encoded}
   * @category models
   */
  export type Encoded = Reworked.Encoded | Reverted.Encoded
}

/**
 * A failing case cut from one session
 *
 * **Details**
 *
 * It holds the session, the merge it is linked to and why that merge failed, and the redacted text of the session's
 * own files with the segments it was read from.
 *
 * @see {@link ReplayCandidate.Encoded} for fields such as `repository` and `session`
 * @category models
 */
export class ReplayCandidate extends S.Opaque<ReplayCandidate, { readonly brand: unique symbol }>()(
  S.Struct({
    repository: RepositoryName.pipe(S.annotateKey({ description: "The enrolled repository the session worked in" })),
    session: SessionKey.pipe(S.annotateKey({ description: "The session the case was cut from" })),
    merge: CommitId.pipe(S.annotateKey({ description: "The merge the session is linked to by its own git facts" })),
    failure: Failure.pipe(S.annotateKey({ description: "Why that merge counts as failed" })),
    segments: S.NonEmptyArray(Sha256).pipe(
      S.annotateKey({ description: "The redacted segments the text was read from, in order" })
    ),
    transcript: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The redacted text of the session, as its harness wrote it" })
    ),
    cutBy: ParserVersion.pipe(S.annotateKey({ description: "The version of the cut that wrote it" }))
  }).pipe($I.annotate("ReplayCandidate", { description: "A failing case cut from one session" }))
) {
  static readonly decodeEffect = S.decodeEffect(ReplayCandidate)
  static readonly is = S.is(ReplayCandidate)
  static readonly FromJson = S.fromJsonString(ReplayCandidate).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec),
      encodeEffect: S.encodeEffect(codec)
    }))
  )

  static readonly Decoded = S.toType(ReplayCandidate).pipe(
    withStatics((codec) => ({
      decodeUnknownEffect: S.decodeUnknownEffect(codec)
    }))
  )
}

export declare namespace ReplayCandidate {
  /**
   * A replay candidate, as stored.
   *
   * @see {@link ReplayCandidate} for the schema that checks fields such as `repository` and `session`
   * @category models
   */
  export interface Encoded {
    readonly repository: string
    readonly session: SessionKey.Encoded
    readonly merge: string
    readonly failure: Failure.Encoded
    readonly segments: A.NonEmptyReadonlyArray<string>
    readonly transcript: string
    readonly cutBy: string
  }
}

/**
 * Why a failed merge's session could not be cut
 *
 * **Details**
 *
 * More than one session is linked to the merge, the session's segments are not in the record that was read, a
 * segment's bytes do not match its digest, the bytes are not text, or an erase removed the session or one of its
 * segments from the record.
 *
 * @see {@link UncutReason.Encoded} for the accepted uncut reason values
 * @category models
 */
export const UncutReason = LiteralKit([
  "SeveralSessions",
  "SegmentsMissing",
  "DigestMismatch",
  "NotText",
  "Erased"
]).pipe(
  $I.annotate("UncutReason", { description: "Why a failed merge's session could not be cut" }),
  withStatics((schema) => ({
    /**
     * The reason, in words a person can act on.
     *
     * @category getters
     */
    uncutWords: schema.match({
      SeveralSessions: () => "more than one session is linked to the merge, so none is cut",
      SegmentsMissing: () => "the session's segments are not in the record that was read",
      DigestMismatch: () => "a segment's bytes do not match its digest",
      NotText: () => "the session's bytes are not UTF-8 text",
      Erased: () => "the session, or a segment of it, was erased from the record, so the loop may not keep it"
    })
  }))
)
export type UncutReason = typeof UncutReason.Type
export declare namespace UncutReason {
  /**
   * A reason a case was not cut, as stored.
   *
   * @see {@link UncutReason} for the schema that checks the accepted uncut reason values
   * @category models
   */
  export type Encoded = UncutReason
}

/**
 * A failed merge whose session could not be cut
 *
 * @see {@link Uncut.Encoded} for fields such as `repository` and `merge`
 * @category models
 */
export class Uncut extends S.Opaque<Uncut, { readonly brand: unique symbol }>()(
  S.Struct({
    repository: RepositoryName.pipe(S.annotateKey({ description: "The enrolled repository" })),
    merge: CommitId.pipe(S.annotateKey({ description: "The failed merge" })),
    reason: UncutReason.pipe(S.annotateKey({ description: "Why it was not cut" }))
  }).pipe($I.annotate("Uncut", { description: "A failed merge whose session could not be cut" }))
) {}

export declare namespace Uncut {
  /**
   * A merge that was not cut, as stored.
   *
   * @see {@link Uncut} for the schema that checks fields such as `repository` and `merge`
   * @category models
   */
  export interface Encoded {
    readonly repository: string
    readonly merge: string
    readonly reason: UncutReason.Encoded
  }
}

/**
 * The prefix of the private bucket the agent loop may write to, and the only one.
 *
 * @category constants
 */
export const loopPrefix = "loop/"

/**
 * The prefix under which one repository's replay candidates are kept.
 *
 * @category getters
 */
export const candidatePrefix = (repository: RepositoryName): string => `${loopPrefix}candidates/${repository}/`

/**
 * The name a session's candidates are kept under, in every repository and merge: the harness's name and the
 * harness's session id in URL-safe base64, since a harness may use any characters in it.
 *
 * @category getters
 */
export const sessionName = (session: Pick<SessionKey, "harness" | "sessionId">): string =>
  `${harnessNames[session.harness]}-${Base64Url.encode(session.sessionId)}`

/**
 * Where a candidate is kept: one key for each session and merge, so cutting the same case again finds it stored.
 *
 * @category getters
 */
export const candidateKey = (candidate: Pick<ReplayCandidate, "repository" | "session" | "merge">): ObjectKey =>
  ObjectKey.make(`${candidatePrefix(candidate.repository)}${candidate.merge}/${sessionName(candidate.session)}.json`)

/**
 * The mark an erase of a whole session leaves, which the loop's door reads before keeping a candidate of it.
 *
 * @category getters
 */
export const erasedSessionMark = (session: Pick<SessionKey, "harness" | "sessionId">): string =>
  `erase/sessions/${sessionName(session)}`

/**
 * The mark an erase leaves for each segment it deleted, which the loop's door reads before keeping a candidate cut
 * from it.
 *
 * @category getters
 */
export const erasedSegmentMark = (sha256: Sha256): string => `erase/segments/${sha256}`
