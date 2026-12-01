/**
 * The theme, as atoms: what the person chose (kept in localStorage under "theme", as the script in index.html reads it
 * before the first paint), whether the device is set to dark, and the theme that follows from the two. The rule this
 * file protects: the class on <html> and the browser's bar colour are written by the atom that derives the theme,
 * mounted once at the root, never from a render.
 *
 * @packageDocumentation
 */

import { useAtomMount, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"

import type * as React from "react"

import { LiteralKit } from "@beep/schema/LiteralKit"

/** What the person chose: light, dark, or whatever their device is set to. */
const Theme = LiteralKit(["light", "dark", "system"]).annotate({
  identifier: "Theme",
  description: "The bare-word theme choice shared with the pre-paint script."
})
type Theme = typeof Theme.Type
declare namespace Theme {
  /** A theme preference as stored by the browser. */
  export type Encoded = "light" | "dark" | "system"
}
export type { Theme }
type Resolved = Exclude<Theme, "system">

const storageKey = "theme"
const media = () => window.matchMedia("(prefers-color-scheme: dark)")
// --background of each theme in index.css, for the browser's own bar on a phone. Constants on purpose: reading it with
// getComputedStyle here forces a style pass inside the first render and made that task 70 ms longer (Lighthouse TBT).
const pageColour = { light: "#ffffff", dark: "#09090b" } as const

// The browser's storage may refuse (a private window, blocked site data, a full disk): a refused read is light, and a
// refused write lasts until reload. `@beep/browser/Storage.browser` (`sharedStorage`) offers the same two calls; this
// pair stays until the kit's house files move (step 8 of goals/ui-grammar), and either way the stored text stays the
// bare word that `public/theme-init.js` reads before the page paints.
const stored = O.liftThrowable((): string | null => window.localStorage.getItem(storageKey))
const store = O.liftThrowable((next: Theme.Encoded): void => window.localStorage.setItem(storageKey, next))

const StoredTheme = Theme.pipe(S.catchDecoding(() => Effect.succeedSome(Theme.Enum.light))).annotate({
  description: "Use Light when the stored choice is missing, refused or unrecognized."
})
const readStored = S.decodeUnknownResult(StoredTheme)

/**
 * What the person chose, kept in localStorage as the bare word. Not `Atom.kvs`: it stores JSON (`"dark"` in quotes),
 * which the pre-paint script (`public/theme-init.js`) does not read, and every choice already stored would be lost.
 */
export const theme: Atom.Writable<Theme> = Atom.writable(
  () => stored().pipe(O.match({ onNone: () => null, onSome: identity }), readStored, Result.getOrThrowWith(identity)),
  (ctx, next: Theme) => {
    // Storage can be refused in private windows. The choice then lasts until reload.
    store(next)
    ctx.setSelf(next)
  }
).pipe(Atom.keepAlive)

/** Whether the device is set to dark, following it when it changes. */
const deviceDark: Atom.Atom<boolean> = Atom.readable((get) => {
  const query = media()
  const follow = () => get.setSelf(query.matches)
  query.addEventListener("change", follow)
  get.addFinalizer(() => query.removeEventListener("change", follow))
  return query.matches
})

/** The theme the page shows: the person's choice, or the device's when they chose "system". */
export const resolvedTheme: Atom.Atom<Resolved> = Atom.readable((get) => {
  const chosen = get(theme)
  return chosen === "system" ? (get(deviceDark) ? "dark" : "light") : chosen
})

/** Puts the theme on the page (the class on <html>, the bar colour) whenever it changes, while mounted. */
const themeOnPage: Atom.Atom<void> = Atom.readable((get) => {
  get.subscribe(
    resolvedTheme,
    (shown) => {
      document.documentElement.classList.toggle("dark", shown === "dark")
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", pageColour[shown])
    },
    { immediate: true }
  )
})

/**
 * Light by default, dark or system by choice: keeps the page in the theme while it is drawn. The class is set before
 * first paint by index.html. It reads the atom registry, so it sits inside `RegistryProvider`.
 */
export function ThemeProvider(props: { readonly children: React.ReactNode }) {
  useAtomMount(themeOnPage)
  return props.children
}

/** The theme as the vendored toaster and the menus read it: the choice, the theme shown, and how to choose. */
export function useTheme(): {
  readonly theme: Theme
  readonly resolvedTheme: Resolved
  readonly setTheme: (theme: Theme) => void
} {
  return { theme: useAtomValue(theme), resolvedTheme: useAtomValue(resolvedTheme), setTheme: useAtomSet(theme) }
}
