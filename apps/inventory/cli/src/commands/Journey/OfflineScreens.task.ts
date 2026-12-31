/**
 * Visible assertions shared by the private CSV journey. All operations begin at the real signed-in site
 * or the static import route. No application state is seeded by a browser script.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { Page, Request } from "playwright-core"

import { indexKey } from "../../../../src/web/Offline/Index.data.ts"
import { missingAsset } from "./AccessRoute.task.ts"
import type { Checkpoint } from "./Evidence.task.ts"
import { shot } from "./ImportSample.command.ts"
import type { StepThrew } from "./Journey.errors.ts"
import { JourneyFailed } from "./Journey.errors.ts"
import type { Session } from "./OfflineBrowser.task.ts"
import { ensure } from "./OfflineProbe.task.ts"
import { step, stepLimit } from "./Sample.task.ts"

/**
 * The page under observation and its evidence directory.
 *
 * @category models
 */
export interface Rehearsal {
  readonly folder: string
  readonly origin: string
  readonly mark: Checkpoint
  readonly clean: string
  readonly renamed: string
}

/**
 * Keep a numbered screenshot and the checkpoint that produced it.
 *
 * @category programs
 */
export const screen = (run: Rehearsal) => (page: Page) => (name: string) =>
  shot({ page, folder: run.folder, name: name + ".png" }).pipe(Effect.andThen(run.mark(name)))

/**
 * Press one visible button by its accessible name.
 *
 * @category programs
 */
export const press = (page: Page) => (name: string) =>
  step(() => page.getByRole("button", { name, exact: true }).click())

/**
 * Wait for a line of the workspace or its refusal message.
 *
 * @category programs
 */
export const visible = (page: Page) => (text: string | RegExp) =>
  step(() => page.getByText(text).first().waitFor({ timeout: stepLimit }))

/**
 * The membership chosen through the synthetic local sign-in page.
 *
 * @category programs
 */
export const signIn = (run: Rehearsal) =>
  Effect.fnUntraced(function* (input: {
    readonly page: Page
    readonly member: string
  }): Effect.fn.Return<void, StepThrew | JourneyFailed> {
    const { page, member } = input
    const response = yield* step(() => page.goto(run.origin))
    if (response === null) return yield* JourneyFailed.make({ message: "The local sign-in page returned no response." })
    if (!response.ok())
      return yield* JourneyFailed.make({ message: `The local sign-in page returned HTTP ${response.status()}.` })
    yield* press(page)("Sign in as " + member)
    yield* step(() =>
      page.getByRole("button", { name: member + ". Settings, theme and sign out", exact: true }).waitFor()
    )
  })

const strict = (policy: string) =>
  /script-src 'self'/.test(policy) && !/unsafe-eval|script-src[^;]*unsafe-inline/.test(policy)

const verifyStaticEntry = ({
  entry,
  url,
  securityOrigin
}: {
  readonly entry: { readonly requestMethod: string; readonly responseStatus: number }
  readonly url: URL
  readonly securityOrigin: string
}) =>
  ensure("A non-static or authenticated response entered the rehearsal cache.")(
    url.origin === securityOrigin &&
      Str.isEmpty(url.search) &&
      entry.requestMethod === "GET" &&
      /^\/offline-import\/(?:assets\/[\w.-]+-[\w-]{8}\.(?:js|css|woff2|wasm|data))?$/.test(url.pathname) &&
      entry.responseStatus === 200
  )

const readHeader = (headers: ReadonlyArray<{ readonly name: string; readonly value: string }>) => (key: RegExp) =>
  O.match(
    A.findFirst(headers, (item) => key.test(item.name)),
    {
      onNone: () => "",
      onSome: (item) => item.value
    }
  )

const isIsolated = (header: ReturnType<typeof readHeader>) =>
  header(/^cross-origin-embedder-policy$/i) === "require-corp" &&
  header(/^cross-origin-resource-policy$/i) === "same-origin" &&
  header(/^cross-origin-opener-policy$/i) === "same-origin-allow-popups"

