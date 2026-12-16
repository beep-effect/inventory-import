/**
 * Tests the page-local first-use upload offer.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as O from "effect/Option"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { onTestFinished } from "vitest"

import { claimDemoSample, demoSampleFor } from "@inventory/catalog-web/Upload/DemoSample.atoms"
import { MemberKey } from "@inventory/kernel/Member"

it("allows one claim by the intended member, and makes no offer on a fresh page", () => {
  const page = AtomRegistry.make()
  const returningPage = AtomRegistry.make()
  onTestFinished(() => {
    page.dispose()
    returningPage.dispose()
  })
  const member = MemberKey.make("mem_demo/org_demo")
  const other = MemberKey.make("mem_other/org_other")
  page.set(demoSampleFor, O.some(member))

  expect(claimDemoSample({ registry: page, member: other })).toBe(false)
  expect(claimDemoSample({ registry: page, member })).toBe(true)
  expect(claimDemoSample({ registry: page, member })).toBe(false)
  expect(claimDemoSample({ registry: returningPage, member })).toBe(false)
})
