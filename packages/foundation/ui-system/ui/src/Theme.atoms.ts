/**
 * The theme, as atoms: what the person chose (kept in localStorage under "theme", as the page reads it
 * before the first paint), whether the device is set to dark, and the theme that follows from the two. The rule this
 * file protects: the class on <html> and the browser's bar colour are written by the atom that derives the theme,
 * mounted once at the root, never from a render.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"

import { sharedStorage } from "@beep/browser/Storage"
import { withStatics } from "@beep/schema/SchemaUtils"

import { kitChoices } from "./KitChoices.data.ts"
import { Theme } from "./values/Theme.value.ts"

/**
 * The bare-word theme choice shared with the pre-paint script.
 *
 * @category models
 */
export type { Theme }

/**
 * The theme the page shows: light or dark, never System.
 *
 * @category models
 */
export type Resolved = Exclude<Theme, "System">

const storageKey = "theme"
const media = () => window.matchMedia("(prefers-color-scheme: dark)")
// The background color of each theme, for the browser's own bar on a phone. Constants on purpose: reading it with
// getComputedStyle here forces a style pass inside the first render and made that task 70 ms longer (Lighthouse TBT).
const pageColour = kitChoices.pageTheme.bind({ Light: "#ffffff", Dark: "#09090b" })

// literal-case: the words a browser stored before the theme's words were PascalCase, still read as the words they are now
const EarlierTheme = S.Literals(["light", "dark", "system"]).transform(["Light", "Dark", "System"])

const StoredTheme = S.Union([Theme, EarlierTheme])
  .pipe(S.catchDecoding(() => Effect.succeedSome(Theme.Enum.Light)))
  .annotate({
    description:
      "Read a stored choice in its word or the word used before, and use Light when it is missing, refused or unrecognized."
  })
  .pipe(
    withStatics((schema) => ({
      decodeUnknownResult: S.decodeUnknownResult(schema)
    }))
  )

/**
 * Stores the person's theme choice in localStorage as a bare word. The script that selects the theme before
 * first paint reads that same format. JSON encoding would put quotes around the word and hide existing choices.
 * The browser's storage may refuse (a private window, blocked site data, a full disk): a refused read is light, and a
 * refused write lasts until reload.
 *
 * @category constants
 */
export const theme: Atom.Writable<Theme> = Atom.writable(
  () =>
    sharedStorage
      .read(storageKey)
      .pipe(
        O.match({ onNone: () => null, onSome: identity }),
        StoredTheme.decodeUnknownResult,
        Result.getOrThrowWith(identity)
      ),
  (ctx, next: Theme) => {
    // Storage can be refused in private windows. The choice then lasts until reload.
    sharedStorage.write(storageKey, next)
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

/**
 * The theme the page shows: the person's choice, or the device's when they chose System.
 *
 * @category constants
 */
export const resolvedTheme: Atom.Atom<Resolved> = Atom.readable((get) => {
  const chosen = get(theme)
  return Theme.is.System(chosen) ? (get(deviceDark) ? Theme.Enum.Dark : Theme.Enum.Light) : chosen
})

/**
 * Puts the theme on the page (the class on <html>, the bar colour) whenever it changes, while mounted. Mounted only by
 * `ThemeProvider`.
 *
 * @category programs
 */
export const themeOnPage: Atom.Atom<void> = Atom.readable((get) => {
  get.subscribe(
    resolvedTheme,
    (shown) => {
      document.documentElement.classList.toggle("dark", Theme.is.Dark(shown))
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", pageColour[shown])
    },
    { immediate: true }
  )
})
