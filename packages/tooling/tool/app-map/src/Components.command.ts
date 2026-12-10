/**
 * `map components`: in one guarded, recorded session, shoot every component, variant and state the target's component
 * rules name, and read the design tokens their computed styles hold.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { examplesAt } from "@beep/cli-help/Mount"
import { withStatics } from "@beep/schema/SchemaUtils"

import { installCaptureHttp } from "./CaptureHttp.task.ts"
import { captureSession } from "./CaptureSession.task.ts"
import { installCaptureSocket } from "./CaptureSocket.task.ts"
import { ComponentPage } from "./ComponentPage.service.ts"
import { walkRoutes } from "./Components.rules.ts"
import type { ComponentsError } from "./Components.schema.ts"
import { ComponentsReport } from "./Components.schema.ts"
import { readComponents } from "./Components.task.ts"
import { externalDirectory } from "./RawFolder.task.ts"
import type { RecordJournalError } from "./RecordJournal.service.ts"
import { Target } from "./Target.schema.ts"
import { readTokens } from "./Tokens.rules.ts"
import { DesignTokens } from "./Tokens.schema.ts"

const { example } = examplesAt("bun run beep map")

const receipt = S.fromJsonString(
  S.Struct({
    components: S.NonEmptyString,
    tokens: S.NonEmptyString,
    entries: S.Int,
    missed: S.Int,
    skipped: S.Int,
    fibers: S.Struct({ elements: S.Int, withFiber: S.Int, readable: S.Int })
  })
).pipe(withStatics((codec) => ({ encodeEffect: S.encodeEffect(codec) })))

/** Shoot a target app's components, variants and states inside a guarded, recorded session.
 * @category programs
 */
export const componentsCommand = Command.make(
  "components",
  {
    target: Flag.String("target").pipe(Flag.withDescription("Path to the target JSON file")),
    routes: Flag.String("route").pipe(
      Flag.withDescription(
        "A path of the app to walk, on the landing page's origin; repeat for more. Absent, the landing page"
      ),
      Flag.atLeast(0)
    ),
    headless: Flag.Boolean("headless").pipe(
      Flag.withDescription(
        "Run without a visible browser; the target's landing must come up signed in by itself. With a window, keep the system pointer off it, or a hover is not shown"
      ),
      Flag.withDefault(false)
    ),
    resume: Flag.String("resume").pipe(
      Flag.withDescription(
        "Start from the browser profile an earlier run of this target left, named by its run folder (run-AbC123), and the session it holds"
      ),
      Flag.optional
    )
  },
  Effect.fn("Map.componentsCommand")(function* ({
    target,
    routes,
    headless,
    resume
  }): Effect.fn.Return<
    void,
    string | ReadonlyArray<string> | PlatformError.PlatformError | RecordJournalError | S.SchemaError | ComponentsError,
    FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
  > {
    const fs = yield* FileSystem.FileSystem
    const paths = yield* Path.Path
    const config = yield* fs.readFileString(target)
    const policy = yield* S.decodeEffect(S.fromJsonString(Target))(config).pipe(
      Effect.mapError(() => "Invalid target file.")
    )
    if (A.isReadonlyArrayEmpty(policy.components))
      return yield* Effect.fail("The target names no component rule; add one to its components.")
    const session = policy.capture.session
    if (session === undefined) return yield* Effect.fail("Configure the target's capture.session landing check.")
    const landing = new URL(session.landingUrl)
    const walk = walkRoutes({ routes, landing })
    const targetDirectory = paths.dirname(paths.resolve(target))
    const map = yield* externalDirectory({ raw: policy.folders.map, targetDirectory })
    yield* captureSession({
      target: policy,
      targetDirectory,
      headless,
      resume: O.getOrUndefined(resume),
      install: (input) => installCaptureHttp(input).pipe(Effect.andThen(installCaptureSocket(input))),
      finish: Effect.fnUntraced(function* ({
        page,
        pace,
        directory
      }): Effect.fn.Return<
        void,
        ComponentsError | S.SchemaError | PlatformError.PlatformError,
        FileSystem.FileSystem | Path.Path
      > {
        const report = yield* readComponents({
          target: policy,
          routes: walk,
          shots: paths.join(directory, "components")
        }).pipe(
          Effect.provideService(
            ComponentPage,
            ComponentPage.make({ browser: ComponentPage.fromPage(page), pace, target: policy, origin: landing.origin })
          )
        )
        const run = paths.basename(directory)
        const reportFile = paths.join(map, `components-${run}.json`)
        const tokensFile = paths.join(map, `tokens-${run}.json`)
        const reportText = yield* S.encodeEffect(S.fromJsonString(ComponentsReport))(report)
        const tokensText = yield* S.encodeEffect(S.fromJsonString(DesignTokens))(readTokens(report.entries))
        yield* fs.writeFileString(reportFile, reportText, { flag: "wx", mode: 0o600 })
        yield* fs.writeFileString(tokensFile, tokensText, { flag: "wx", mode: 0o600 })
        const printed = yield* receipt.encodeEffect({
          components: reportFile,
          tokens: tokensFile,
          entries: report.entries.length,
          missed: report.missed.length,
          skipped: report.skipped.length,
          fibers: report.fibers
        })
        yield* Console.log(printed)
      })
    })
  })
).pipe(
  Command.withDescription(
    "Shoot each component, variant and state the target's component rules name, with hover and focus forced, inside a guarded, recorded session. Screenshots stay in the run's raw folder; the report (each entry with its screenshot's path and hash) and the design tokens read from the computed styles go to the target's map folder."
  ),
  example({
    words: "--target packages/tooling/tool/app-map/targets/inventory-preview.json --headless",
    does: "Shoots the own app's landing page on the local preview and prints where the report and tokens went"
  }),
  example({
    words: "--target <file> --route / --route /items",
    does: "Walks two routes after the person signs in"
  })
)
