/**
 * Exercises journey command refusals before launching a browser. The journeys report a missing Chrome executable
 * and the reviewer journey rejects an unknown expectation. Hosted browser jobs cover grid input and concurrent
 * reviewers on the running app.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as TestClock from "effect/testing/TestClock"
import * as TestConsole from "effect/testing/TestConsole"

import { diagnosticPath } from "@beep/cli-help/DiagnosticPath"

import { CommandFailed } from "../src/Cli.errors.ts"
import { beginEvidence, publishEvidence } from "../src/commands/Journey/Evidence.task.ts"
import { runEvidence } from "../src/commands/Journey/ImportSample.command.ts"
import { journeyCommand } from "../src/commands/Journey/Journey.command.ts"
import type { JourneyFailed } from "../src/commands/Journey/Journey.errors.ts"
import { StepThrew } from "../src/commands/Journey/Journey.errors.ts"
import { closing, step, withinLimit } from "../src/commands/Journey/Journey.service.ts"
import { onlyRecheck, trafficOf } from "../src/commands/Journey/OfflineBrowser.task.ts"
import type { SharingPurpose } from "../src/commands/Journey/SharingRequest.rules.ts"
import { purposeOf, uploadOf, workOf } from "../src/commands/Journey/SharingRequest.rules.ts"
import { differences } from "../src/commands/Journey/TwoReviewers.rules.ts"
import { built, cliOf, journeyServices, noTools, ranIn } from "./support/folder.ts"

const journey = cliOf(journeyCommand)

it("counts a permission request carrying row data as unexpected traffic", () => {
  const handles = `"account":"${Str.repeat("a", 64)}","scope":"${Str.repeat("b", 64)}"`
  expect(onlyRecheck(`{"_tag":"Recheck",${handles}}`)).toBe(true)
  expect(onlyRecheck(`{"_tag":"Recheck",${handles},"quantity":3846}`)).toBe(false)
  expect(onlyRecheck('{"_tag":"Prepare"}')).toBe(false)
  expect(onlyRecheck('{"_tag":"Recheck"}')).toBe(false)
  expect(onlyRecheck(null)).toBe(false)
})

describe("a request of the private page", () => {
  const origin = "http://127.0.0.1:4456"
  const read = (address: string) => ({ method: "GET", url: new URL(address, origin), navigation: false, body: null })
  const shape = read("/api/inventory-comparison/shape?offset=-1&live=true&handle=1-2&cursor=3")
  const head = read("/api/inventory-comparison/head")

  it("is unexpected when it reads the inventory feed where none is offered", () => {
    expect(A.map([shape, head], trafficOf({ origin, feed: false }))).toEqual(["unexpected", "unexpected"])
  })

  it("is counted apart when it reads the inventory feed that the site offers", () => {
    expect(A.map([shape, head], trafficOf({ origin, feed: true }))).toEqual(["feed", "feed"])
  })

  it("is unexpected when a read of the feed carries more than its place, or goes elsewhere", () => {
    const carrying = [
      read("/api/inventory-comparison/shape?offset=-1&sku=SHH-9574"),
      read("/api/inventory-comparison/head?sku=SHH-9574"),
      { ...shape, method: "POST", body: "SHH-9574" },
      { ...read("/api/inventory-comparison/relay"), method: "POST" },
      { ...shape, url: new URL("http://127.0.0.1:4457/api/inventory-comparison/shape?offset=-1") },
      read("/api/catalog/items")
    ]
    expect(A.dedupe(A.map(carrying, trafficOf({ origin, feed: true })))).toEqual(["unexpected"])
  })
})

describe("a request that shares an offline draft", () => {
  const origin = "http://127.0.0.1:4456"
  const upload = "3f0b6b0e-6a1f-4c55-9d43-0d4f4f3b8a11"
  const post = (address: string) => ({ method: "POST", url: new URL(address, origin), navigation: false, body: "{}" })
  const act = (tag: string) => ({
    ...post("/api/model/catalog/member/"),
    body: `{"_tag":"Request","id":0,"tag":"${tag}"}`
  })
  const load = (address: string) => ({ ...post(address), method: "GET", body: null })
  const shares = [
    post("/api/v1/imports/uploads"),
    { ...post(`/api/v1/imports/uploads/${upload}/chunks`), method: "PUT" },
    post(`/api/v1/imports/uploads/${upload}/finish`),
    ...[act("MatchColumn"), act("DecideRow"), act("WithdrawAct"), act("UndoRowStep")],
    load(`/api/v1/imports/${upload}`),
    ...[act("ImportReview"), act("ImportReviewItems"), act("MyStepUnder")]
  ]
  const confirm = post(`/api/v1/imports/${upload}/commit`)

  // Breaks when a drill waits for the wrong request, and so proves a fault it never met.
  it("is named by what it is for", () => {
    const named = A.map([...shares, confirm, act("MySteps"), load("/api/catalog/items")], purposeOf)
    const work: ReadonlyArray<SharingPurpose> = [
      "Begin",
      "Piece",
      "Finish",
      "Match",
      "Edit",
      "Withdraw",
      "TakeBack",
      ...A.replicate("Read" as const, 4)
    ]
    expect(named).toEqual([...work, "Confirm", "Other", "Other"])
  })

  // Breaks when a drill takes a second command for a retry of the first, or a retry for a second command.
  it("is the same request when it carries the same work, whichever try it is", () => {
    const tried = (input: { readonly nth: number; readonly command: string }) =>
      workOf({
        method: "POST",
        url: `${origin}/api/model/catalog/member/`,
        body: `{"_tag":"Request","id":${input.nth},"tag":"DecideRow","payload":{"commandId":"${input.command}"},"traceId":"trace-${input.nth}","sampled":true,"headers":[["n","${input.nth}"]]}`
      })
    const begun = (key: string) =>
      workOf({ method: "POST", url: `${origin}/api/v1/imports/uploads`, body: `{"key":"${key}"}` })
    expect(tried({ nth: 1, command: "one" })).toBe(tried({ nth: 7, command: "one" }))
    expect(tried({ nth: 1, command: "one" })).not.toBe(tried({ nth: 1, command: "two" }))
    expect(begun("one")).not.toBe(begun("two"))
  })

  // Breaks when a drill cannot say which upload a late begin must name.
  it("names its upload where its address does", () => {
    const addresses = [`/api/v1/imports/uploads/${upload}/chunks`, `/api/v1/imports/uploads`]
    expect(A.map(addresses, uploadOf)).toEqual([O.some(upload), O.none()])
  })

  // Breaks when the sharing journey reports its own upload as a leak, or counts another site's as its own.
  it("is counted apart, at this site alone", () => {
    const counted = trafficOf({ origin, feed: false })
    expect(A.dedupe(A.map(shares, counted))).toEqual(["sharing"])
    const elsewhere = new URL("/api/v1/imports/uploads", "http://127.0.0.1:4457")
    expect(counted({ ...post("/api/v1/imports/uploads"), url: elsewhere })).toBe("unexpected")
  })

  // Breaks when the private page may confirm an import by itself.
  it("is unexpected when it confirms, or carries more than its address", () => {
    const wrong = [confirm, act("MySteps"), post("/api/v1/imports/uploads?sku=SHH-9574")]
    expect(A.dedupe(A.map(wrong, trafficOf({ origin, feed: false })))).toEqual(["unexpected"])
  })
})

/** `journey <args>` with `CHROME_PATH` as given and the real Journey service on the app's folder. */
const played = (input: { readonly args: ReadonlyArray<string>; readonly chrome: string }) =>
  ranIn({
    tree: {},
    run: journey(["journey", ...input.args]).pipe(built(journeyServices)),
    tools: noTools,
    env: R.singleton("CHROME_PATH", input.chrome)
  })

