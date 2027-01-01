/**
 * Imports the messy sample on an already running local app as a person does: the first screen's "Use the sample file",
 * the Review, the confirm and the Result step. It reads the counts each step shows, keeps a screenshot of each step and
 * a record of what it read in the evidence folder, and fails when the Result step disagrees with what was confirmed or
 * its counts do not add up to the rows read from the file.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { BrowserContext, Page } from "playwright-core"

import { App } from "../../App.service.ts"
import { CommandFailed } from "../../Cli.errors.ts"
import { examples } from "../../Door.data.ts"
import { accessRoute } from "./AccessRoute.task.ts"
import type { Checkpoint } from "./Evidence.task.ts"
import { beginEvidence, captureFailure, shownDialog } from "./Evidence.task.ts"
import type { Seen } from "./ImportSample.rules.ts"
import {
  countsOf,
  differWords,
  differences,
  firstNumber,
  passedLine,
  recordJson,
  reviewRefusal,
  sampleFile,
  seenLines,
  spaced
} from "./ImportSample.rules.ts"
import type { BrowserMissing, StepThrew } from "./Journey.errors.ts"
import { JourneyFailed } from "./Journey.errors.ts"
import { Journey } from "./Journey.service.ts"
import { baselineOn, itemsLine, step, stepLimit, writeSample } from "./Sample.task.ts"
import { noBrowser } from "./TwoReviewers.rules.ts"

/**
 * A screenshot of the whole page, written to the evidence folder under `name`.
 *
 * @category constructors
 */
export const shot = (input: { readonly page: Page; readonly folder: string; readonly name: string }) =>
  step(() => input.page.screenshot({ path: `${input.folder}/${input.name}`, fullPage: true })).pipe(Effect.asVoid)

/**
 * The import played from the first screen to the Result step, reading each step's counts.
 *
 * @category programs
 */
export const play = Effect.fn("journey.importSample.play")(function* (input: {
  readonly page: Page
  readonly origin: string
  readonly folder: string
  readonly mark: Checkpoint
  readonly problems: MutableRef.MutableRef<ReadonlyArray<string>>
  readonly upload?: {
    readonly expected: number
    readonly path: string
    readonly name: string
    readonly beforeConfirm: () => Effect.Effect<void, JourneyFailed>
  }
}): Effect.fn.Return<Seen, StepThrew | JourneyFailed> {
  const { page, folder } = input
  yield* step(() => page.goto(input.origin))
  yield* step(() => page.getByText(sampleFile.firstScreen).first().waitFor({ timeout: stepLimit }))
  yield* shot({ page, folder, name: "01-first-screen.png" })
  yield* input.mark("First screen")

  const upload = input.upload
  const resultTitle = upload === undefined ? sampleFile.result : `Imported ${upload.name}`
  if (upload === undefined) {
    yield* step(() => page.getByRole("button", { name: sampleFile.use, exact: true }).click())
  } else {
    yield* step(() => page.locator("input[type=file]").first().setInputFiles(upload.path))
  }
  const readLine = page.getByText(/\d[\d,]* rows? read/).first()
  yield* step(() => readLine.waitFor({ timeout: stepLimit }))
  const readText = yield* step(() => readLine.innerText()).pipe(Effect.map(spaced))
  const review = yield* step(() =>
    page.getByRole("group", { name: "Show", exact: true }).getByRole("button").allInnerTexts()
  ).pipe(Effect.map(countsOf))
  yield* shot({ page, folder, name: "02-review.png" })
  yield* input.mark("Review")
  const nothing = reviewRefusal({ review, expected: upload?.expected })
  if (O.isSome(nothing)) return yield* JourneyFailed.make({ message: nothing.value })

  yield* step(() =>
    page
      .getByRole("button", { name: /^Import \d[\d,]*/ })
      .first()
      .click()
  )
  const dialog = page.getByRole("alertdialog")
  const confirm = dialog.getByRole("button", { name: /^Import \d[\d,]* items?$/ })
  yield* step(() => confirm.waitFor({ timeout: stepLimit }))
  const confirmWords = yield* step(() => confirm.innerText()).pipe(Effect.map(spaced))
  yield* shownDialog(page)
  yield* shot({ page, folder, name: "03-confirm.png" })
  yield* input.mark("Confirmation dialog")
  if (upload !== undefined) {
    if (!O.contains(firstNumber(confirmWords), upload.expected))
      return yield* JourneyFailed.make({
        message: `Expected ${upload.expected} new items for the isolated sample. The dialog said "${confirmWords}". No items were confirmed.`
      })
    yield* upload.beforeConfirm()
  }
  yield* step(() => confirm.click())
  yield* input.mark("Import confirmation submitted")

  // Confirmation waits for both the write and the Result screen's readback of the stored rows.
  yield* step(() => page.getByRole("heading", { name: resultTitle, exact: true }).waitFor({ timeout: 2 * stepLimit }))
  const resultLine = yield* step(() =>
    page.getByRole("heading", { name: resultTitle }).locator("xpath=..").innerText()
  ).pipe(Effect.map(spaced))
  const result = yield* step(() =>
    page.getByRole("group", { name: "Rows to show" }).getByRole("button").allInnerTexts()
  ).pipe(Effect.map(countsOf))
  yield* shot({ page, folder, name: "04-result.png" })
  yield* input.mark("Import result")
  return {
    readLine: readText,
    rowsRead: firstNumber(readText),
    review,
    confirmWords,
    confirmed: firstNumber(confirmWords),
    resultLine,
    result,
    problems: MutableRef.get(input.problems)
  }
})

