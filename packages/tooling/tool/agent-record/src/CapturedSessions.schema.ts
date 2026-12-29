/**
 * What this machine remembers of the sessions it captured, so that an hourly run looks only at those that changed.
 *
 * **Details**
 *
 * The one thing not to break: a session is noted as its files were when it was judged, never as they are after it was
 * captured. What was written in between makes it due again.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * The files of a session as they were at one time
 *
 * @see {@link SessionStamp.Encoded} for the `files`, `size`, `changedAt` and `changes` fields
 * @category models
 */
export class SessionStamp extends S.Opaque<SessionStamp, { readonly brand: unique symbol }>()(
  S.Struct({
    files: S.Natural.pipe(S.annotateKey({ description: "How many files it had, in every place" })),
    size: S.ByteSizeFromNumber.pipe(S.annotateKey({ description: "How many bytes they held together" })),
    changedAt: S.Finite.pipe(S.annotateKey({ description: "When the last of them changed, in milliseconds" })),
    changes: S.Finite.pipe(
      S.annotateKey({ description: "The times at which each of them last changed, in milliseconds, added up" })
    )
  }).pipe($I.annotate("SessionStamp", { description: "The files of a session as they were at one time" }))
) {}

export declare namespace SessionStamp {
  /**
   * How many files a session had, how large they were and when they changed.
   *
   * @see {@link SessionStamp} for the schema that checks the `files`, `size`, `changedAt` and `changes` fields
   * @category models
   */
  export interface Encoded {
    readonly files: number
    readonly size: number
    readonly changedAt: number
    readonly changes: number
  }
}

/**
 * A session that was captured, with its files as they were when it was judged
 *
 * @see {@link CapturedSession.Encoded} for the `session` and `stamp` fields
 * @category models
 */
export class CapturedSession extends S.Opaque<CapturedSession, { readonly brand: unique symbol }>()(
  S.Struct({
    session: S.NonEmptyString.pipe(S.annotateKey({ description: "The harness's identifier of the session" })),
    stamp: SessionStamp
  }).pipe(
    $I.annotate("CapturedSession", {
      description: "A session that was captured, with its files as they were when it was judged"
    })
  )
) {}

export declare namespace CapturedSession {
  /**
   * The session's identifier and its {@link SessionStamp.Encoded}.
   *
   * @see {@link CapturedSession} for the schema that checks the `session` and `stamp` fields
   * @category models
   */
  export interface Encoded {
    readonly session: string
    readonly stamp: SessionStamp.Encoded
  }
}

/**
 * The sessions this machine captured, and when it last took those that never rest
 *
 * @see {@link CapturedSessions.Encoded} for the `dailyAt`, `sessions` and `heldBack` fields
 * @category models
 */
export class CapturedSessions extends S.Opaque<CapturedSessions, { readonly brand: unique symbol }>()(
  S.Struct({
    dailyAt: S.OptionFromNullOr(S.DateTimeUtcFromString).pipe(
      S.annotateKey({ description: "When a run last took every thread that had changed, the active ones too" })
    ),
    sessions: S.Array(CapturedSession).pipe(S.annotateKey({ description: "One entry for each session captured" })),
    heldBack: S.Array(CapturedSession).pipe(
      S.withConstructorDefault(Effect.succeed([])),
      S.annotateKey({ description: "One entry for each session that the last run to try it could not take" })
    )
  }).pipe(
    $I.annotate("CapturedSessions", {
      description: "The sessions this machine captured, and when it last took those that never rest"
    })
  )
) {
  /** What is noted before the first run. */
  static readonly nothing: CapturedSessions = CapturedSessions.make({ dailyAt: O.none(), sessions: [] })

  /** The file's text. */
  static readonly FromJson = S.fromJsonString(CapturedSessions).pipe(
    $I.annotate("CapturedSessionsFromJson", { description: "The text of the file of captured sessions" }),
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      encodeEffect: S.encodeEffect(schema)
    }))
  )

  /** Each session's files as they were when it was last captured. */
  static readonly stamps = (self: CapturedSessions): HashMap.HashMap<string, SessionStamp> =>
    HashMap.fromIterable(A.map(self.sessions, ({ session, stamp }) => [session, stamp] as const))

  /** Each session that was held back, with its files as they were then. */
  static readonly heldBackAt = (self: CapturedSessions): HashMap.HashMap<string, SessionStamp> =>
    HashMap.fromIterable(A.map(self.heldBack, ({ session, stamp }) => [session, stamp] as const))

  /** The sessions with those given noted over the ones of the same name, and the time of the last daily run. */
  static readonly noting =
    (noted: Pick<CapturedSessions, "sessions" | "heldBack" | "dailyAt">) =>
    (self: CapturedSessions): CapturedSessions => {
      const tried = HashSet.fromIterable(A.map(A.appendAll(noted.sessions, noted.heldBack), ({ session }) => session))
      return CapturedSessions.make({
        dailyAt: noted.dailyAt,
        sessions: pipe(
          noted.sessions,
          A.reduce(CapturedSessions.stamps(self), (stamps, { session, stamp }) => HashMap.set(stamps, session, stamp)),
          HashMap.toEntries,
          A.map(([session, stamp]) => CapturedSession.make({ session, stamp }))
        ),
        heldBack: A.appendAll(
          A.filter(self.heldBack, ({ session }) => !HashSet.has(tried, session)),
          noted.heldBack
        )
      })
    }
}

export declare namespace CapturedSessions {
  /**
   * The time as text or null, and two arrays of {@link CapturedSession.Encoded} records.
   *
   * @see {@link CapturedSessions} for the schema that checks the `dailyAt`, `sessions` and `heldBack` fields
   * @category models
   */
  export interface Encoded {
    readonly dailyAt: string | null
    readonly sessions: ReadonlyArray<CapturedSession.Encoded>
    readonly heldBack: ReadonlyArray<CapturedSession.Encoded>
  }
}