it.effect(
  "keeps a partial take-back run separate from a previous successful record",
  Effect.fnUntraced(function* (): Effect.fn.Return<
    void,
    PlatformError.PlatformError | JourneyFailed,
    FileSystem.FileSystem | Scope.Scope
  > {
    const fs = yield* FileSystem.FileSystem
    const root = yield* fs.makeTempDirectoryScoped()
    const directory = `${root}/take-back-kept`
    const first = yield* runEvidence(directory)
    yield* fs.writeFileString(`${first}/record.txt`, "passed")
    yield* fs.writeFileString(`${first}/05-keep-confirm.png`, "first")
    const retry = yield* runEvidence(directory)
    yield* fs.writeFileString(`${retry}/05-keep-confirm.png`, "retry")
    const files = yield* fs.readDirectory(retry)
    expect(files).toEqual(["05-keep-confirm.png"])
    const original = yield* fs.readFileString(`${first}/05-keep-confirm.png`)
    expect(original).toBe("first")
    const record = yield* fs.readFileString(`${first}/record.txt`)
    expect(record).toBe("passed")
    const last = yield* runEvidence(directory)
    yield* fs.writeFileString(`${last}/record.txt`, "new result")
    const partial = yield* fs.readDirectory(retry)
    expect(partial).toEqual(["05-keep-confirm.png"])
  }, built(NodeServices.layer))
)

