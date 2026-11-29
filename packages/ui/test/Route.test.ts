import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { afterEach, expect, it, vi } from "vitest"

import { location, navigate } from "@inventory/ui/Route"

import { HistoryWindow } from "./support/History.twin.ts"

afterEach(() => vi.unstubAllGlobals())

it("follows push, replace, Back and Forward through the same location atom", () => {
  const browser = new HistoryWindow("https://inventory.test/items?page=3")
  vi.stubGlobal("window", browser)
  const registry = AtomRegistry.make()
  registry.mount(location)
  const read = () => {
    const { path, params } = registry.get(location)
    return [path, params.toString(), browser.historyLength]
  }
  const popped = vi.fn()
  browser.addEventListener("popstate", popped)
  browser.history.back()
  expect(browser.location.href).toBe("https://inventory.test/items?page=3")
  expect(popped).not.toHaveBeenCalled()
  expect(read()).toEqual(["/items", "page=3", 1])
  navigate("/import?id=abc&step=review", { replace: false })
  expect(read()).toEqual(["/import", "id=abc&step=review", 2])
  navigate("/import?id=abc&step=confirm", { replace: true })
  expect(read()).toEqual(["/import", "id=abc&step=confirm", 2])
  browser.history.back()
  expect(read()).toEqual(["/items", "page=3", 2])
  browser.history.forward()
  expect(read()).toEqual(["/import", "id=abc&step=confirm", 2])
  expect(popped).toHaveBeenCalledTimes(2)
  browser.history.forward()
  expect(browser.location.href).toBe("https://inventory.test/import?id=abc&step=confirm")
  expect(popped).toHaveBeenCalledTimes(2)
  registry.dispose()
})
