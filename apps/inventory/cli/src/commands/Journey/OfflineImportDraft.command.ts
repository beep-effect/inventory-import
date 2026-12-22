/**
 * A local, synthetic rehearsal. Build the production bundles, launch a private Alchemy process and keep
 * screen, committed history, network and D1 observations after the disposable profiles have closed.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { Page } from "playwright-core"

import * as Utf8 from "@beep/text/Utf8"

import { App } from "../../App.service.ts"
import { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { identity } from "../Build/Identity.command.ts"
import { beginEvidence, publishEvidence } from "./Evidence.task.ts"
import type { StepThrew } from "./Journey.errors.ts"
import { JourneyFailed } from "./Journey.errors.ts"
import { Journey, journeyFailures } from "./Journey.service.ts"
import { accessCases, privateIndex } from "./OfflineAccess.task.ts"
import { offlineApp } from "./OfflineApp.task.ts"
import type { Profile } from "./OfflineBrowser.task.ts"
import { offlineProfile } from "./OfflineBrowser.task.ts"
import { cleanupCases } from "./OfflineCleanup.task.ts"
import { ensure, stateOf, verifyEdit } from "./OfflineProbe.task.ts"
import { disconnected, fullDisk, matchManually, reconnect, saveEdit, takeOver } from "./OfflineRecovery.task.ts"
import type { Rehearsal } from "./OfflineScreens.task.ts"
import { cold, edit, prepare, press, reviewed, screen, selectFile, visible } from "./OfflineScreens.task.ts"
import { upgradeCases } from "./OfflineUpgrade.task.ts"
import { step } from "./Sample.task.ts"

const name = "offline-import-draft"
const member = "Dana Whitfield"
const upload = "Choose a synthetic CSV"
const review = "Provisional totals"
const original = { value: "3845", pending: 1 }
const edited = { value: "3846", pending: 2 }

// Cloudflare cleans its output relative to the Vite root. Use a unique sibling of the
// evidence directory at the same depth as the app so workspace imports still resolve.
const buildRoot = Effect.gen(function* () {
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const root = yield* fs
    .makeTempDirectoryScoped({
      directory: app.file("../../.scratch"),
      prefix: "offline-build-"
    })
    .pipe(JourneyFailed.mapError())
  // The preview bundler follows every project reference, including test and CLI configs.
  const projects = yield* fs.glob("tsconfig*.json", { root: app.dir }).pipe(JourneyFailed.mapError())
  yield* fs.makeDirectory(root + "/cli").pipe(JourneyFailed.mapError())
  for (const file of [
    "src",
    "public",
    "index.html",
    "cloudflare.config.ts",
    "vite.config.ts",
    "package.json",
    "cli/tsconfig.json",
    ...projects
  ]) {
    yield* fs.copy(app.file(file), root + "/" + file).pipe(JourneyFailed.mapError())
  }
  return root
})

const build = Effect.gen(function* () {
  const app = yield* App
  const vite = yield* app.installed("vite/bin/vite.js")
  const code = yield* app.attach({
    command: "node",
    args: [vite, "build", "--mode", "offline-rehearsal"],
    env: { WRANGLER_SEND_METRICS: "false", INVENTORY_OFFLINE_MIGRATIONS: "trial" }
  })
  if (code !== 0) return yield* CommandFailed.make({ message: "Could not build the isolated offline rehearsal." })
  yield* identity()
})

const automaticMatch = (run: Rehearsal) =>
  Effect.fnUntraced(function* ({
    page,
    csv
  }: {
    readonly page: Page
    readonly csv: string
  }): Effect.fn.Return<
    Effect.Success<ReturnType<typeof stateOf>>["record"],
    StepThrew | JourneyFailed,
    FileSystem.FileSystem
  > {
    const fs = yield* FileSystem.FileSystem
    const { folder, clean } = run
    const picture = screen(run)
    // A same-size CSV with the sample's name but a changed cell must leave no saved file.
    const changed = folder + "/items_clean.csv"
    yield* fs.writeFileString(changed, Str.replace("SHH-9574", "SHH-9575")(csv)).pipe(JourneyFailed.mapError())
    yield* selectFile(page)(changed)
    yield* visible(page)("This rehearsal only accepts the clean sample.")
    const { entries } = yield* privateIndex(page)
    yield* ensure("A file outside the rehearsal was kept.")(
      entries.length === 1 && A.every(entries, (row) => O.isNone(row.file))
    )
    yield* picture(page)("02-refused-file")
    yield* selectFile(page)(clean)
    yield* reviewed(page)({ value: "3845", pending: 0 })
    const auto = yield* stateOf(page)
    yield* ensure("Automatic matching left missing columns or generated a manual press.")(
      auto.draft.reviewing && A.isReadonlyArrayEmpty(auto.record.missing) && A.isReadonlyArrayEmpty(auto.record.pending)
    )
    yield* picture(page)("03-automatic-review")
    return auto.record
  })

const unprepared = (run: Rehearsal) =>
  Effect.fnUntraced(function* (
    profile: Profile
  ): Effect.fn.Return<
    { readonly disconnectedNavigation: boolean; readonly visibleRows: number },
    JourneyFailed | StepThrew,
    Scope.Scope
  > {
    const session = yield* profile.open(true)
    const disconnectedNavigation = yield* session.navigate.pipe(
      Effect.match({
        onFailure: ({ thrown }) =>
          thrown instanceof Error && Str.includes(thrown.message, "net::ERR_INTERNET_DISCONNECTED"),
        onSuccess: () => false
      })
    )
    const visibleRows = yield* step(() => session.page.getByRole("row").count())
    yield* ensure("An unprepared profile did not fail with Chromium's disconnected navigation.")(
      disconnectedNavigation && visibleRows === 0
    )
    yield* screen(run)(session.page)("00-unprepared")
    yield* session.close
    yield* run.mark("Unprepared cold navigation refused")
    return { disconnectedNavigation, visibleRows }
  })

const play = Effect.gen(function* () {
  const executablePath = yield* (yield* Journey).browser
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const folder = app.file("../../.scratch/shots", name, "run-" + SecureRandom.uuidV4Unsafe())
  yield* fs.makeDirectory(folder, { recursive: true }).pipe(JourneyFailed.mapError())
  yield* Console.log("Evidence in " + folder)
  const checkpoint = yield* beginEvidence(folder)
  const mark = (name: string) => checkpoint(name).pipe(Effect.andThen(Console.log(name)))
  const clean = app.file("public/samples/items_clean.csv")
  const renamed = folder + "/manual.csv"
  const csv = yield* fs.readFileString(clean).pipe(JourneyFailed.mapError())
  yield* ensure("The control file no longer starts with the expected SKU heading.")(Str.startsWith("sku,")(csv))
  const manual = Str.replace(/^sku,/, "Bin X7,")(csv)
  yield* fs.writeFileString(renamed, manual).pipe(JourneyFailed.mapError())
  const root = yield* buildRoot
  const rehearsal = yield* Layer.build(App.inFolder(root))
  yield* build.pipe(Effect.provideContext(rehearsal))
  yield* mark("Built the local application and checked its sign-in boundary")
  const { origin, counts } = yield* offlineApp.pipe(Effect.provideContext(rehearsal))
  yield* mark("The isolated preview announced its assigned port")
  const run = { origin, folder, mark, clean, renamed }
  const picture = screen(run)
  const open = disconnected(run)
  const freshProfile = offlineProfile({ origin, executablePath })
  const control = yield* freshProfile
  const firstLaunch = yield* unprepared(run)(control)
  const first = yield* control.open(false)
  const controlGrant = yield* prepare(run)({ page: first.page, member, name: "01-control", testMissingAsset: true })
  yield* first.close
  const automatic = yield* open(control)
  const automaticCold = yield* cold(automatic)(upload)
  yield* picture(automatic.page)("02-upload")
  const before = yield* counts
  yield* control.start
  const automaticRecord = yield* automaticMatch(run)({ page: automatic.page, csv })
  const automaticTraffic = yield* reconnect(automatic)({ profile: control })
  yield* automatic.close
  const middle = yield* counts
  yield* ensure("The automatic control changed shared inventory records.")(Eq.equals(before, middle))

  const profile = yield* freshProfile
  const online = yield* profile.open(false)
  const grant = yield* prepare(run)({ page: online.page, member, name: "10-manual" })
  yield* online.close
  const chosen = yield* open(profile)
  const manualCold = yield* cold(chosen)(upload)
  yield* picture(chosen.page)("11-upload")
  const atUpload = yield* chosen.memory
  yield* profile.start
  yield* matchManually(run)(chosen.page)
  const saveMs = yield* saveEdit(run)(chosen.page)
  const atReview = yield* chosen.memory
  const initial = yield* stateOf(chosen.page)
  yield* chosen.close
  const second = yield* open(profile)
  const restoredCold = yield* cold(second)(review)
  yield* reviewed(second.page)(edited)
  const atReopen = yield* second.memory
  yield* verifyEdit(second.page)
  const restored = yield* stateOf(second.page)
  yield* ensure("The acknowledged mapping or edit changed after a cold restart.")(
    restored.owner.owner !== initial.owner.owner && Eq.equals(initial.record, restored.record)
  )
  yield* picture(second.page)("16-reopened")
  const survivor = yield* takeOver(run)(second)
  const recovered = yield* stateOf(survivor)
  yield* fullDisk(run)(survivor)
  yield* second.close
  const third = yield* open(profile)
  yield* cold(third)(review)
  yield* reviewed(third.page)(edited)
  yield* ensure("The failed save modified the durable history.")(
    Eq.equals((yield* stateOf(third.page)).record, initial.record)
  )
  yield* press(third.page)("Undo")
  yield* reviewed(third.page)(original)
  const undone = yield* stateOf(third.page)
  yield* ensure("Undo must cancel only the last unsent edit.")(
    Eq.equals(undone.record.pending, A.take(initial.record.pending, 1)) &&
      Eq.equals(undone.record.redo, A.drop(initial.record.pending, 1))
  )
  yield* picture(third.page)("20-undo")
  yield* mark("Undo retained the mapped SKU")
  yield* third.close
  const fourth = yield* open(profile)
  const undoCold = yield* cold(fourth)(review)
  yield* reviewed(fourth.page)(original)
  const persisted = yield* stateOf(fourth.page)
  yield* ensure("The redo list did not survive restart.")(Eq.equals(undone.record, persisted.record))
  yield* press(fourth.page)("Redo")
  yield* reviewed(fourth.page)(edited)
  yield* verifyEdit(fourth.page)
  const redone = yield* stateOf(fourth.page)
  yield* ensure("Redo replaced the original action identity.")(Eq.equals(initial.record.pending, redone.record.pending))
  yield* picture(fourth.page)("21-redo")
  yield* press(fourth.page)("Undo")
  yield* reviewed(fourth.page)(original)
  yield* edit(fourth.page)("3847")
  yield* reviewed(fourth.page)({ value: "3847", pending: 2 })
  const branch = yield* stateOf(fourth.page)
  yield* ensure("A new edit must end Redo.")(
    A.isReadonlyArrayEmpty(branch.record.redo) &&
      !Eq.equals(branch.record.pending, redone.record.pending) &&
      (yield* step(() => fourth.page.getByRole("button", { name: "Redo", exact: true }).isDisabled()))
  )
  yield* picture(fourth.page)("22-new-branch")
  const manualTraffic = yield* reconnect(fourth)({ profile, rejected: run })
  yield* picture(fourth.page)("23-reconnected")
  yield* fourth.close
  const migrations = yield* upgradeCases(run)({ profile, prior: branch.record })
  const finalTraffic = yield* profile.counts
  yield* ensure("Database recovery sent data or attempted an online check.")(
    finalTraffic.access === 1 && finalTraffic.unexpected === 0 && finalTraffic.sockets === 0
  )
  const after = yield* counts
  yield* ensure("The rehearsal changed shared drafts, chunks, items or activity.")(Eq.equals(before, after))

  const editor = yield* freshProfile
  const admin = yield* freshProfile
  const access = yield* accessCases(run)({ editor, admin })
  const household = yield* freshProfile
  const cleanup = yield* cleanupCases(run)(household)
  const record = {
    verdict: "PASS",
    access,
    cleanup,
    migrations,
    chromium: chosen.version,
    profiles:
      "Fresh persistent Chromium profiles. HTTP cache cleared and network disabled before each cold navigation.",
    unprepared: firstLaunch,
    bytes: { clean: Utf8.byteLength(csv), manual: Utf8.byteLength(manual) },
    preparation: { controlGrant, grant },
    cold: { automaticCold, manualCold, restoredCold, undoCold },
    saveMs,
    memory: {
      atUpload,
      atReview,
      atReopen,
      method:
        "Linux renderer RSS sum at each step includes workers and may count shared pages twice. Peak is the largest VmHWM among live renderers at that step. Origin usage is a browser estimate.",
      growthBytes: atReview.originUsageBytes - atUpload.originUsageBytes
    },
    traffic: { automaticTraffic, manualTraffic, finalTraffic },
    shared: { before, middle, after },
    private: {
      automatic: automaticRecord,
      initial: initial.record,
      restored: restored.record,
      recovered: recovered.record,
      undone: undone.record,
      persisted: persisted.record,
      redone: redone.record,
      branch: branch.record
    }
  }
  const json = Formatter.formatJson(record, { space: 2 })
  const report = A.join(
    [
      "Private CSV rehearsal in Chromium " + record.chromium,
      "25 rows matched automatically and manually. SKU came from A, Bin X7.",
      "SHH-9574 reopened at 3846. The interrupted 3999, duplicate key and full origin preserved the last save.",
      "Undo, cold restart, Redo and a new branch kept their ordered actions.",
      "Rejected upgrade rolled back. A corrected migration ran once and a stale build was refused.",
      "Clock, expiry, viewer, removal, sign-out and interrupted cleanup respected the private scope.",
      "No upload, mapping, edit, Confirm or socket traffic. One permission recheck per import profile.",
      "Shared drafts, uploads, chunks, items and activity unchanged.",
      "Cold Upload " + manualCold.readyMs + " ms. Cold Review " + restoredCold.readyMs + " ms. Edit " + saveMs + " ms.",
      "Renderer RSS at Upload " + atUpload.rendererRssKiB + " KiB and Review " + atReview.rendererRssKiB + " KiB.",
      "Largest live renderer peak by Review " +
        atReview.largestRendererPeakKiB +
        " KiB. Estimated origin growth since Upload " +
        record.memory.growthBytes +
        " bytes.",
      record.memory.method
    ],
    "\n"
  )
  yield* publishEvidence({ folder, json, report })
  yield* Console.log("PASS  " + report)
})

/**
 * Build and prove the isolated local CSV flow without publishing the file.
 *
 * @category commands
 */
export const offlineImportDraftCommand = Command.make(name, {}, () => {
  const { BrowserMissing, StepThrew, JourneyFailed } = journeyFailures({
    name,
    stepMessage: () => "A local browser step failed. See the last recorded checkpoint."
  })
  return play.pipe(Effect.scoped, Effect.catchTags({ BrowserMissing, StepThrew, JourneyFailed }))
}).pipe(
  Command.withDescription("Reopen a synthetic inventory CSV offline and verify the private edit history"),
  example({
    words: "",
    does: "Builds the isolated local app, reopens fresh Chromium profiles and records the rehearsal"
  })
)
