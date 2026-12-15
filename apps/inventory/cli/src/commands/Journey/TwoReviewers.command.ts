/**
 * Runs two independently signed-in reviewers against one draft. Dana fixes two rows as a group, Marcus changes
 * one row, then Dana undoes the group. After a reload both screens must show Marcus's row intact, including
 * the group fix, and the other row without the fix. Dana must see one notice naming the retained row and its editor.
 *
 * The command uploads a 200-row draft through the review screen. Dana also confirms the messy sample on the
 * fresh database and checks that the Items screen counts 155 items. The default `--expect chosen` uses the
 * local two-Worker stack with in-memory state. The `former` expectation exercises the earlier undo behavior
 * on a development server with an isolated database and a free port. Both require Chrome or Chromium.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import type { Browser, Page } from "playwright-core"

import { App } from "../../App.service.ts"
import type { ToolUnstarted } from "../../Cli.errors.ts"
import { CommandFailed } from "../../Cli.errors.ts"
import { examples } from "../../Door.data.ts"
import type { ServerLate, ServerStopped } from "./Journey.errors.ts"
import { JourneyFailed, StepThrew } from "./Journey.errors.ts"
import { threwLine } from "./Journey.rules.ts"
import { Journey } from "./Journey.service.ts"
import type { GroupRow, Judged, Reloaded, Seen, SignedIn } from "./TwoReviewers.rules.ts"
import {
  Expectation,
  changed,
  differWords,
  differences,
  draftText,
  headerLine,
  judge,
  lateWords,
  marcusDate,
  noBrowser,
  passedLine,
  sample,
  seenText,
  staysSentence,
  stoppedWords,
  untouched
} from "./TwoReviewers.rules.ts"

/** What the pages threw, in the order they threw it. */
type Problems = MutableRef.MutableRef<ReadonlyArray<string>>

/** The account menu's button, whose name ends with "Theme and sign out". */
const accountMenu = /Theme and sign out$/

/** Who the page is signed in as, from the account menu's button. */
const signedInAs = Effect.fn("journey.twoReviewers.signedInAs")(function* (
  page: Page
): Effect.fn.Return<string, StepThrew> {
  const label = yield* Effect.tryPromise({
    try: () => page.getByRole("button", { name: accountMenu }).getAttribute("aria-label"),
    catch: StepThrew.fromCause
  })
  return O.match(O.fromNullOr(label), {
    onNone: () => "",
    onSome: (text) => Str.replace(/\. Theme and sign out$/, "")(text)
  })
})

/** Text with each run of white space read as one space. */
const spaced = (text: string): string => Str.replace(/\s+/g, " ")(text)

/** The review's counts, as the Show group's toggle buttons read. */
const counts = (page: Page) =>
  Effect.tryPromise({
    try: () => page.getByRole("group", { name: "Show", exact: true }).innerText(),
    catch: StepThrew.fromCause
  }).pipe(Effect.map(spaced))

/** The page's review, once it says how many rows it read. */
const reviewShown = (page: Page) =>
  Effect.tryPromise({
    try: () => page.getByText("rows read").first().waitFor({ timeout: 60_000 }),
    catch: StepThrew.fromCause
  })

/** One row as the All view shows it, its other fields opened: the text a person reads on it. */
const readRow = Effect.fn("journey.twoReviewers.readRow")(function* (input: {
  readonly page: Page
  readonly row: GroupRow
}): Effect.fn.Return<string, StepThrew> {
  const { page } = input
  const search = page.getByRole("searchbox", { name: "Search items" })
  yield* Effect.tryPromise({
    try: () => page.getByRole("group", { name: "Show", exact: true }).getByRole("button", { name: /^All/ }).click(),
    catch: StepThrew.fromCause
  })
  yield* Effect.tryPromise({ try: () => search.fill(input.row.name), catch: StepThrew.fromCause })
  const line = page
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader", { name: new RegExp(input.row.name) }) })
    .first()
  yield* Effect.tryPromise({ try: () => line.waitFor(), catch: StepThrew.fromCause })
  const open = line.getByRole("button", { name: /^Show .* for row \d+$/ })
  const opens = yield* Effect.tryPromise({ try: () => open.count(), catch: StepThrew.fromCause })
  yield* Effect.when(
    Effect.tryPromise({ try: () => open.click(), catch: StepThrew.fromCause }),
    Effect.succeed(opens > 0)
  )
  const text = yield* Effect.tryPromise({
    try: () => page.getByRole("region", { name: /^Review two-reviewers\.csv: all/ }).innerText(),
    catch: StepThrew.fromCause
  })
  yield* Effect.tryPromise({ try: () => search.fill(""), catch: StepThrew.fromCause })
  return spaced(text)
})

