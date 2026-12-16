import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"

import { ownsQueryKey, readQuery, replaceOwned, writeQuery } from "@inventory/data-table/TableAddress.rules"

// A list that had pages: a link of its paged days may name one (decision a-people-link-that-names-a-page-is-noted).
const paged = { prefix: "", columns: [], pageKeys: ["page", "perPage"] }

describe("a link that names a page of a list that no longer has pages", () => {
  it("sets the page aside with a note and reads the rest of the link", () => {
    const read = readQuery(
      [
        ["page", "3"],
        ["search", "ada"],
        ["joinOperator", "or"]
      ],
      paged
    )
    expect(read.value.search).toBe("ada")
    expect(read.refused).toEqual(['page: "3" names a page, and the list no longer has pages'])
  })

  it("notes each page key the link holds, the page size too", () => {
    const read = readQuery(
      [
        ["page", "2"],
        ["perPage", "50"]
      ],
      paged
    )
    expect(read.refused).toEqual([
      'page: "2" names a page, and the list no longer has pages',
      'perPage: "50" names a page, and the list no longer has pages'
    ])
  })

  it("says nothing of a link that names no page", () => {
    expect(readQuery([["search", "ada"]], paged).refused).toEqual([])
  })

  it("is the table's key, so the next write of the query drops it", () => {
    expect(ownsQueryKey("page", paged)).toBe(true)
    expect(ownsQueryKey("perPage", paged)).toBe(true)
    const address: ReadonlyArray<readonly [string, string]> = [
      ["tab", "2"],
      ["page", "3"],
      ["search", "ada"]
    ]
    const query = readQuery(address, paged).value
    const next = replaceOwned(address, ownsQueryKey(paged), writeQuery(query, paged))
    expect(A.some(next, ([key]) => key === "page")).toBe(false)
    expect(next).toContainEqual(["tab", "2"])
    expect(next).toContainEqual(["search", "ada"])
  })

  it("is left alone by a table that names no page keys", () => {
    const plain = { prefix: "", columns: [] }
    expect(readQuery([["page", "3"]], plain).refused).toEqual([])
    expect(ownsQueryKey("page", plain)).toBe(false)
  })
})
