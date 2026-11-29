/**
 * Two reviewers, one draft, in a real browser: `bun run two-reviewers` (from apps/inventory).
 *
 * The case Benjamin ruled on (explorations/alchemy-domain/DECISIONS.md, "Group undo, changed row": "Row 14 stays
 * whole"), played through the normal review screen by two people signed in apart: Dana accepts a fix for a group of
 * two rows, Marcus settles another question on one of them, Dana undoes her group. After both reload, the row Marcus
 * changed must still show his value and the group's fix and say it was his change that stayed, and the other row
 * must have lost the group's fix (goals/repository-acceptance, step 4).
 *
 * Until the review is on the model (goals/alchemy-domain-uptake, move 3) the screen does what Verify calls today's
 * `act`: the group's undo takes Marcus's decision with it. `--expect former` holds that behaviour exactly, so CI keeps
 * playing the journey and says the moment it changes; the cutover changes CI's `--expect former` to the default,
 * `--expect chosen`. Run without it now, it fails, and its observations are the failing control.
 *
 * The draft is a file of five rows made from `public/samples/items_clean.csv` (the shipped messy sample has no group
 * whose rows ask a second question a person settles by hand): rows 1 and 2 say "Finished Good", one group's fix, and
 * row 1's first received is "04/06/2024", a date with two readings. It is uploaded through the Upload step as a
 * chosen file is. Each run starts this checkout's development server on a free port and on an empty database of its
 * own (`INVENTORY_LOCAL_STATE`, a new folder), so the developer's database is never touched.
 *
 * It needs Chromium or Chrome: CHROME_PATH, or the first of the usual places. With none it fails.
 *
 * @packageDocumentation
 */

import { spawn, spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createServer } from "node:net"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import * as Runtime from "effect/Runtime"
import * as Str from "effect/String"

import { chromium } from "playwright-core"

import { TwoReviewersFailed } from "./TwoReviewers.errors.ts"

const app = join(dirname(fileURLToPath(import.meta.url)), "..")

/** `--expect chosen` (the default) or `--expect former`. */
const expectation = Effect.suspend(() => {
  const said = O.getOrElse(
    O.flatMap(
      A.findFirstIndex(process.argv, (word) => word === "--expect"),
      (at) => A.get(process.argv, at + 1)
    ),
    () => "chosen"
  )
  return said === "chosen" || said === "former"
    ? Effect.succeed(said)
    : Effect.fail(new TwoReviewersFailed({ message: `--expect is chosen or former, not ${said}` }))
})

/** The two rows of the group, by the names the clean sample gives them. */
const changed = { name: "Oak Foam Insert", sku: "SHH-9574" }
const untouched = { name: "Poly Label Roll", sku: "GZN-1338" }
/** Marcus's answer for the changed row's date: the reading that is not the first one offered. */
const marcusDate = "2024-06-04"

/** A failed step, as the failure the last line prints. */
const failed = (cause) => new TwoReviewersFailed({ message: Formatter.format(cause) })
/** A platform's Promise, as an Effect: every call to the browser goes through it. */
const tried = (promise) => Effect.tryPromise({ try: promise, catch: failed })

/** The five-row file, from the clean sample's first five rows: a group of two, and a date question on one of them. */
const draftFile = (folder) =>
  Effect.gen(function* () {
    const lines = Str.split("\n")(readFileSync(join(app, "public/samples/items_clean.csv"), "utf8"))
    const first = yield* O.match(A.head(lines), {
      onNone: () => Effect.fail(new TwoReviewersFailed({ message: "items_clean.csv is empty" })),
      onSome: Effect.succeed
    })
    const header = Str.split(",")(first)
    const category = header.indexOf("category")
    const received = header.indexOf("first_received_on")
    const expected = [changed.sku, untouched.sku]
    const rows = yield* Effect.forEach(A.take(A.drop(lines, 1), 5), (line, index) => {
      // The clean sample quotes only its JSON columns, which come after these two, so the split is exact up to them.
      const cells = Str.split(",")(line)
      const sku = A.get(cells, 0)
      const wanted = A.get(expected, index)
      if (O.isSome(wanted) && !O.contains(sku, wanted.value)) {
        return Effect.fail(
          new TwoReviewersFailed({ message: `items_clean.csv row ${index + 1} is not ${wanted.value}` })
        )
      }
      const edited = A.map(cells, (cell, at) =>
        O.isSome(wanted) && at === category ? "Finished Good" : index === 0 && at === received ? "04/06/2024" : cell
      )
      return Effect.succeed(A.join(edited, ","))
    })
    const path = join(folder, "two-reviewers.csv")
    writeFileSync(path, `${A.join([first, ...rows], "\n")}\n`)
    return path
  })

