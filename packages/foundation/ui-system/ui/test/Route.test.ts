import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { afterEach, expect, it, vi } from "vitest"

import { location } from "@inventory/ui/Route.atoms"
import { leaveApp, navigate } from "@inventory/ui/Route.browser"
import { leavingApp } from "@inventory/ui/Route.data"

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

it("reads the query from the first question mark, so a question mark in a search stays in it", () => {
  vi.stubGlobal("window", new HistoryWindow("https://inventory.test/items?search=a?b"))
  const registry = AtomRegistry.make()
  registry.mount(location)
  const { path, params } = registry.get(location)
  expect([path, params.get("search")]).toEqual(["/items", "a?b"])
  navigate("/items", { replace: true })
  expect([registry.get(location).path, registry.get(location).params.toString()]).toEqual(["/items", ""])
  registry.dispose()
})

// Pinned for goals/ui-grammar: the screens that ask before the page is left listen for this event by name.
it("sends the event inventory:leaving-app before it leaves the page", () => {
  expect(leavingApp).toBe("inventory:leaving-app")
  const said: Array<string> = []
  const browser = Object.assign(new EventTarget(), {
    location: { assign: (to: string) => said.push(`left for ${to}`) }
  })
  browser.addEventListener("inventory:leaving-app", (event) => said.push(event.type))
  vi.stubGlobal("window", browser)
  leaveApp("/sign-in")
  expect(said).toEqual(["inventory:leaving-app", "left for /sign-in"])
})
