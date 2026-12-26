/**
 * What this machine once learnt about whose its threads are, kept for when a folder or a transcript is gone.
 *
 * **Details**
 *
 * The one thing not to break: a sign of a client or of doubt stays when the place that showed it is deleted. Only the
 * list of owners moves such a thread back.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { RepositoryName } from "@beep/agent-record-model/Common"
import { withStatics } from "@beep/schema/SchemaUtils"

import { Shown } from "./ThreadSigns.rules.ts"
import { $I } from "./internal/identity.ts"

/**
 * A repository that stood on this machine, with what told whose it is
 *
 * @see {@link LearntFolder.Encoded} for the `folder`, `remotes` and `keptBy` fields
 * @category models
 */
export class LearntFolder extends S.Opaque<LearntFolder, { readonly brand: unique symbol }>()(
  S.Struct({
    folder: S.NonEmptyString.pipe(S.annotateKey({ description: "Where it stood" })),
    remotes: S.Array(S.String).pipe(
      S.annotateKey({ description: "Every address its remotes ever had, the latest first" })
    ),
    keptBy: S.OptionFromNullOr(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The repository that kept its settings, for a linked worktree or a submodule" })
    )
  }).pipe(
    $I.annotate("LearntFolder", { description: "A repository that stood on this machine, with what told whose it is" })
  )
) {
  /** What is known of one folder after it was looked at again. No address is forgotten. */
  static readonly after =
    (before: O.Option<LearntFolder>) =>
    (now: LearntFolder): LearntFolder =>
      O.match(before, {
        onNone: () => now,
        onSome: ({ remotes, keptBy }) =>
          LearntFolder.make({
            folder: now.folder,
            remotes: A.dedupe(A.appendAll(now.remotes, remotes)),
            keptBy: O.firstSomeOf([now.keptBy, keptBy])
          })
      })
}

export declare namespace LearntFolder {
  /**
   * A folder with the addresses of its remotes.
   *
   * @see {@link LearntFolder} for the schema that checks the `folder`, `remotes` and `keptBy` fields
   * @category models
   */
  export interface Encoded {
    readonly folder: string
    readonly remotes: ReadonlyArray<string>
    readonly keptBy: string | null
  }
}

/**
 * The starter that a session's first message led to, and the other threads that gave the same message before it
 *
 * @see {@link LearntStarter.Encoded} for the `starter` and `others` fields
 * @category models
 */
export class LearntStarter extends S.Opaque<LearntStarter, { readonly brand: unique symbol }>()(
  S.Struct({
    starter: S.NonEmptyString.pipe(S.annotateKey({ description: "The first session of the thread that is followed" })),
    others: S.Array(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The other threads that gave the same message before it" })
    )
  }).pipe(
    $I.annotate("LearntStarter", {
      description:
        "The starter that a session's first message led to, and the other threads that gave the same message before it"
    })
  )
) {}

export declare namespace LearntStarter {
  /**
   * Sessions by their identifiers.
   *
   * @see {@link LearntStarter} for the schema that checks the `starter` and `others` fields
   * @category models
   */
  export interface Encoded {
    readonly starter: string
    readonly others: ReadonlyArray<string>
  }
}

/**
 * One transcript of a session by the name that its copies share, and the largest it was
 *
 * @see {@link LearntFile.Encoded} for the `name` and `size` fields
 * @category models
 */
export class LearntFile extends S.Opaque<LearntFile, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "What every copy of it is called" })),
    size: S.Natural.pipe(S.annotateKey({ description: "How many bytes the largest copy held" }))
  }).pipe(
    $I.annotate("LearntFile", {
      description: "One transcript of a session by the name that its copies share, and the largest it was"
    })
  )
) {}