/** A file of an installed package, from the nearest node_modules above this script (the root's: one hoisted install). */
const installed = (path) =>
  Effect.suspend(() => {
    for (let dir = app; ; dir = dirname(dir)) {
      const candidate = join(dir, "node_modules", path)
      if (existsSync(candidate)) return Effect.succeed(candidate)
      if (dirname(dir) === dir) {
        return Effect.fail(
          new TwoReviewersFailed({ message: `${path} is not installed: run \`bun install\` at the repository root.` })
        )
      }
    }
  })

/** The browser to drive: the one CHROME_PATH names, or the first that is installed. None is a failure. */
const browserPath = Effect.suspend(() => {
  const places = O.match(O.fromUndefinedOr(process.env.CHROME_PATH), {
    onNone: () => ["/usr/bin/chromium", "/usr/bin/google-chrome", "/usr/bin/chromium-browser"],
    onSome: (named) => [named]
  })
  return O.match(
    A.findFirst(places, (place) => existsSync(place)),
    {
      onNone: () =>
        Effect.fail(
          new TwoReviewersFailed({
            message: `no browser at ${A.join(places, ", ")}: set CHROME_PATH. Nothing was run.`
          })
        ),
      onSome: Effect.succeed
    }
  )
})

/** A port nothing listens on, asked of the system. */
/** @type {Effect.Effect<number, TwoReviewersFailed>} */
const freePort = Effect.callback((resume) => {
  const probe = createServer()
  probe.on("error", (error) => resume(Effect.fail(failed(error))))
  probe.listen(0, "127.0.0.1", () => {
    const address = probe.address()
    probe.close(() =>
      resume(
        address !== null && typeof address === "object"
          ? Effect.succeed(address.port)
          : Effect.fail(new TwoReviewersFailed({ message: "the system gave no port" }))
      )
    )
  })
})

/** The empty database: the migrations and the seeds' test accounts, in the run's own folder. */
const migrate = (state) =>
  Effect.suspend(() => {
    const done = spawnSync("bun", [join(app, "cli/src/bin.main.ts"), "db", "migrate"], {
      cwd: app,
      env: { ...process.env, INVENTORY_LOCAL_STATE: state },
      encoding: "utf8"
    })
    return done.status === 0
      ? Effect.void
      : Effect.fail(
          new TwoReviewersFailed({ message: `the local database was not made: ${done.stdout}${done.stderr}` })
        )
  })

