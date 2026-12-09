/**
 * `map record`: open the guarded browser headed and paused in Playwright's inspector, so a person or an agent
 * records a flow under the target's guard and lock. The trace and the refusals stay in the run's folder outside
 * every repository.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { examplesAt } from "@beep/cli-help/Mount"

import { Decision } from "./Guard.rules.ts"
import { GuardRequest } from "./Guard.schema.ts"
import { openOwnedBrowser, pinDisplay, recordSettings } from "./OwnedBrowser.task.ts"
import { makeRawFolder } from "./RawFolder.task.ts"
import type { Refused } from "./ReadGuard.task.ts"
import { installReadGuard } from "./ReadGuard.task.ts"
import { guard } from "./RequestGuard.rules.ts"
import { RecordList } from "./Target.schema.ts"
import { readTarget } from "./TargetFile.task.ts"
import { $I } from "./internal/identity.ts"

const { example } = examplesAt("bun run beep map")

/**
 * One request the guard refused during a recording
 *
 * @category models
 */
class RecordedRefusal extends S.Opaque<RecordedRefusal, { readonly brand: unique symbol }>()(
  S.Struct({ method: S.String, url: S.String, reason: S.String }).pipe(
    $I.annotate("RecordedRefusal", { description: "One request the guard refused during a recording" })
  )
) {}
declare namespace RecordedRefusal {
  export interface Encoded {
    readonly method: string
    readonly url: string
    readonly reason: string
  }
}

const refusalsJson = RecordedRefusal.pipe(
  S.Array,
  S.annotate({ description: "The requests the guard refused during a recording" }),
  S.fromJsonString
)

/**
 * Open the guarded browser headed at a start address and pause it in Playwright's inspector.
 *
 * **Details**
 *
 * The browser opens on the hidden X display `APP_MAP_HIDDEN_DISPLAY` names, and so does the inspector: Playwright
 * launches it with this process's own environment, so the run pins this process's display to the hidden one
 * (`recordSettings`, `pinDisplay`) before the browser launches, and puts it back when the run ends. A run whose
 * display is not named or not proven hidden is refused before anything opens. `inspectorOnScreen`, which
 * `--sign-in-on-screen` sets, opens the inspector on the person's own screen instead; the browser stays hidden.
 *
 * @category programs
 */
export const recordFlow = Effect.fn("Map.recordFlow")(function* (input: {
  readonly target: string
  readonly url: string
  readonly inspectorOnScreen?: boolean
}): Effect.fn.Return<
  string,
  string | ReadonlyArray<string> | PlatformError.PlatformError | S.SchemaError,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const { target, targetDirectory } = yield* readTarget(input.target)
  const start = guard({
    target,
    records: RecordList.make({ target: target.id, entries: [] }),
    req: GuardRequest.make({ url: input.url, method: "GET", headers: {}, socket: false, apiRequestsLastMinute: 0 })
  })
  if (!Decision.guards.Pass(start)) return yield* Effect.fail("The start address is outside the target's policy.")
  // The inspector is a second browser started from this process's environment: it opens where that names, so the
  // display is pinned before anything opens. Both displays are read from the session first: read after the pin, the
  // hidden display would be the session's own, and the browser's launch would be refused.
  const displays = yield* recordSettings({ onScreen: input.inspectorOnScreen ?? false })
  yield* pinDisplay({ env: process.env, to: displays.inspector })
  const raw = yield* makeRawFolder({ raw: target.folders.raw, targetDirectory })
  const context = yield* openOwnedBrowser({
    lock: target.folders.lock,
    raw,
    targetDirectory,
    offline: true,
    headless: false,
    display: displays.browser
  })
  const refusals: Array<Refused> = []
  yield* installReadGuard({
    context,
    target,
    onRefusal: (refused) => {
      refusals.push(refused)
    }
  })
  yield* Effect.tryPromise({
    try: () => context.setOffline(false),
    catch: () => "Could not enable the guarded browser"
  })
  yield* Effect.tryPromise({
    try: () => context.tracing.start({ screenshots: true, snapshots: true, sources: false }),
    catch: () => "Could not start the trace"
  })
  // The guard replaced the owned browser's startup page with a blank page it holds: record in that one.
  const page = yield* A.match(context.pages(), {
    onEmpty: () => Effect.tryPromise({ try: () => context.newPage(), catch: () => "Could not open a page" }),
    onNonEmpty: (pages) => Effect.succeed(A.headNonEmpty(pages))
  })
  yield* Effect.tryPromise({
    try: () => page.goto(input.url, { waitUntil: "domcontentloaded", timeout: 30000 }),
    catch: () => "The start address could not be opened"
  })
  yield* Console.error(
    "Record in the inspector (its Record button writes the flow as a spec). Resume or close the browser to finish."
  )
  yield* Effect.tryPromise({ try: () => page.pause(), catch: () => "The browser closed" }).pipe(
    Effect.ignore({ log: "Debug", message: "The browser was closed instead of resumed" })
  )
  const trace = paths.join(raw, "trace.zip")
  yield* Effect.tryPromise({
    try: () => context.tracing.stop({ path: trace }),
    catch: () => "The trace was lost with the browser"
  }).pipe(Effect.ignore({ log: "Warn", message: "The trace was not saved: the browser closed before it stopped" }))
  const refusalsText = yield* S.encodeEffect(refusalsJson)(A.map(refusals, (refused) => RecordedRefusal.make(refused)))
  yield* fs.writeFileString(paths.join(raw, "refusals.json"), refusalsText, { mode: 0o600 })
  yield* Console.error(
    A.isReadonlyArrayNonEmpty(refusals)
      ? refusals.length + " requests refused by the guard; see refusals.json"
      : "No request was refused"
  )
  return raw
})

/**
 * Record a flow in the guarded browser.
 *
 * @category programs
 */
export const recordCommand = Command.make(
  "record",
  {
    target: Flag.String("target").pipe(Flag.withDescription("Path to the target JSON file")),
    url: Flag.String("url").pipe(Flag.withDescription("The address the browser opens at; it must pass the guard")),
    signInOnScreen: Flag.Boolean("sign-in-on-screen").pipe(
      Flag.withDescription(
        "Open Playwright's inspector on your own screen; without it the inspector opens on the hidden X display APP_MAP_HIDDEN_DISPLAY names. The guarded browser stays on the hidden display either way"
      )
    )
  },
  Effect.fn("Map.recordCommand")(function* ({
    target,
    url,
    signInOnScreen
  }): Effect.fn.Return<
    void,
    string | ReadonlyArray<string> | PlatformError.PlatformError | S.SchemaError,
    FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
  > {
    const raw = yield* recordFlow({ target, url, inspectorOnScreen: signInOnScreen })
    yield* Console.log(raw)
  }, Effect.scoped)
).pipe(
  Command.withDescription(
    "Open the guarded browser headed and paused in Playwright's inspector to record a flow, with the target's lock held. The browser and the inspector open on the hidden X display APP_MAP_HIDDEN_DISPLAY names; --sign-in-on-screen puts the inspector on your screen. Prints the run's folder, which holds the trace and the refusals."
  ),
  example({
    words: "--target packages/tooling/tool/app-map/targets/inventory.json --url http://localhost:5173/",
    does: "Opens the own app paused in the inspector, ready to record"
  })
)
