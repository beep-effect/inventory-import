/**
 * `lighthouse` run through the app's command line (`Command.runWith`, read through `TestConsole`), with Vite, its
 * preview, Lighthouse and the preview's address stood in for, for the cases step 2's proof compared: `LH_PORT=4291`,
 * mobile then desktop, each preset's report summed up and the reports' line last (exit 0), and `CHROME_PATH` naming no
 * file, which is handed on to Lighthouse as it is (Lighthouse finds Chromium anyway: exit 0 in the proof). The stand-in
 * Lighthouse writes a small report of its own; the real scores move between runs, and are not a test's to read.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as MutableRef from "effect/MutableRef"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { UnknownValue } from "@beep/schema/Wire"

import type { AppShape, ToolRun } from "../src/App.service.ts"
import { ToolExited } from "../src/Cli.errors.ts"
import { lighthouseCommand } from "../src/commands/Lighthouse/Lighthouse.command.ts"
import { reportsLine } from "../src/commands/Lighthouse/Lighthouse.rules.ts"
import { cliOf, ranIn } from "./support/folder.ts"

const lighthouse = cliOf(lighthouseCommand)

/** A small Lighthouse report: two categories, and on mobile one weighted audit below 90 that names an element. */
const reportOf = (preset: string): unknown => ({
  categories: {
    performance: {
      title: "Performance",
      score: preset === "mobile" ? 0.72 : 0.98,
      auditRefs: [
        { id: "total-blocking-time", weight: 30 },
        { id: "unweighted", weight: 0 }
      ]
    },
    accessibility: { title: "Accessibility", score: 1, auditRefs: [{ id: "color-contrast", weight: 7 }] }
  },
  audits: {
    "total-blocking-time": {
      title: "Total Blocking Time",
      score: preset === "mobile" ? 0.41 : 0.95,
      displayValue: "1,230 ms",
      details: { items: [{ node: { snippet: '<button class="go">' } }] }
    },
    unweighted: { title: "Not weighed", score: 0 },
    "color-contrast": { title: "Contrast", score: 1 }
  }
})

/** A report as Lighthouse writes it: JSON text. */

/** What the stand-ins were asked: every tool run, the preview started, and what was written to standard error. */
interface Asked {
  readonly runs: MutableRef.MutableRef<ReadonlyArray<ToolRun>>
  readonly started: MutableRef.MutableRef<ReadonlyArray<ToolRun>>
  readonly stderr: MutableRef.MutableRef<ReadonlyArray<string>>
}

const asked = (): Asked => ({
  runs: MutableRef.make(A.empty<ToolRun>()),
  started: MutableRef.make(A.empty<ToolRun>()),
  stderr: MutableRef.make(A.empty<string>())
})

/** Vite builds (ending with `built`) and its preview starts; Lighthouse writes each preset's report and ends well. */
const standIns = (input: { readonly asked: Asked; readonly built: number }) =>
  Effect.fnUntraced(function* (root: string): Effect.fn.Return<Partial<AppShape>, never, FileSystem.FileSystem> {
    const fs = yield* FileSystem.FileSystem
    const installed: AppShape["installed"] = (inPackage) => Effect.succeed(`/modules/${inPackage}`)
    const capture: AppShape["capture"] = (tool) =>
      Effect.sync(() => {
        MutableRef.update(input.asked.runs, A.append(tool))
        return { stdout: "vite's own lines", stderr: "a warning from the build\n", code: input.built }
      })
    const started: AppShape["started"] = ({ tool }) =>
      Effect.sync(() => MutableRef.update(input.asked.started, A.append(tool)))
    const attach: AppShape["attach"] = Effect.fnUntraced(function* (
      tool
    ): Effect.fn.Return<number, S.SchemaError | PlatformError.PlatformError> {
      MutableRef.update(input.asked.runs, A.append(tool))
      const preset = A.contains(tool.args, "--preset=desktop") ? "desktop" : "mobile"
      const text = yield* UnknownValue.FromJson.encodeEffect(reportOf(preset))
      yield* fs.writeFileString(`${root}/.scratch/lighthouse/${preset}.report.json`, text)
      return 0
    }, Effect.orDie)
    const writeErr: AppShape["writeErr"] = (text) =>
      Effect.sync(() => MutableRef.update(input.asked.stderr, A.append(text)))
    return { installed, capture, started, attach, writeErr }
  })

