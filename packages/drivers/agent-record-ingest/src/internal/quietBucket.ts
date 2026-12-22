/**
 * Only receipt objects can advance an enrolled harness's clock.
 *
 * @see {@link quietOnes} for the rule for deciding which arrivals reset the clock
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as HttpApiError from "effect/http-api/HttpApiError"

import type { R2Bucket, R2Object, SendEmail } from "@cloudflare/workers-types"

import { harnessNames } from "@beep/agent-record-model/Common"
import { Receipt } from "@beep/agent-record-model/Evidence"
import { WriterGrant } from "@beep/agent-record-model/Ingest"
import { withStatics } from "@beep/schema/SchemaUtils"

import { quietOnes } from "./quietRules.ts"
import type { QuietNotice } from "./quietSchema.ts"
import { Arrival, QuietInput } from "./quietSchema.ts"
import type { QuietWatchShape } from "./quietWatch.ts"
import { QuietWatch } from "./quietWatch.ts"

/**
 * Bindings used by the daily cron.
 *
 * @see {@link quietBucketLayer} for the watcher configured by these bindings
 * @category models
 */
export interface QuietBindings {
  readonly EVIDENCE: R2Bucket
  readonly QUIET_EMAIL: SendEmail
  readonly QUIET_FROM: string
  readonly QUIET_TO: string
}

const claimLifetime = Duration.hours(1)

