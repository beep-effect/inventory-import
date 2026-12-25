/**
 * Exercises how `journey import-sample` judges what it read on the import's screens: counts that agree pass, a Result
 * step that shows one item fewer than the confirm fails with both numbers named, and a Review with nothing Ready says
 * to launch a fresh Dev stack. Then the command line refuses to run without a browser before it writes anything.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"

import { diagnosticPath } from "@beep/cli-help/DiagnosticPath"

import { CommandFailed } from "../src/Cli.errors.ts"
import { isPreviewOrigin } from "../src/commands/Journey/ImportSample.command.ts"
import type { Seen } from "../src/commands/Journey/ImportSample.rules.ts"
import {
  countOf,
  countsOf,
  differences,
  firstNumber,
  readyForSample,
  reviewRefusal,
  seenLines
} from "../src/commands/Journey/ImportSample.rules.ts"
import { journeyCommand } from "../src/commands/Journey/Journey.command.ts"
import { Journey } from "../src/commands/Journey/Journey.service.ts"
import { built, cliOf, noTools, ranIn } from "./support/folder.ts"

/** What the journey reads on the messy sample against a fresh Dev stack. */
const seen: Seen = {
  readLine: "200 rows read · 20 values fixed automatically",
  rowsRead: O.some(200),
  review: countsOf(["Needs a decision\n24", "Cannot import\n21", "Ready\n155", "All\n200"]),
  confirmWords: "Import 155 items",
  confirmed: O.some(155),
  resultLine: "Imported items_messy.csv Dana Whitfield · Dec 9, 2026, 1:58 PM · 20 values fixed for you in 17 rows",
  result: countsOf(["Not imported 45", "Imported 155", "Already there 0", "All 200"]),
  problems: []
}

describe("what import-sample reads", () => {
  it("reads a count from its words and its number, thousands commas included", () => {
    expect(countOf("Needs a decision\n24")).toEqual(O.some({ label: "Needs a decision", n: 24 }))
    expect(countOf("All 1,200")).toEqual(O.some({ label: "All", n: 1200 }))
    expect(countOf("Download")).toEqual(O.none())
    expect(firstNumber("200 rows read · 20 values fixed")).toEqual(O.some(200))
  })
})

describe("repeatable sample uploads", () => {
  const inventory = { fileName: "import-sample-run.csv", baseline: 27, expected: 155, after: "182 items" }

  it("rejects an overlap before confirming", () => {
    expect(reviewRefusal({ review: seen.review, expected: 155 })).toEqual(O.none())
    expect(reviewRefusal({ review: countsOf(["Ready 154"]), expected: 155 })).toEqual(
      O.some("Expected 155 ready rows with fresh SKUs. No items were confirmed. Retry with another sample.")
    )
    expect(readyForSample({ review: countsOf(["Ready 154", "Already there 1"]), expected: 155 })).toBe(false)
    expect(readyForSample({ review: countsOf(["Ready 155", "Already there 1"]), expected: 155 })).toBe(false)
  })

  it("checks each run against its own starting count and records the file", () => {
    expect(differences({ ...seen, inventory })).toEqual([])
    expect(seenLines({ ...seen, inventory })).toContain("File: import-sample-run.csv")
    expect(differences({ ...seen, inventory: { ...inventory, baseline: 182, after: "337 items" } })).toEqual([])
  })

  it("fails when a successful Result leaves the stored count short or replaces an item", () => {
    expect(differences({ ...seen, inventory: { ...inventory, after: "181 items" } })).toEqual([
      'Items: expected 182 after importing import-sample-run.csv, read "181 items"'
    ])
    const result = countsOf(["Imported 154", "Updated 1", "Not imported 45", "All 200"])
    expect(differences({ ...seen, result, inventory })).toEqual([
      "Result: expected 155 new items from import-sample-run.csv"
    ])
  })
})

describe("how import-sample judges the import", () => {
  it("finds nothing wrong when the Result step agrees with the confirm and adds up to the rows read", () => {
    expect(differences(seen)).toEqual([])
  })

  it("names both numbers when the Result step shows one item fewer than the confirm", () => {
    const result = countsOf(["Not imported 45", "Imported 154", "Already there 0", "All 200"])
    expect(differences({ ...seen, result })).toEqual([
      'Result: it says Imported 154, but the confirm said "Import 155 items"',
      "Result: its counts add up to 199, but All says 200"
    ])
  })

  it("names the step whose All is not the rows read", () => {
    const review = countsOf(["Needs a decision 24", "Cannot import 21", "Ready 155", "All 201"])
    expect(differences({ ...seen, review })).toEqual([
      "Review: its counts add up to 200, but All says 201",
      "Review: All says 201, but the file has 200 rows read"
    ])
  })

  it("names the two ways on when the Review counts nothing Ready", () => {
    expect(
      reviewRefusal({ review: countsOf(["Already there 155", "Cannot import 21", "All 200"]), expected: undefined })
    ).toEqual(
      O.some(
        "the Review counts no row Ready (Already there 155): this app has imported items_messy.csv before. Run the journey again with --repeatable, or run journey import-series for a fresh database"
      )
    )
    expect(reviewRefusal({ review: seen.review, expected: undefined })).toEqual(O.none())
  })
})

const journey = cliOf(journeyCommand)

describe("preview credentials", () => {
  const host = "inventory-website-pr-1761-4inr4qpljfrwifio.elpresidank.workers.dev"
  it("accepts the deployed website origin only", () => {
    expect(isPreviewOrigin(new URL(`https://${host}`))).toBe(true)
    for (const url of [
      `http://${host}`,
      `https://${host}:8443`,
      `https://${host}.example.org`,
      `https://user@${host}`,
      `https://${host}@example.org`,
      `https://sub.${host}`,
      "https://inventory-website-pr-1.elpresidank.workers.dev",
      "https://inventory-website-staging.elpresidank.workers.dev",
      "https://inventory-website-pr-1761-4inr4qpljfrwifio.example.workers.dev"
    ])
      expect(isPreviewOrigin(new URL(url))).toBe(false)
  })

  it.effect(
    "refuses other sites before requesting credentials or a browser",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      for (const name of ["import-sample", "take-back"]) {
        const ran = yield* ranIn({
          tree: {},
          run: journey(["journey", name, "--origin", "https://example.org", "--preview"]).pipe(built(Journey.layer)),
          tools: noTools,
          env: {}
        })
        expect(ran.result).toEqual(
          Result.fail(
            CommandFailed.make({
              message:
                "--preview requires the HTTPS origin of an inventory pull request preview on elpresidank.workers.dev"
            })
          )
        )
      }
    })
  )
})

describe("import-sample, run through its command line", () => {
  it.effect(
    "with CHROME_PATH naming no file says where it looked and that nothing was run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      for (const flags of [[], ["--repeatable"]]) {
        const ran = yield* ranIn({
          tree: {},
          run: journey(["journey", "import-sample", "--origin", "http://localhost:1337", ...flags]).pipe(
            built(Journey.layer)
          ),
          tools: noTools,
          env: R.singleton("CHROME_PATH", "/nope")
        })
        expect(ran.result).toEqual(
          Result.fail(
            CommandFailed.make({
              message: `import-sample FAIL  no browser at ${diagnosticPath({ text: "/nope", file: "/nope" })}: set CHROME_PATH. Nothing was run.`
            })
          )
        )
        expect([ran.out, ran.err]).toEqual([[], []])
      }
    })
  )
})
