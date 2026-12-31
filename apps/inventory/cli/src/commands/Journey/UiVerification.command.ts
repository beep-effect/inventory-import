/**
 * Compare isolated kit and Result controls in Chromium without opening an inventory site.
 *
 * @packageDocumentation
 */

import { fileURLToPath } from "node:url"

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"

import type { createAgent } from "@ui-sdk/react/agent"
import { build } from "esbuild"
import type { Browser, Page } from "playwright-core"

import { CheckFailed, CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { Journey, closing, journeyFailures, step, withinLimit } from "./Journey.service.ts"
import type { Trial } from "./UiVerification.rules.ts"
import { compareControls } from "./UiVerification.rules.ts"

const viewport = { width: 390, height: 844 }

// Only this in-memory entry point sees the synthetic view and idle operation.
const bundle = (comparison: string) =>
  step("MISSING fixture bundle")(() =>
    build({
      stdin: {
        resolveDir: fileURLToPath(new URL("../../../../", import.meta.url)),
        loader: "tsx",
        contents: `
        import * as Effect from "effect/Effect"
        import { createRoot } from "react-dom/client"
        import { installAgentBridge } from "./src/web/Shell/AgentBridge.browser.ts"
        import { Button } from "@inventory/ui/components/button"
        import { ResultTakeBack } from "@inventory/catalog-web/Result/ResultTakeBack.component"
        const view = { fileName: "demo.csv", takeBack: { changed: [], changedCount: 0, removable: 2, restorable: 0 } }
        const fault = document.body.dataset.fault
        window.calls = 0
        Effect.runPromise(installAgentBridge).then(() => {
          createRoot(document.querySelector("main")).render(<>
            <Button id="next" aria-label={fault === "label" ? undefined : "Next item"}
              tabIndex={fault === "skip" ? -1 : 0}><span aria-hidden="true">→</span></Button>
            <div style={{overflow:"hidden", width: fault === "clip" ? 32 : 360, whiteSpace:"nowrap"}}>
              <ResultTakeBack view={view} ready={true} onTakeBack={() => window.calls++} />
            </div>
          </>)
        })
      `
      },
      bundle: true,
      write: false,
      jsx: "automatic",
      logLevel: "silent",
      define: { "process.env.NODE_ENV": '"development"' },
      plugins: [
        {
          name: "isolated-result",
          setup(builder) {
            builder.onLoad({ filter: /\/Import\/Imports\.atoms\.ts$/ }, () => ({
              contents:
                'import * as Atom from "effect/reactivity/Atom"; export const takeBackImport = Atom.make({waiting:false})'
            }))
            if (Str.isNonEmpty(comparison))
              builder.onLoad({ filter: /\/ResultTakeBack\.component\.tsx$/ }, () => ({
                contents: comparison,
                loader: "tsx"
              }))
          }
        }
      ]
    })
  ).pipe(
    Effect.map((result) =>
      A.join(
        A.map(result.outputFiles, (file) => file.text),
        "\n"
      )
    )
  )

declare const uiSdkAgent: ReturnType<typeof createAgent>
declare const calls: number

const measure = step("control measurement unavailable")
type Observation = { readonly value: string; readonly detail: string }

const readers: { readonly [K in Trial["name"]]: (page: Page) => Effect.Effect<Observation, CommandFailed> } = {
  Name: (page) =>
    measure(() => page.evaluate(() => uiSdkAgent.snapshot())).pipe(
      Effect.map((snapshot) => {
        const buttons = A.filter(
          snapshot,
          (entry) => entry.component === "button" && entry.label !== "Take back this import"
        )
        return {
          value: buttons.length === 1 ? (buttons[0]?.label ?? "unnamed button") : "missing or ambiguous button",
          detail: ""
        }
      })
    ),
  Tab: Effect.fn("journey.uiVerification.tab")(function* (page: Page): Effect.fn.Return<Observation, CommandFailed> {
    yield* measure(() => page.locator("main").focus())
    yield* measure(() => page.keyboard.press("Tab"))
    return yield* measure(() =>
      page.evaluate(() => {
        const active = document.activeElement
        return {
          value:
            active?.matches("button#next") === true
              ? "button#next"
              : active?.matches("button") === true
                ? "button " + active.textContent
                : (active?.tagName ?? "none"),
          detail: ""
        }
      })
    )
  }),
  Refusal: Effect.fn("journey.uiVerification.refusal")(function* (
    page: Page
  ): Effect.fn.Return<Observation, CommandFailed> {
    const press: () => ReturnType<typeof uiSdkAgent.act> = () =>
      uiSdkAgent.act({ steps: [{ ref: "Take back this import", action: "press", args: ["Take back 2 items"] }] })
    const result = yield* measure(() => page.evaluate(press))
    const count = yield* measure(() => page.evaluate(() => calls))
    return { value: (result.ok ? "success" : "refused: " + result.error?.message) + " calls=" + count, detail: "" }
  }),
  Geometry: (page) =>
    measure(() =>
      page.getByRole("button", { name: "Take back this import", exact: true }).evaluate((el) => {
        const rect = el.getBoundingClientRect()
        const hit = el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
        return {
          value: rect.width > 0 && rect.height > 0 ? (hit ? "center hit" : "center miss") : "empty bounds",
          detail: ` button=${rect.width} parent=${el.parentElement?.clientWidth} page=${document.documentElement.scrollWidth} viewport=${innerWidth}`
        }
      })
    )
}

const observe = Effect.fn("journey.uiVerification.observe")(
  function* ({
    browser,
    script,
    trial
  }: {
    readonly browser: Browser
    readonly script: string
    readonly trial: Trial
  }): Effect.fn.Return<Observation, CommandFailed, Scope.Scope> {
    const page = yield* Effect.acquireRelease(
      step("page unavailable")(() => browser.newPage({ viewport })),
      (page) => closing(() => page.close()),
      // Opening has no limit of its own, and the journey's cannot end an acquire that may not be interrupted.
      { interruptible: true }
    )
    page.setDefaultTimeout(5000)
    const mount = step("fixture failed to mount")
    yield* mount(() => page.setContent(`<body data-fault="${trial.fault}"><main tabindex="-1"></main></body>`))
    yield* mount(() => page.addScriptTag({ content: script }))
    yield* mount(() => page.locator("#next").waitFor())
    yield* step("missing bridge")(() => page.waitForFunction(() => typeof uiSdkAgent !== "undefined"))
    return yield* readers[trial.name](page).pipe(
      Effect.timeoutOrElse({
        duration: "10 seconds",
        orElse: () => Effect.fail(CommandFailed.make({ message: "control measurement timed out" }))
      })
    )
  },
  Effect.scoped,
  Effect.mapError((error) => error.message)
)

const { BrowserMissing, StepThrew } = journeyFailures({
  name: "ui-verification",
  stepMessage: () => "MISSING Chromium launch"
})
const play = Effect.gen(function* () {
  const journey = yield* Journey
  const executable = yield* journey.browser
  const browser = yield* journey.launched(executable)
  const fs = yield* FileSystem.FileSystem
  yield* Console.log(`Chromium ${browser.version()} 390 × 844`)
  const normal = yield* bundle("")
  const result = yield* compareControls((trial) =>
    trial.fault === "marker"
      ? fs
          .readFileString(
            fileURLToPath(
              new URL("../../../../../../packages/catalog/web/src/Result/ResultTakeBack.component.tsx", import.meta.url)
            )
          )
          .pipe(
            Effect.map(Str.replace(/data-agent-confirm="[^"]+"/, "")),
            Effect.flatMap(bundle),
            Effect.mapError(() => "marker comparison bundle unavailable"),
            Effect.flatMap((source) => observe({ browser, script: source, trial }))
          )
      : observe({ browser, script: normal, trial })
  )
  for (const row of result.rows) {
    yield* Console.log(
      `${row.required ? "required" : "advisory"} ${row.name} ${row.fault} ${row.verdict} expected=${row.expected} observed=${row.observed} ${Duration.toMillis(row.duration)}ms`
    )
  }
  yield* Console.log(
    `Required: ${result.required ? "PASS" : "FAIL"}\nAdvisory geometry: ${result.advisory ? "PASS" : "CHECK ABOVE"}`
  )
  if (!result.required) return yield* CheckFailed.make({})
})
const verify = withinLimit({ name: "ui-verification", play }).pipe(Effect.catchTags({ BrowserMissing, StepThrew }))

/**
 * Verify expected controls, keyboard access and agent policy, with advisory geometry.
 *
 * @category commands
 */
export const uiVerificationCommand = Command.make("ui-verification", {}, () => verify).pipe(
  Command.withDescription(
    "Run clean, faulty and restored kit and Result examples with Chromium (CHROME_PATH). Names, Tab and refusal are required. Geometry is advisory. FAIL means a mismatch, MISSING means no evidence."
  ),
  example({ does: "Checks paired controls without a server or inventory writes" })
)
