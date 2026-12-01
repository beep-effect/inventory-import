import * as O from "effect/Option"
import * as R from "effect/Record"

import { afterEach, expect, it, vi } from "vitest"

import { textWidth } from "@inventory/ui/TextWidth.browser"

afterEach(() => vi.unstubAllGlobals())

it("measures each face and weight separately and reuses an identical measurement", () => {
  const widths: Readonly<Record<string, number>> = {
    "400 13px Inter, sans-serif:SKU": 21,
    "400 13px Inter, sans-serif:Description": 68,
    "400 13px monospace:SKU": 28,
    "500 13px Inter, sans-serif:SKU": 24,
    "500 13px monospace:SKU": 31
  }
  const canvas = {
    font: "",
    measureText: vi.fn((text: string) => ({ width: O.getOrThrow(R.get(widths, `${canvas.font}:${text}`)) }))
  }
  vi.stubGlobal("document", { documentElement: {}, createElement: () => ({ getContext: () => canvas }) })
  vi.stubGlobal("getComputedStyle", () => ({
    getPropertyValue: (property: string) => (property === "--font-sans" ? "Inter, sans-serif" : "")
  }))

  expect(textWidth("SKU", { mono: false, medium: false })).toBe(21)
  expect(textWidth("Description", { mono: false, medium: false })).toBe(68)
  expect(textWidth("SKU", { mono: true, medium: false })).toBe(28)
  expect(textWidth("SKU", { mono: false, medium: true })).toBe(24)
  expect(textWidth("SKU", { mono: true, medium: true })).toBe(31)
  expect(textWidth("SKU", { mono: false, medium: false })).toBe(21)
  expect(canvas.measureText).toHaveBeenCalledTimes(5)
})
