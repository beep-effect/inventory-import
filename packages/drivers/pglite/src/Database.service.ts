/**
 * A worker holds the Web Lock until the last statement has finished and PGlite has closed.
 * One Effect client at a time runs both the bundled migrations and every Drizzle transaction. After the browser refused
 * to store the files, the owner replaces the engine under the same lock.
 *
 * @packageDocumentation
 */

import * as PgliteClient from "@effect/sql-pglite/PgliteClient"
import * as PgliteMigrator from "@effect/sql-pglite/PgliteMigrator"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as SqlClient from "effect/sql/SqlClient"

import { PGlite } from "@electric-sql/pglite"
import * as Pg from "drizzle-orm/effect-pglite"

import { requestLock } from "@beep/browser/Locks"
import { browserLocks } from "@beep/browser/Window"

import { $I } from "./internal/identity.ts"
import type { Reserve } from "./internal/reserve.ts"
import { giveUp, keep } from "./internal/reserve.ts"
import { SavedFiles } from "./internal/savedFiles.ts"

/**
 * A private browser database operation did not finish
 *
 * **Details**
 *
 * A refusal safe to pass to the page without disclosing SQL, bound values or file names. `Open` is a lock, a
 * permission or a file that did not open. `Newer` is a database holding every migration this build knows and more.
 * `Upgrade` is any other refusal before the service is ready. `Transaction` is a statement or a commit that failed. `ReadOnly` is
 * a change tried while the database was open for reading only.
 *
 * **Gotchas**
 *
 * Retrying does not help with `Newer`. Only a build that knows the later migrations opens the database.
 *
 * `because` is what the browser said when it refused to store the files. Its own estimate of free space is not asked:
 * it can report gigabytes while a save is refused.
 *
 * @see {@link DatabaseFailure.Encoded} for the shape copied between runtimes.
 * @category errors
 */
