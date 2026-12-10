import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { vi } from "vitest"

import { PeopleRow } from "@inventory/access-contract/People/values/PeopleRow.value"
import { adminPeopleBinding, peopleBinding } from "@inventory/access-web/People/PeopleTable.atoms"
import { peopleDefinition, peopleKit, peopleMetadata, peopleTable } from "@inventory/access-web/People/PeopleTable.data"
import { checkDefinition, marksAnEdit } from "@inventory/data-table/Definition.rules"
import { MemberId } from "@inventory/kernel/Ids"
import { address } from "@inventory/ui/Route.atoms"

// The table opens at the page's width, read from the window and the sidebar's cookie: a desk's 1440 pixels here.
vi.mock("@inventory/ui/components/toast", () => ({ toast: {}, Toaster: () => null }))
vi.mock("@ui-sdk/react/toast", () => ({ toast: {} }))

vi.hoisted(() => {
  vi.stubGlobal("document", { cookie: "" })
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { innerWidth: 1440, location: { pathname: "/people", search: "" } })
  )
})

type CheckFailure =
  | Result.Result.Failure<typeof peopleDefinition>
  | Result.Result.Failure<typeof peopleMetadata>
  | Result.Result.Failure<ReturnType<typeof checkDefinition>>
type TableFailure = Result.Result.Failure<typeof peopleTable>

describe("People's table, read from the annotation on its row", () => {
  it.effect(
    "is a definition the check finds no problem with",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CheckFailure> {
      const { definition, metadata } = yield* Effect.fromResult(
        Result.all({ definition: peopleDefinition, metadata: peopleMetadata })
      )
      yield* Effect.fromResult(checkDefinition(definition, metadata, peopleKit))
    })
  )

  it.effect(
    "opens with today's columns, words and order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TableFailure> {
      const table = yield* Effect.fromResult(peopleTable)
      expect(A.map(table.columns, ({ property, label }) => [property.name, label])).toEqual([
        ["name", "Name"],
        ["email", "Email"],
        ["role", "Role"],
        ["joined", "Joined"]
      ])
      expect(A.map(table.definition.columns, ({ opening }) => [opening.width, opening.pin])).toEqual([
        [O.some(280), "Start"],
        [O.some(280), "Start"],
        [O.some(260), "None"],
        [O.some(190), "None"]
      ])
      expect(table.definition.opening.quickFacets).toEqual(["role"])
      expect(table.definition.opening.order).toEqual([])
      // Remove is drawn by the screen, only in an admin's table; email is a column of the row itself.
      const displayed = (binding: typeof peopleBinding) =>
        Result.map(binding, ({ display }) => A.map(display, ({ id, label, pin }) => [id, label, pin]))
      expect(displayed(peopleBinding)).toEqual(Result.succeed([]))
      expect(displayed(adminPeopleBinding)).toEqual(Result.succeed([["actions", "Remove", "End"]]))
    })
  )

  it.effect(
    "reads only: no column edits, and neither table offers editing in its cells",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TableFailure> {
      const table = yield* Effect.fromResult(peopleTable)
      expect(marksAnEdit(table.definition.columns)).toBe(false)
      expect(A.dedupe(A.map(table.definition.columns, ({ access }) => access))).toEqual(["Reads"])
      for (const binding of [peopleBinding, adminPeopleBinding]) {
        const resolved = yield* Effect.fromResult(binding)
        assertNone(resolved.edit)
      }
    })
  )

  it.effect(
    "sets aside a link's page with a note and reads the rest of the link",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TableFailure> {
      const binding = yield* Effect.fromResult(peopleBinding)
      const registry = AtomRegistry.make({ initialValues: [[address, "/people?page=2&perPage=50&search=sam"]] })
      expect(registry.get(binding.query).search).toBe("sam")
      expect(registry.get(binding.refused)).toEqual([
        'page: "2" names a page, and the list no longer has pages',
        'perPage: "50" names a page, and the list no longer has pages'
      ])
      // A link that names no page says nothing.
      const plain = AtomRegistry.make({ initialValues: [[address, "/people?search=sam"]] })
      expect(plain.get(binding.refused)).toEqual([])
    })
  )

  it.effect(
    "holds one row for each person, keyed by the member",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TableFailure> {
      const binding = yield* Effect.fromResult(peopleBinding)
      expect(
        binding.rowKey(
          PeopleRow.make({
            memberId: MemberId.make("mem_sam"),
            name: "Sam",
            email: O.none(),
            role: "viewer",
            joined: O.none()
          })
        )
      ).toBe("mem_sam")
    })
  )
})
