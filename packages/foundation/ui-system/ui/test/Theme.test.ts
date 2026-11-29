import * as MutableRef from "effect/MutableRef"
import * as Result from "effect/Result"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { afterEach, expect, it, onTestFinished, vi } from "vitest"

import { StorageTwin } from "@inventory/ui/StorageTwin"
import { resolvedTheme, theme } from "@inventory/ui/Theme"

class DeviceScheme extends EventTarget {
  private readonly darkMode = MutableRef.make(false)

  get matches() {
    return MutableRef.get(this.darkMode)
  }

  dark(matches: boolean) {
    MutableRef.set(this.darkMode, matches)
    this.dispatchEvent(new Event("change"))
  }
}

afterEach(() => vi.unstubAllGlobals())

it("follows the device in System and writes the selected Light preference as a bare word", () => {
  const scheme = new DeviceScheme()
  const stored: Record<string, string> = { theme: "system" }
  vi.stubGlobal("window", {
    matchMedia: () => scheme,
    localStorage: {
      getItem: (key: string) => StorageTwin.getItem(stored, key),
      setItem: (key: string, value: string) => {
        stored[key] = value
      }
    }
  })
  const registry = AtomRegistry.make()
  registry.mount(resolvedTheme)
  expect(registry.get(resolvedTheme)).toBe("light")
  scheme.dark(true)
  expect(registry.get(resolvedTheme)).toBe("dark")
  registry.set(theme, "light")
  expect(registry.get(resolvedTheme)).toBe("light")
  scheme.dark(false)
  scheme.dark(true)
  expect(registry.get(resolvedTheme)).toBe("light")
  expect(StorageTwin.getItem(stored, "theme")).toBe("light")
  registry.dispose()
})

it.each([
  [null, "light"],
  ["unknown", "light"],
  ["light", "light"],
  ["dark", "dark"],
  ["system", "system"]
])("initializes the preference from %j", (stored, expected) => {
  vi.stubGlobal("window", { localStorage: { getItem: () => stored } })
  const registry = AtomRegistry.make()
  onTestFinished(() => registry.dispose())
  expect(registry.get(theme)).toBe(expected)
})

it("defaults to Light when storage refuses a read and retains the choice if a write is refused", () => {
  const refused = () => Result.getOrThrow(Result.fail(new TypeError("Storage refused")))
  vi.stubGlobal("window", { localStorage: { getItem: refused, setItem: refused } })
  const registry = AtomRegistry.make()
  onTestFinished(() => registry.dispose())
  registry.mount(resolvedTheme)
  expect(registry.get(resolvedTheme)).toBe("light")
  registry.set(theme, "dark")
  expect(registry.get(resolvedTheme)).toBe("dark")
})