/** A row read and judged. */
const judged = (input: { readonly page: Page; readonly row: GroupRow }) => Effect.map(readRow(input), judge)

/** Both rows, read by one person after a reload. */
const afterReload = Effect.fn("journey.twoReviewers.afterReload")(function* (
  page: Page
): Effect.fn.Return<Reloaded, StepThrew> {
  yield* Effect.tryPromise({ try: () => page.reload(), catch: StepThrew.fromCause })
  yield* reviewShown(page)
  return {
    counts: yield* counts(page),
    changed: yield* judged({ page, row: changed }),
    untouched: yield* judged({ page, row: untouched })
  }
})

/** A page of its own browser context: two contexts share no cookie, so each is a session apart. */
const person = Effect.fn("journey.twoReviewers.person")(function* (input: {
  readonly browser: Browser
  readonly problems: Problems
}): Effect.fn.Return<Page, StepThrew> {
  const context = yield* Effect.tryPromise({
    try: () => input.browser.newContext({ viewport: { width: 1600, height: 1000 } }),
    catch: StepThrew.fromCause
  })
  const page = yield* Effect.tryPromise({ try: () => context.newPage(), catch: StepThrew.fromCause })
  page.on("pageerror", (error) => MutableRef.update(input.problems, A.append(threwLine(error))))
  return page
})

/**
 * Two sessions apart: in development a new browser opens as the first test account, Dana; Marcus signs in from his
 * own menu, "Sign in as a test account", as a person would.
 */
const signedIn = Effect.fn("journey.twoReviewers.signedIn")(function* (input: {
  readonly dana: Page
  readonly marcus: Page
  readonly origin: string
}): Effect.fn.Return<SignedIn, StepThrew | JourneyFailed> {
  const { dana, marcus } = input
  yield* Effect.tryPromise({ try: () => dana.goto(input.origin), catch: StepThrew.fromCause })
  yield* Effect.tryPromise({ try: () => dana.getByText("Sample files").waitFor(), catch: StepThrew.fromCause })
  yield* Effect.tryPromise({ try: () => marcus.goto(input.origin), catch: StepThrew.fromCause })
  yield* Effect.tryPromise({
    try: () => marcus.getByRole("button", { name: accountMenu }).click(),
    catch: StepThrew.fromCause
  })
  yield* Effect.tryPromise({
    try: () => marcus.getByRole("menuitem", { name: /^Marcus Oyelaran/ }).click(),
    catch: StepThrew.fromCause
  })
  yield* Effect.tryPromise({
    try: () =>
      marcus.getByRole("button", { name: /^Marcus Oyelaran\. Theme and sign out$/ }).waitFor({ timeout: 30_000 }),
    catch: StepThrew.fromCause
  })
  const who = { a: yield* signedInAs(dana), b: yield* signedInAs(marcus) }
  if (who.a !== "Dana Whitfield" || who.b !== "Marcus Oyelaran") {
    return yield* JourneyFailed.make({ message: `signed in as ${Formatter.formatJson(who)}` })
  }
  return who
})

/** Dana imports the file through the Upload step and accepts the group of two; gives the counts before and after. */
const danaAccepts = Effect.fn("journey.twoReviewers.danaAccepts")(function* (input: {
  readonly dana: Page
  readonly file: string
}): Effect.fn.Return<{ readonly fresh: string; readonly accepted: string }, StepThrew> {
  const { dana } = input
  yield* Effect.tryPromise({
    try: () => dana.locator("input[type=file]").first().setInputFiles(input.file),
    catch: StepThrew.fromCause
  })
  yield* reviewShown(dana)
  const fresh = yield* counts(dana)
  yield* Effect.tryPromise({
    try: () =>
      dana
        .getByRole("navigation", { name: "Problems to settle" })
        .getByRole("button", { name: /^Category/ })
        .click(),
    catch: StepThrew.fromCause
  })
  yield* Effect.tryPromise({
    try: () => dana.getByRole("button", { name: "Use finished-goods for the 2 ticked" }).click(),
    catch: StepThrew.fromCause
  })
  yield* Effect.tryPromise({
    try: () => dana.getByRole("button", { name: "Undo: 2 fixes accepted" }).waitFor(),
    catch: StepThrew.fromCause
  })
  return { fresh, accepted: yield* counts(dana) }
})

