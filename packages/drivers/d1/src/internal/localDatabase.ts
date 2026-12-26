/**
 * The tests' D1: a real database in local workerd whose statements Node builds without a call.
 *
 * **Details**
 *
 * Preparing and binding keep the SQL and the values, and running a statement or a batch is one request. A Worker
 * beside the database prepares, binds and runs them on workerd's own binding, so workerd decides what is refused and
 * with which message.
 *
 * Miniflare's own proxy of the binding answers `prepare`, `bind` and the first use of each method with a request that
 * holds Node's whole thread until workerd replies. That was half the time of a test that imports a file.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { constTrue } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Semaphore from "effect/Semaphore"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"

import type { D1Database, D1PreparedStatement } from "@cloudflare/workers-types"
import { Miniflare, convertV4MiniflareOptions } from "miniflare"
import { unstable_readConfig } from "wrangler"

import { UnknownValue } from "@beep/schema/Wire"

import { D1Error } from "../D1.errors.ts"
import { $I } from "./identity.ts"

/**
 * The Worker beside the database. It makes each value again as it was given, then prepares, binds and runs on the real
 * binding. A failure answers D1's message and its cause's.
 */
const script = `
const value = (sent) => "plain" in sent ? sent.plain : Float64Array.from(sent.bytes)
const run = (db, { use, statements, argument }) => {
  const prepared = statements.map(({ sql, values }) => {
    const statement = db.prepare(sql)
    return values === null ? statement : statement.bind(...values.map(value))
  })
  return use === "batch" ? db.batch(prepared) : prepared[0][use](...argument)
}
export default {
  async fetch(request, env) {
    try {
      return Response.json({ _tag: "Answered", answer: await run(env.DB, await request.json()) })
    } catch (error) {
      return Response.json({ _tag: "Refused", message: error.message, cause: error.cause?.message ?? null })
    }
  }
}
`

/** What the Worker answers: D1's own answer as JSON, or the message D1 refused with and its cause's. */
const Reply = S.TaggedUnion({
  Answered: { answer: S.Any.pipe(S.annotateKey({ description: "D1's answer, as its binding gave it" })) },
  Refused: {
    message: S.String.pipe(S.annotateKey({ description: "The message D1 refused with" })),
    cause: S.OptionFromNullOr(S.String).pipe(S.annotateKey({ description: "The message of that error's cause" }))
  }
}).pipe($I.annotate("Reply", { description: "One answer of the Worker beside the test database" }))

const decodeReply = S.decodeEffect(S.fromJsonString(Reply))

/** A bound value as it is sent: itself where JSON keeps it, a buffer or a view as its numbers. */
type Sent = { readonly plain: unknown } | { readonly bytes: ReadonlyArray<unknown> }

/** JSON has no word for NaN and the infinities, so they go as text, which the Worker reads back as the same numbers. */
const inJson = (element: unknown) =>
  P.isNumber(element) && !globalThis.Number.isFinite(element) ? String(element) : element

const sent = (value: unknown): Sent =>
  Match.value(value).pipe(
    Match.withReturnType<Sent>(),
    Match.when(Match.instanceOf(ArrayBuffer), (buffer) => ({ bytes: [...new Uint8Array(buffer)] })),
    Match.when(ArrayBuffer.isView, (view) => ({
      bytes: P.isIterable(view) ? A.map(A.fromIterable(view), inJson) : []
    })),
    Match.orElse((plain) => ({ plain }))
  )

/** The values every D1 takes. Any other is shown to workerd's own `bind` first. */
const isOrdinary = P.some([P.isString, P.isNumber, P.isBoolean, P.isNull])

/** A statement as it is kept in Node: its SQL, and its values once it is bound. */
interface Kept {
  readonly sql: string
  readonly values: ReadonlyArray<Sent> | null
}

/** One request: the statements, which of the binding's methods answers them, and what that method is given. */
interface Asked {
  readonly use: "all" | "batch" | "first" | "raw" | "run"
  readonly statements: ReadonlyArray<Kept>
  readonly argument: ReadonlyArray<unknown>
}

/** A `D1Database` whose `dump`, which only D1's alpha databases answer, always fails. */
type OpenedDatabase = Omit<D1Database, "dump"> & { readonly dump: () => Promise<never> }

/** The test database's binding, and what stops its workerd. */
interface LocalDatabase {
  readonly database: D1Database
  readonly dispose: Effect.Effect<void, Cause.UnknownError>
}

/**
 * Starts workerd with one empty in-memory database from a wrangler configuration that binds it as `DB`, and answers
 * the binding and how to stop it.
 *
 * **Details**
 *
 * Requests go out one at a time, in the order the statements were run. One D1 database runs them one at a time too.
 * `exec` and `withSession` are Miniflare's own, and `dump`, which reads only D1's alpha databases, is refused.
 * `batch` takes only statements this database prepared, not a session's: it fails on one, and says so.
 *
 * @category constructors
 */