/**
 * What a journey needs to pass a pull request's preview: the agents' Cloudflare Access service token, sent as two
 * headers to the preview's own address only, and the password every preview's test accounts take.
 *
 * @category models
 */
export interface PreviewGate {
  readonly clientId: Redacted.Redacted<string>
  readonly clientSecret: Redacted.Redacted<string>
  readonly password: Redacted.Redacted<string>
}

/**
 * The account a journey signs in as on a preview, one of the test accounts every stage but production holds.
 *
 * @category constants
 */
export const previewAccount = "dana@example-works.test"

/**
 * The gate read from the environment, as `op run` gives it from the infra package's references of the owner.
 *
 * @category constructors
 */
export const previewGate: Effect.Effect<PreviewGate, CommandFailed> = Config.all({
  clientId: Config.Redacted("PREVIEW_AGENT_CLIENT_ID"),
  clientSecret: Config.Redacted("PREVIEW_AGENT_CLIENT_SECRET"),
  password: Config.Redacted("PREVIEW_TEST_ACCOUNT_PASSWORD")
}).pipe(
  Effect.mapError(() =>
    CommandFailed.make({
      message:
        "--preview needs PREVIEW_AGENT_CLIENT_ID, PREVIEW_AGENT_CLIENT_SECRET and PREVIEW_TEST_ACCOUNT_PASSWORD: run it under op run --env-file packages/infra/env/op.env.local"
    })
  )
)

/**
 * Only the inventory website Worker of a pull request can receive preview credentials.
 *
 * @category predicates
 */
export const isPreviewOrigin = (url: URL): boolean =>
  url.protocol === "https:" &&
  Str.isEmpty(url.username) &&
  Str.isEmpty(url.password) &&
  /^https:\/\/inventory-website-pr-[1-9][0-9]*-[a-z0-9]{16}\.elpresidank\.workers\.dev$/.test(url.origin)

/**
 * Validate the destination before reading either secret. Local journeys need neither.
 *
 * @category constructors
 */
export const gateOf = (input: {
  readonly preview: boolean
  readonly origin: URL
}): Effect.Effect<O.Option<PreviewGate>, CommandFailed> => {
  if (!input.preview) return Effect.succeedNone
  if (isPreviewOrigin(input.origin)) return Effect.asSome(previewGate)
  return Effect.fail(
    CommandFailed.make({
      message: "--preview requires the HTTPS origin of an inventory pull request preview on elpresidank.workers.dev"
    })
  )
}

