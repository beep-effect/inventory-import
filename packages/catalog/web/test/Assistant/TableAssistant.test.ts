/**
 * When an assistant's answer may still change the table. The request outlives the screen that asked, and the table
 * it would be applied through writes into the address of whatever the person is on by then: so an answer is applied
 * only on the very drawing of the assistant that asked, for the same person in the same organization. The address
 * cannot say that: back on the table by the sidebar, or switched to another organization, the path is the same.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { vi } from "vitest"

import { CatalogColumn } from "@inventory/catalog-contract/Assistant/values/CatalogColumn.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import { conversationKey } from "@inventory/catalog-web/Assistant/Conversation.rules"
import { assistantPresentOf, assistantScreenOf } from "@inventory/catalog-web/Assistant/TableAssistant.atoms"
import { askingFrom, stillAsked } from "@inventory/catalog-web/Assistant/TableAssistant.runtime"
import { suggestionsFor, tableView, whoAnswered } from "@inventory/catalog-web/Assistant/TableView.rules"
import { AskedFrom } from "@inventory/catalog-web/Assistant/values/AskedFrom.value"
import { AssistantScreen } from "@inventory/catalog-web/Assistant/values/AssistantScreen.value"
import { emptyConversation } from "@inventory/catalog-web/Assistant/values/Conversation.value"
import { Sort } from "@inventory/catalog-web/Assistant/values/Sort.value"
import { ViewFilter } from "@inventory/catalog-web/Assistant/values/ViewFilter.value"
import { ViewState } from "@inventory/catalog-web/Assistant/values/ViewState.value"
import { keptColumns } from "@inventory/catalog-web/Items/ItemColumns.atoms"
import { provideMember } from "@inventory/client/Member.runtime"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { DisplayName } from "@inventory/kernel/Text"
import { StorageTwin } from "@inventory/ui/StorageTwin"

import { writeConversation } from "../../src/Assistant/Conversation.browser.ts"

// The page's module asks how wide the window is when it is first read: a desk-wide page with no sidebar cookie.
vi.hoisted(() => {
  const kept: Record<string, string> = {}
  Object.assign(globalThis, {
    localStorage: {
      getItem: (key: string) => StorageTwin.getItem(kept, key),
      setItem: (key: string, value: string) => {
        kept[key] = value
      },
      removeItem: (key: string) => {
        delete kept[key]
      }
    },
    document: { cookie: "" },
    window: { innerWidth: 1440, addEventListener: () => undefined, removeEventListener: () => undefined }
  })
})
vi.mock("sonner", () => ({ toast: Object.assign(() => 0, { dismiss: () => undefined, error: () => 0 }) }))

const memberOf = ({ organization, id }: { readonly organization: string; readonly id: string }) =>
  O.some(
    Member.make({
      id: MemberId.make(id),
      name: DisplayName.make(id === "mem_dana" ? "Dana Whitfield" : "Marcus Reed"),
      role: "admin",
      organizationId: OrganizationId.make(organization),
      organizationName: DisplayName.make(organization)
    })
  )

const table = "Items"

/** A registry as the app makes it, with what it puts off run when the test says. */
const world = () => {
  const signedIn = Atom.make(memberOf({ organization: "org_prairie", id: "mem_dana" }))
  const tasks: Array<() => void> = []
  const registry = AtomRegistry.make({
    initialValues: [provideMember(signedIn)],
    defaultIdleTTL: 400,
    scheduleTask: (task) => {
      tasks.push(task)
      return () => undefined
    }
  })
  const settle = () => {
    for (const task of tasks.splice(0)) task()
  }
  /** The assistant comes on screen; the function takes it off again. */
  const draw = () => {
    const leave = registry.mount(assistantPresentOf(table))
    return () => {
      leave()
      settle()
    }
  }
  const applies = (asked: ReturnType<typeof askingFrom>) => stillAsked({ registry, table, asked })
  return { registry, signedIn, draw, applies }
}

