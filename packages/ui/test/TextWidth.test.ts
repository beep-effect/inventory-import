import { textWidth } from "@inventory/ui/TextWidth"
import * as R from "effect/Record"
import * as O from "effect/Option"
import { afterEach, expect, it, vi } from "vitest"

afterEach(() => vi.unstubAllGlobals())

it("measures each face and weight separately and reuses an identical measurement", () => {
  const widths: Readonly<Record<string, number>> = {
    "400 13px Inter, sans-serif": 21,
    "400 13px monospace": 28,
    "500 13px Inter, sans-serif": 24,
    "500 13px monospace": 31
  }
  const canvas = {
    font: "",
    measureText: vi.fn((_text: string) => ({ width: O.getOrThrow(R.get(widths, canvas.font)) }))
  }
  vi.stubGlobal("document", { documentElement: {}, createElement: () => ({ getContext: () => canvas }) })
  vi.stubGlobal("getComputedStyle", () => ({
    getPropertyValue: (property: string) => (property === "--font-sans" ? "Inter, sans-serif" : "")
  }))

  expect(textWidth("SKU", { mono: false, medium: false })).toBe(21)
  expect(textWidth("SKU", { mono: true, medium: false })).toBe(28)
  expect(textWidth("SKU", { mono: false, medium: true })).toBe(24)
  expect(textWidth("SKU", { mono: true, medium: true })).toBe(31)
  expect(textWidth("SKU", { mono: false, medium: false })).toBe(21)
  expect(canvas.measureText).toHaveBeenCalledTimes(4)
})
