/**
 * A new enrollment pins the site's verification key. Offline use and later replies must verify against it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Struct from "effect/Struct"

import { browserWindow } from "@beep/browser/Window"

import { pageMemberHeader } from "@inventory/access-contract/Access.contract"
import { OfflineAnswer, OfflineClaim, OfflineRequest } from "@inventory/access-contract/Session/OfflineAccess.payload"
import type { Enrollment } from "@inventory/catalog-local/Draft"
import { request } from "@inventory/client/Http.browser"
import type { MemberKey } from "@inventory/kernel/Member"

import { choose, current, lock, mayEdit, refusal, selected } from "./Access.rules.ts"
import type { IndexChange } from "./Index.browser.ts"
import { sessionMarker, withIndex } from "./Index.browser.ts"
import { BrowserBrands } from "./values/BrowserBrands.value.ts"
import { OfflineRefusal } from "./values/OfflineRefusal.value.ts"
import { Prepared } from "./values/Prepared.value.ts"

const locked = OfflineRefusal.because("Locked")
const offline = OfflineRefusal.because("Offline")

/**
 * Whether this browser is one that can keep an import without a connection.
 *
 * @category predicates
 */
export const canKeepOffline = (): boolean =>
  O.exists(browserWindow(), ({ navigator }) =>
    BrowserBrands.isChromium("userAgentData" in navigator ? navigator.userAgentData : undefined)
  )

/**
 * The page's own address. No data or authorization is available over a connection that is not secure.
 *
 * @category programs
 */
export const offlineOrigin = Effect.suspend(() => {
  const window = browserWindow()
  return O.isSome(window) && window.value.isSecureContext
    ? Effect.succeed(window.value.location.origin)
    : Effect.fail(locked())
})

/**
 * Reject a full origin before writing. A quota estimate is only a preflight. The worker must still
 * finish the transaction and flush to IndexedDB before acknowledging a save.
 *
 * @category programs
 */
export const availableStorage = Effect.gen(function* () {
  const failure = OfflineRefusal.because("Storage")
  const page = browserWindow()
  if (O.isNone(page)) return yield* failure()
  const manager = page.value.navigator.storage
  if (P.isUndefined(manager)) return yield* failure()
  const { quota, usage } = yield* Effect.tryPromise({ try: () => manager.estimate(), catch: failure })
  if (P.isNumber(quota) && P.isNumber(usage) && quota <= usage) return yield* failure()
  return manager
})

/**
 * Verify the original signed bytes before interpreting any field, including a removal.
 *
 * @category programs
 */
export const verifyProof = Effect.fn("Offline.verifyProof")(function* (input: {
  readonly pin: Uint8Array
  readonly proof: OfflineAnswer
}): Effect.fn.Return<OfflineClaim, OfflineRefusal> {
  const { pin, proof } = input
  if (
    pin.length !== 32 ||
    proof.publicKey.length !== pin.length ||
    proof.signature.length !== 64 ||
    !A.some(A.fromIterable(pin), (byte) => byte !== 0) ||
    !A.every(A.fromIterable(pin), (byte, index) => byte === proof.publicKey[index])
  )
    return yield* locked()
  const key = yield* Effect.tryPromise({
    try: () => crypto.subtle.importKey("raw", new Uint8Array(pin), "Ed25519", false, ["verify"]),
    catch: locked
  })
  const ok = yield* Effect.tryPromise({
    try: () =>
      crypto.subtle.verify("Ed25519", key, new Uint8Array(proof.signature), new TextEncoder().encode(proof.payload)),
    catch: locked
  })
  if (!ok) return yield* locked()
  return yield* OfflineClaim.decodeJson(proof.payload).pipe(Effect.mapError(locked))
})

/**
 * The check of access, the first request a prepared browser makes. It carries the page's member and, for a recheck, two opaque handles.
 *
 * **Details**
 *
 * The page's member goes with both, so the server refuses a session that has become another member's.
 *
 * @category programs
 */
