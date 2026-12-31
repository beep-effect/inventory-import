/**
 * What a browser that was prepared for offline import keeps in local storage, for a test of the ordinary app.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { OfflineAnswer } from "@inventory/access-contract/Session/OfflineAccess.payload"
import { Enrollment } from "@inventory/catalog-local/Draft"
import { MemberKey } from "@inventory/kernel/Member"

import { OfflineIndex } from "../../../src/web/Offline/values/OfflineIndex.value.ts"
import { Prepared } from "../../../src/web/Offline/values/Prepared.value.ts"

/** Dana in Prairie, as the page's fixture signs them in. */
export const preparedMember = MemberKey.make("mem_dana/org_prairie")

const publicKey = new Uint8Array(32)

/** Dana's draft with two choices nobody else has. The digest is that of no address the fixture signs in with. */
export const preparedRow = Prepared.make({
  enrollment: Enrollment.make({ scope: Str.repeat("b", 64), grant: SecureRandom.uuidV4Unsafe() }),
  account: Str.repeat("a", 64),
  cleanupOwner: Str.repeat("c", 64),
  member: preparedMember,
  proof: OfflineAnswer.make({ payload: "unsigned", publicKey, signature: new Uint8Array(64) }),
  pin: publicKey,
  session: O.none(),
  observed: DateTime.makeUnsafe("2026-12-21T12:00:00Z"),
  file: O.some(SecureRandom.uuidV4Unsafe()),
  revision: O.some(2),
  pending: 2,
  locked: false,
  clearing: false
})

/** The record as the browser stores it, with the first of `entries` open. */
export const recordOf = (entries: ReadonlyArray<Prepared>): Effect.Effect<string> =>
  OfflineIndex.Text.encodeEffect(
    OfflineIndex.make({ active: O.map(A.head(entries), ({ enrollment }) => enrollment.grant), entries })
  ).pipe(Effect.orDie)