describe("journey, run through its command line", () => {
  it.effect(
    "grid-keys with CHROME_PATH naming no file says where it looked and that nothing was typed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const ran = yield* played({ args: ["grid-keys"], chrome: "/nope" })
      expect(ran.result).toEqual(
        Result.fail(
          CommandFailed.make({
            message: `no browser at ${diagnosticPath({ text: "/nope", file: "/nope" })}: set CHROME_PATH to Chromium or Chrome. Nothing was typed.`
          })
        )
      )
      expect([ran.out, ran.err]).toEqual([[], []])
    })
  )

  for (const name of [
    ...["two-reviewers", "take-back-kept", "import-series", "ui-verification", "offline-import-draft"],
    ...["inventory-comparison-feed", "offline-import-readiness", "offline-import-sharing"]
  ]) {
    it.effect(
      `${name} refuses a missing browser before starting a stack`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const ran = yield* played({ args: [name], chrome: "/nope" })
        const message =
          Result.isFailure(ran.result) && CommandFailed.is(ran.result.failure) ? ran.result.failure.message : ""
        expect(message).toBe(
          `${name} FAIL  no browser at ${diagnosticPath({ text: "/nope", file: "/nope" })}: set CHROME_PATH. Nothing was run.`
        )
        expect([ran.out, ran.err]).toEqual([[], []])
      })
    )
  }

  it.effect(
    "two-reviewers --expect bogus names the flag, the value and the two it takes, and runs nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const ran = yield* played({ args: ["two-reviewers", "--expect", "bogus"], chrome: "/nope" })
      expect(Result.isFailure(ran.result) && ran.result.failure._tag).toBe("ShowHelp")
      const said = A.join(ran.err, "\n")
      expect(Str.includes('Invalid value for flag --expect: "bogus". Expected: "chosen" | "former"')(said)).toBe(true)
    })
  )
})

// Breaks when a hang runs until the job is ended, or when a page that never closes holds the failure back.
it.effect(
  "ends a journey that hangs, though its page never says it closed",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    // A stream nobody closes: the wait for its end never settles, as a frozen page's does not.
    const hung = new ReadableStream<never>().getReader()
    const said = yield* TestConsole.make
    const played = yield* withinLimit({
      name: "import-series",
      play: Effect.addFinalizer(() => closing(() => hung.closed)).pipe(
        Effect.andThen(step("The second tab did not open.")(() => hung.closed))
      )
    }).pipe(Effect.result, Effect.provideService(Console.Console, said), Effect.forkChild)
    yield* TestClock.adjust("359 seconds")
    expect(played.pollUnsafe()).toBeUndefined()
    yield* TestClock.adjust("1 second")
    yield* TestClock.adjust("10 seconds")
    const ended = yield* Fiber.join(played)
    assertFailure(
      ended,
      CommandFailed.make({
        message: "import-series FAIL  It did not end within 6 minutes."
      })
    )
    const errors = yield* said.errorLines
    expect(errors).toContain("Cut off while waiting on this step: The second tab did not open.")
  })
)