/** The preview answering its page at once, each address it was asked kept. */
const answering = (addresses: MutableRef.MutableRef<ReadonlyArray<string>>) =>
  HttpClient.make((request) =>
    Effect.sync(() => {
      MutableRef.update(addresses, A.append(request.url))
      return HttpClientResponse.fromWeb(request, new Response(null, { status: 200 }))
    })
  )

/** The words Lighthouse is given for a preset of the page at `url`. */
// literal-case: Lighthouse command-line presets.
const lighthouseWords = (input: { readonly url: string; readonly preset: "mobile" | "desktop" }) => [
  "lighthouse@13.6.0",
  input.url,
  "--quiet",
  "--chrome-flags=--headless=new --no-sandbox",
  ...(input.preset === "desktop" ? ["--preset=desktop"] : []),
  "--output=json",
  "--output=html",
  `--output-path=.scratch/lighthouse/${input.preset}`
]

describe("lighthouse, run through its command line", () => {
  it.effect(
    "on LH_PORT=4291 builds, previews, runs mobile then desktop and prints each summary, then the reports",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const said = asked()
      const addresses = MutableRef.make(A.empty<string>())
      const ran = yield* ranIn({
        tree: {},
        run: lighthouse(["lighthouse"]).pipe(Effect.provideService(HttpClient.HttpClient, answering(addresses))),
        tools: standIns({ asked: said, built: 0 }),
        env: { LH_PORT: "4291" }
      })
      expect(ran.result).toEqual(Result.succeed(undefined))
      expect(ran.out).toEqual([
        "mobile: Performance 72, Accessibility 100",
        '  Performance: Total Blocking Time 1,230 ms <button class="go">',
        "desktop: Performance 98, Accessibility 100",
        reportsLine
      ])
      expect(ran.err).toEqual([])
      expect(MutableRef.get(said.stderr)).toEqual(["a warning from the build\n"])
      expect(MutableRef.get(said.started)).toEqual([
        { command: "/modules/.bin/vite", args: ["preview", "--port", "4291", "--strictPort"], env: {} }
      ])
      expect(MutableRef.get(addresses)).toEqual(["http://localhost:4291/"])
      expect(MutableRef.get(said.runs)).toEqual([
        { command: "/modules/.bin/vite", args: ["build"], env: {} },
        {
          command: "bunx",
          args: lighthouseWords({ url: "http://localhost:4291/", preset: "mobile" }),
          env: { CHROME_PATH: "/usr/bin/chromium" }
        },
        {
          command: "bunx",
          args: lighthouseWords({ url: "http://localhost:4291/", preset: "desktop" }),
          env: { CHROME_PATH: "/usr/bin/chromium" }
        }
      ])
    })
  )

  it.effect(
    "hands a CHROME_PATH that names no file on to Lighthouse as it is, and ends well when Lighthouse does",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const said = asked()
      const addresses = MutableRef.make(A.empty<string>())
      const ran = yield* ranIn({
        tree: {},
        run: lighthouse(["lighthouse", "/review"]).pipe(
          Effect.provideService(HttpClient.HttpClient, answering(addresses))
        ),
        tools: standIns({ asked: said, built: 0 }),
        env: { CHROME_PATH: "/nope/chromium" }
      })
      expect(ran.result).toEqual(Result.succeed(undefined))
      expect(A.length(ran.out)).toBe(4)
      expect(A.map(A.drop(MutableRef.get(said.runs), 1), (run) => [A.getUnsafe(run.args, 1), run.env])).toEqual([
        ["http://localhost:4173/review", { CHROME_PATH: "/nope/chromium" }],
        ["http://localhost:4173/review", { CHROME_PATH: "/nope/chromium" }]
      ])
    })
  )

  it.effect(
    "stops at a build that fails, with Vite's exit code, and starts no preview",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const said = asked()
      const addresses = MutableRef.make(A.empty<string>())
      const ran = yield* ranIn({
        tree: {},
        run: lighthouse(["lighthouse"]).pipe(Effect.provideService(HttpClient.HttpClient, answering(addresses))),
        tools: standIns({ asked: said, built: 2 })
      })
      expect(ran.result).toEqual(Result.fail(ToolExited.make({ tool: "vite", code: 2 })))
      expect([ran.out, ran.err, MutableRef.get(said.started), MutableRef.get(addresses)]).toEqual([[], [], [], []])
    })
  )
})
