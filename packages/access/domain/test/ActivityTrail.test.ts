/**
 * {@link newestTrail} combines the trail's own lines and the lines the catalog's model keeps: each confirm and
 * take-back said once, the newest 500 of both, newest first.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { newestTrail, ownLinesToRead, trailPage } from "@inventory/access-domain/Activity/ActivityTrail.rules"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityId, MemberId, OrganizationId } from "@inventory/kernel/Ids"

/** A line of `action` at the `at`th millisecond, its id made from `id`. */
const line = (input: { readonly id: number; readonly at: number; readonly action: string }): Activity =>
  Activity.make({
    id: ActivityId.make(`00000000-0000-4000-8000-${Str.padStart(12, "0")(`${input.id}`)}`),
    organizationId: OrganizationId.make("org_prairie"),
    actorId: MemberId.make("mem_dana"),
    actorName: "Dana Whitfield",
    action: input.action,
    detail: "",
    agent: O.none(),
    createdAt: DateTime.makeUnsafe(input.at)
  })

const millisOf = (entry: Activity): number => DateTime.toEpochMillis(entry.createdAt)

describe("newestTrail", () => {
  it("a confirm the trail and the model both said is shown once, the model's line, and a take-back after it too", () => {
    // Pressed at 10 and 20; the model's lines are stamped when the items were written, a moment later.
    const trailConfirm = line({ id: 1, at: 10, action: "ImportedItems" })
    const trailTakeBack = line({ id: 2, at: 20, action: "TookBackAnImport" })
    const roleChange = line({ id: 3, at: 15, action: "ChangedRole" })
    const modelConfirm = line({ id: 101, at: 11, action: "ImportedItems" })
    const modelTakeBack = line({ id: 102, at: 22, action: "TookBackAnImport" })
    const page = newestTrail({
      own: [trailTakeBack, roleChange, trailConfirm],
      model: [modelTakeBack, modelConfirm],
      standIn: [trailConfirm.id, trailTakeBack.id]
    })
    expect(A.map(page, (entry) => entry.id)).toEqual([modelTakeBack.id, roleChange.id, modelConfirm.id])
  })

  it("an import the model has no line of keeps the trail's line", () => {
    const fallback = line({ id: 1, at: 10, action: "ImportedItems" })
    const modelConfirm = line({ id: 101, at: 30, action: "ImportedItems" })
    const page = newestTrail({ own: [fallback], model: [modelConfirm], standIn: [] })
    expect(A.map(page, (entry) => entry.id)).toEqual([modelConfirm.id, fallback.id])
  })

  it("a page across both sources holds the newest 500 of both, newest first, whatever order each came in", () => {
    // The trail's lines on even milliseconds, the model's on odd ones, each list longer than a page.
    const own = A.map(A.range(1, 600), (n) => line({ id: n, at: n * 2, action: "ChangedRole" }))
    const model = A.map(A.range(1, 600), (n) => line({ id: 1000 + n, at: n * 2 + 1, action: "ImportedItems" }))
    const page = newestTrail({ own: A.reverse(own), model, standIn: [] })
    expect(page.length).toBe(trailPage)
    expect(A.map(page, millisOf)).toEqual(A.map(A.range(0, trailPage - 1), (k) => 1201 - k))
  })

  it("a page with lines stood in for still fills from the trail's older lines", () => {
    // 510 trail lines, the 10 newest stood in for by the model, which kept no line of its own in this page's time.
    const own = A.map(A.range(1, 510), (n) => line({ id: n, at: n, action: "ChangedRole" }))
    const standIn = A.map(A.drop(own, 500), (entry) => entry.id)
    expect(ownLinesToRead(standIn)).toBe(510)
    const page = newestTrail({ own: A.reverse(own), model: [], standIn })
    expect(A.map(page, millisOf)).toEqual(A.map(A.range(0, trailPage - 1), (k) => 500 - k))
  })
})