describe("the two-reviewer undo notice", () => {
  it("rejects a notice naming the untouched row even when both reviewers see the right values", () => {
    const changed = { marcusDate: true, groupFix: true, namesMarcus: true }
    const untouched = { marcusDate: false, groupFix: false, namesMarcus: false }
    const screen = { counts: "", changed, untouched }
    const seen = {
      who: { a: "Dana Whitfield", b: "Marcus Oyelaran" },
      fresh: "",
      accepted: "",
      marcusBefore: changed,
      told: "Row 172 was changed by Marcus Oyelaran and stays",
      after: { Dana: screen, Marcus: screen },
      sampleItems: "155 items",
      problems: []
    }
    expect(differences({ seen, expect: "chosen" })).toEqual([
      `Dana's undo: expected "Row 135 was changed by Marcus Oyelaran and stays", saw "${seen.told}"`
    ])
  })
})

it.effect(
  "preserves the last completed step on either side of confirmation and during recovery without saving browser errors",
  Effect.fnUntraced(function* (): Effect.fn.Return<
    void,
    PlatformError.PlatformError | JourneyFailed,
    FileSystem.FileSystem | Scope.Scope
  > {
    const fs = yield* FileSystem.FileSystem
    const root = yield* fs.makeTempDirectoryScoped()
    for (const label of ["Review", "Import confirmation submitted", "Ready to check pending recovery"]) {
      const folder = yield* runEvidence(root)
      const error = StepThrew.fromCause("secret-from-browser")
      const failed = beginEvidence({ folder, ran: O.none() }).pipe(
        Effect.flatMap((mark) => mark(label)),
        Effect.andThen(Effect.fail(error)),
        Effect.scoped,
        Effect.result
      )
      const result = yield* failed
      assertFailure(result, error)
      const record = yield* fs.readFileString(`${folder}/record.json`)
      const summary = yield* fs.readFileString(`${folder}/record.txt`)
      for (const text of [record, summary]) {
        expect(text).toContain(label)
        expect(text).toContain("FAIL")
        expect(text).not.toContain("secret-from-browser")
      }
    }
    const folder = yield* runEvidence(root)
    const said = yield* TestConsole.make
    const ran = { commit: "0123abcd", cleanTree: false, chromium: "Chromium 1", startedAt: "2026-01-01T00:00:00.000Z" }
    const interrupted = yield* beginEvidence({ folder, ran: O.some(ran) }).pipe(
      Effect.flatMap((mark) => mark("Confirmation dialog")),
      Effect.andThen(Effect.interrupt),
      Effect.scoped,
      Effect.provideService(Console.Console, said),
      Effect.forkChild()
    )
    yield* Fiber.await(interrupted)
    const record = yield* fs.readFileString(`${folder}/record.json`)
    expect(record).toContain("INTERRUPTED")
    expect(record).toContain("Confirmation dialog")
    // A run that somebody cut off still says which code it ran.
    expect(record).toContain('"commit": "0123abcd"')
    expect(record).toContain('"cleanTree": false')
    const errors = yield* said.errorLines
    expect(errors).toEqual(["Cut off after this step: Confirmation dialog"])
  }, built(NodeServices.layer))
)

it.effect(
  "publishes the offline verdict only after the summary is written",
  Effect.fnUntraced(function* (): Effect.fn.Return<
    void,
    PlatformError.PlatformError | JourneyFailed,
    FileSystem.FileSystem | Scope.Scope
  > {
    const fs = yield* FileSystem.FileSystem
    const folder = yield* fs.makeTempDirectoryScoped()
    yield* beginEvidence({ folder, ran: O.none() })
    const summary = folder + "/record.txt"
    const record = folder + "/record.json"
    const input = { folder, json: '{"verdict":"PASS"}', report: "Private CSV rehearsal" }
    // A directory in place of the summary forces a failure between staging and publication.
    yield* fs.remove(summary)
    yield* fs.makeDirectory(summary)
    const failed = yield* Effect.isFailure(publishEvidence(input))
    const previous = yield* fs.readFileString(record)
    expect(failed).toBe(true)
    expect(previous).toContain("INTERRUPTED")
    yield* fs.remove(summary, { recursive: true })
    yield* publishEvidence(input)
    const published = yield* fs.readFileString(record)
    const report = yield* fs.readFileString(summary)
    expect(published).toBe(input.json)
    expect(report).toBe(input.report + "\n")
  }, built(NodeServices.layer))
)
