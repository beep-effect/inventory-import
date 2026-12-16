/**
 * The driver's error keeps an HTTP status the status catalogue names, the unofficial ones included, and reports any
 * other status as 500.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import type * as O from "effect/Option"

import { M365Error } from "@beep/m365/M365Error"

/** The status an error built from a response status keeps. */
const statusOf = (status: number): O.Option<number> => M365Error.fromReason("ResponseStatus", { status }).status

describe("M365Error status", () => {
  it("keeps catalogued statuses, including the unofficial ones", () => {
    assertSome(statusOf(404), 404)
    assertSome(statusOf(499), 499)
  })

  it("reports a status outside the catalogue as 500", () => {
    assertSome(statusOf(419), 500)
    assertSome(statusOf(299), 500)
  })
})