export class DatabaseFailure extends S.TaggedError<DatabaseFailure, { readonly brand: unique symbol }>(
  $I.id("DatabaseFailure")
)(
  "DatabaseFailure",
  {
    during: S.Literals(["Open", "Newer", "Upgrade", "Transaction", "ReadOnly"]).annotateKey({
      description: "The operation to retry, or Newer when a later version of the app saved the database"
    }),
    because: S.Literals(["Full", "Refused"])
      .annotateKey({
        description: "Full when the browser had no room left to store the files, Refused for every other reason"
      })
      .pipe(S.withConstructorDefault(Effect.succeed("Refused" as const)))
  },
  { description: "A private browser database operation did not finish" }
) {
  /** Whether a value is this failure. */
  static readonly is = S.is(this)
}
export declare namespace DatabaseFailure {
  /**
   * A refusal on the worker wire.
   *
   * @see {@link DatabaseFailure} for validation when reading this representation.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DatabaseFailure"
    readonly during: "Open" | "Newer" | "Upgrade" | "Transaction" | "ReadOnly"
    readonly because: "Full" | "Refused"
  }
}

/**
 * The only builders available inside a transaction. Neither the raw client nor a second transaction is exposed.
 *
 * @category models
 */
export interface Builders extends Pick<Pg.EffectPgDatabase, "select" | "insert" | "update" | "delete"> {}

/**
 * Whether the database stores changes or only shows its last saved state
 *
 * @see {@link Access.Encoded} for the words as they are written.
 * @category models
 */
export const Access = S.Literals(["Writing", "Reading"]).pipe(
  $I.annotate("Access", { description: "Whether the database stores changes or only shows its last saved state" })
)
export type Access = typeof Access.Type
export declare namespace Access {
  /**
   * The word itself, as it is written.
   *
   * @see {@link Access} for what each word means
   * @category models
   */
  export type Encoded = "Writing" | "Reading"
}

/**
 * A scoped connection after all migrations have committed.
 *
 * **Details**
 *
 * Once the browser refused to store the files, the engine holds changes that were never saved. Every later
 * transaction then fails with the reason of that refusal until {@link DatabaseShape.open} has opened the last saved
 * state again.
 *
 * @category services
 */
export interface DatabaseShape {
  /** The number of migrations applied when the database was first opened. */
  readonly applied: number
  /** None after a refused copy or a discard, until the database is opened again. */
  readonly access: Effect.Effect<O.Option<Access>>
  /** Closes the engine. What the browser refused to store is gone with it. The lock stays held, so no other owner can open the database. */
  readonly discard: Effect.Effect<void>
  /**
   * Opens the last saved state again, without anything a refused copy left in memory. For `Reading` nothing is copied
   * back, so it needs no room, and a migration that is still missing runs in memory only.
   */
  readonly open: (access: Access) => Effect.Effect<void, DatabaseFailure>
  /**
   * Stores the reserve unless it is there. Call it when there is room, never straight after a rescue: the next change
   * may need that room.
   */
  readonly keepReserve: Effect.Effect<void, DatabaseFailure>
  /** Deletes the reserve, so that a full disk has room to open the database for writing once more. */
  readonly giveUpReserve: Effect.Effect<void, DatabaseFailure>
  /**
   * Writes the changed tables to their own files when the log of changes has grown long. The next opening repeats that
   * log, which needs room. Call it after a change that stored a lot, outside any transaction.
   */
  readonly shortenLog: Effect.Effect<void, DatabaseFailure>
  /** A result is delivered only after commit. Any failure rolls back the whole callback. */
  readonly transaction: <T, E, Env>(
    run: (tx: Builders) => Effect.Effect<T, E, Env>
  ) => Effect.Effect<T, DatabaseFailure, Env>
}

const unavailable = () => DatabaseFailure.make({ during: "Open" })
const upgradeFailed = () => DatabaseFailure.make({ during: "Upgrade" })

const saved = "idb://"
const isSaved = Str.startsWith(saved)

// Acquire the lock first. Scope finalizers close the engine before the browser can admit its successor.
const own = (name: string) =>
  O.match(browserLocks(), {
    onNone: () => Effect.fail(unavailable()),
    onSome: (locks) =>
      requestLock({ locks, name, options: { mode: "exclusive" }, refused: unavailable }).pipe(
        Effect.flatMap((held) => (held ? Effect.void : Effect.fail(unavailable())))
      )
  })

// An engine that never became ready refuses to close, and its connection to IndexedDB would stay open.
const letGo = (files: O.Option<SavedFiles>) =>
  files.pipe(
    O.map((held) => Effect.promise(() => held.closeFs())),
    Effect.transposeOption,
    Effect.ignoreCause({ log: "Debug", message: "An engine that did not open could not close its files" })
  )

const engine = (input: { readonly dataDir: string; readonly files: O.Option<SavedFiles> }) =>
  Effect.acquireRelease(
    Effect.tryPromise({
      try: () =>
        PGlite.create({
          relaxedDurability: false,
          ...O.match(input.files, { onNone: () => ({ dataDir: input.dataDir }), onSome: (fs) => ({ fs }) })
        }),
      catch: unavailable
    }).pipe(Effect.tapError(() => letGo(input.files))),
    (opened) => Effect.promise(() => opened.close())
  )

const connection = (input: { readonly dataDir: string; readonly files: O.Option<SavedFiles> }) =>
  Layer.unwrap(
    engine(input).pipe(
      Effect.map((liveClient) =>
        PgliteClient.layer({ liveClient }).pipe(
          Layer.catch(() =>
            Layer.effectContext<PgliteClient.PgliteClient | SqlClient.SqlClient, DatabaseFailure, never>(
              unavailable().pipe(Effect.fail)
            )
          )
        )
      )
    )
  )

const migrate = (steps: ReadonlyArray<ReadonlyArray<string>>) =>
  PgliteMigrator.fromRecord(
    R.fromEntries(
      A.map(steps, (statements, index) => [
        `${index + 1}_workspace`,
        SqlClient.SqlClient.pipe(
          Effect.flatMap((sql) =>
            Effect.forEach(statements, (statement) => sql.unsafe(statement), { discard: true, concurrency: 1 })
          )
        )
      ])
    )
  )

// A new database has no table of versions until the migrator makes it.
const storedVersions = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  const tables = yield* sql`SELECT 1 AS found WHERE to_regclass('effect_sql_migrations') IS NOT NULL`
  return A.isReadonlyArrayEmpty(tables)
    ? []
    : yield* sql`SELECT migration_id FROM effect_sql_migrations ORDER BY migration_id`
})

