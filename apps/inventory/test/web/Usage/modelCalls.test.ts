/**
 * The daily allowance an admin reads on the page agrees with the refusal at the limit.
 * A watch can still hold yesterday's last count after midnight UTC.
 *
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import { afterAll, describe, expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { vi } from "vitest"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { usedUpSentence } from "@inventory/usage-contract/Allowance/ModelAllowance.port"
import { dayOf } from "@inventory/usage-domain/Allowance/Allowance.state"
import { AllowanceTodayState } from "@inventory/usage-domain/Allowance/AllowanceToday.view"

import { allowanceDaysOf, allowanceTodayOf, today } from "../../../src/web/Usage/ModelCalls.atoms.ts"
import { ModelCalls } from "../../../src/web/Usage/ModelCalls.component.tsx"

import "../support/toast.ts"

// Models.runtime resolves its forwarding routes when the page module loads.
vi.hoisted(() => {
  vi.stubGlobal("location", new URL("https://inventory.example.test"))
  vi.stubGlobal("document", { cookie: "" })
  vi.stubGlobal("window", Object.assign(new EventTarget(), { innerWidth: 1280 }))
})
afterAll(() => {
  vi.unstubAllGlobals()
})

const member = Member.make({
  id: MemberId.make("mem_dana"),
  name: "Dana Whitfield",
  role: "admin",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Prairie"
})
const lastDay = dayOf(DateTime.makeUnsafe("2026-12-20T23:59:59.999Z"))
const nextDay = dayOf(DateTime.makeUnsafe("2026-12-21T00:00:00.000Z"))

const drawn: {
  (day: DateTime.Utc): (state: O.Option<AllowanceTodayState>) => string
  (state: O.Option<AllowanceTodayState>, day: DateTime.Utc): string
} = dual(2, (state: O.Option<AllowanceTodayState>, day: DateTime.Utc): string => {
  const registry = AtomRegistry.make({
    initialValues: [
      [allowanceTodayOf(member.organizationId), AsyncResult.success(state)],
      [allowanceDaysOf(member.organizationId), AsyncResult.success(O.none())],
      [today, AsyncResult.success(day)]
    ]
  })
  const page = React.createElement(ModelCalls, { member })
  const markup = ReactDOMServer.renderToStaticMarkup(
    React.createElement(RegistryContext.Provider, { value: registry }, page)
  )
  registry.dispose()
  return Str.replace(markup, /<[^>]*>/g, "")
})

describe("Model calls today", () => {
  it("shows the last call and the same daily limit as the refusal", () => {
    const before = drawn(O.some(AllowanceTodayState.make({ day: lastDay, taken: 39 })), lastDay)
    expect(before).toContain("Used39Left1")
    const full = drawn(O.some(AllowanceTodayState.make({ day: lastDay, taken: 40 })), lastDay)
    expect(full).toContain("40 a day, back at midnight UTC")
    expect(full).toContain("Used40Left0")
    expect(usedUpSentence).toBe("The day's 40 AI calls are used. They come back at midnight UTC.")
  })

  it("shows all forty before the first call and again when the reader crosses midnight UTC", () => {
    expect(drawn(O.none(), lastDay)).toContain("Used0Left40")
    const full = O.some(AllowanceTodayState.make({ day: lastDay, taken: 40 }))
    expect(drawn(full, nextDay)).toContain("Used0Left40")
  })
})
