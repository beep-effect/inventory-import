/**
 * The theme is read twice from the browser: by the theme initialization script before the first paint, and by the kit's Theme
 * once React draws. Both read the key theme in localStorage, and both must read each word stored there the same way.
 * The rule that would hurt if wrong: a moved or split file that changes the key or a word makes the page flash the
 * other theme on every load, or forget the person's choice.
 *
 * @packageDocumentation
 */

import { afterEach, describe, expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { vi } from "vitest"

import { Shipped, readerTags } from "@beep/locale/LocaleTag"

import { StorageTwin } from "@inventory/ui/StorageTwin"

import page from "../../../index.html?raw"

// The script as the page loads it, run again each time its module is loaded afresh.
const script = import.meta.glob("../../../public/theme-init.js")

/** A browser whose localStorage keeps `kept`, whose device is set to dark or not, and whose <html> has no class. */
const browserWith = (input: { readonly kept: Record<string, string>; readonly deviceDark: boolean }) => {
  const classes: Array<string> = []
  const localStorage = { getItem: (key: string) => StorageTwin.getItem(input.kept, key) }
  const matchMedia = (query: string) => ({
    matches: query === "(prefers-color-scheme: dark)" && input.deviceDark,
    addEventListener: () => undefined,
    removeEventListener: () => undefined
  })
  vi.stubGlobal("navigator", { languages: [readerTags.mexicanSpanish, readerTags.english] })
  vi.stubGlobal("localStorage", localStorage)
  vi.stubGlobal("matchMedia", matchMedia)
  vi.stubGlobal("window", { localStorage, matchMedia })
  vi.stubGlobal("document", {
    documentElement: {
      lang: readerTags.english,
      dataset: { readerLanguages: A.join(Shipped.literals, " ") },
      classList: { add: (name: string) => classes.push(name) }
    }
  })
  return classes
}

/** What the script puts on <html> before the first paint, in a browser that keeps `kept`. */
const paintedBy = Effect.fnUntraced(function* (input: {
  readonly kept: Record<string, string>
  readonly deviceDark: boolean
  // literal-case: the theme classes written on the document.
}): Effect.fn.Return<"dark" | "light"> {
  const classes = browserWith(input)
  vi.resetModules()
  const run = script["../../../public/theme-init.js"]
  assertDefined(run)
  yield* Effect.promise(run)
  return A.contains(classes, "dark") ? "dark" : "light"
})

/** The theme the kit shows, in a browser that keeps `kept`, as the class it puts on <html>. */
const shownBy = Effect.fnUntraced(function* (input: {
  readonly kept: Record<string, string>
  readonly deviceDark: boolean
  // literal-case: the theme classes written on the document.
}): Effect.fn.Return<"dark" | "light"> {
  browserWith(input)
  vi.resetModules()
  const { resolvedTheme } = yield* Effect.promise(() => import("@inventory/ui/Theme.atoms"))
  const registry = AtomRegistry.make()
  const shown = registry.get(resolvedTheme)
  registry.dispose()
  return shown === "Dark" ? "dark" : "light"
})

afterEach(() => {
  vi.unstubAllGlobals()
})

it.live.each([
  [readerTags.spanish, readerTags.spanish],
  [readerTags.preview, readerTags.mexicanSpanish]
] as const)(
  "paints the hint %s as %s before the bundle",
  Effect.fnUntraced(function* ([hint, expected]): Effect.fn.Return<void> {
    yield* paintedBy({ kept: { "reader-language": hint }, deviceDark: false })
    expect(document.documentElement.lang).toBe(expected)
  })
)

it("publishes the shipped languages for the pre-paint script", () => {
  expect(page).toContain(`data-reader-languages="${A.join(Shipped.literals, " ")}"`)
})

const stored = [
  ["Dark", false, "dark"],
  ["Dark", true, "dark"],
  ["Light", true, "light"],
  ["System", true, "dark"],
  ["System", false, "light"],
  ["dark", false, "dark"],
  ["dark", true, "dark"],
  ["light", true, "light"],
  ["system", true, "dark"],
  ["system", false, "light"],
  ['"Dark"', true, "light"],
  ["DARK", true, "light"],
  ["", true, "light"]
] as const

describe("the theme kept under theme in localStorage", () => {
  it.live.each(stored)(
    "stored as %j, with the device set to dark %s, is painted %s by the script and shown so by the kit",
    Effect.fnUntraced(function* ([word, deviceDark, expected]): Effect.fn.Return<void> {
      const kept = { theme: word }
      expect([yield* paintedBy({ kept, deviceDark }), yield* shownBy({ kept, deviceDark })]).toEqual([
        expected,
        expected
      ])
    })
  )

  it.live(
    "is light for both when nothing is kept under that key, whatever is kept under another",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const kept = { "inventory:theme": "Dark", Theme: "Dark" }
      expect([yield* paintedBy({ kept, deviceDark: true }), yield* shownBy({ kept, deviceDark: true })]).toEqual([
        "light",
        "light"
      ])
    })
  )
})