/**
 * Inspect the real cache entries after installation. Navigation, scripts, styles, fonts, Wasm and data only.
 *
 * @category programs
 */
export const cacheCheck = Effect.fn("journey.cacheCheck")(function* (
  page: Page
): Effect.fn.Return<number, JourneyFailed | StepThrew> {
  const cdp = yield* step(() => page.context().newCDPSession(page))
  const securityOrigin = new URL(page.url()).origin
  const { caches } = yield* step(() => cdp.send("CacheStorage.requestCacheNames", { securityOrigin }))
  let files = 0
  let wasm = false
  let worker = false
  let pagePolicy = false
  const inspectPolicy = Effect.fnUntraced(function* ({
    pathname,
    header
  }: {
    readonly pathname: string
    readonly header: ReturnType<typeof readHeader>
  }): Effect.fn.Return<void, JourneyFailed> {
    const policy = header(/^content-security-policy$/i)
    if (pathname === "/offline-import/") pagePolicy = strict(policy) && isIsolated(header)
    if (/\/Database\.main-/.test(pathname)) worker = /'wasm-unsafe-eval'/.test(policy) && !/'unsafe-eval'/.test(policy)
    else
      yield* ensure("An asset other than the database worker permits Wasm evaluation.")(
        !/wasm-unsafe-eval/.test(policy)
      )
    if (Str.endsWith(".wasm")(pathname)) wasm = true
  })
  for (const { cacheId } of caches) {
    const { cacheDataEntries } = yield* step(() => cdp.send("CacheStorage.requestEntries", { cacheId }))
    for (const entry of cacheDataEntries) {
      const url = new URL(entry.requestURL)
      yield* verifyStaticEntry({ entry, url, securityOrigin })
      files++
      const header = readHeader(entry.responseHeaders)
      yield* inspectPolicy({ pathname: url.pathname, header })
    }
  }
  yield* step(() => cdp.detach())
  yield* ensure("The cached page or worker policy is missing or too broad.")(worker && wasm && pagePolicy)
  return files
})

const sharedOnceOnline =
  "A file you choose from now on is shared with colleagues who can see imports, once you are online and your access is confirmed."

/**
 * Prepare the browser through the operator's explicit action. Verify that ordinary sign-in and presenting the
 * disclosure have not requested any database assets.
 *
 * @category programs
 */
export const prepare = (run: Rehearsal) =>
  Effect.fnUntraced(function* (input: {
    readonly page: Page
    readonly member: string
    readonly name: string
    readonly signedIn?: boolean
    readonly testMissingAsset?: boolean
  }): Effect.fn.Return<
    { readonly deadline: string; readonly cached: number; readonly startupEngine: number },
    StepThrew | JourneyFailed
  > {
    const { page, name, member } = input
    let startupEngine = 0
    const count = (request: Request) => {
      if (/\/(?:Database\.main-|pglite-|initdb-)|\.(?:wasm|data)$/.test(new URL(request.url()).pathname))
        startupEngine++
    }
    page.context().on("request", count)
    if (input.signedIn !== true) yield* signIn(run)({ page, member })
    yield* step(() => page.goto(run.origin + "/prepare-offline-import"))
    yield* visible(page)(sharedOnceOnline)
    yield* visible(page)("Access lasts up to 24 hours")
    yield* screen(run)(page)(name + "-disclosure")
    page.context().off("request", count)
    yield* ensure("Ordinary startup downloaded database assets.")(startupEngine === 0)
    if (input.testMissingAsset === true) {
      let missed = false
      yield* step(() =>
        page.route(
          "**/offline-import/assets/*.wasm",
          missingAsset(() => {
            missed = true
          }),
          { times: 1 }
        )
      )
      yield* press(page)("Prepare this browser")
      yield* visible(page)("Offline storage is unavailable")
      yield* ensure("An incomplete installation announced readiness or enrolled a membership.")(
        missed &&
          (yield* step(() => page.getByText("Ready for offline import").count())) === 0 &&
          (yield* step(() => page.evaluate((key) => localStorage.getItem(key) === null, indexKey)))
      )
      yield* screen(run)(page)("01-missing-asset")
    }
    yield* press(page)("Prepare this browser")
    yield* visible(page)("Ready for offline import")
    const deadline = yield* step(() => page.locator("time[datetime]").last().getAttribute("datetime"))
    if (deadline === null || !Str.endsWith("Z")(deadline))
      return yield* JourneyFailed.make({ message: "The signed deadline is missing." })
    yield* screen(run)(page)(name + "-ready")
    const cached = yield* cacheCheck(page)
    return { deadline, cached, startupEngine }
  })