const failed = () => HttpApiError.InternalServerError.make({})
type Failed = HttpApiError.InternalServerError
const receiptsJson = Receipt.pipe(
  S.Array,
  S.fromJsonString,
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

const list = Effect.fnUntraced(function* (input: {
  readonly bucket: R2Bucket
  readonly prefix: string
  readonly keep: (object: R2Object) => boolean
}): Effect.fn.Return<Array<R2Object>, Failed> {
  return yield* Stream.paginate(O.none<string>(), (cursor) =>
    Effect.tryPromise({
      try: () =>
        input.bucket.list({
          prefix: input.prefix,
          include: ["customMetadata"],
          ...(O.isNone(cursor) ? {} : { cursor: cursor.value })
        }),
      catch: failed
    }).pipe(
      Effect.map((page) => [
        A.filter(page.objects, input.keep),
        page.truncated ? O.some(O.some(page.cursor)) : O.none()
      ])
    )
  ).pipe(Stream.runCollect)
})

const read = Effect.fnUntraced(function* ({
  bucket,
  key
}: {
  readonly bucket: R2Bucket
  readonly key: string
}): Effect.fn.Return<O.Option<string>, Failed> {
  const object = yield* Effect.tryPromise({ try: () => bucket.get(key), catch: failed }).pipe(Effect.map(O.fromNullOr))
  if (O.isNone(object)) return O.none()
  return yield* Effect.tryPromise({ try: () => object.value.text(), catch: failed }).pipe(Effect.asSome)
})

const receivedHarnesses = Effect.fnUntraced(function* (input: {
  readonly bucket: R2Bucket
  readonly key: string
}): Effect.fn.Return<ReadonlyArray<Receipt>, Failed> {
  const text = yield* read(input)
  if (O.isNone(text)) return []
  // An invalid upload does not count as a receipt; keep looking at older objects for this harness.
  return yield* receiptsJson.decodeEffect(text.value).pipe(Effect.catchTag("SchemaError", () => Effect.succeed([])))
})

const arrivals = Effect.fnUntraced(function* ({
  bucket,
  grants
}: {
  readonly bucket: R2Bucket
  readonly grants: ReadonlyArray<WriterGrant>
}): Effect.fn.Return<Array<Arrival>, Failed> {
  const missing = HashSet.fromIterable(
    A.flatMap(grants, ({ enrollment, harnesses }) =>
      A.map(harnesses, (harness) => `${enrollment.person}/${enrollment.machine}/${harness}`)
    )
  )
  const objects = yield* list({
    bucket,
    prefix: "evidence/",
    keep: (object) => Str.endsWith("/receipts.json")(object.key)
  })
  const stamp = (object: R2Object) => object.customMetadata?.receivedAt
  const newest = Order.flip(Order.mapInput(Order.String, (object: R2Object) => String(stamp(object))))
  const found = yield* Stream.fromIterable(A.sort(objects, newest)).pipe(
    Stream.scanEffect(
      () => ({ missing, found: Chunk.empty<Arrival>() }),
      Effect.fnUntraced(function* (state, object): Effect.fn.Return<
        { readonly missing: HashSet.HashSet<string>; readonly found: Chunk.Chunk<Arrival> },
        Failed
      > {
        if (HashSet.size(state.missing) === 0) return state
        const person = object.customMetadata?.person
        const machine = object.customMetadata?.machine
        if (!HashSet.some(state.missing, (key) => Str.startsWith(`${person}/${machine}/`)(key))) return state
        const receipts = yield* receivedHarnesses({ bucket, key: object.key })
        return yield* Effect.reduce(
          receipts,
          () => state,
          Effect.fnUntraced(function* (state, receipt): Effect.fn.Return<
            { readonly missing: HashSet.HashSet<string>; readonly found: Chunk.Chunk<Arrival> },
            Failed
          > {
            const harness = receipt.source.harness
            const key = `${person}/${machine}/${harness}`
            if (!HashSet.has(state.missing, key)) return state
            const arrival = yield* Arrival.decodeUnknownEffect({
              person,
              machine,
              harness,
              receivedAt: stamp(object)
            }).pipe(Effect.mapError(failed))
            return { found: Chunk.append(state.found, arrival), missing: HashSet.remove(state.missing, key) }
          })
        )
      })
    ),
    Stream.takeUntil((state) => HashSet.size(state.missing) === 0),
    Stream.runLast,
    Effect.map(O.match({ onNone: Chunk.empty<Arrival>, onSome: (state) => state.found }))
  )
  return A.fromIterable(found)
})

/** Where a notice's claim is kept: one key per writer, harness and the receipt or enrollment that began the quiet. */
const noticeKey = (notice: QuietNotice): string => {
  const since = DateTime.formatIso(notice.since)
  const harness = harnessNames[notice.harness]
  return `notices/${notice.person}/${notice.machine}/${harness}/${notice.hasReceipt ? "receipt" : "enrollment"}-${since}`
}

/** Whether an earlier claim still holds the notice: it was sent, or its lease has not run out. */
const claimHeld = ({ prior, now }: { readonly prior: O.Option<R2Object>; readonly now: DateTime.Utc }): boolean =>
  O.isSome(prior) &&
  (O.isSome(O.fromUndefinedOr(prior.value.customMetadata?.sentAt)) ||
    DateTime.isGreaterThan(
      DateTime.fromDateUnsafe(prior.value.uploaded),
      DateTime.subtractDuration(now, claimLifetime)
    ))

// A conditional claim per `QuietNotice` suppresses repeats until a different receipt starts another quiet period.
// An interrupted send leaves a short lease; the next daily check retries it.
const notify = Effect.fnUntraced(function* ({
  env,
  notice,
  from,
  to
}: {
  readonly env: QuietBindings
  readonly notice: QuietNotice
  readonly from: string
  readonly to: string
}): Effect.fn.Return<void, Failed> {
  const since = DateTime.formatIso(notice.since)
  const harness = harnessNames[notice.harness]
  const last = notice.hasReceipt ? `Last receipt: ${since}.` : `No receipt since enrollment at ${since}.`
  const key = noticeKey(notice)
  const bucket = env.EVIDENCE
  const prior = yield* Effect.tryPromise({ try: () => bucket.head(key), catch: failed }).pipe(Effect.map(O.fromNullOr))
  const now = yield* DateTime.now
  if (claimHeld({ prior, now })) return
  const claim = yield* Effect.tryPromise({
    try: () =>
      bucket.put(key, DateTime.formatIso(now), {
        onlyIf: O.isNone(prior) ? { etagDoesNotMatch: "*" } : { etagMatches: prior.value.etag }
      }),
    catch: failed
  }).pipe(Effect.map(O.fromNullOr))
  if (O.isNone(claim)) return
  yield* Effect.tryPromise({
    try: () =>
      env.QUIET_EMAIL.send({
        from,
        to,
        subject: `Quiet agent: ${notice.machine} / ${harness}`,
        text: `${notice.person}/${notice.machine}, ${harness}: no receipt for 48 hours. ${last}`
      }),
    catch: failed
  })
  const marked = yield* Effect.tryPromise({
    try: () =>
      bucket.put(key, "sent", {
        onlyIf: { etagMatches: claim.value.etag },
        customMetadata: { sentAt: DateTime.formatIso(now) }
      }),
    catch: failed
  })
  if (O.isNone(O.fromNullOr(marked))) return yield* failed()
})

/**
 * The grant, receipt and notice stores share the ingest bucket.
 *
 * @see {@link QuietWatch} for the scheduled check this layer supplies
 * @see {@link quietOnes} for the rule that selects harnesses to report
 * @category layers
 */
export const quietBucketLayer = (env: QuietBindings) =>
  Layer.effect(
    QuietWatch,
    Effect.gen(function* (): Effect.fn.Return<QuietWatchShape, Config.ConfigError> {
      const provider = ConfigProvider.fromUnknown({ QUIET_FROM: env.QUIET_FROM, QUIET_TO: env.QUIET_TO })
      const from = yield* Config.String("QUIET_FROM").parse(provider)
      const to = yield* Config.String("QUIET_TO").parse(provider)
      const bucket = env.EVIDENCE
      const check: QuietWatchShape["check"] = Effect.fnUntraced(function* (now): Effect.fn.Return<void, Failed> {
        const tokens = yield* list({ bucket, prefix: "tokens/", keep: () => true })
        const grants = yield* Effect.forEach(
          tokens,
          Effect.fnUntraced(function* (token): Effect.fn.Return<O.Option<WriterGrant>, Failed> {
            const text = yield* read({ bucket, key: token.key })
            return O.isSome(text)
              ? yield* WriterGrant.FromJson.decodeEffect(text.value).pipe(Effect.mapError(failed), Effect.asSome)
              : O.none()
          }),
          { concurrency: 1 }
        ).pipe(Effect.map(A.getSomes))
        const receipts = yield* arrivals({ bucket, grants })
        yield* Effect.validate(
          quietOnes(QuietInput.make({ grants, receipts, now })),
          (notice) => notify({ env, notice, from, to }),
          { concurrency: 1, discard: true }
        ).pipe(Effect.mapError(failed))
      })
      return QuietWatch.of({ check })
    })
  )
