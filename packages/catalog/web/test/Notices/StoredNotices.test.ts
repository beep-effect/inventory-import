/**
 * What a tab has to say of the person's unsaved decisions, as this browser keeps it, pinned as text: every case of a
 * notice with every field, written and read back. A change to the stored shape that this file does not follow would
 * make a tab's notices read as none after the next release, and the person would never be told.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"
import * as TestClock from "effect/testing/TestClock"

import { vi } from "vitest"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { MemberRef } from "@inventory/catalog-web/Draft/values/MemberRef.value"
import { noticeSentence, withNotice } from "@inventory/catalog-web/Notices/Notices.rules"
import { leaveTakenUp } from "@inventory/catalog-web/Notices/Notices.runtime"
import { Notice } from "@inventory/catalog-web/Notices/values/Notice.value"
import { NoticesKept } from "@inventory/catalog-web/Notices/values/NoticesKept.value"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { StorageTwin } from "@inventory/ui/StorageTwin"

import { importId, registryOnTestClock, registryStart } from "../support/catalog.ts"
import { memberOf, memberStart } from "../support/session.ts"

const out = RowDecision.fromFlags({ out: true })
const kept = RowDecision.fromFlags({ kept: true })
const millis = 1764400000000
const at = DateTime.makeUnsafe(millis)

// Each case, with the fields that may be left out both there and left out. Made inside each test, so a stored shape
// that changes fails there and not where the file is loaded.
const notices = (): ReadonlyArray<Notice> => [
  Notice.cases.TakenUp.make({
    importId: "imp-1",
    fileName: O.some("items_messy.csv"),
    rows: ["row-1", "row-2"],
    named: true,
    at
  }),
  Notice.cases.TakenUp.make({ importId: "imp-1", fileName: O.none(), rows: ["row-1"], at }),
  Notice.cases.Removed.make({
    importId: "imp-2",
    fileName: O.some("items_messy.csv"),
    rows: { "row-1": O.some(out), "row-2": O.none() },
    beside: { "row-1": [O.some(kept), O.none()] },
    theirs: { "row-2": O.some(kept) },
    at
  }),
  Notice.cases.Removed.make({ importId: "imp-2", fileName: O.none(), rows: {}, beside: {}, at })
]

const noticesFixture =
  `[{"_tag":"TakenUp","importId":"imp-1","fileName":"items_messy.csv","rows":["row-1","row-2"],"named":true,` +
  `"at":1764400000000},{"_tag":"TakenUp","importId":"imp-1","fileName":null,"rows":["row-1"],"named":false,` +
  `"at":1764400000000},` +
  `{"_tag":"Removed","importId":"imp-2","fileName":"items_messy.csv","rows":{"row-1":{"out":true},"row-2":null},` +
  `"beside":{"row-1":[{"kept":true},null]},"theirs":{"row-2":{"kept":true}},"at":1764400000000},` +
  `{"_tag":"Removed","importId":"imp-2","fileName":null,"rows":{},"beside":{},"theirs":{},"at":1764400000000}]`

// The same notices as a release before `named` and `theirs` were always written kept them: each key left out.
const olderFixture =
  `[{"_tag":"TakenUp","importId":"imp-1","fileName":"items_messy.csv","rows":["row-1","row-2"],"named":true,` +
  `"at":1764400000000},{"_tag":"TakenUp","importId":"imp-1","fileName":null,"rows":["row-1"],"at":1764400000000},` +
  `{"_tag":"Removed","importId":"imp-2","fileName":"items_messy.csv","rows":{"row-1":{"out":true},"row-2":null},` +
  `"beside":{"row-1":[{"kept":true},null]},"theirs":{"row-2":{"kept":true}},"at":1764400000000},` +
  `{"_tag":"Removed","importId":"imp-2","fileName":null,"rows":{},"beside":{},"at":1764400000000}]`

describe("a tab's notices as this browser keeps them", () => {
  it("kept as this text, are read and written again as the same text", () => {
    expect(NoticesKept.FromJson.encodeOption(NoticesKept.FromJson.readStored(O.some(noticesFixture)))).toEqual(
      O.some(noticesFixture)
    )
  })

  it("are written as this text, and read back to the same notices", () => {
    expect(NoticesKept.FromJson.encodeOption(O.some(notices()))).toEqual(O.some(noticesFixture))
    expect(NoticesKept.FromJson.readStored(O.some(noticesFixture))).toEqual(O.some(notices()))
  })

  it("kept by an older release without named or theirs, are read as the same notices", () => {
    expect(NoticesKept.FromJson.readStored(O.some(olderFixture))).toEqual(O.some(notices()))
  })

  it("keeps a fractional timestamp as whole milliseconds and drops only an unrepresentable date", () => {
    const stored = Str.replace(noticesFixture, "1764400000000", "1764400000000.9")
    expect(NoticesKept.FromJson.encodeOption(NoticesKept.FromJson.readStored(O.some(stored)))).toEqual(
      O.some(noticesFixture)
    )
    const expiredDate = Str.replace(stored, "1764400000000.9", "1e20")
    expect(NoticesKept.FromJson.readStored(O.some(expiredDate))).toEqual(O.some(A.drop(notices(), 1)))
  })

  it("none is null, and reads as none", () => {
    expect(NoticesKept.FromJson.encodeOption(O.none())).toEqual(O.some("null"))
    expect(NoticesKept.FromJson.readStored(O.some("null"))).toEqual(O.none())
    expect(NoticesKept.FromJson.readStored(O.none())).toEqual(O.none())
  })

  it("text that is not a record of notices, or a notice of a case it does not know, reads as none", () => {
    expect(NoticesKept.FromJson.readStored(O.some("{"))).toEqual(O.none())
    expect(NoticesKept.FromJson.readStored(O.some(`{"_tag":"TakenUp"}`))).toEqual(O.none())
    expect(
      NoticesKept.FromJson.readStored(
        O.some(`[{"_tag":"Moved","importId":"imp-1","fileName":null,"rows":[],"at":1764400000000}]`)
      )
    ).toEqual(O.none())
  })
})

describe("a notice left for another tab", () => {
  it.effect(
    "writes the notice under its tab and drops only tabs older than thirty days",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      yield* TestClock.setTime(millis)
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          vi.unstubAllGlobals()
        })
      )
      const cutoff = DateTime.subtractDuration(at, Duration.days(30))
      const tooOld = DateTime.subtractDuration(cutoff, Duration.millis(1))
      const olderNotice = (at: DateTime.Utc): string =>
        `[{"_tag":"TakenUp","importId":"00000000-0000-4000-8000-000000000001","fileName":null,"rows":["row-1"],"named":false,"at":${DateTime.toEpochMillis(at)}}]`
      const kept: Record<string, string> = {
        "progress:v1:org_prairie:mem_dana:notices%3Aat-cutoff": olderNotice(cutoff),
        "progress:v1:org_prairie:mem_dana:notices%3Atoo-old": olderNotice(tooOld),
        "progress:v1:org_prairie:mem_other:notices%3Atoo-old": olderNotice(tooOld)
      }
      // The browser's Storage sets the order of its members.
      const storage = {
        getItem: (key: string) => StorageTwin.getItem(kept, key),
        setItem: (key: string, value: string) => {
          kept[key] = value
        },
        removeItem: (key: string) => {
          delete kept[key]
        },
        key: (index: number) => {
          const keys = function* (): IterableIterator<string> {
            for (const key in kept) yield key
          }
          return StorageTwin.key(keys(), index)
        },
        get length() {
          return R.keys(kept).length
        }
      } satisfies Pick<Storage, "length" | "key" | "getItem" | "setItem" | "removeItem">
      const tab: Record<string, string> = { "inventory:tab": "0c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f" }
      vi.stubGlobal("window", {
        localStorage: storage,
        sessionStorage: {
          getItem: (key: string) => StorageTwin.getItem(tab, key),
          setItem: (key: string, value: string) => {
            tab[key] = value
          }
        },
        location: { pathname: "/", search: "" },
        addEventListener: () => undefined,
        removeEventListener: () => undefined
      })
      // No locks: the tab's id is its own at once.
      vi.stubGlobal("navigator", {})
      const dana = memberOf({ ...memberStart, account: "mem_dana", id: "mem_dana" })
      const registry = yield* registryOnTestClock({
        ...registryStart,
        endpoints: {},
        signedIn: dana.pipe((who) => Atom.make(who), O.some)
      })
      leaveTakenUp({
        registry,
        of: MemberRef.make({
          organizationId: OrganizationId.make("org_prairie"),
          id: MemberId.make("mem_dana")
        }),
        tab: "tab-gone",
        from: { id: importId, fileName: O.some("items_messy.csv") },
        rows: ["row-1"],
        named: false
      })
      expect(kept).toEqual({
        "progress:v1:org_prairie:mem_dana:notices%3Aat-cutoff": olderNotice(cutoff),
        "progress:v1:org_prairie:mem_other:notices%3Atoo-old": olderNotice(tooOld),
        "progress:v1:org_prairie:mem_dana:notices%3Atab-gone":
          `[{"_tag":"TakenUp","importId":"00000000-0000-4000-8000-000000000001","fileName":"items_messy.csv",` +
          `"rows":["row-1"],"named":false,"at":1764400000000}]`
      })
    })
  )
})

it("merges overlapping take-up notices in row order with the earlier filename, and keeps naming-only separate", () => {
  const first = Notice.cases.TakenUp.make({
    importId: "imp-1",
    fileName: O.some("items_messy.csv"),
    rows: ["row-1", "row-2"],
    at
  })
  const later = Notice.cases.TakenUp.make({
    importId: first.importId,
    fileName: O.none(),
    rows: ["row-2", "row-3"],
    at: DateTime.add(at, { milliseconds: 1 })
  })
  const saved = O.none().pipe(withNotice(first), withNotice(later))
  const merged = Notice.cases.TakenUp.make({ ...later, fileName: first.fileName, rows: ["row-1", "row-2", "row-3"] })
  expect(saved).toEqual(O.some([merged]))
  expect(noticeSentence(merged).text).toContain("items_messy.csv")
  const named = Notice.cases.TakenUp.make({ ...later, named: true })
  expect(withNotice(saved, named)).toEqual(O.some([merged, named]))
})
