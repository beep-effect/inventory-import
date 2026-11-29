import * as MutableRef from "effect/MutableRef"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { afterEach, expect, it, vi } from "vitest"

import {
  contentWidth,
  isNarrow,
  sidebarExpanded,
  sidebarIsDrawer,
  sidebarTakes,
  sidebarWasOpen
} from "@inventory/ui/ContentWidth"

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