/** This checkout's development server on that port and state folder, ready when it says it serves the port. */
const serve = (port, state) =>
  Effect.flatMap(installed("vite/bin/vite.js"), (vite) =>
    Effect.acquireRelease(
      /** @type {Effect.Effect<import("node:child_process").ChildProcess, TwoReviewersFailed>} */ (
        Effect.callback((resume) => {
          const server = spawn(process.execPath, [vite, "--port", String(port), "--strictPort"], {
            cwd: app,
            stdio: ["ignore", "pipe", "pipe"],
            env: { ...process.env, INVENTORY_LOCAL_STATE: state, NO_COLOR: "1", FORCE_COLOR: "0" }
          })
          let said = ""
          // Answered once: the first of ready, stopped or late. The timer is cleared then, or it keeps Node up.
          let late
          const answer = (effect) => {
            if (late === undefined) return
            clearTimeout(late)
            late = undefined
            resume(effect)
          }
          const hear = (chunk) => {
            said += Str.replace(/\x1b\[[0-9;]*m/g, "")(String(chunk))
            if (Str.includes(`localhost:${port}`)(said)) answer(Effect.succeed(server))
          }
          server.stdout.on("data", hear)
          server.stderr.on("data", hear)
          server.on("exit", (code) =>
            answer(
              Effect.fail(
                new TwoReviewersFailed({ message: `the development server stopped (exit ${code}): ${Str.trim(said)}` })
              )
            )
          )
          late = setTimeout(
            () =>
              answer(
                Effect.fail(
                  new TwoReviewersFailed({ message: `the development server did not serve port ${port} in 180 s` })
                )
              ),
            180_000
          )
          return Effect.sync(() => {
            clearTimeout(late)
            server.kill()
          })
        })
      ),
      (server) =>
        Effect.sync(() => {
          server.removeAllListeners("exit")
          server.kill()
        })
    )
  )

/** Who the page is signed in as, from the account menu's button. */
const signedInAs = (page) =>
  Effect.gen(function* () {
    const label = yield* tried(() =>
      page.getByRole("button", { name: /Theme and sign out$/ }).getAttribute("aria-label")
    )
    return Str.replace(/\. Theme and sign out$/, "")(label ?? "")
  })

/** The review's counts, as the Show radios read. */
const counts = (page) =>
  Effect.gen(function* () {
    const text = yield* tried(() => page.getByRole("radiogroup", { name: "Show" }).innerText())
    return Str.replace(/\s+/g, " ")(text)
  })

/** One row as the All view shows it, its other fields opened: the text a person reads on it. */
const readRow = (page, row) =>
  Effect.gen(function* () {
    const search = page.getByRole("searchbox", { name: "Search items" })
    yield* tried(() => page.getByRole("radio", { name: /^All/ }).click())
    yield* tried(() => search.fill(row.name))
    const line = page
      .getByRole("row")
      .filter({ has: page.getByRole("rowheader", { name: new RegExp(row.name) }) })
      .first()
    yield* tried(() => line.waitFor())
    const open = line.getByRole("button", { name: /^Show .* for row \d+$/ })
    if ((yield* tried(() => open.count())) > 0) yield* tried(() => open.click())
    const text = yield* tried(() => page.getByRole("region", { name: /^Review two-reviewers\.csv: all/ }).innerText())
    yield* tried(() => search.fill(""))
    return Str.replace(/\s+/g, " ")(text)
  })

/** What a row's text says about the three things the rule is about. */
const judge = (text) => ({
  marcusDate: Str.includes(marcusDate)(text),
  // The category's cell reads "proposed finished-goods" while the fix is only offered; "now" or "accepted" once taken.
  groupFix: /(?:now|accepted) finished-goods/.test(text) && !/proposed finished-goods/.test(text),
  namesMarcus: Str.includes("Marcus")(text)
})

/** Both rows, read by one person after a reload. */
const afterReload = (page) =>
  Effect.gen(function* () {
    yield* tried(() => page.reload())
    yield* tried(() => page.getByText("rows read").first().waitFor({ timeout: 60_000 }))
    return {
      counts: yield* counts(page),
      changed: judge(yield* readRow(page, changed)),
      untouched: judge(yield* readRow(page, untouched))
    }
  })

/** A page of its own browser context: two contexts share no cookie, so each is a session apart. */
const person = (browser, problems) =>
  Effect.gen(function* () {
    const context = yield* tried(() => browser.newContext({ viewport: { width: 1600, height: 1000 } }))
    const page = yield* tried(() => context.newPage())
    page.on("pageerror", (error) => problems.push(`the page threw: ${error}`))
    return page
  })

const play = (browser, origin, file) =>
  Effect.gen(function* () {
    const problems = []
    const dana = yield* person(browser, problems)
    const marcus = yield* person(browser, problems)

    // Two sessions apart: in development a new browser opens as the first test account, Dana; Marcus signs in from
    // his own menu, "Sign in as a test account", as a person would.
    yield* tried(() => dana.goto(origin))
    yield* tried(() => dana.getByText("Sample files").waitFor())
    yield* tried(() => marcus.goto(origin))
    yield* tried(() => marcus.getByRole("button", { name: /Theme and sign out$/ }).click())
    yield* tried(() => marcus.getByRole("menuitem", { name: /^Marcus Oyelaran/ }).click())
    yield* tried(() =>
      marcus.getByRole("button", { name: /^Marcus Oyelaran\. Theme and sign out$/ }).waitFor({ timeout: 30_000 })
    )
    const who = { a: yield* signedInAs(dana), b: yield* signedInAs(marcus) }
    if (who.a !== "Dana Whitfield" || who.b !== "Marcus Oyelaran") {
      return yield* Effect.fail(new TwoReviewersFailed({ message: `signed in as ${JSON.stringify(who)}` }))
    }

    // A imports the file through the Upload step and accepts the group of two.
    yield* tried(() => dana.locator("input[type=file]").first().setInputFiles(file))
    yield* tried(() => dana.getByText("rows read").first().waitFor({ timeout: 60_000 }))
    const review = dana.url()
    const fresh = yield* counts(dana)
    yield* tried(() =>
      dana
        .getByRole("navigation", { name: "Problems to settle" })
        .getByRole("radio", { name: /^Category/ })
        .click()
    )
    yield* tried(() => dana.getByRole("button", { name: "Use finished-goods for the 2 ticked" }).click())
    yield* tried(() => dana.getByRole("button", { name: "Undo: 2 fixes accepted" }).waitFor())
    const accepted = yield* counts(dana)

    // B opens the same draft and settles the date on one of the two rows.
    yield* tried(() => marcus.goto(review))
    yield* tried(() => marcus.getByText("rows read").first().waitFor({ timeout: 60_000 }))
    yield* tried(() =>
      marcus.getByRole("button", { name: `Use ${marcusDate} (day first) for ${changed.name}` }).click()
    )
    yield* tried(() => marcus.getByRole("button", { name: /^Undo: / }).waitFor())
    const marcusBefore = judge(yield* readRow(marcus, changed))
    if (!marcusBefore.marcusDate || !marcusBefore.groupFix) {
      return yield* Effect.fail(
        new TwoReviewersFailed({
          message: `Marcus's answer did not show on his screen before the undo: ${JSON.stringify(marcusBefore)}`
        })
      )
    }

    // A undoes her group from the screen she has open, and both reload.
    yield* tried(() => dana.getByRole("button", { name: "Undo: 2 fixes accepted" }).click())
    yield* Effect.sleep("2 seconds")
    const after = { Dana: yield* afterReload(dana), Marcus: yield* afterReload(marcus) }
    return { who, fresh, accepted, marcusBefore, after, problems }
  })

/** What each expectation says the two rows show on both screens after the reload. */
const wanted = {
  chosen: { changed: { marcusDate: true, groupFix: true, namesMarcus: true }, untouched: { groupFix: false } },
  former: { changed: { marcusDate: false, groupFix: false, namesMarcus: false }, untouched: { groupFix: false } }
}

/** Every way both screens differ from the expectation, after what the pages threw. */
const differences = (seen, expect) => [
  ...seen.problems,
  ...A.flatMap(["Dana", "Marcus"], (who) =>
    A.flatMap(["changed", "untouched"], (row) =>
      A.flatMap(Object.entries(wanted[expect][row]), ([key, value]) =>
        seen.after[who][row][key] === value
          ? []
          : [`${who}'s screen, ${row} row: ${key} is ${seen.after[who][row][key]}, wanted ${value}`]
      )
    )
  )
]

const main = Effect.gen(function* () {
  const expect = yield* expectation
  const executablePath = yield* browserPath
  const port = yield* freePort
  const folder = yield* Effect.acquireRelease(
    Effect.sync(() => mkdtempSync(join(tmpdir(), "two-reviewers-"))),
    (made) => Effect.sync(() => rmSync(made, { recursive: true, force: true }))
  )
  const state = join(folder, "state")
  yield* migrate(state)
  const file = yield* draftFile(folder)
  yield* serve(port, state)
  const browser = yield* Effect.acquireRelease(
    Effect.tryPromise({ try: () => chromium.launch({ executablePath, args: ["--no-sandbox"] }), catch: failed }),
    (opened) => Effect.promise(() => opened.close())
  )
  yield* Effect.sync(() =>
    console.log(`two-reviewers  ${executablePath} ${browser.version()}, port ${port}, --expect ${expect}`)
  )
  const seen = yield* play(browser, `http://localhost:${port}`, file)
  const wrong = differences(seen, expect)
  yield* Effect.sync(() => {
    console.log(JSON.stringify(seen, null, 2))
    for (const line of wrong) console.error(line)
  })
  if (A.isReadonlyArrayNonEmpty(wrong)) {
    return yield* Effect.fail(
      new TwoReviewersFailed({ message: `${wrong.length} differ from the ${expect} behaviour` })
    )
  }
  yield* Effect.sync(() => console.log(`two-reviewers OK  both screens after the reload show the ${expect} behaviour`))
}).pipe(Effect.scoped)

const runMain = Runtime.makeRunMain(({ fiber, teardown }) => {
  fiber.addObserver((exit) =>
    teardown(exit, (code) => {
      process.exitCode = code
    })
  )
})

// The failure stays a failure, so the runner exits 1: a caught one would exit 0 and pass CI.
runMain(main.pipe(Effect.tapError((error) => Effect.sync(() => console.error(`two-reviewers FAIL  ${error.message}`)))))
