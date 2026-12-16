import * as MutableRef from "effect/MutableRef"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { afterEach, expect, it, onTestFinished, vi } from "vitest"

import { StorageTwin } from "@inventory/ui/StorageTwin"
import { resolvedTheme, theme } from "@inventory/ui/Theme.atoms"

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
  const stored: Record<string, string> = R.singleton("theme", "System")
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
  expect(registry.get(resolvedTheme)).toBe("Light")
  scheme.dark(true)
  expect(registry.get(resolvedTheme)).toBe("Dark")
  registry.set(theme, "Light")
  expect(registry.get(resolvedTheme)).toBe("Light")
  scheme.dark(false)
  scheme.dark(true)
  expect(registry.get(resolvedTheme)).toBe("Light")
  expect(StorageTwin.getItem(stored, "theme")).toBe("Light")
  registry.dispose()
})

it.each([
  [null, "Light"],
  ["unknown", "Light"],
  ["Light", "Light"],
  ["Dark", "Dark"],
  ["System", "System"],
  ["light", "Light"],
  ["dark", "Dark"],
  ["system", "System"]
])("initializes the preference from %j", (stored, expected) => {
  vi.stubGlobal("window", { localStorage: { getItem: () => stored } })
  const registry = AtomRegistry.make()
  onTestFinished(() => registry.dispose())
  expect(registry.get(theme)).toBe(expected)
})

// Existing theme choices depend on the storage key and the bare words already saved in the browser.
it.each(["Light", "Dark", "System"] as const)("stores %s under the key theme as the bare word", (choice) => {
  const stored: Record<string, string> = R.empty<string, string>()
  vi.stubGlobal("window", {
    matchMedia: () => new DeviceScheme(),
    localStorage: {
      getItem: (key: string) => StorageTwin.getItem(stored, key),
      setItem: (key: string, value: string) => {
        stored[key] = value
      }
    }
  })
  const registry = AtomRegistry.make()
  onTestFinished(() => registry.dispose())
  registry.set(theme, choice)
  expect(stored).toEqual({ theme: choice })
})

it.each([
  ["Light", "Light"],
  ["Dark", "Dark"],
  ["System", "System"],
  ["light", "Light"],
  ["dark", "Dark"],
  ["system", "System"],
  ['"Dark"', "Light"],
  ["DARK", "Light"],
  ["", "Light"]
])("reads %j stored under the key theme as %s", (word, expected) => {
  const stored: Record<string, string> = { theme: word, "inventory:theme": "Dark" }
  vi.stubGlobal("window", { localStorage: { getItem: (key: string) => StorageTwin.getItem(stored, key) } })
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
  expect(registry.get(resolvedTheme)).toBe("Light")
  registry.set(theme, "Dark")
  expect(registry.get(resolvedTheme)).toBe("Dark")
})