describe("an assistant's answer", () => {
  it("is applied on the drawing that asked, while the same person is signed in to the same organization", () => {
    const t = world()
    t.draw()
    const asked = askingFrom(t.registry, table)
    assertTrue(O.isSome(asked.screen))
    expect(t.applies(asked)).toBe(true)
  })

  it("is not applied once the person has left the table, nor on the table opened again", () => {
    const t = world()
    const leave = t.draw()
    const asked = askingFrom(t.registry, table)
    // To Activity: the assistant is off the screen at once, not after the registry's idle time.
    leave()
    expect(t.registry.get(assistantScreenOf(table))).toEqual(O.none())
    expect(t.applies(asked)).toBe(false)
    // Back to Items by the sidebar, before the answer: the address is the same, the drawing is another.
    t.draw()
    expect(t.applies(asked)).toBe(false)
    // What is asked from there is applied there.
    expect(t.applies(askingFrom(t.registry, table))).toBe(true)
  })

  it("is not applied after a switch to another organization, though the address has not changed", () => {
    const t = world()
    t.draw()
    const asked = askingFrom(t.registry, table)
    t.registry.set(t.signedIn, memberOf({ organization: "org_lakeside", id: "mem_dana" }))
    expect(t.applies(asked)).toBe(false)
  })

  it("ignores Dana's answer after Marcus signs in on the same drawing and organization", () => {
    const t = world()
    t.draw()
    const asked = askingFrom(t.registry, table)
    expect(t.applies(asked)).toBe(true)
    t.registry.set(t.signedIn, memberOf({ organization: "org_prairie", id: "mem_marcus" }))
    expect(t.registry.get(assistantScreenOf(table))).toEqual(asked.screen)
    expect(t.applies(asked)).toBe(false)
  })

  it("hides and shows columns for the person in the organization it was asked in, and for nobody else", () => {
    const t = world()
    const hidden = { vendors: false }
    writeConversation(
      conversationKey({ organizationId: "org_prairie", memberId: "mem_dana" }, table),
      Struct.assign(emptyConversation, {
        visibility: hidden
      })
    )
    // The Items table stays drawn through a switch of organization answered at once.
    t.registry.mount(keptColumns)
    expect(t.registry.get(keptColumns)).toEqual(O.some(hidden))
    t.registry.set(t.signedIn, memberOf({ organization: "org_lakeside", id: "mem_dana" }))
    expect(t.registry.get(keptColumns)).toEqual(O.some({}))
  })

  it("is not applied when it was asked with no assistant drawn", () => {
    const t = world()
    expect(t.applies(askingFrom(t.registry, table))).toBe(false)
  })
})

describe("the assistant's table state boundary", () => {
  it("keeps configured filters and leaves malformed values out of its snapshot without changing the table", () => {
    const valid = ViewFilter.make({
      id: "category",
      value: ["components"],
      variant: "select" as const,
      operator: "inArray" as const,
      filterId: "category-0"
    })
    const held: ReadonlyArray<unknown> = [valid, Struct.assign(valid, { value: 42 })]
    let search: unknown = "washer"
    const setters = {
      setSorting: vi.fn(),
      setColumnFilters: vi.fn(),
      setColumnVisibility: vi.fn(),
      setGlobalFilter: vi.fn()
    }
    const view = tableView(
      {
        atoms: {
          sorting: { get: () => [] },
          columnFilters: { get: () => held },
          globalFilter: { get: () => search },
          columnVisibility: { get: () => ({}) }
        },
        ...setters
      },
      false
    )
    expect(view.read()).toMatchObject({ filters: [valid], search: "washer" })
    search = 42
    expect(view.read().search).toBe("")
    expect(setters.setSorting).not.toHaveBeenCalled()
    expect(setters.setColumnFilters).not.toHaveBeenCalled()
    expect(setters.setColumnVisibility).not.toHaveBeenCalled()
    expect(setters.setGlobalFilter).not.toHaveBeenCalled()
  })
})

