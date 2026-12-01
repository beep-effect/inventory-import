/**
 * Search through the columns AuditEvents gives its list.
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
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { vi } from "vitest"

import { AuditTrail } from "@inventory/access-contract/Activity/AuditTrail.read"
import { AuditEvents, auditEvents } from "@inventory/access-web/AuditEvents"
import { Activity } from "@inventory/kernel/Activity"
import { ActivityId, MemberId, OrganizationId, TraceId } from "@inventory/kernel/Ids"
import { DisplayName } from "@inventory/kernel/Text"
import type { ListTable } from "@inventory/ui/ListTable.component"

import { accessRegistry } from "./Fixtures.ts"

const table = vi.hoisted(() => vi.fn<(props: Parameters<typeof ListTable<AuditTrail[number]>>[0]) => null>(() => null))
vi.mock("@inventory/ui/ListTable.component", () => ({ ListTable: table }))

it.effect(
  "finds only the audit row that carries the searched reference",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError, Scope.Scope> {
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
    const body = yield* S.encodeEffect(S.toCodecJson(AuditTrail))([matching, event])
    const network = HttpClient.make((request) =>
      Effect.sync(() => HttpClientResponse.fromWeb(request, Response.json(body)))
    )
    const registry = yield* accessRegistry({ network, initialValues: [] })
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
  })
)