// The migrator looks only at the highest version, so a hole must be refused before it runs or it adds steps above it.
const admit = Effect.fn("Database.admit")(function* (
  known: number
): Effect.fn.Return<void, DatabaseFailure, SqlClient.SqlClient> {
  const versions = yield* storedVersions.pipe(Effect.catchCause(() => Effect.fail(upgradeFailed())))
  if (!A.every(versions, (row, index) => row.migration_id === index + 1)) return yield* upgradeFailed()
  if (versions.length > known) return yield* DatabaseFailure.make({ during: "Newer" })
})

interface Location {
  readonly dataDir: string
  readonly migrations: ReadonlyArray<ReadonlyArray<string>>
}

/** One engine over the saved files. An owner replaces it without letting go of the lock. */
interface Session {
  readonly access: Access
  readonly applied: number
  readonly db: Pg.EffectPgDatabase
  /** Runs on the one connection, between two transactions. */
  readonly shorten: Effect.Effect<void, DatabaseFailure>
  readonly scope: Scope.Closeable
  /** None for a database that is not kept in IndexedDB. */
  readonly files: O.Option<SavedFiles>
}

const failed = (input: {
  readonly during: DatabaseFailure["during"]
  readonly because: O.Option<DatabaseFailure["because"]>
}) => {
  const { during } = input
  return O.match(input.because, {
    onNone: () => DatabaseFailure.make({ during }),
    onSome: (because) => DatabaseFailure.make({ during, because })
  })
}

const reasonFor = (isFull: boolean): DatabaseFailure["because"] => (isFull ? "Full" : "Refused")
const refusalOf = (files: O.Option<SavedFiles>) =>
  files.pipe(
    O.flatMap((held: SavedFiles) => held.refusedAsFull),
    O.map(reasonFor)
  )

// An opening after a crash or a refused save repeats the log and rewrites every file it names. A reserve of 8 MB has room
// for that only while the log is short.
const longestLog = 1_000_000

const shortenOn = Effect.fn("Database.shorten")(function* (input: {
  readonly sql: SqlClient.SqlClient
  readonly files: Session["files"]
}): Effect.fn.Return<void, DatabaseFailure> {
  const { files, sql } = input
  const refused = () => failed({ during: "Transaction", because: refusalOf(files) })
  const long = yield* sql`
    SELECT 1 AS found FROM pg_control_checkpoint()
    WHERE pg_wal_lsn_diff(pg_current_wal_lsn(), redo_lsn) > ${longestLog}
  `.pipe(Effect.mapError(refused))
  if (A.isReadonlyArrayNonEmpty(long)) yield* sql`CHECKPOINT`.pipe(Effect.mapError(refused))
})

const upgraded = Effect.fn("Database.upgraded")(
  function* (
    input: Pick<Location, "migrations"> & Pick<Session, "access" | "files">
  ): Effect.fn.Return<
    Pick<Session, "applied" | "db" | "shorten">,
    unknown,
    PgliteClient.PgliteClient | SqlClient.SqlClient
  > {
    const { access, files, migrations } = input
    const changes = yield* PgliteMigrator.run({ loader: migrate(migrations) })
    const sql = yield* SqlClient.SqlClient
    // PostgreSQL refuses every change from here on. Nothing is copied, so a change would only seem to be saved.
    if (access === "Reading") yield* sql`SET default_transaction_read_only = on`
    const db = yield* Pg.makeWithDefaults({ jit: false, paramsInErrors: false })
    return { db, applied: changes.length, shorten: shortenOn({ sql, files }) }
  },
  Effect.catchCause(() => Effect.fail(upgradeFailed()))
)