export const ask = Effect.fn("Offline.ask")(
  function* (
    input: { readonly member: MemberKey } | { readonly previous: Prepared }
  ): Effect.fn.Return<OfflineAnswer, OfflineRefusal> {
    const origin = yield* offlineOrigin
    const headers = new Headers({ "content-type": "application/json" })
    headers.set(pageMemberHeader, "member" in input ? input.member : input.previous.member)
    const body = yield* OfflineRequest.encodeJson(
      "member" in input
        ? OfflineRequest.cases.Prepare.make({})
        : OfflineRequest.cases.Recheck.make({ account: input.previous.account, scope: input.previous.enrollment.scope })
    ).pipe(Effect.mapError(locked))
    const response = yield* request(new URL("/api/auth/offline-import", origin), {
      method: "POST",
      headers,
      body,
      mode: "same-origin",
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error"
    }).pipe(Effect.mapError(offline))
    if (!response.ok) return yield* locked()
    const answer: unknown = yield* Effect.tryPromise({ try: () => response.json(), catch: locked })
    return yield* OfflineAnswer.decodeUnknownEffect(answer).pipe(Effect.mapError(locked))
  },
  Effect.timeoutOrElse({ duration: "12 seconds", orElse: () => Effect.fail(offline()) })
)

/**
 * The validated, time-bounded authority the page may use now.
 *
 * **Details**
 *
 * `feed` is the one place that says whether the server offers the inventory feed. A grant that does not say so does
 * not offer it. `noNewFiles` says that the site offers offline import no more: the file this browser holds can be
 * finished, and no other be chosen. `paused` says that edit permission was lost once and the person has not resumed
 * since. It is why an editor may not change the draft.
 *
 * @category models
 */
export interface Access {
  readonly row: Prepared
  readonly deadline: DateTime.Utc
  readonly editable: boolean
  readonly paused: boolean
  readonly feed: boolean
  readonly noNewFiles: boolean
}

const eligibleRow = Effect.fnUntraced(function* ({
  index,
  expected
}: {
  readonly index: IndexChange["index"]
  readonly expected: O.Option<Enrollment>
}): Effect.fn.Return<Prepared, OfflineRefusal> {
  const found = selected(index)
  if (O.isNone(found)) return yield* OfflineRefusal.make({ reason: "Unprepared" })
  const row = found.value
  if (row.clearing) return yield* OfflineRefusal.make({ reason: "Cleanup" })
  if (row.locked || O.exists(expected, (proof) => !current({ index, expected: proof }))) return yield* locked()
  return row
})

/**
 * Recheck in the owning page at entry and on each request, including between a change and its pending record.
 * The device clock watermark advances independently of the fixed signed deadline.
 *
 * @category programs
 */
export const authorize = (input: { readonly expected: O.Option<Enrollment>; readonly write: boolean }) =>
  withIndex(
    Effect.fnUntraced(function* ({ index, put }: IndexChange): Effect.fn.Return<Access, OfflineRefusal> {
      const row = yield* eligibleRow({ index, expected: input.expected })
      const claim = yield* verifyProof(row).pipe(Effect.tapError(() => put(choose({ index, row: lock(row) }))))
      const origin = yield* offlineOrigin
      const now = yield* DateTime.now
      const session = yield* sessionMarker
      const issue = refusal({ row, claim, origin, session, now, write: false })
      if (O.isSome(issue)) {
        yield* put(choose({ index, row: lock(row) }))
        return yield* issue.value
      }
      if (!OfflineClaim.guards.Granted(claim)) return yield* locked()
      const editable = mayEdit({ row, claim })
      if (input.write && !editable) return yield* locked()
      const observed = Prepared.make(Struct.assign(row, { observed: now }))
      yield* put(choose({ index, row: observed }))
      const { deadline, feed, noNewFiles } = claim
      return { row: observed, deadline, editable, paused: row.paused, feed, noNewFiles }
    })
  )
