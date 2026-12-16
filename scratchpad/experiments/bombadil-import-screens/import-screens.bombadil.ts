/**
 * Bombadil's specification for the import's screens: properties it checks at every state it captures, and the actions
 * it may take besides its own clicks, typing, scrolling and navigation. Bombadil reads this file itself (its own
 * runtime, not Node); nothing in the repository imports it. How to run it is in `NOTE.md`.
 *
 * Every extractor runs inside the page and reads only what a person sees: the words and numbers of the "Show" tabs,
 * the summary's "N rows read", the import button's words. A number the screen does not show is never read from the
 * app's state.
 */
import * as R from "effect/Record"

import { always, extract } from "@antithesishq/bombadil"
import { actions, registerCustomAction, weighted } from "@antithesishq/bombadil/browser"
import { back, clicks, inputs, reload, scroll } from "@antithesishq/bombadil/browser/defaults/actions"

export {
  noConsoleErrors,
  noHttpErrorCodes,
  noUncaughtExceptions,
  noUnhandledPromiseRejections
} from "@antithesishq/bombadil/browser/defaults/properties"

/** The five outcomes as the review's "Show" tabs name them, and the tab that counts the file's rows. */
const outcomeWords = ["Needs a decision", "Cannot import", "Ready", "Left out", "Already there"] as const

/** A count as the screen writes it ("1,204"), or null when the text holds no number. Used outside the page only. */
const countIn = (text: string): number | null => {
  const digits = text.replace(/[^0-9]/g, "")
  return digits === "" ? null : Number(digits)
}

/**
 * The review's outcome tabs, word to count, as shown. A tab the screen hides (an outcome at zero that is not the one
 * picked) is absent here and counts as zero: the screen shows it as nothing, and nothing is zero rows. An extractor
 * is sent into the page as its own source, so it calls nothing defined outside it.
 */
const shownCounts = extract((state) => {
  const group = state.document.querySelector('[data-slot="toggle-group"][aria-label="Show"]')
  if (group === null) return null
  const tabs: Record<string, number> = R.empty<string, number>()
  for (const tab of Array.from(group.querySelectorAll("button"))) {
    const number = tab.querySelector(".tabular-nums")
    if (number === null) continue
    const digits = (number.textContent ?? "").replace(/[^0-9]/g, "")
    const word = (tab.textContent ?? "").replace(number.textContent ?? "", "").trim()
    if (digits !== "") tabs[word] = Number(digits)
  }
  return tabs
})

/** The rows of the file as the review's summary states them: "200 rows read". */
const rowsRead = extract((state) => {
  const panel = state.document.querySelector('[role="tabpanel"]')
  const match = /([\d,]+) rows? read/.exec(panel?.textContent ?? "")
  return match === null ? null : Number((match[1] ?? "").replace(/[^0-9]/g, ""))
})

/** The import button's words ("Import 155, skip 45", "Import 155 items", "Importing 155"), when it is on screen. */
const importButton = extract((state) => {
  const button = state.document.querySelector("[data-import-button]")
  return button === null ? null : (button.textContent ?? "").trim()
})

/** At every state, the five outcomes shown add up to the All tab, and the All tab to the rows the summary says it read. */
export const outcomesAddUp = always(() => {
  const tabs = shownCounts.current
  if (tabs === null || tabs["All"] === undefined) return true
  const sum = outcomeWords.reduce((total, word) => total + (tabs[word] ?? 0), 0)
  const read = rowsRead.current
  return sum === tabs["All"] && (read === null || read === tabs["All"])
})

/** At every state, the number on the import button is the Ready count: the items it will import. */
export const importButtonSaysReady = always(() => {
  const words = importButton.current
  const tabs = shownCounts.current
  if (words === null || tabs === null) return true
  const match = /^Import(?:ing)? ([\d,]+)/.exec(words)
  if (match === null) return true
  return countIn(match[1] ?? "") === (tabs["Ready"] ?? 0)
})

/** At every state, "Import N, skip M": what is imported and what is skipped are the rows not already stored. */
export const importAndSkipAddUp = always(() => {
  const words = importButton.current
  const tabs = shownCounts.current
  if (words === null || tabs === null || tabs["All"] === undefined) return true
  const match = /^Import ([\d,]+), skip ([\d,]+)/.exec(words)
  if (match === null) return true
  const imported = countIn(match[1] ?? "") ?? 0
  const skipped = countIn(match[2] ?? "") ?? 0
  return imported + skipped === tabs["All"] - (tabs["Already there"] ?? 0)
})

/** The page's own words for a failure nobody gave words to, and Vite's overlay for a module that threw. */
const errorShown = extract((state) => {
  const overlay = state.document.querySelector("vite-error-overlay")
  if (overlay !== null) return "vite-error-overlay"
  const text = state.document.body?.innerText ?? ""
  const match = /Something went wrong[^\n]*/.exec(text)
  return match === null ? null : match[0]
})

/** No state shows the unhandled-error words or an error overlay. */
export const noErrorScreen = always(() => errorShown.current === null)

/**
 * Every API answer this page has had, as status and path, for the ones at 500 or above. Read from the page's resource
 * timing, which holds `fetch` and XHR answers; Bombadil's own `noHttpErrorCodes` reads only the page's navigation.
 * A WebSocket handshake is not a resource entry and is not seen here.
 */