const begin = Effect.fn("Database.begin")(function* (input: {
  readonly location: Location
  readonly access: Access
  readonly within: Scope.Scope
}): Effect.fn.Return<Session, DatabaseFailure> {
  const { access, location, within } = input
  const { dataDir, migrations } = location
  const scope = yield* Scope.fork(within)
  const files = isSaved(dataDir)
    ? O.some(new SavedFiles({ name: Str.slice(saved.length)(dataDir), copies: access === "Writing" }))
    : O.none()
  const opened = yield* Layer.buildWithScope(connection({ dataDir, files }), scope).pipe(
    Effect.flatMap((client) =>
      admit(migrations.length).pipe(
        Effect.andThen(upgraded({ access, files, migrations })),
        Effect.provideContext(client)
      )
    ),
    Effect.mapError(({ during }) => failed({ during, because: refusalOf(files) })),
    Effect.onError((cause) => Scope.close(scope, Exit.failCause(cause)))
  )
  return { ...opened, access, scope, files }
})

interface Held {
  readonly session: O.Option<Session>
  /** The reason of the last refusal, kept while the database is closed or only read. */
  readonly because: O.Option<DatabaseFailure["because"]>
}

// A copy the browser refused leaves changes in memory that were never saved.
const usable = (held: Held) => O.filter(held.session, ({ files }) => files.pipe(refusalOf, O.isNone))

const reasonOf = ({ because, session }: Held) =>
  session.pipe(
    O.flatMap(({ files }) => refusalOf(files)),
    O.orElse(() => because)
  )

const buildersOf = (input: { readonly tx: Builders; readonly changes: () => void }): Builders => {
  const { changes, tx } = input
  return {
    select: tx.select.bind(tx),
    get insert() {
      changes()
      return tx.insert.bind(tx)
    },
    get update() {
      changes()
      return tx.update.bind(tx)
    },
    get delete() {
      changes()
      return tx.delete.bind(tx)
    }
  }
}

// The files are copied when a transaction begins and when it ends. Once a copy was refused a rollback cannot be copied
// either, and Effect reports that as a defect beside the refusal or in place of it.
const told = <E>(input: {
  readonly cause: Cause.Cause<E>
  readonly files: Session["files"]
  readonly failure: () => DatabaseFailure
}): Cause.Cause<DatabaseFailure> => {
  const { cause, failure, files } = input
  const isRefused = files.pipe(refusalOf, O.isSome)
  return isRefused && !Cause.hasInterrupts(cause) ? Cause.fail(failure()) : Cause.map(cause, failure)
}

const transactionOn = (current: Ref.Ref<Held>): DatabaseShape["transaction"] =>
  Effect.fnUntraced(function* <T, E, Env>(
    run: (tx: Builders) => Effect.Effect<T, E, Env>
  ): Effect.fn.Return<T, DatabaseFailure, Env> {
    const held = yield* Ref.get(current)
    const session = usable(held)
    if (O.isNone(session)) return yield* failed({ during: "Transaction", because: reasonOf(held) })
    const { access, db, files } = session.value
    let isRefusedChange = false
    const changes = () => {
      isRefusedChange = access === "Reading"
    }
    const done = db.transaction((tx) => run(buildersOf({ tx, changes })))
    const failure = () =>
      isRefusedChange
        ? failed({ during: "ReadOnly", because: held.because })
        : failed({ during: "Transaction", because: refusalOf(files) })
    return yield* done.pipe(Effect.catchCause((cause) => Effect.failCause(told({ cause, files, failure }))))
  })

const shortenLogOn = Effect.fn("Database.shortenLog")(function* (
  current: Ref.Ref<Held>
): Effect.fn.Return<void, DatabaseFailure> {
  const held = yield* Ref.get(current)
  const session = usable(held)
  if (O.isNone(session) || session.value.access === "Reading") return
  yield* session.value.shorten
})

