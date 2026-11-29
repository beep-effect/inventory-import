import * as MutableRef from "effect/MutableRef"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import { afterEach, expect, it, vi } from "vitest"
import { resolvedTheme, theme } from "../src/Theme.tsx"
import { StorageTwin } from "./support/Storage.twin.ts"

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
