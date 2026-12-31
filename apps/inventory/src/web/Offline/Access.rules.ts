/**
 * An enrollment can reopen only the most recently selected, still eligible membership.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Eq from "effect/Equal"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { OfflineClaim } from "@inventory/access-contract/Session/OfflineAccess.payload"
import type { Enrollment } from "@inventory/catalog-local/Draft"
import type { MemberKey } from "@inventory/kernel/Member"

import { OfflineIndex, cutoff } from "./values/OfflineIndex.value.ts"
import { OfflineRefusal } from "./values/OfflineRefusal.value.ts"
import { Prepared } from "./values/Prepared.value.ts"

/**
 * The selected proof may still require a successful verification or deletion.
 *
 * @category getters
 */
export const selected = (index: OfflineIndex) =>
  A.findFirst(index.entries, (row) => O.contains(index.active, row.enrollment.grant))

const holds = (input: { readonly index: OfflineIndex; readonly scope: string }) =>
  A.some(input.index.entries, ({ clearing, enrollment }) => enrollment.scope === input.scope && !clearing)
const scopeOf = (index: OfflineIndex) => O.map(selected(index), ({ enrollment }) => enrollment.scope)

/**
 * Whether the browser still stands where a preparation found it, once the page's files have arrived.
 *
 * **Details**
 *
 * An online check of the same membership in another tab changes the grant and nothing else. Another tab may also have
 * prepared this very membership first, or removed the one that was selected before. A membership that was removed
 * meanwhile is not enrolled again, unless it was already being removed when the preparation began.
 *
 * @category predicates
 */
export const isSameSelection = (input: {
  readonly before: OfflineIndex
  readonly now: OfflineIndex
  readonly claimed: string
}): boolean => {
  const { before, claimed, now } = input
  if (holds({ index: before, scope: claimed }) && !holds({ index: now, scope: claimed })) return false
  const is = scopeOf(now)
  return O.isNone(is) || O.contains(is, claimed) || Eq.equals(scopeOf(before), is)
}

const fail = (reason: OfflineRefusal["reason"]) => O.some(OfflineRefusal.make({ reason }))

/**
 * An index notification can revoke access or announce a revision. It cannot grant access.
 *
 * @category getters
 */
export const enrollmentRefusal = ({
  saved,
  expected
}: {
  readonly saved: O.Option<Prepared>
  readonly expected: Enrollment
}): O.Option<OfflineRefusal> => {
  if (O.isNone(saved)) return fail("Changed")
  const { enrollment, clearing, locked } = saved.value
  if (enrollment.scope !== expected.scope) return fail("Changed")
  if (enrollment.grant !== expected.grant) return fail("Renewed")
  if (clearing) return fail("Cleanup")
  if (locked) return fail("Locked")
  return O.none()
}

/**
 * A delayed owner must match both the membership and the latest permission check.
 *
 * @category predicates
 */
export const current = ({ index, expected }: { readonly index: OfflineIndex; readonly expected: Enrollment }) =>
  O.isNone(enrollmentRefusal({ saved: selected(index), expected }))

/**
 * Preserve other memberships when choosing a new proof or recording progress.
 *
 * @category constructors
 */
export const choose = ({ index, row }: { readonly index: OfflineIndex; readonly row: Prepared }) =>
  OfflineIndex.make({
    active: O.some(row.enrollment.grant),
    entries: A.append(
      A.filter(index.entries, (entry) => entry.enrollment.scope !== row.enrollment.scope),
      row
    )
  })

/**
 * The membership as an explicit press on Prepare saves it: the new proof, and what the stored row knows of its file.
 *
 * **Details**
 *
 * A file that the browser does not know as one to share stays private here.
 *
 * @category constructors
 */