/** Marcus opens the same draft and settles the date on one of the two rows; his screen must show it. */
const marcusSettles = Effect.fn("journey.twoReviewers.marcusSettles")(function* (input: {
  readonly marcus: Page
  readonly review: string
}): Effect.fn.Return<Judged, StepThrew | JourneyFailed> {
  const { marcus } = input
  yield* Effect.tryPromise({ try: () => marcus.goto(input.review), catch: StepThrew.fromCause })
  yield* reviewShown(marcus)
  yield* Effect.tryPromise({
    try: () =>
      marcus
        .getByRole("navigation", { name: "Problems to settle" })
        .getByRole("button", { name: /^Date:/ })
        .click(),
    catch: StepThrew.fromCause
  })
  yield* Effect.tryPromise({
    try: () => marcus.getByRole("button", { name: `Use ${marcusDate} (day first) for ${changed.name}` }).click(),
    catch: StepThrew.fromCause
  })
  yield* Effect.tryPromise({
    try: () => marcus.getByRole("button", { name: /^Undo: / }).waitFor(),
    catch: StepThrew.fromCause
  })
  const other = yield* judged({ page: marcus, row: untouched })
  if (!other.groupFix) {
    return yield* JourneyFailed.make({
      message: `${untouched.name} did not show the accepted group fix before the undo`
    })
  }
  const before = yield* judged({ page: marcus, row: changed })
  if (!before.marcusDate || !before.groupFix) {
    return yield* JourneyFailed.make({
      message: `Marcus's answer did not show on his screen before the undo: ${Formatter.formatJson(before)}`
    })
  }
  return before
})

/**
 * What Dana's screen says once her undo has landed: the sentence naming the row that stays, or "" when none came. The
 * chosen behaviour waits for it; the former one says none, so a short look is enough.
 */
const toldAfterUndo = Effect.fn("journey.twoReviewers.toldAfterUndo")(function* (input: {
  readonly dana: Page
  readonly expect: Expectation
}): Effect.fn.Return<string> {
  const sentence = input.dana.getByText(staysSentence).first()
  const timeout = Expectation.match(input.expect, { chosen: () => 60_000, former: () => 5_000 })
  return yield* Effect.tryPromise({ try: () => sentence.waitFor({ timeout }), catch: StepThrew.fromCause }).pipe(
    Effect.andThen(Effect.tryPromise({ try: () => sentence.innerText(), catch: StepThrew.fromCause })),
    Effect.map(spaced),
    Effect.orElseSucceed(() => "")
  )
})

/**
 * Dana takes the messy sample itself from the first screen and confirms it: the review must offer 155 to import, the
 * confirm must say "Import 155 items", and the Items screen must then count 155. Gives that count line.
 */
const danaConfirmsSample = Effect.fn("journey.twoReviewers.danaConfirmsSample")(function* (input: {
  readonly dana: Page
  readonly origin: string
}): Effect.fn.Return<string, StepThrew> {
  const { dana } = input
  yield* Effect.tryPromise({ try: () => dana.goto(input.origin), catch: StepThrew.fromCause })
  yield* Effect.tryPromise({
    try: () => dana.getByRole("button", { name: sample.use, exact: true }).click(),
    catch: StepThrew.fromCause
  })
  yield* reviewShown(dana)
  yield* Effect.tryPromise({
    try: () => dana.getByRole("button", { name: sample.review, exact: true }).click({ timeout: 60_000 }),
    catch: StepThrew.fromCause
  })
  yield* Effect.tryPromise({
    try: () => dana.getByRole("alertdialog").getByRole("button", { name: sample.confirm, exact: true }).click(),
    catch: StepThrew.fromCause
  })
  yield* Effect.tryPromise({
    try: () => dana.getByText(sample.result, { exact: true }).first().waitFor({ timeout: 60_000 }),
    catch: StepThrew.fromCause
  })
  yield* Effect.tryPromise({ try: () => dana.goto(new URL("/items", input.origin).href), catch: StepThrew.fromCause })
  const line = dana.getByText(sample.counted).first()
  yield* Effect.tryPromise({ try: () => line.waitFor({ timeout: 60_000 }), catch: StepThrew.fromCause })
  const text = yield* Effect.tryPromise({ try: () => line.innerText(), catch: StepThrew.fromCause })
  return spaced(text)
})