const serverErrors = extract((state) =>
  state.window.performance.getEntriesByType("resource").flatMap((entry) => {
    if (!(entry instanceof state.window.PerformanceResourceTiming)) return []
    const url = new URL(entry.name)
    return url.origin === state.window.location.origin &&
      url.pathname.startsWith("/api/") &&
      entry.responseStatus >= 500
      ? [`${entry.responseStatus} ${url.pathname}`]
      : []
  })
)

/** No API request answers 5xx. */
export const noApiServerErrors = always(() => serverErrors.current.length === 0)

/**
 * Where the page is: the sign-in form, a file being read or prepared, the upload step with its sample button, the
 * review, the result, or elsewhere.
 */
const place = extract((state) => {
  const document = state.document
  const password = document.querySelector('input[type="password"]')
  if (password !== null) {
    // A sign-in already sent keeps its button disabled until the answer comes: wait for it, never send it again.
    const submit = password.closest("form")?.querySelector('button[type="submit"]')
    return submit instanceof state.window.HTMLButtonElement && submit.disabled ? "reading" : "sign-in"
  }
  const panel = document.querySelector('[role="tabpanel"]')
  if (panel === null) return "other"
  // A finished upload keeps its bar; only its words say a file is still being read or prepared.
  const status = panel.querySelector('[role="status"]')?.textContent ?? ""
  if (panel.querySelector('[role="progressbar"]') !== null && /Reading|Preparing/.test(status)) return "reading"
  const buttons = Array.from(panel.querySelectorAll("button"))
  if (buttons.some((button) => (button.textContent ?? "").trim() === "Continue" && !button.disabled)) return "waiting"
  const sample = buttons.find(
    (button) => (button.textContent ?? "").trim() === "Use items_messy.csv" && !button.disabled
  )
  if (sample !== undefined) return "upload"
  const step = panel.getAttribute("aria-label") ?? ""
  if (step === "Result") return "result"
  // An import's address names it from the moment the review starts loading, before its panel says "Review".
  return step === "Review" || state.window.location.search.includes("import=") ? "review" : "other"
})

/** Sign in as the first test account (README, "Signing in"), by its form, as a person does. */
const signIn = registerCustomAction("signIn", async (document, window) => {
  const set = (input: HTMLInputElement, value: string) => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set
    setter?.call(input, value)
    input.dispatchEvent(new window.Event("input", { bubbles: true }))
  }
  const email = document.querySelector<HTMLInputElement>('input[type="email"], input[name="email"]')
  const password = document.querySelector<HTMLInputElement>('input[type="password"]')
  if (email === null || password === null) throw new Error("The sign-in form is not on the page")
  set(email, "dana@example-works.test")
  set(password, "local-test-password")
  const form = password.closest("form")
  if (form === null) throw new Error("The password field is in no form")
  form.requestSubmit()
})

/** Press "Use items_messy.csv", the sample one click away on the first screen. */
const useSample = registerCustomAction("useSample", async (document) => {
  const sample = Array.from(document.querySelectorAll("button")).find(
    (button) => (button.textContent ?? "").trim() === "Use items_messy.csv"
  )
  if (sample === undefined) throw new Error("No sample button on the page")
  sample.click()
})

/** Press "Continue" on a draft the upload step lists: the way back into a review already started. */
const continueDraft = registerCustomAction("continueDraft", async (document) => {
  const button = Array.from(document.querySelectorAll("button")).find(
    (candidate) => (candidate.textContent ?? "").trim() === "Continue"
  )
  if (button === undefined) throw new Error("No Continue button on the page")
  button.click()
})
/**
 * A click that explores nothing of the import: the development-only element picker and its toolbar, the theme switch,
 * a sample's download link (a download leaves nothing to explore), and, while a review or result is open, the
 * sidebar's links to the other pages (the walk would leave the import it has just reached).
 */
const noise = ["Copy element", "Collapse toolbar", "Expand toolbar", "Stop selecting element"]
const leaves = ["/items", "/activity", "/people"]
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null

const isNoise = (action: unknown): boolean => {
  if (!isRecord(action) || !isRecord(action["Click"]) || !isRecord(action["Click"]["fingerprint"])) return false
  const fingerprint = action["Click"]["fingerprint"]
  const rawName = fingerprint["accessibleName"] ?? fingerprint["accessible_name"]
  const name = typeof rawName === "string" ? rawName : ""
  const rawHref = fingerprint["href"]
  const href = typeof rawHref === "string" ? rawHref : ""
  if (noise.includes(name) || name.startsWith("Switch to ") || href.includes("/samples/")) return true
  return (place.current === "review" || place.current === "result") && leaves.includes(href)
}

const free = () => place.current !== "reading" && place.current !== "sign-in"

/**
 * The one action generator: wait while a file is read, sign in at the form, often take the sample at the upload step,
 * and otherwise Bombadil's own clicks, typing, scrolling, back and reload.
 */
export const steps = weighted([
  [100, actions(() => (place.current === "reading" ? ["Wait" as const] : []))],
  [100, actions(() => (place.current === "sign-in" ? [signIn()] : []))],
  [60, actions(() => (place.current === "upload" ? [useSample()] : []))],
  [60, actions(() => (place.current === "waiting" ? [continueDraft()] : []))],
  [100, clicks.filter((action) => !isNoise(action)).when(free)],
  [30, inputs.when(free)],
  [10, scroll.when(free)],
  [2, back.when(free)],
  [1, reload.when(free)],
  // A page still loading offers nothing else once the noise is left out, and Bombadil stops when nothing is offered.
  [1, actions(() => ["Wait" as const])]
])