export declare namespace LearntFile {
  /**
   * A transcript's name and its size in bytes.
   *
   * @see {@link LearntFile} for the schema that checks the `name` and `size` fields
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly size: number
  }
}

/**
 * What a session showed when its files were last read
 *
 * @see {@link LearntSession.Encoded} for fields such as `files` and `shown`
 * @category models
 */
export class LearntSession extends S.Opaque<LearntSession, { readonly brand: unique symbol }>()(
  S.Struct({
    session: S.NonEmptyString.pipe(S.annotateKey({ description: "The harness's identifier of the session" })),
    repository: S.OptionFromNullOr(RepositoryName).pipe(
      S.annotateKey({ description: "The repository it was first captured under" })
    ),
    files: S.Array(LearntFile).pipe(S.annotateKey({ description: "Its transcripts, each once" })),
    shown: Shown,
    matched: S.OptionFromNullOr(LearntStarter).pipe(
      S.annotateKey({ description: "The starter found by its first message, if one was" })
    )
  }).pipe($I.annotate("LearntSession", { description: "What a session showed when its files were last read" }))
) {
  /** Whether each transcript that was read before is still there and no smaller, so that nothing it showed is lost. */
  static readonly isWhole =
    (now: LearntSession["files"]) =>
    (self: LearntSession): boolean =>
      A.every(self.files, ({ name, size }) => A.some(now, (one) => one.name === name && one.size >= size))

  /**
   * What is known of a session that lost a transcript, by what is left of it.
   *
   * **Details**
   *
   * What is left holds the same lines as before, so of the lines in one folder the larger number counts.
   */
  static readonly withLost =
    (before: LearntSession) =>
    (now: LearntSession): LearntSession =>
      LearntSession.make({
        session: now.session,
        repository: O.firstSomeOf([before.repository, now.repository]),
        files: pipe(
          A.groupBy(A.appendAll(before.files, now.files), ({ name }) => name),
          R.toEntries,
          A.map(([name, same]) =>
            LearntFile.make({
              name,
              size: A.max(
                A.map(same, ({ size }) => size),
                Num.Order
              )
            })
          )
        ),
        shown: Shown.ofCopies([before.shown, now.shown]),
        matched: O.firstSomeOf([now.matched, before.matched])
      })
}

export declare namespace LearntSession {
  /**
   * What one session showed, as plain data.
   *
   * @see {@link LearntSession} for the schema that checks fields such as `files` and `shown`
   * @category models
   */
  export interface Encoded {
    readonly session: string
    readonly repository: RepositoryName.Encoded | null
    readonly files: ReadonlyArray<LearntFile.Encoded>
    readonly shown: Shown.Encoded
    readonly matched: LearntStarter.Encoded | null
  }
}

/**
 * All that this machine once learnt about whose its threads are
 *
 * @see {@link Learnt.Encoded} for the `folders` and `sessions` fields
 * @category models
 */
export class Learnt extends S.Opaque<Learnt, { readonly brand: unique symbol }>()(
  S.Struct({
    folders: S.Array(LearntFolder).pipe(
      S.withConstructorDefault(Effect.succeed([])),
      S.annotateKey({ description: "One entry for each repository that a thread ran in or opened a file of" })
    ),
    sessions: S.Array(LearntSession).pipe(
      S.withConstructorDefault(Effect.succeed([])),
      S.annotateKey({ description: "One entry for each session that was read" })
    )
  }).pipe($I.annotate("Learnt", { description: "All that this machine once learnt about whose its threads are" }))
) {
  /** What is known before the first run. */
  static readonly nothing: Learnt = Learnt.make({})

  /** The file's text. */
  static readonly FromJson = S.fromJsonString(Learnt).pipe(
    $I.annotate("LearntFromJson", { description: "The text of the file that keeps what was learnt" }),
    withStatics((schema) => ({
      decodeEffect: S.decodeEffect(schema),
      encodeEffect: S.encodeEffect(schema)
    }))
  )

  /** The same in one order, so that two runs over the same threads write the same text. */
  static readonly inOrder = ({ folders, sessions }: Pick<Learnt, "folders" | "sessions">): Learnt =>
    Learnt.make({
      folders: A.sort(
        folders,
        Order.mapInput(Str.Order, ({ folder }: LearntFolder) => folder)
      ),
      sessions: A.sort(
        sessions,
        Order.mapInput(Str.Order, ({ session }: LearntSession) => session)
      )
    })
}

export declare namespace Learnt {
  /**
   * The repositories and sessions as plain data.
   *
   * @see {@link Learnt} for the schema that checks the `folders` and `sessions` fields
   * @category models
   */
  export interface Encoded {
    readonly folders: ReadonlyArray<LearntFolder.Encoded>
    readonly sessions: ReadonlyArray<LearntSession.Encoded>
  }
}