export const preparedRow = (
  input: Pick<Prepared, "enrollment" | "proof" | "session" | "member" | "cleanupOwner"> & {
    readonly claim: OfflineClaim.Granted
    readonly stored: O.Option<Prepared>
  }
): Prepared => {
  const { claim, stored, ...answered } = input
  return Prepared.make({
    ...answered,
    pin: answered.proof.publicKey,
    account: claim.account,
    observed: claim.checkedAt,
    file: O.flatMap(stored, (entry) => entry.file),
    fileName: O.flatMap(stored, (entry) => entry.fileName),
    sharingTold: O.exists(stored, (entry) => entry.sharingTold),
    gaveWay: O.flatMap(stored, (entry) => entry.gaveWay),
    revision: O.flatMap(stored, (entry) => entry.revision),
    pending: O.match(stored, { onNone: () => 0, onSome: (entry) => entry.pending }),
    sharedFile: O.flatMap(stored, (entry) => entry.sharedFile),
    pressing: O.exists(stored, (entry) => entry.pressing),
    handover: O.flatMap(stored, (entry) => entry.handover),
    leaving: O.exists(stored, (entry) => entry.leaving),
    paused: O.exists(stored, (entry) => entry.paused),
    clearing: false,
    locked: false
  })
}

/**
 * A lock is sticky. Resetting the clock or restoring a session marker cannot reopen it.
 *
 * @category constructors
 */
export const lock = (row: Prepared) => Prepared.make(Struct.assign(row, { locked: true }))

/**
 * A pause outlives the grant that caused it: only the person's own resume makes the draft editable again.
 *
 * @category predicates
 */
export const mayEdit = ({ row, claim }: { readonly row: Prepared; readonly claim: OfflineClaim.Granted }): boolean =>
  claim.role !== "viewer" && !row.paused

/**
 * Whether the membership is paused after a check answered. A viewer's answer always pauses, and an editor's ends a
 * pause only where the person asked to resume.
 *
 * @category predicates
 */
export const pausedAfter = (input: {
  readonly row: Prepared
  readonly claim: OfflineClaim.Granted
  readonly resume: boolean
}): boolean => input.claim.role === "viewer" || (input.row.paused && !input.resume)

/**
 * Whether an answer that came after another tab's check took over still pauses the membership it was asked for.
 *
 * **Details**
 *
 * `row` is the membership as this check began, `saved` as it is stored now. Only {@link pausedAfter} with a resume ends a
 * pause, so one that was there when the check began and is gone was ended by the person, and stays ended.
 *
 * @category predicates
 */
export const pausesLate = (input: {
  readonly saved: Prepared
  readonly row: Prepared
  readonly claim: OfflineClaim.Granted
}): boolean => {
  const { claim, row, saved } = input
  const resumed = row.paused && !saved.paused
  const same = saved.account === row.account && saved.enrollment.scope === row.enrollment.scope
  return claim.role === "viewer" && same && !resumed
}

/**
 * Whom the worker sends a shared draft for, or none where it must send nothing.
 *
 * **Details**
 *
 * `rechecked` is true only where the server answered a check in this opening of the page. A saved grant alone is no
 * reason to send.
 *
 * @category getters
 */
export const senderOf = (input: {
  readonly access: { readonly row: Prepared; readonly editable: boolean }
  readonly rechecked: boolean
}): O.Option<MemberKey> => {
  const { access, rechecked } = input
  return rechecked && access.editable ? O.some(access.row.member) : O.none()
}

interface AccessCheck {
  readonly row: Prepared
  readonly claim: OfflineClaim
  readonly origin: string
  readonly session: O.Option<string>
  readonly now: DateTime.Utc
  readonly write: boolean
}

const changedMembership = ({ row, claim, origin, session }: AccessCheck) =>
  origin !== claim.origin ||
  row.account !== claim.account ||
  row.enrollment.scope !== claim.scope ||
  !Eq.equals(session, row.session)

const grantRefusal = ({ row, claim, now, write }: AccessCheck & { readonly claim: OfflineClaim.Granted }) => {
  if (DateTime.isLessThan(now, row.observed) || DateTime.isLessThan(now, claim.checkedAt)) return fail("Clock")
  if (!DateTime.Equivalence(claim.deadline, cutoff(claim)) || !DateTime.isLessThan(now, claim.deadline))
    return fail("Expired")
  if (write && !mayEdit({ row, claim })) return fail("Locked")
  return O.none()
}

/**
 * Evaluate a verified claim at the device's current time without extending its deadline.
 *
 * @category getters
 */
export const refusal = (input: AccessCheck): O.Option<OfflineRefusal> => {
  const { row, claim } = input
  if (row.clearing) return fail("Cleanup")
  if (row.locked || !OfflineClaim.guards.Granted(claim)) return fail("Locked")
  if (changedMembership(input)) return fail("Changed")
  return grantRefusal({ ...input, claim })
}
