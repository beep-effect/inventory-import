/**
 * Count repeated policy refusals across both browser launches and terminate an uncertain observation.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js"

import { withStatics } from "@beep/schema/SchemaUtils"

import { offTargetReason } from "./RequestGuard.rules.ts"

const report = S.fromJsonString(
  S.Struct({
    refusals: S.Array(S.Struct({ signature: S.String, count: S.Int })),
    driverRefusal: S.optionalKey(S.String),
    stopped: S.Boolean
  })
).pipe(withStatics((codec) => ({ encodeEffect: S.encodeEffect(codec) })))

/**
 * One refusal as capture counts it: its fixed label, its reason and the address refused
 *
 * @category models
 */
export interface CaptureRefusal {
  readonly key: string
  readonly reason: string
  /** The refused address; its origin and path, never its query, are part of what is counted. */
  readonly url: string
  /** The refused request's method, when it was a request: a read refused only for its host is not counted. */
  readonly method?: string | undefined
}

/**
 * Count one refusal by its label, its reason and the origin and path it was refused at.
 *
 * @category models
 */
export type Refusal = CaptureRefusals["onRefusal"]

/**
 * The refusal counter of one capture session, its stop and the receipt it writes.
 *
 * @category models
 */
export interface CaptureRefusals {
  /**
   * Count one refusal by its label, its reason and the origin and path it was refused at; the third of one kind
   * stops the session.
   *
   * **Example** (Counting one refused request)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import type { CaptureRefusals } from "./CaptureRefusals.task.ts"
   * import { captureRefusals } from "./CaptureRefusals.task.ts"
   *
   * const refusals: CaptureRefusals = Effect.runSync(captureRefusals({ hosts: ["app.example.test"] }))
   * refusals.onRefusal({ key: "HTTP", reason: "Denied path", url: "https://app.example.test/admin" })
   * ```
   */
  readonly onRefusal: (refused: CaptureRefusal) => void
  /** Record a fixed relay reason including only the method name and stop immediately. */
  readonly refuseDriver: (reason: string) => void
  readonly stop: (reason: string) => void
  readonly untilStopped: <A, E, R>(work: Effect.Effect<A, E, R>) => Effect.Effect<A, E | string, R>
  readonly isStopped: () => boolean
  readonly receipt: Effect.Effect<string, S.SchemaError>
}

/**
 * The label of a refused socket the target lists in `capture.ignoredSockets`: logged like any refusal, never counted
 * toward the session's stop
 *
 * @category constants
 */
export const ignoredSocket = "socket-ignored"

/**
 * The label of a request the sign-in browser sends after its landing check passed: that browser is offline and
 * closing, releases nothing more, and records nothing, so its refusals are logged and never counted
 *
 * @category constants
 */
export const signInClosed = "sign-in-closed"

// The labels of a socket's upgrade refusal: a socket to a host the target does not list is refused for that alone.
const upgradeKeys = ["socket-upgrade"]
const readMethods = ["GET", "HEAD"]

// A read, or a socket's upgrade, refused only because its host is not the target's: a page's fonts, a dev tool's
// script, a dev server's fallback socket. Anything sent to one of the target's quiet hosts too, whatever its method. A
// write to any other host, and any refusal on the target's own hosts, still counts.
const offTarget = ({
  refused,
  hosts,
  quietHosts
}: {
  readonly refused: CaptureRefusal
  readonly hosts: ReadonlyArray<string>
  readonly quietHosts: ReadonlyArray<string>
}): boolean => {
  const parsed = URL.parse(refused.url)
  if (parsed === null || A.contains(hosts, parsed.host)) return false
  if (A.contains(quietHosts, parsed.host) || A.contains(upgradeKeys, refused.key)) return true
  return refused.reason === offTargetReason && A.contains(readMethods, refused.method ?? "")
}

// Whether a refusal of this kind, repeated, ends the session: an ignored socket, the closing sign-in browser and an
// off-target read or upgrade, and a request to a quiet host, are logged, never counted.
const endsSession = (input: {
  readonly refused: CaptureRefusal
  readonly hosts: ReadonlyArray<string>
  readonly quietHosts: ReadonlyArray<string>
}): boolean => !A.contains([ignoredSocket, signInClosed], input.refused.key) && !offTarget(input)

// One refusal said in the terminal: what was refused and why, without its query, header values or body.
const refusalLine = (input: {
  readonly key: string
  readonly method: string | undefined
  readonly address: string
  readonly reason: string
  readonly count: number
  readonly counted: boolean
}): string =>
  `Refused ${input.key}${input.method === undefined ? "" : " " + input.method} ${input.address}: ${input.reason} (${
    input.count
  }${input.counted ? " of 3" : ", not counted"})`

/** Keep request bodies, credentials and raw URLs out of the refusal receipt: each refusal is a hash of its label, reason,
 * origin and path. A third identical refusal ends the run, unless it is a read or a socket's upgrade refused only
 * because its host is not one of the target's, or anything sent to one of its quiet hosts.
 * @category programs
 */
export const captureRefusals = Effect.fn("Map.captureRefusals")(function* (input: {
  /** The target's own hosts: a read refused only because it went to any other host is logged, never counted. */
  readonly hosts: ReadonlyArray<string>
  /** Outside hosts whose refusals, of any method, are logged and never counted. */
  readonly quietHosts?: ReadonlyArray<string>
  /**
   * Where each refusal is said as it happens, one line: its label, method, origin and path, reason and count, and
   * whether it counts toward ending the session. Never its query, header values or body.
   */
  readonly say?: (line: string) => void
}): Effect.fn.Return<CaptureRefusals> {
  const counts = MutableHashMap.empty<string, number>()
  // The receipt lists signatures in the order they were first refused.
  let order: ReadonlyArray<string> = []
  const ended = yield* Deferred.make<never, string>()
  let driverRefusal: string | undefined
  let stopped = false
  const stop = (reason: string) => {
    stopped = true
    Deferred.doneUnsafe(ended, Effect.fail(reason))
  }
  /** Count a refusal by the hash of its label, reason, origin and path; the third of one kind stops the session. */
  const onRefusal = (refused: CaptureRefusal): void => {
    const { key, reason, url } = refused
    const parsed = URL.parse(url)
    const address = parsed === null ? url : parsed.origin + parsed.pathname
    const signature = bytesToHex(sha256(utf8ToBytes(key + "\0" + reason + "\0" + address)))
    const previous = MutableHashMap.get(counts, signature)
    if (O.isNone(previous)) order = A.append(order, signature)
    const count = O.getOrElse(previous, () => 0) + 1
    MutableHashMap.set(counts, signature, count)
    const counted = endsSession({ refused, hosts: input.hosts, quietHosts: input.quietHosts ?? [] })
    input.say?.(refusalLine({ key, method: refused.method, address, reason, count, counted }))
    if (count >= 3 && counted) stop("The same request was refused three times. The session ended.")
  }
  return {
    onRefusal,
    refuseDriver: (reason) => {
      driverRefusal = reason
      onRefusal({ key: "driver", reason, url: "driver" })
      stop(reason)
    },
    stop,
    untilStopped: (work) => work.pipe(Effect.raceFirst(Deferred.await(ended))),
    isStopped: () => stopped,
    receipt: Effect.suspend(() =>
      report.encodeEffect({
        refusals: A.map(order, (signature) => ({
          signature,
          count: counts.pipe(
            MutableHashMap.get(signature),
            O.getOrElse(() => 0)
          )
        })),
        ...(driverRefusal === undefined ? {} : { driverRefusal }),
        stopped
      })
    )
  }
})