export const openLocalDatabase = Effect.fnUntraced(function* (
  configPath: string
): Effect.fn.Return<LocalDatabase, D1Error, HttpClient.HttpClient> {
  const miniflare = yield* Effect.try({
    try: () => {
      const config = unstable_readConfig({ config: configPath })
      return new Miniflare(
        convertV4MiniflareOptions({
          modules: true,
          script,
          ...R.getSomes({ compatibilityDate: O.fromUndefinedOr(config.compatibility_date) }),
          d1Databases: A.map(config.d1_databases, (database) => database.binding)
        })
      )
    },
    catch: D1Error.atExecution
  })
  const dispose = Effect.tryPromise({
    try: () => miniflare.dispose(),
    catch: (cause) => new Cause.UnknownError(cause, "Failed to dispose the D1 test database")
  })
  const [url, own] = yield* Effect.all(
    [
      Effect.tryPromise({ try: () => miniflare.ready, catch: D1Error.atExecution }),
      Effect.tryPromise({ try: () => miniflare.getD1Database("DB"), catch: D1Error.atExecution })
    ],
    { concurrency: 1 }
  ).pipe(
    Effect.onError(() =>
      Effect.ignore(dispose, { log: "Warn", message: "A D1 test database that did not open could not be disposed" })
    )
  )
  const client = yield* HttpClient.HttpClient
  const turn = yield* Semaphore.make(1)
  const services = yield* Effect.context<never>()
  const kept = new WeakMap<D1PreparedStatement, Kept>()

  const answer = Effect.fnUntraced(function* (asked: Asked): Effect.fn.Return<any, Cause.UnknownError> {
    const body = yield* UnknownValue.FromJson.encodeEffect(asked).pipe(
      Effect.mapError((cause) => new Cause.UnknownError(cause, "The statement could not be sent as JSON"))
    )
    // Miniflare's own `dispatchFetch` reaches workerd through undici, which Bun replaces: there it asks DNS instead.
    const reply = yield* client.post(url, { body: HttpBody.text(body, "application/json") }).pipe(
      Effect.flatMap((response) => response.text),
      Effect.mapError((cause) => new Cause.UnknownError(cause, "The D1 test database could not be reached")),
      // A test that reads the spans a statement makes finds none of this request.
      Effect.provideService(HttpClient.TracerDisabledWhen, constTrue),
      Semaphore.withPermit(turn)
    )
    const read = yield* decodeReply(reply).pipe(
      Effect.mapError((cause) => new Cause.UnknownError(cause, "The D1 test database's answer could not be read"))
    )
    return yield* Reply.match(read, {
      Answered: (answered) => Effect.succeed(answered.answer),
      Refused: ({ message, cause }) =>
        O.match(cause, {
          onNone: () => new Cause.UnknownError(undefined, message),
          onSome: (because) => new Cause.UnknownError(new Cause.UnknownError(undefined, because), message)
        }).pipe(Effect.fail)
    })
  })
  const run = Effect.runPromiseWith(services)

  const statementOf = (statement: Kept): D1PreparedStatement => {
    const alone = (asked: Pick<Asked, "use" | "argument">) => answer({ ...asked, statements: [statement] })
    const prepared: D1PreparedStatement = {
      bind: (...values) => {
        // workerd's `bind` throws at once for a value it cannot take, so one it might refuse is bound there too.
        if (!A.every(values, isOrdinary)) own.prepare(statement.sql).bind(...values)
        return statementOf({ sql: statement.sql, values: A.map(values, sent) })
      },
      first: (...column: ReadonlyArray<string>) => run(alone({ use: "first", argument: column })),
      run: () => run(alone({ use: "run", argument: [] })),
      all: () => run(alone({ use: "all", argument: [] })),
      raw: (options?: { readonly columnNames?: boolean }) => run(alone({ use: "raw", argument: [options] }))
    }
    kept.set(prepared, statement)
    return prepared
  }

  const noDump = Effect.fail(new Cause.UnknownError(undefined, "Only an alpha D1 database has a dump"))
  const database: OpenedDatabase = {
    prepare: (sql) => statementOf({ sql, values: null }),
    batch: (statements) =>
      Effect.forEach(statements, (each) => Effect.fromNullishOr(kept.get(each)), { concurrency: 1 }).pipe(
        Effect.mapError((cause) => new Cause.UnknownError(cause, "A batch takes statements this database prepared")),
        Effect.flatMap((all) => answer({ use: "batch", statements: all, argument: [] })),
        run
      ),
    exec: (sql) => own.exec(sql),
    withSession: (constraintOrBookmark) => own.withSession(constraintOrBookmark),
    dump: () => run(noDump)
  }
  return { database, dispose }
})