describe("the assistant's table state boundary, written", () => {
  it("writes only the parts of the view that changed, and the search only on a table that has one", () => {
    const made = () => ({
      atoms: {
        sorting: { get: () => [] },
        columnFilters: { get: () => [] },
        columnVisibility: { get: () => ({}) }
      },
      setSorting: vi.fn(),
      setColumnFilters: vi.fn(),
      setColumnVisibility: vi.fn(),
      setGlobalFilter: vi.fn()
    })
    const before = ViewState.make({ sorting: [], filters: [], visibility: {}, search: "" })
    const sorted = ViewState.make(Struct.assign(before, { sorting: [Sort.make({ id: "name", desc: true })] }))
    const hidden = ViewState.make(Struct.assign(before, { visibility: { vendors: false }, search: "oak" }))
    const same = made()
    tableView(same, true).write(before, before)
    expect(same.setSorting).not.toHaveBeenCalled()
    expect(same.setColumnFilters).not.toHaveBeenCalled()
    expect(same.setColumnVisibility).not.toHaveBeenCalled()
    expect(same.setGlobalFilter).not.toHaveBeenCalled()
    const sort = made()
    tableView(sort, true).write(before, sorted)
    expect(sort.setSorting.mock.calls).toEqual([[[Sort.make({ id: "name", desc: true })]]])
    expect(sort.setColumnVisibility).not.toHaveBeenCalled()
    const searched = made()
    tableView(searched, true).write(before, hidden)
    expect([searched.setColumnVisibility.mock.calls, searched.setGlobalFilter.mock.calls]).toEqual([
      [[{ vendors: false }]],
      [["oak"]]
    ])
    expect(searched.setSorting).not.toHaveBeenCalled()
    const unsearched = made()
    tableView(unsearched, false).write(before, hidden)
    expect(unsearched.setColumnVisibility.mock.calls).toEqual([[{ vendors: false }]])
    expect(unsearched.setGlobalFilter).not.toHaveBeenCalled()
  })
})

describe("what the assistant offers and keeps", () => {
  const start = { sortable: true, hideable: true, operators: [], values: [] }

  it("offers a sort, a filter and a hidden column the table allows, then Clear", () => {
    expect(
      suggestionsFor([
        CatalogColumn.make({ ...start, id: "price", label: "Price", type: "Number", operators: ["lt"] }),
        CatalogColumn.make({
          ...start,
          id: "name",
          label: "Name",
          type: "Text",
          hideable: false,
          operators: ["iLike"]
        }),
        CatalogColumn.make({
          ...start,
          id: "unit",
          label: "Unit",
          type: "Select",
          operators: ["inArray"],
          values: ["Each", "Box"]
        }),
        CatalogColumn.make({ ...start, id: "note", label: "Note", type: "Text", sortable: false, operators: ["iLike"] })
      ])
    ).toEqual(["Sort by Name", "Only Each", "Hide Note", "Clear"])
    expect(
      suggestionsFor([CatalogColumn.make({ ...start, id: "price", label: "Price", type: "Number", operators: ["lt"] })])
    ).toEqual(["Clear"])
  })

  it("keeps who answered, with the reason the rules answered or what the model noted", () => {
    const rules = AnsweredBy.cases.Rules.make({ reason: "No AI key is set up." })
    const model = AnsweredBy.cases.Model.make({
      provider: "OpenRouter",
      model: "anthropic/claude-haiku",
      fallback: false
    })
    expect(whoAnswered({ answeredBy: rules, note: O.some("ignored") })).toEqual({
      answeredBy: O.some(rules),
      note: O.some("No AI key is set up.")
    })
    expect(whoAnswered({ answeredBy: model, note: O.some("Price cannot be hidden.") })).toEqual({
      answeredBy: O.some(model),
      note: O.some("Price cannot be hidden.")
    })
    expect(whoAnswered({ answeredBy: model, note: O.none() }).note).toEqual(O.none())
  })

  it.effect(
    "names a drawing and where a request was asked from as before",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const said = (schema: S.Top) => {
        const annotations = S.resolveAnnotations(schema)
        return { identifier: annotations?.identifier, description: annotations?.description }
      }
      expect(said(AssistantScreen)).toEqual({
        identifier: "@inventory/catalog-web/AssistantScreen",
        description: "One drawing of a table's assistant"
      })
      expect(said(AskedFrom)).toEqual({
        identifier: "@inventory/catalog-web/AskedFrom",
        description: "The member and drawing in effect when the assistant was asked"
      })
      const screen = AssistantScreen.make({ table: "Items", drawing: 3 })
      const drawn = yield* S.encodeEffect(AssistantScreen)(screen)
      const asked = yield* S.encodeEffect(AskedFrom)(AskedFrom.make({ member: O.none(), screen: O.some(screen) }))
      expect(drawn).toEqual({ table: "Items", drawing: 3 })
      expect(asked).toEqual({
        member: "",
        screen: O.some({ table: "Items", drawing: 3 })
      })
    })
  )
})
