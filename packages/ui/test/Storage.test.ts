import { describe, expect, it } from "vitest"

import { StorageTwin } from "@inventory/ui/StorageTwin"

describe("Storage reads", () => {
  it.each(["missing", "constructor", "toString"])("reports absent %s as null", (key) => {
    expect(StorageTwin.getItem({}, key)).toBeNull()
  })

  it("keeps an empty value and explicitly stored keys", () => {
    expect(StorageTwin.getItem({ empty: "" }, "empty")).toBe("")
    expect(StorageTwin.getItem({ constructor: "stored" }, "constructor")).toBe("stored")
  })
})
