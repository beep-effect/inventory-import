import * as MutableRef from "effect/MutableRef"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { afterEach, expect, it, vi } from "vitest"

import {
  contentBelowOf,
  contentWidth,
  isNarrow,
  sidebarExpanded,
  sidebarIsDrawer,
  sidebarTakes
} from "@inventory/ui/ContentWidth.atoms"
import { sidebarWasOpen } from "@inventory/ui/ContentWidth.browser"

vi.hoisted(() => {
  vi.stubGlobal("document", { cookie: "" })
})

class Viewport extends EventTarget {
  private readonly width = MutableRef.make(1000)

  get innerWidth() {
    return MutableRef.get(this.width)
  }

  resize(width: number) {
    MutableRef.set(this.width, width)
    this.dispatchEvent(new Event("resize"))
  }
}

afterEach(() => vi.unstubAllGlobals())

it("uses the content width and stops reserving sidebar space below 768 pixels", () => {
  const browser = new Viewport()
  vi.stubGlobal("window", browser)
  const registry = AtomRegistry.make()
  registry.mount(isNarrow)
  const read = () => [registry.get(contentWidth), registry.get(isNarrow), registry.get(sidebarIsDrawer)]
  expect(read()).toEqual([744, true, false])
  registry.set(sidebarExpanded, false)
  expect(read()).toEqual([952, false, false])
  browser.resize(768)
  expect(read()).toEqual([720, true, false])
  browser.resize(767)
  expect(read()).toEqual([767, true, true])
  registry.dispose()
})

it("keeps one atom per width, and each says whether the page's area is narrower than its width", () => {
  const browser = new Viewport()
  vi.stubGlobal("window", browser)
  const registry = AtomRegistry.make()
  expect(contentBelowOf(1024)).toBe(contentBelowOf(1024))
  expect(contentBelowOf(768)).toBe(isNarrow)
  // 1000 wide less the open sidebar's 256 leaves 744.
  expect([registry.get(contentBelowOf(745)), registry.get(contentBelowOf(744))]).toEqual([true, false])
  registry.dispose()
})

it.each([
  ["", true, 256],
  ["sidebar_state=true", true, 256],
  ["sidebar_state=false", false, 48],
  ["screen=sidebar_state=false; sidebar_state=falsehood", true, 256],
  ["sidebar_state=true; sidebar_state=false; sidebar_state=true", false, 48],
  ["sidebar_state=false; sidebar_state=false", false, 48]
])("uses cookie text %j to choose the sidebar state and reserved width", (cookie, expanded, reserved) => {
  vi.stubGlobal("document", { cookie })
  vi.stubGlobal("window", new Viewport())
  const registry = AtomRegistry.make()
  const preference = sidebarWasOpen()
  expect(preference).toBe(expanded)
  registry.set(sidebarExpanded, preference)
  expect(registry.get(sidebarTakes)).toBe(reserved)
  registry.dispose()
})

it("releases the original viewport after the global window is removed", () => {
  const browser = new Viewport()
  const add = vi.spyOn(browser, "addEventListener")
  const remove = vi.spyOn(browser, "removeEventListener")
  vi.stubGlobal("window", browser)
  const registry = AtomRegistry.make()
  registry.mount(contentWidth)
  vi.unstubAllGlobals()
  registry.dispose()
  expect(add).toHaveBeenCalledTimes(1)
  expect(remove.mock.calls).toEqual(add.mock.calls)
})
