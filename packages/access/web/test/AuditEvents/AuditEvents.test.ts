/**
 * Search through the columns ({@link auditEventColumns}) that {@link AuditEvents} gives its list.
 *
 * @packageDocumentation
 */

import { assert, expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as Scope from "effect/Scope"
import * as HttpClient from "effect/http/HttpClient"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { vi } from "vitest"

import { readerTags } from "@beep/locale/LocaleTag"

import type { AuditTrail } from "@inventory/access-contract/Activity/AuditTrail.read"
import { auditEvents } from "@inventory/access-web/AuditEvents/AuditEvents.atoms"
import { AuditEvents } from "@inventory/access-web/AuditEvents/AuditEvents.component"
import { auditEventColumns } from "@inventory/access-web/AuditEvents/AuditEvents.data"
import { readerLanguage } from "@inventory/client/Reader.atoms"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityId, MemberId, OrganizationId, TraceId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { DisplayName } from "@inventory/kernel/Text"
import type { ListTable } from "@inventory/ui/ListTable.component"

import { accessRegistry, auditModel } from "../Fixtures.ts"

const table = vi.hoisted(() => vi.fn<(props: Parameters<typeof ListTable<AuditTrail[number]>>[0]) => null>(() => null))
vi.mock("@inventory/ui/ListTable.component", () => ({ ListTable: table }))

it.effect(
  "finds only the audit row that carries the searched reference, and draws it under the detail",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const reference = TraceId.make("7c6fb59b0e2d4a1f9c3b5d7e8f0a1b2c")
    const event = Activity.json.make({
      id: ActivityId.make("b1f05f3b-ea49-4b81-8800-1908e74824f9"),
      organizationId: OrganizationId.make("org_prairie"),
      actorId: MemberId.make("mem_dana"),
      actorName: DisplayName.make("Dana"),
      action: "Import failed",
      detail: "Nothing was written.",
      reference: O.none(),
      agent: O.none(),
      operator: O.none(),
      createdAt: DateTime.makeUnsafe("2026-11-30T10:00:00Z")
    })
    const matching = Activity.json.make({
      ...event,
      id: ActivityId.make("b1f05f3b-ea49-4b81-8800-1908e74824fa"),
      reference: O.some(reference)
    })
    ReactDOMServer.renderToStaticMarkup(React.createElement(AuditEvents))
    const call = table.mock.lastCall
    assertDefined(call)
    const network = HttpClient.make(() => Effect.die(Invariant.make({ message: "Activity used HTTP" })))
    const registry = yield* accessRegistry({
      network,
      model: auditModel(({ reader }) => {
        expect(O.map(reader, (current) => current.tag)).toEqual(O.some(readerTags.spanish))
        return Effect.succeed([matching, event])
      }),
      initialValues: [[readerLanguage, readerTags.spanish]]
    })
    yield* AtomRegistry.mount(registry, call[0].rows)
    yield* AtomRegistry.getResult(registry, auditEvents, { suspendOnWaiting: true }).pipe(Effect.orDie)
    const rows = registry.get(call[0].rows)
    expect(A.map(rows, ({ id }) => id)).toEqual([matching.id, event.id])
    const [matchingRow, controlRow] = rows
    assertDefined(matchingRow)
    assertDefined(controlRow)
    const columns = registry.get(call[0].columns)
    const detail = A.findFirst(columns, (column) => column.id === "detail")
    assert(O.isSome(detail), "Detail column is present")
    expect(detail.value.searchable).not.toBe(false)
    const { value } = detail.value
    assert(O.isSome(value), "Detail has an accessor")
    const match = value.value(matchingRow)
    const control = value.value(controlRow)
    assert(P.isString(match), "The matching row has a string search value")
    expect(match).toContain(reference)
    assert(P.isString(control), "The control row has a string search value")
    expect(control).not.toContain(reference)
    // The detail cell draws the reference under the detail; the when cell draws the short date.
    const detailCell = detail.value.cell
    assert(O.isSome(detailCell), "Detail has a cell")
    expect(ReactDOMServer.renderToStaticMarkup(detailCell.value(matchingRow))).toBe(
      `Nothing was written.<span class="block">Reference <span class="font-mono">${reference}</span></span>`
    )
    expect(ReactDOMServer.renderToStaticMarkup(detailCell.value(controlRow))).toBe("Nothing was written.")
    const whenColumn = A.findFirst(columns, (column) => column.id === "when")
    assert(O.isSome(whenColumn), "When column is present")
    const whenCell = whenColumn.value.cell
    assert(O.isSome(whenCell), "When has a cell")
    // The hour is the machine's own, so only the day is compared.
    expect(ReactDOMServer.renderToStaticMarkup(whenCell.value(matchingRow))).toContain("Nov 30")
  })
)

it("names the acting operator beside the actor in the Who column", () => {
  const whoColumn = A.findFirst(auditEventColumns, (column) => column.id === "who")
  assert(O.isSome(whoColumn), "Who column is present")
  const accessor = whoColumn.value.value
  assert(O.isSome(accessor), "Who has an accessor")
  const base = Activity.json.make({
    id: ActivityId.make("b1f05f3b-ea49-4b81-8800-1908e74824fb"),
    organizationId: OrganizationId.make("org_prairie"),
    actorId: MemberId.make("mem_reviewer"),
    actorName: DisplayName.make("Trial reviewer"),
    action: "CreatedTeam",
    detail: "Created team Floor.",
    reference: O.none(),
    agent: O.none(),
    operator: O.none(),
    createdAt: DateTime.makeUnsafe("2026-12-11T10:00:00Z")
  })
  const attributed = Activity.json.make({ ...base, operator: O.some(DisplayName.make("Trial operator")) })
  expect(accessor.value(base)).toBe("Trial reviewer")
  expect(accessor.value(attributed)).toBe("Trial reviewer (signed in by Trial operator)")
})