/**
 * The two headers Cloudflare Access reads a service token from.
 *
 * @category constructors
 */
export const accessHeaders = (gate: PreviewGate): R.ReadonlyRecord<string, string> => ({
  "cf-access-client-id": Redacted.value(gate.clientId),
  "cf-access-client-secret": Redacted.value(gate.clientSecret)
})

/**
 * The preview passed: every request the pages send to its own address carries the token (and no other host sees it),
 * and the first page signs in as `previewAccount` with the previews' password.
 */
const gated = Effect.fn("journey.gated")(function* (input: {
  readonly pages: BrowserContext
  readonly page: Page
  readonly origin: string
  readonly folder: string
  readonly gate: PreviewGate
}): Effect.fn.Return<void, StepThrew> {
  const { page } = input
  const headers = accessHeaders(input.gate)
  yield* accessRoute({ pages: input.pages, origin: input.origin, headers })
  yield* step(() => page.goto(input.origin))
  const signIn = page.getByRole("button", { name: /^Sign in( Last used)?$/ })
  yield* step(() => signIn.waitFor({ timeout: stepLimit }))
  yield* step(() => page.getByLabel("Email or username", { exact: true }).fill(previewAccount))
  const password = page.getByLabel("Password", { exact: true })
  yield* step(() => password.fill(Redacted.value(input.gate.password)))
  yield* step(() => signIn.click())
  // The button reads otherwise while the sign-in is out; the form is gone only once the app has signed in.
  yield* step(() => password.waitFor({ state: "detached", timeout: stepLimit }))
  yield* shot({ page, folder: input.folder, name: "00-signed-in.png" })
})

/**
 * What a journey on the running app stands on: the folder for its evidence, Chromium launched with one context (so a
 * second page reads in the same signed-in session), its first page, and what any page threw.
 *
 * @category models
 */
export interface Opened {
  readonly folder: string
  readonly fs: FileSystem.FileSystem
  readonly pages: BrowserContext
  readonly page: Page
  readonly mark: Checkpoint
  readonly problems: MutableRef.MutableRef<ReadonlyArray<string>>
  readonly headers: R.ReadonlyRecord<string, string>
}

/**
 * Allocate a permanent evidence directory for this invocation, including partial runs.
 *
 * @category programs
 */
export const runEvidence = Effect.fn("journey.runEvidence")(function* (
  directory: string
): Effect.fn.Return<string, JourneyFailed, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  yield* fs.makeDirectory(directory, { recursive: true }).pipe(JourneyFailed.mapError())
  return yield* fs.makeTempDirectory({ directory, prefix: "run-" }).pipe(JourneyFailed.mapError())
})

/**
 * Chromium launched on the running app, its evidence folder made, and the first line said: `name`, the browser, the
 * origin and the folder. With a gate, the preview is passed and signed in to first, and `headers` are the two a request
 * sent outside the pages (`page.request`) must carry.
 *
 * @category constructors
 */
export const opened = Effect.fn("journey.opened")(function* (input: {
  readonly name: string
  readonly origin: string
  readonly folder: string
  readonly gate: O.Option<PreviewGate>
}): Effect.fn.Return<
  Opened,
  StepThrew | JourneyFailed | BrowserMissing,
  Journey | FileSystem.FileSystem | Scope.Scope
> {
  const journey = yield* Journey
  const fs = yield* FileSystem.FileSystem
  const executable = yield* journey.browser
  const folder = yield* runEvidence(input.folder)
  const mark = yield* beginEvidence({ folder, ran: O.none() })
  const browser = yield* journey.launched(executable)
  const pages = yield* step(() => browser.newContext({ viewport: { width: 1440, height: 900 } }))
  const page = yield* step(() => pages.newPage())
  const problems: MutableRef.MutableRef<ReadonlyArray<string>> = MutableRef.make([])
  page.on("pageerror", () => MutableRef.update(problems, A.append("The import page reported an error.")))
  const version = browser.version()
  yield* Console.log(`${input.name}  ${executable} ${version}, ${input.origin}, evidence in ${folder}`)
  yield* input.gate.pipe(
    O.toArray,
    Effect.forEach((gate) => gated({ pages, page, origin: input.origin, folder, gate }), {
      concurrency: 1,
      discard: true
    })
  )
  yield* captureFailure({ page, folder })
  yield* mark("Browser ready")
  const headers = input.gate.pipe(
    O.map(accessHeaders),
    O.getOrElse((): R.ReadonlyRecord<string, string> => R.empty())
  )
  return { fs, pages, page, problems, headers, folder, mark }
})

