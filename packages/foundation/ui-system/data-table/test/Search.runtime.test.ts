import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { TableQuery } from "@beep/table-schema/TableQuery"

import { searchedOf } from "@inventory/data-table/Search.runtime"

describe("the search box's link to the query", () => {
  it("tells a function and an observer's next (on the observer) of each new search, cut at 200 characters", () => {
    const registry = AtomRegistry.make()
    const query = Atom.make(TableQuery.empty)
    registry.mount(query)
    const searched = searchedOf(query, registry)
    const heard: Array<string> = []
    const observer = {
      prefix: "next:",
      next(this: { readonly prefix: string }, search: string) {
        heard.push(`${this.prefix}${search}`)
      }
    }
    searched.atoms.globalFilter.subscribe((search: string) => heard.push(`fn:${search}`))
    searched.atoms.globalFilter.subscribe(observer)
    searched.setGlobalFilter("steel")
    searched.setGlobalFilter(
      A.join(
        A.makeBy(250, () => "x"),
        ""
      )
    )
    expect(searched.atoms.globalFilter.get()).toHaveLength(200)
    expect(A.take(heard, 2)).toEqual(["fn:steel", "next:steel"])
    expect(registry.get(query).search).toHaveLength(200)
  })
})