/** The journey played: both sign in, Dana accepts, Marcus settles, Dana undoes, and both reload. */
const play = Effect.fn("journey.twoReviewers.play")(function* (input: {
  readonly browser: Browser
  readonly origin: string
  readonly file: string
  readonly expect: Expectation
}): Effect.fn.Return<void, StepThrew | JourneyFailed> {
  const problems: Problems = MutableRef.make([])
  const dana = yield* person({ browser: input.browser, problems })
  const marcus = yield* person({ browser: input.browser, problems })
  const who = yield* signedIn({ dana, marcus, origin: input.origin })
  yield* Console.log(who)
  yield* Console.log(yield* danaAccepts({ dana, file: input.file }))
  const screen = <T>(read: () => Promise<T>) => Effect.tryPromise({ try: read, catch: StepThrew.fromCause })
  const paused = MutableRef.make(false)
  const delayed = MutableRef.make<ReadonlyArray<() => void>>([])
  yield* screen(() => marcus.routeWebSocket("**/api/model/catalog/**", (socket) => {
    const server = socket.connectToServer()
    server.onMessage((message) => {
      if (MutableRef.get(paused)) MutableRef.update(delayed, A.append(() => socket.send(message)))
      else socket.send(message)
    })
  }))
  yield* screen(() => marcus.goto(dana.url()))
  yield* reviewShown(marcus)
  for (const page of [dana, marcus]) {
    yield* screen(() => page.getByRole("navigation", { name: "Problems to settle" })
      .getByRole("button", { name: /^Date:/ }).click())
    yield* Console.log(yield* screen(() => page.getByRole("button", { name: /first.*Rubber Storage Bin/ }).allTextContents()))
  }
  MutableRef.set(paused, true)
  yield* screen(() => dana.getByRole("button", { name: "Use 2024-04-06 (month first) for Rubber Storage Bin" }).click())
  yield* screen(() => dana.getByRole("button", { name: /^Undo: / }).filter({ visible: true })
    .and(dana.locator(':not([aria-label="Undo: 2 fixes accepted"])')).waitFor({ timeout: 60_000 }))
  yield* Console.log("Dana saved the month-first reading", A.length(MutableRef.get(delayed)))
  yield* screen(() => marcus.getByRole("button", { name: "Use 2024-06-04 (day first) for Rubber Storage Bin" }).click())
  MutableRef.set(paused, false)
  for (const send of MutableRef.get(delayed)) send()
  yield* Console.log("Released live updates", A.length(MutableRef.get(delayed)))
  const waiting = marcus.locator("[data-review-waiting]")
  yield* screen(() => waiting.waitFor({ timeout: 60_000 }))
  yield* Console.log("Waiting", yield* screen(() => waiting.innerText()))
  const button = marcus.locator("[data-import-button]")
  yield* Console.log("Pressing", yield* screen(() => button.innerText()))
  yield* screen(() => button.click())
  yield* screen(() => marcus.locator("[data-review-waiting]:focus").waitFor({ timeout: 10_000 }))
  const dialogs = yield* screen(() => marcus.getByRole("alertdialog").count())
  yield* Console.log("Waiting group focused. Confirmation dialogs", dialogs, "Page errors", MutableRef.get(problems))
  if (dialogs !== 0 || A.isReadonlyArrayNonEmpty(MutableRef.get(problems))) {
    return yield* JourneyFailed.make({ message: "The waiting-row check failed" })
  }
  yield* Console.log("Waiting-row check passed")

})

/** The empty database: the migrations and the seeds' test accounts, in the run's own folder. */
const migrated = Effect.fn("journey.twoReviewers.migrated")(function* (
  state: string
): Effect.fn.Return<void, JourneyFailed | ToolUnstarted, App> {
  const app = yield* App
  const done = yield* app.capture({
    command: "bun",
    args: [app.file("cli/src/bin.main.ts"), "db", "migrate"],
    env: { INVENTORY_LOCAL_STATE: state }
  })
  if (done.code !== 0) {
    return yield* JourneyFailed.make({ message: `the local database was not made: ${done.stdout}${done.stderr}` })
  }
})