/**
 * Launch a closed profile offline and time the entire wait until the requested workflow step is visible.
 *
 * @category programs
 */
export const cold = (session: Session) =>
  Effect.fnUntraced(function* (text: string | RegExp): Effect.fn.Return<
    {
      readonly navigationMs: number
      readonly readyMs: number
      readonly fromServiceWorker: boolean
      readonly strictPolicy: boolean
    },
    StepThrew | JourneyFailed
  > {
    const start = yield* Clock.currentTimeMillis
    const response = yield* session.navigate
    yield* ensure("The offline navigation was not served by the prepared service worker.")(
      response.fromServiceWorker &&
        response.strictPolicy &&
        (yield* step(() => session.page.evaluate(() => !navigator.onLine)))
    )
    yield* visible(session.page)(text)
    return {
      navigationMs: response.navigationMs,
      readyMs: (yield* Clock.currentTimeMillis) - start,
      fromServiceWorker: response.fromServiceWorker,
      strictPolicy: response.strictPolicy
    }
  })

/**
 * Select a real file with the reader's native file input.
 *
 * @category programs
 */
export const selectFile = (page: Page) => (path: string) =>
  step(() => page.locator("input[type=file]").first().setInputFiles(path))

const field = (page: Page) => page.getByLabel("Quantity on hand for SHH-9574", { exact: true })

/**
 * Type an actual row edit and finish the input using Enter.
 *
 * @category programs
 */
export const edit = (page: Page) => (value: string) =>
  step(() => field(page).fill(value)).pipe(Effect.andThen(step(() => field(page).press("Enter"))))

/**
 * The line that says how many choices are saved on this device: in the words of a file that has not started to be
 * shared, or in those of one that has. A file starts on its own once the device is online.
 *
 * @category formatting
 */
export const savedChoices = (count: number): RegExp => {
  const unsettled = count === 0 ? "Every choice has its answer" : `${count} choices? without an answer from the import`
  return new RegExp(`Saved on this device · (Pending actions ${count}$|${unsettled}$)`)
}

/**
 * Check row identity, uniqueness, all five counts, and the absence of any available upload or Confirm path.
 *
 * @category programs
 */
export const reviewed = (page: Page) =>
  Effect.fnUntraced(function* (input: {
    readonly value: string
    readonly pending: number
  }): Effect.fn.Return<void, StepThrew | JourneyFailed> {
    yield* visible(page)(savedChoices(input.pending))
    yield* visible(page)("Inventory has never synced. Provisional totals · 25 rows")
    yield* visible(page)("Ready 25 · Needs a decision 0 · Cannot import 0 · Left out 0 · Already there 0")
    yield* step(() =>
      page.locator('input[aria-label="Quantity on hand for SHH-9574"][value="' + input.value + '"]').waitFor()
    )
    const rows = yield* step(() => page.getByText("Inventory check pending", { exact: true }).count())
    const names = yield* step(() =>
      page.locator('input[aria-label^="Quantity on hand for "]').evaluateAll((fields) => {
        const labels: Array<string | null> = []
        for (const item of fields) labels.push(item.getAttribute("aria-label"))
        return labels
      })
    )
    const confirm = yield* step(() => page.getByRole("button", { name: /Confirm|^Import [0-9]|Upload now/i }).count())
    const value = yield* step(() => field(page).inputValue())
    yield* ensure("Review lost a row, changed the quantity or offered to publish the CSV.")(
      rows === 25 && A.dedupe(names).length === 25 && names.length === 25 && confirm === 0 && value === input.value
    )
  })
