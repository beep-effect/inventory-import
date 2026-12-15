/**
 * The past days of "Model calls today" as an admin reads them: each closed day, newest first, as the UTC day it was,
 * with how many calls it used; a sentence when no day has closed yet; a skeleton while the days load; and a read the
 * model refuses said in the words of every admin-only call, with Try again.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import { constVoid } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"

import { sayError } from "@inventory/client/SayError.rules"
import { AccessReason, Forbidden } from "@inventory/kernel/AccessError"
import { AllowanceDaysState, ClosedDay } from "@inventory/usage-domain/Allowance/AllowanceDays.view"

import { PastDays } from "../../../src/web/Usage/PastDays.component.tsx"

import "../support/toast.ts"

/** The section as the page draws it for `read`. */
const drawn = (read: AsyncResult.AsyncResult<O.Option<AllowanceDaysState>, unknown>) =>
  ReactDOMServer.renderToStaticMarkup(React.createElement(PastDays, { read, onRetry: constVoid }))

/** A day as the table writes it: its UTC date, whatever the reader's zone. */
const written = (day: DateTime.Utc) =>
  DateTime.formatUtc(day, { weekday: "short", month: "short", day: "numeric", year: "numeric" })

const wednesday = DateTime.makeUnsafe("2026-11-25")
const thursday = DateTime.makeUnsafe("2026-11-26")

describe("PastDays", () => {
  it("lists each closed day newest first, with the calls it used", () => {
    const history = AllowanceDaysState.make({
      days: [ClosedDay.make({ day: wednesday, calls: 7 }), ClosedDay.make({ day: thursday, calls: 40 })]
    })
    const markup = drawn(O.some(history).pipe(AsyncResult.success))
    expect(markup).toContain("Past days")
    expect(markup).toContain("The last 90 days with model calls, newest first, each ending at midnight UTC.")
    expect(markup).toContain("<th")
    const rows = A.drop(Str.split(markup, "<tr"), 2)
    expect(rows.length).toBe(2)
    expect(rows[0]).toContain(written(thursday))
    expect(rows[0]).toContain(">40<")
    expect(rows[1]).toContain(written(wednesday))
    expect(rows[1]).toContain(">7<")
  })

  it("says no day has closed yet, for none read and for a history with no day", () => {
    const noneYet = drawn(O.none<AllowanceDaysState>().pipe(AsyncResult.success))
    expect(noneYet).toContain("No past days yet")
    expect(noneYet).toContain("A day with model calls is listed here once it ends at midnight UTC.")
    expect(noneYet).not.toContain("<table")
    expect(drawn(AsyncResult.success(O.some(AllowanceDaysState.make({ days: [] }))))).toContain("No past days yet")
  })

  it("draws a skeleton of the rows while the days load", () => {
    const loading = drawn(AsyncResult.initial(true))
    expect(loading).toContain("Past days")
    expect(loading).toContain('data-slot="skeleton"')
    expect(loading).not.toContain("<table")
    expect(loading).not.toContain("No past days yet")
  })

  it("says a refused read in the words of every admin-only call, with Try again", () => {
    const refused = Forbidden.make({
      detail: AccessReason.cases.MemberRole.make({ role: "editor", organization: "Prairie", required: "admin" }),
      required: "admin"
    })
    const markup = drawn(refused.pipe(Cause.fail, AsyncResult.failure<O.Option<AllowanceDaysState>, Forbidden>))
    expect(markup).toContain("The past days could not be read")
    expect(markup).toContain(sayError(refused, { fields: {} }).sentence)
    expect(markup).toContain("This needs the admin role")
    expect(markup).toContain("Try again")
    expect(markup).not.toContain("<table")
  })
})