/** A separate upload leaves the existing inventory in place and checks what the Items page gained. */
const repeatImport = Effect.fn("journey.importSample.repeat")(function* (input: {
  readonly page: Page
  readonly origin: string
  readonly folder: string
  readonly samplePath: string
  readonly mark: Checkpoint
  readonly problems: MutableRef.MutableRef<ReadonlyArray<string>>
}): Effect.fn.Return<Seen, StepThrew | JourneyFailed, FileSystem.FileSystem> {
  const { page, folder, origin } = input
  yield* step(() => page.goto(origin))
  yield* step(() => page.getByText(sampleFile.firstScreen).first().waitFor({ timeout: stepLimit }))
  const readBaseline = baselineOn(page)
  const baseline = yield* readBaseline()
  yield* shot({ page, folder, name: "00-items-before.png" })
  yield* input.mark("Starting inventory")
  const run = yield* Effect.sync(() => SecureRandom.uuidV4Unsafe())
  const name = `import-sample-${run}.csv`
  const file = yield* writeSample({ folder, samplePath: input.samplePath, name, run })
  const seen = yield* play({ ...input, upload: { ...file, name, beforeConfirm: () => Effect.void } })
  yield* step(() => page.goto(origin))
  const after = yield* itemsLine({ page, expected: baseline + file.expected })
  yield* shot({ page, folder, name: "05-items-after.png" })
  yield* input.mark("Final inventory")
  return {
    ...seen,
    problems: MutableRef.get(input.problems),
    inventory: {
      fileName: name,
      baseline,
      expected: file.expected,
      after
    }
  }
})

/** Chromium on the running app, the import played, and the record written beside the screenshots. */
const played = Effect.fn("journey.importSample.played")(function* (input: {
  readonly repeatable: boolean
  readonly samplePath: string
  readonly origin: string
  readonly folder: string
  readonly gate: O.Option<PreviewGate>
}): Effect.fn.Return<Seen, StepThrew | JourneyFailed | BrowserMissing, Journey | FileSystem.FileSystem | Scope.Scope> {
  const { fs, page, problems, folder, mark } = yield* opened({ name: "import-sample", ...input })
  const seen = yield* input.repeatable
    ? repeatImport({ ...input, page, problems, folder, mark })
    : play({ page, origin: input.origin, folder, problems, mark })
  const record = A.join([...seenLines(seen), ...differences(seen)], "\n")
  yield* fs
    .writeFileString(`${folder}/record.json`, recordJson({ origin: input.origin, seen }))
    .pipe(JourneyFailed.mapError())
  yield* fs.writeFileString(`${folder}/record.txt`, `${record}\n`).pipe(JourneyFailed.mapError())
  return seen
})

/**
 * A journey played on the running app and judged: what it read, one line a step; each disagreement on standard error;
 * and the last line, `<name> PASS  ...` or `<name> FAIL  ...`. It exits with 1 when something disagrees and when a
 * step could not be taken.
 *
 * @category programs
 */