const noReserve = { keep: Effect.void, giveUp: Effect.void }

const reserveCalls = (reserve: Reserve) => {
  const refused = ({ isFull }: { readonly isFull: boolean }) =>
    DatabaseFailure.make({ during: "Transaction", because: reasonFor(isFull) })
  return {
    keep: keep(reserve).pipe(Effect.mapError(refused)),
    // Another tab may hold the reserve open while it writes it. The rescue does not wait for that tab.
    giveUp: giveUp(reserve).pipe(
      Effect.timeoutOrElse({ duration: "5 seconds", orElse: () => Effect.fail({ isFull: false }) }),
      Effect.mapError(refused)
    )
  }
}

// A full disk refuses to open the database for writing. The last save can still be read.
const beginFirst = (input: { readonly location: Location; readonly within: Scope.Scope }) =>
  begin({ ...input, access: "Writing" }).pipe(
    Effect.catchIf(
      ({ because }) => because === "Full",
      () => begin({ ...input, access: "Reading" })
    )
  )

/**
 * The worker's transaction service. Supply append-only migration steps bundled into the worker, never user input.
 *
 * @category services
 */
export class Database extends Context.Service<Database, DatabaseShape>()($I.id("Database")) {
  /**
   * Open once per owner. IndexedDB locations wait for the previous worker to close before starting PGlite. When the
   * browser has no room to open one for writing, it is opened for reading only.
   */
  static readonly layer = ({
    dataDir,
    beforeOpen,
    migrations,
    reserve
  }: Location & {
    /** The database deleted first when the disk is full. Without one, `keepReserve` and `giveUpReserve` do nothing. */
    readonly reserve?: { readonly name: string; readonly bytes: number }
    /** Recheck authorization after the wait for any prior owner, before opening a file. */
    readonly beforeOpen: Effect.Effect<void, DatabaseFailure>
  }): Layer.Layer<Database, DatabaseFailure> =>
    Layer.effect(
      Database,
      Effect.gen(function* () {
        const location = { dataDir, migrations }
        const within = yield* Effect.scope
        if (isSaved(dataDir)) yield* own(dataDir)
        yield* beforeOpen
        const first = yield* beginFirst({ location, within })
        const current = yield* Ref.make<Held>({
          session: O.some(first),
          because: first.access === "Reading" ? O.some("Full") : O.none()
        })
        const applied: DatabaseShape["applied"] = first.applied
        const access: DatabaseShape["access"] = Ref.get(current).pipe(
          Effect.map((held) => O.map(usable(held), (session) => session.access))
        )
        const discard: DatabaseShape["discard"] = Effect.gen(function* () {
          const held = yield* Ref.get(current)
          yield* Ref.set(current, { session: O.none(), because: reasonOf(held) })
          if (O.isSome(held.session)) yield* Scope.close(held.session.value.scope, Exit.void)
        }).pipe(Effect.uninterruptible)
        const open: DatabaseShape["open"] = Effect.fn("Database.open")(function* (
          wanted
        ): Effect.fn.Return<void, DatabaseFailure> {
          yield* discard
          const session = yield* begin({ location, within, access: wanted }).pipe(
            Effect.tapError(({ because }) => Ref.update(current, (held) => ({ ...held, because: O.some(because) })))
          )
          yield* Ref.update(current, (held) => ({ ...held, session: O.some(session) }))
        }, Effect.uninterruptible)
        const transaction: DatabaseShape["transaction"] = transactionOn(current)
        const shortenLog: DatabaseShape["shortenLog"] = shortenLogOn(current)
        const calls = O.match(O.fromUndefinedOr(reserve), { onNone: () => noReserve, onSome: reserveCalls })
        const keepReserve: DatabaseShape["keepReserve"] = calls.keep
        const giveUpReserve: DatabaseShape["giveUpReserve"] = calls.giveUp
        return Database.of({ applied, access, discard, giveUpReserve, keepReserve, open, shortenLog, transaction })
      })
    )
}
