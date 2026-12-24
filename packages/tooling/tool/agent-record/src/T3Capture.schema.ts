/**
 * The thread metadata, provider crosswalk and event rows captured from T3 Code's SQLite store.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * A T3 Code thread identifier safe in an evidence path
 *
 * @see {@link T3ThreadId.Encoded} for the t3 thread id supplied as a string
 * @category models
 */
export const T3ThreadId = S.String.check(S.isPattern(/^[A-Za-z0-9_:-]+$/)).pipe(
  $I.annotate("T3ThreadId", { description: "A T3 Code thread identifier safe in an evidence path" }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema),
    is: S.is(schema)
  }))
)
export type T3ThreadId = typeof T3ThreadId.Type
export declare namespace T3ThreadId {
  /**
   * The T3ThreadId representation on the wire.
   *
   * @see {@link T3ThreadId} for the schema that checks the t3 thread id supplied as a string
   * @category models
   */
  export type Encoded = string
}

const sqliteRow = S.Record(S.String, S.Unknown)

/**
 * T3 Code thread identity and start time
 *
 * @see {@link T3Thread.Encoded} for fields such as `thread_id` and `created_at`
 * @category models
 */
export class T3Thread extends S.Opaque<T3Thread, { readonly brand: unique symbol }>()(
  S.Struct({
    thread_id: T3ThreadId.pipe(S.annotateKey({ description: "Native T3 Code thread identifier" })),
    created_at: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "Recorded thread creation time" })),
    worktree_path: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Working tree recorded by T3 Code" }),
      S.OptionFromNullOr
    ),
    branch: S.NonEmptyString.pipe(S.annotateKey({ description: "Git branch recorded by T3 Code" }), S.OptionFromNullOr)
  }).pipe($I.annotate("T3Thread", { description: "T3 Code thread identity and start time" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(T3Thread)
}

export declare namespace T3Thread {
  /**
   * The T3Thread representation on the wire.
   *
   * @see {@link T3Thread} for the schema that checks fields such as `thread_id` and `created_at`
   * @category models
   */
  export interface Encoded {
    readonly thread_id: string
    readonly created_at: string
    readonly worktree_path: string | null
    readonly branch: string | null
  }
}

class T3PageData extends S.Opaque<T3PageData, { readonly brand: unique symbol }>()(
  S.Struct({
    thread: T3Thread.pipe(S.annotateKey({ description: "Thread that owns the evidence" })),
    events: S.Array(sqliteRow).pipe(S.annotateKey({ description: "Rows from a native T3 Code event table" })),
    providerThreads: S.Array(sqliteRow).pipe(
      S.annotateKey({ description: "Provider identities recorded for the T3 Code thread" })
    )
  }).pipe($I.annotate("T3PageData", { description: "Captured T3 Code event rows or provider identities" }))
) {}

/**
 * JSON evidence for a page of T3 Code events or provider identities
 *
 * @see {@link T3Page.Encoded} for the t3 page supplied as a string
 * @category models
 */
export const T3Page = T3PageData.pipe(
  S.fromJsonString,
  $I.annotate("T3Page", { description: "JSON evidence for a page of T3 Code events or provider identities" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeUnknownOption: S.decodeUnknownOption(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)
export type T3Page = typeof T3Page.Type
export declare namespace T3Page {
  /**
   * The T3Page representation on the wire.
   *
   * @see {@link T3Page} for the schema that checks the t3 page supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Path of the T3 Code thread as used by the Witness table.
 *
 * @category converting
 */
export const t3ThreadFile = (id: string): string => `${id}.t3.json`

/**
 * Find the stable thread identifier in a T3 Code evidence path.
 *
 * @category converting
 */
export const t3ThreadOf = (file: string): string => Str.replace(/\.t3(?:-legacy|-state)?\.json$/, "")(file)