export const judged = Effect.fn("journey.judged")(function* <A>(input: {
  readonly name: string
  readonly origin: URL
  readonly evidence: string
  readonly gate: O.Option<PreviewGate>
  readonly played: (where: {
    readonly samplePath: string
    readonly origin: string
    readonly folder: string
    readonly gate: O.Option<PreviewGate>
  }) => Effect.Effect<A, StepThrew | JourneyFailed | BrowserMissing, Journey | FileSystem.FileSystem | Scope.Scope>
  readonly lines: (seen: A) => ReadonlyArray<string>
  readonly differences: (seen: A) => ReadonlyArray<string>
  readonly passed: (seen: A) => string
  readonly differ: (wrong: number) => string
}): Effect.fn.Return<void, CommandFailed, App | FileSystem.FileSystem | Journey> {
  const app = yield* App
  const failLine = (words: string) => CommandFailed.make({ message: `${input.name} FAIL  ${words}` })
  const folder = Str.startsWith("/")(input.evidence) ? input.evidence : app.file("..", "..", input.evidence)
  const seen = yield* Effect.scoped(
    input.played({
      origin: input.origin.origin,
      folder,
      gate: input.gate,
      samplePath: app.file("public/samples", sampleFile.name)
    })
  ).pipe(
    Effect.catchTags({
      BrowserMissing: (error) => Effect.fail(failLine(noBrowser(error.places))),
      StepThrew: () => Effect.fail(failLine("A browser step failed. Check the run evidence.")),
      JourneyFailed: (error) => Effect.fail(failLine(error.message))
    })
  )
  yield* Effect.forEach(input.lines(seen), (line) => Console.log(line), { concurrency: 1, discard: true })
  const wrong = input.differences(seen)
  yield* Effect.forEach(wrong, (line) => Console.error(line), { concurrency: 1, discard: true })
  if (A.isReadonlyArrayNonEmpty(wrong)) return yield* failLine(input.differ(A.length(wrong)))
  yield* Console.log(input.passed(seen))
})

/**
 * The journey played and judged: what each step showed, one line a step, each disagreement on standard error, and the
 * last line. It exits with 1 when a count disagrees and when a step could not be taken.
 *
 * @category commands
 */
export const importSample = (input: {
  readonly repeatable: boolean
  readonly origin: URL
  readonly evidence: string
  readonly gate: O.Option<PreviewGate>
}) =>
  judged({
    name: "import-sample",
    ...input,
    played: (where) => played({ ...where, repeatable: input.repeatable }),
    lines: seenLines,
    differences,
    passed: passedLine,
    differ: differWords
  })

const origin = Flag.String("origin").pipe(
  Flag.withSchema(S.URLFromString),
  Flag.withDescription("The running app, local or a preview. Use --repeatable if the sample was already imported")
)

const evidence = Flag.String("evidence").pipe(
  Flag.withDescription(
    "The folder for the screenshots and the record, from the repository's root unless it starts with /"
  ),
  Flag.withDefault(".scratch/shots/verify-import")
)

/**
 * `--preview`: the origin is a pull request's preview, behind Cloudflare Access and a real sign-in.
 *
 * @category commands
 */
export const preview = Flag.Boolean("preview").pipe(
  Flag.withDescription(
    "The origin is a pull request's preview: pass its Access with the agents' service token and sign in with the previews' password, read from the environment under op run"
  ),
  Flag.withDefault(false)
)

/**
 * `journey import-sample --origin <url> [--repeatable] [--preview] [--evidence <folder>]`.
 *
 * @category commands
 */
export const importSampleCommand = Command.make(
  "import-sample",
  {
    origin,
    evidence,
    preview,
    repeatable: Flag.Boolean("repeatable").pipe(
      Flag.withDefault(false),
      Flag.withDescription("Upload a uniquely named sample with fresh SKUs. Each run leaves 155 new items on the site")
    )
  },
  (input) => gateOf(input).pipe(Effect.flatMap((gate) => importSample({ ...input, gate })))
).pipe(
  Command.withDescription(
    "Import the messy sample from the first screen to the Result step and check its counts against the confirm"
  ),
  examples([
    {
      words: "--origin http://localhost:1337",
      does: "Imports items_messy.csv in the app running at that address and keeps a screenshot of each step"
    },
    {
      words: "--origin https://inventory-website-pr-1234-<suffix>.elpresidank.workers.dev --preview",
      does: "Imports it on a pull request's preview, through its Access with the agents' token, signed in as Dana"
    }
  ])
)