/** The draft written in the run's folder, from the messy sample. */
const drafted = Effect.fn("journey.twoReviewers.drafted")(function* (
  folder: string
): Effect.fn.Return<string, JourneyFailed, App | FileSystem.FileSystem> {
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const sample = yield* fs.readFileString(app.file("public/samples/items_messy.csv")).pipe(JourneyFailed.mapError())
  const path = `${folder}/two-reviewers.csv`
  const text = yield* draftText(sample)
  yield* fs.writeFileString(path, text).pipe(JourneyFailed.mapError())
  return path
})

/** The run: its folder and database, the draft, the server and the browser, then the journey and its judgement. */
const played = Effect.fn("journey.twoReviewers.played")(function* (input: {
  readonly expect: Expectation
  readonly executablePath: string
}): Effect.fn.Return<
  void,
  StepThrew | JourneyFailed | ServerStopped | ServerLate | CommandFailed | ToolUnstarted,
  App | FileSystem.FileSystem | Journey
> {
  const journey = yield* Journey
  const fs = yield* FileSystem.FileSystem
  return yield* Effect.scoped(
    Effect.gen(function* () {
      const folder = yield* fs.makeTempDirectoryScoped({ prefix: "two-reviewers-" }).pipe(JourneyFailed.mapError())
      const file = yield* drafted(folder)
      const origin = yield* Expectation.match(input.expect, {
        chosen: () => journey.servedCatalog,
        former: Effect.fn("journey.twoReviewers.formerServer")(function* (): Effect.fn.Return<
          string,
          StepThrew | JourneyFailed | ServerStopped | ServerLate | CommandFailed | ToolUnstarted,
          App | Scope.Scope
        > {
          const port = yield* journey.freePort
          const state = `${folder}/state`
          yield* migrated(state)
          yield* journey.served({ port, env: { INVENTORY_LOCAL_STATE: state } })
          return `http://localhost:${port}`
        })
      })
      const browser = yield* journey.launched(input.executablePath)
      yield* Console.log(
        headerLine({ executablePath: input.executablePath, version: browser.version(), origin, expect: input.expect })
      )
      yield* play({ browser, origin, file, expect: input.expect })
    })
  )
})

/** A failure of the journey, as the last line says it. */
const failLine = (words: string) => Effect.fail(CommandFailed.make({ message: `two-reviewers FAIL  ${words}` }))

/**
 * The journey played against the expectation: what both screens showed, printed as JSON, each way they differ from
 * the expectation on standard error, and the last line. It exits with 1 when they differ and when a step could not
 * be taken.
 *
 * @category commands
 */
export const twoReviewers = Effect.fn("journey.twoReviewers")(function* (input: {
  readonly expect: Expectation
}): Effect.fn.Return<void, CommandFailed | ToolUnstarted, App | FileSystem.FileSystem | Journey> {
  const journey = yield* Journey
  yield* journey.browser.pipe(
    Effect.flatMap((executablePath) => played({ expect: input.expect, executablePath })),
    Effect.catchTags({
      BrowserMissing: (error) => failLine(noBrowser(error.places)),
      StepThrew: (error) => failLine(Formatter.format(error.thrown)),
      JourneyFailed: (error) => failLine(error.message),
      ServerStopped: (error) => error.pipe(stoppedWords, failLine),
      ServerLate: (error) => error.pipe(lateWords, failLine)
    })
  )
})

const expect = Flag.Literals("expect", Expectation.literals).pipe(
  Flag.withDescription("What both screens must show after the reload: chosen (the rule), or former (today's undo)"),
  Flag.withDefault("chosen" as const)
)

/**
 * `journey two-reviewers [--expect chosen|former]`.
 *
 * @category commands
 */
export const twoReviewersCommand = Command.make("two-reviewers", { expect }, (input) => twoReviewers(input)).pipe(
  Command.withDescription("Play two reviewers on one draft in Chromium and judge both screens after a reload"),
  examples([
    { does: "Plays two reviewers on one draft and expects both screens to show the rule's choice after a reload" },
    { words: "--expect former", does: "The same, expecting today's undo after the reload" }
  ])
)
