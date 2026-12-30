/**
 * The page learns why from one word. Each word must stand for the failure it names, a fault in the worker included.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"

import { DatabaseFailure } from "@beep/pglite/Database"

import { DraftUnreadable } from "../src/internal/draftUnreadable.ts"
import { refusedBecause, unopenedBecause } from "../src/internal/refusal.ts"

const full = DatabaseFailure.make({ during: "Transaction", because: "Full" })
const refused = DatabaseFailure.make({ during: "Transaction" })

// Breaks when a full disk, a damaged draft and any other refusal are told apart in another way than the page is told.
it("says why a request failed", () => {
  const failures = [full, DraftUnreadable.make({}), refused]
  const words = A.map([...A.map(failures, Cause.fail), Cause.die("a fault")], refusedBecause)
  expect(words).toEqual(["Full", "Unreadable", "Refused", "Refused"])
})

// Breaks when a newer database is offered as one that a retry may open.
it("says why the saved work did not open", () => {
  const failures = [
    DatabaseFailure.make({ during: "Newer" }),
    DatabaseFailure.make({ during: "Upgrade" }),
    DatabaseFailure.make({ during: "Open", because: "Full" }),
    refused
  ]
  const words = A.map([...A.map(failures, Cause.fail), Cause.die("a fault")], unopenedBecause)
  expect(words).toEqual(["Newer", "NotUpgraded", "NotOpened", "NotOpened", "NotOpened"])
})
